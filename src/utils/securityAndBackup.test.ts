import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConferenceBackupPayload,
  buildIdempotencyKey,
  createDuplicateSubmissionGuard,
  paginateItems,
  parseAndValidateBackup,
  parseCookieConsent,
  parseEmailPreferences,
  sanitizePlainText,
  sanitizeTextInput,
  summarizeChairSessionLog,
  type ChairSessionLogEntry,
} from './securityAndBackup';
import {
  createDailyBudgetTracker,
  createIdempotencyStore,
  createSlidingWindowRateLimiter,
  createTtlCache,
  isOriginAllowed,
  parseAllowedOrigins,
  sanitizeServerString,
  withTimeout,
} from '../../serverUtils';

test('summarizeChairSessionLog counts speeches, motions, and total duration accurately', () => {
  const entries: ChairSessionLogEntry[] = [
    {
      id: '1',
      timestampIso: '2026-12-24T10:00:00.000Z',
      kind: 'motion_started',
      mode: 'moderated',
      durationSeconds: 600,
      detail: '10m / 1m motion started',
    },
    {
      id: '2',
      timestampIso: '2026-12-24T10:01:00.000Z',
      kind: 'speech_completed',
      mode: 'moderated',
      speaker: 'Norway',
      durationSeconds: 60,
      detail: 'Completed speech',
    },
    {
      id: '3',
      timestampIso: '2026-12-24T10:10:00.000Z',
      kind: 'motion_expired',
      mode: 'moderated',
      durationSeconds: 600,
      detail: 'Motion reached 00:00',
    },
  ];
  assert.deepEqual(summarizeChairSessionLog(entries), {
    totalEntries: 3,
    speechesCompleted: 1,
    motionsStarted: 1,
    motionsExpired: 1,
    totalTimedSeconds: 660,
  });
});

test('sanitize helpers remove control chars, script tags, and javascript URLs', () => {
  assert.equal(sanitizeTextInput('hello\u0000\u0007 world', 50), 'hello world');
  assert.equal(
    sanitizePlainText('<script>alert(1)</script><b>Norway</b> onclick=evil()', 100),
    'Norway evil()'
  );
  assert.equal(
    sanitizeServerString('Prompt\u0000 <script>x()</script> clean', 100),
    'Prompt  clean'
  );
});

test('paginateItems slices accurately and clamps out-of-range pages', () => {
  const items = Array.from({ length: 23 }, (_, i) => i + 1);
  const page1 = paginateItems(items, 1, 10);
  assert.equal(page1.totalPages, 3);
  assert.deepEqual(page1.pageItems, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(page1.hasPrev, false);
  assert.equal(page1.hasNext, true);

  const page3 = paginateItems(items, 99, 10);
  assert.equal(page3.currentPage, 3);
  assert.deepEqual(page3.pageItems, [21, 22, 23]);
  assert.equal(page3.hasNext, false);

  const empty = paginateItems([], 1, 10);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.totalItems, 0);
  assert.equal(empty.pageItems.length, 0);
});

test('backup and restore round-trip validates schema and rejects corrupted input', () => {
  const backup = buildConferenceBackupPayload(
    [
      {
        name: 'HMUN 2027',
        role: 'chair',
        committeeName: 'UNSC',
        countries: ['France', 'Kenya'],
        notes: 'Opening dossier notes',
        accentColor: '#4B76A8',
        density: 'comfortable',
      },
    ],
    '2026-12-24T12:00:00.000Z'
  );

  const restored = parseAndValidateBackup(JSON.stringify(backup));
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.data.conferences.length, 1);
    assert.equal(restored.data.conferences[0].name, 'HMUN 2027');
    assert.deepEqual(restored.data.conferences[0].countries, ['France', 'Kenya']);
  }

  assert.equal(parseAndValidateBackup('{not json').ok, false);
  assert.equal(parseAndValidateBackup(JSON.stringify({ app: 'Other', schemaVersion: 1, conferences: [] })).ok, false);
  assert.equal(parseAndValidateBackup(JSON.stringify({ app: 'Debatably', schemaVersion: 1, conferences: [{ name: 'A' }] })).ok, false);
});

