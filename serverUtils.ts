export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export function createSlidingWindowRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  maxTrackedKeys?: number;
}) {
  const maxRequests = Math.max(1, options.maxRequests);
  const windowMs = Math.max(1000, options.windowMs);
  const maxTrackedKeys = Math.max(100, options.maxTrackedKeys ?? 5000);
  const buckets = new Map<string, number[]>();

  function pruneStale(nowMs: number) {
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
    if (buckets.size > maxTrackedKeys) {
      const excess = buckets.size - maxTrackedKeys;
      let removed = 0;
      for (const k of buckets.keys()) {
        buckets.delete(k);
        removed += 1;
        if (removed >= excess) break;
      }
    }
  }

  return {
    consume(key: string, nowMs: number = Date.now()): RateLimitDecision {
      if (buckets.size > maxTrackedKeys) pruneStale(nowMs);
      const cutoff = nowMs - windowMs;
      const existing = (buckets.get(key) ?? []).filter((t) => t > cutoff);

      if (existing.length >= maxRequests) {
        const oldest = existing[0] ?? nowMs;
        const resetAtMs = oldest + windowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
        buckets.set(key, existing);
        return {
          allowed: false,
          limit: maxRequests,
          remaining: 0,
          resetAtMs,
          retryAfterSeconds,
        };
      }

      existing.push(nowMs);
      buckets.set(key, existing);
      const oldest = existing[0] ?? nowMs;
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - existing.length),
        resetAtMs: oldest + windowMs,
        retryAfterSeconds: 0,
      };
    },
    size(): number {
      return buckets.size;
    },
  };
}

export interface BudgetSnapshot {
  dayKey: string;
  requestsUsed: number;
  maxRequests: number;
  estimatedSpendUsd: number;
  maxSpendUsd: number;
  allowed: boolean;
  reason?: string;
}

export function createDailyBudgetTracker(options: {
  maxRequests: number;
  maxSpendUsd: number;
  estimatedCostPerRequestUsd?: number;
}) {
  const maxRequests = Math.max(1, options.maxRequests);
  const maxSpendUsd = Math.max(0.01, options.maxSpendUsd);
  const unitCost = Math.max(0, options.estimatedCostPerRequestUsd ?? 0.01);

  let dayKey = '';
  let requestsUsed = 0;

  function syncDay(nowMs: number) {
    const nextDay = new Date(nowMs).toISOString().slice(0, 10);
    if (nextDay !== dayKey) {
      dayKey = nextDay;
      requestsUsed = 0;
    }
  }

  function snapshot(nowMs: number = Date.now()): BudgetSnapshot {
    syncDay(nowMs);
    const estimatedSpendUsd = Number((requestsUsed * unitCost).toFixed(4));
    if (requestsUsed >= maxRequests) {
      return {
        dayKey,
        requestsUsed,
        maxRequests,
        estimatedSpendUsd,
        maxSpendUsd,
        allowed: false,
        reason: 'Daily AI request limit reached. Please try again tomorrow.',
      };
    }
    if (estimatedSpendUsd >= maxSpendUsd) {
      return {
        dayKey,
        requestsUsed,
        maxRequests,
        estimatedSpendUsd,
        maxSpendUsd,
        allowed: false,
        reason: 'Daily AI spending cap reached. Please try again tomorrow.',
      };
    }
    return {
      dayKey,
      requestsUsed,
      maxRequests,
      estimatedSpendUsd,
      maxSpendUsd,
      allowed: true,
    };
  }

  return {
    check: snapshot,
    record(nowMs: number = Date.now()): BudgetSnapshot {
      const current = snapshot(nowMs);
      if (!current.allowed) return current;
      requestsUsed += 1;
      return {
        ...current,
        requestsUsed,
        estimatedSpendUsd: Number((requestsUsed * unitCost).toFixed(4)),
      };
    },
  };
}

export function createTtlCache<T>(options: { ttlMs: number; maxEntries?: number }) {
  const ttlMs = Math.max(1000, options.ttlMs);
  const maxEntries = Math.max(10, options.maxEntries ?? 200);
  const store = new Map<string, { value: T; expiresAt: number }>();
  let hits = 0;
  let misses = 0;

  return {
    get(key: string, nowMs: number = Date.now()): T | undefined {
      const entry = store.get(key);
      if (!entry) {
        misses += 1;
        return undefined;
      }
      if (entry.expiresAt <= nowMs) {
        store.delete(key);
        misses += 1;
        return undefined;
      }
      hits += 1;
      // Refresh LRU ordering
      store.delete(key);
      store.set(key, entry);
      return entry.value;
    },
    set(key: string, value: T, nowMs: number = Date.now()): void {
      if (store.has(key)) store.delete(key);
      while (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey === undefined) break;
        store.delete(oldestKey);
      }
      store.set(key, { value, expiresAt: nowMs + ttlMs });
    },
    stats() {
      return { size: store.size, hits, misses };
    },
  };
}

export function createIdempotencyStore(options: { ttlMs?: number; maxEntries?: number } = {}) {
  const ttlMs = Math.max(1000, options.ttlMs ?? 60_000);
  const maxEntries = Math.max(50, options.maxEntries ?? 1000);
  const seen = new Map<string, number>();

  return {
    tryClaim(key: string, nowMs: number = Date.now()): boolean {
      const clean = key.trim();
      if (!clean) return true;
      const existingExpiry = seen.get(clean);
      if (existingExpiry !== undefined && existingExpiry > nowMs) {
        return false;
      }
      if (seen.size >= maxEntries) {
        for (const [k, exp] of seen.entries()) {
          if (exp <= nowMs) seen.delete(k);
        }
        if (seen.size >= maxEntries) {
          const first = seen.keys().next().value;
          if (first !== undefined) seen.delete(first);
        }
      }
      seen.set(clean, nowMs + ttlMs);
      return true;
    },
  };
}

export function parseAllowedOrigins(envValue: string | undefined, appUrl: string | undefined): string[] {
  const set = new Set<string>([
    'https://debatably.pages.dev',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      set.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  if (envValue) {
    for (const part of envValue.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        set.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed entry
      }
    }
  }
  return Array.from(set);
}

export function isOriginAllowed(
  origin: string | undefined,
  allowedOrigins: string[],
  requestHost?: string
): boolean {
  // Same-origin / non-CORS server requests omit the Origin header
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (requestHost && parsed.host === requestHost) return true;
    // Allow AI Studio Cloud Run preview origins when hosted inside AI Studio
    if (
      parsed.protocol === 'https:' &&
      /^ais-(?:dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(parsed.hostname)
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function sanitizeServerString(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .trim()
    .slice(0, Math.max(0, maxLength));
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = 'Upstream request'
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