test('rate limiter, budget cap, TTL cache, and idempotency guard handle simultaneous users safely', async () => {
  const limiter = createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });
  const now = 1_700_000_000_000;

  // Simulate 12 simultaneous requests from the same user
  const results = await Promise.all(
    Array.from({ length: 12 }, async () => limiter.consume('user-alpha', now))
  );
  const allowedCount = results.filter((r) => r.allowed).length;
  const blockedCount = results.filter((r) => !r.allowed).length;
  assert.equal(allowedCount, 5);
  assert.equal(blockedCount, 7);
  assert.ok(results.every((r) => r.allowed || r.retryAfterSeconds >= 1));

  // Separate simultaneous users do not starve each other
  const otherUserResults = await Promise.all(
    ['u1', 'u2', 'u3', 'u4', 'u5'].map(async (uid) => limiter.consume(uid, now))
  );
  assert.ok(otherUserResults.every((r) => r.allowed));

  // Daily budget cap
  const budget = createDailyBudgetTracker({
    maxRequests: 3,
    maxSpendUsd: 0.05,
    estimatedCostPerRequestUsd: 0.02,
  });
  assert.equal(budget.record(now).allowed, true);
  assert.equal(budget.record(now).allowed, true);
  assert.equal(budget.record(now).allowed, true);
  assert.equal(budget.check(now).allowed, false);

  // Cache hit/miss & TTL expiry
  const cache = createTtlCache<{ ok: boolean }>({ ttlMs: 5000, maxEntries: 2 });
  cache.set('a', { ok: true }, now);
  assert.deepEqual(cache.get('a', now + 1000), { ok: true });
  assert.equal(cache.get('a', now + 6000), undefined);
  assert.equal(cache.stats().hits, 1);
  assert.equal(cache.stats().misses, 1);

  // Idempotency / duplicate submission protection
  const idem = createIdempotencyStore({ ttlMs: 5000 });
  const key = buildIdempotencyKey('chat');
  assert.equal(idem.tryClaim(key, now), true);
  assert.equal(idem.tryClaim(key, now + 500), false);
  assert.equal(idem.tryClaim(key, now + 6000), true);

  const clientGuard = createDuplicateSubmissionGuard(1000);
  assert.equal(clientGuard.tryAcquire('submit-1', now), true);
  assert.equal(clientGuard.tryAcquire('submit-1', now + 200), false);
  clientGuard.release('submit-1');
  assert.equal(clientGuard.tryAcquire('submit-1', now + 250), true);
});

test('origin allowlist blocks untrusted origins and allows configured ones', () => {
  const allowed = parseAllowedOrigins('https://staging.debatably.pages.dev', 'https://preview.debatably.pages.dev');
  assert.equal(isOriginAllowed(undefined, allowed), true);
  assert.equal(isOriginAllowed('https://debatably.pages.dev', allowed), true);
  assert.equal(isOriginAllowed('https://staging.debatably.pages.dev', allowed), true);
  assert.equal(isOriginAllowed('https://preview.debatably.pages.dev', allowed), true);
  assert.equal(isOriginAllowed('https://evil.example.com', allowed), false);
});

test('withTimeout rejects slow promises cleanly', async () => {
  const slow = new Promise<string>((resolve) => {
    const t = setTimeout(() => resolve('late'), 500);
    t.unref?.();
  });
  await assert.rejects(() => withTimeout(slow, 25, 'Slow test'), /timed out/i);
  assert.equal(await withTimeout(Promise.resolve('fast'), 500, 'Fast test'), 'fast');
});

test('cookie consent and email preference parsers handle valid and missing values', () => {
  assert.equal(parseCookieConsent(null), null);
  assert.equal(parseCookieConsent('bad-json'), null);
  assert.deepEqual(
    parseCookieConsent(JSON.stringify({ preferences: true, analytics: false, decidedAtIso: '2026-12-24T00:00:00Z' })),
    {
      essential: true,
      preferences: true,
      analytics: false,
      decidedAtIso: '2026-12-24T00:00:00Z',
    }
  );
  assert.equal(parseEmailPreferences(null).linkedinEmailsUnsubscribed, false);
  assert.equal(
    parseEmailPreferences(JSON.stringify({ linkedinEmailsUnsubscribed: true, updatedAtIso: '2026-12-24T00:00:00Z' }))
      .linkedinEmailsUnsubscribed,
    true
  );
});
