import type { MunRole, TimerMode, WorkspaceDensity } from './munLogic';

export type ChairLogKind =
  | 'speech_started'
  | 'speech_completed'
  | 'motion_started'
  | 'motion_paused'
  | 'motion_expired'
  | 'motion_reset'
  | 'template_loaded';

export interface ChairSessionLogEntry {
  id: string;
  timestampIso: string;
  kind: ChairLogKind;
  speaker?: string;
  mode: TimerMode;
  topic?: string;
  durationSeconds: number;
  detail: string;
}

export interface ChairSessionLogSummary {
  totalEntries: number;
  speechesCompleted: number;
  motionsStarted: number;
  motionsExpired: number;
  totalTimedSeconds: number;
}

export function summarizeChairSessionLog(entries: ChairSessionLogEntry[]): ChairSessionLogSummary {
  let speechesCompleted = 0;
  let motionsStarted = 0;
  let motionsExpired = 0;
  let totalTimedSeconds = 0;

  for (const entry of entries) {
    if (entry.kind === 'speech_completed') {
      speechesCompleted += 1;
      totalTimedSeconds += Math.max(0, Math.round(entry.durationSeconds));
    } else if (entry.kind === 'motion_started') {
      motionsStarted += 1;
    } else if (entry.kind === 'motion_expired') {
      motionsExpired += 1;
      totalTimedSeconds += Math.max(0, Math.round(entry.durationSeconds));
    }
  }

  return {
    totalEntries: entries.length,
    speechesCompleted,
    motionsStarted,
    motionsExpired,
    totalTimedSeconds,
  };
}

/** Strips null bytes and unsafe ASCII control characters, trims, and bounds length. */
export function sanitizeTextInput(raw: unknown, maxLength = 2000): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim()
    .slice(0, Math.max(0, maxLength));
}

/** Strips angle-bracket HTML tags and dangerous inline script/event payloads for plain-text fields. */
export function sanitizePlainText(raw: unknown, maxLength = 500): string {
  const cleaned = sanitizeTextInput(raw, maxLength * 2);
  return cleaned
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/\bon\w+\s*=/gi, '')
    .trim()
    .slice(0, Math.max(0, maxLength));
}

export interface PaginatedResult<T> {
  pageItems: T[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  pageSize: number
): PaginatedResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.max(1, Math.min(totalPages, Math.floor(requestedPage) || 1));
  const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * safeSize;
  const endIndex = Math.min(totalItems, startIndex + safeSize);
  const pageItems = items.slice(startIndex, endIndex);

  return {
    pageItems,
    currentPage,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}

export interface ConferenceBackupRecord {
  name: string;
  role: MunRole;
  committeeName?: string;
  countryOrPerson?: string;
  delegateName?: string;
  ocPosition?: string;
  ocTeam?: string;
  countries?: string[];
  notes?: string;
  accentColor: string;
  density: WorkspaceDensity;
  displayName?: string;
  motto?: string;
  conferenceDate?: string;
}

export interface DebatablyBackupPayload {
  schemaVersion: 1;
  app: 'Debatably';
  exportedAtIso: string;
  conferences: ConferenceBackupRecord[];
}

export function buildConferenceBackupPayload(
  conferences: ConferenceBackupRecord[],
  nowIso: string = new Date().toISOString()
): DebatablyBackupPayload {
  const sanitized: ConferenceBackupRecord[] = conferences.slice(0, 100).map((c) => {
    const role: MunRole = c.role === 'oc' || c.role === 'chair' ? c.role : 'delegate';
    const density: WorkspaceDensity = c.density === 'compact' ? 'compact' : 'comfortable';
    return {
      name: sanitizePlainText(c.name, 120) || 'Untitled Conference',
      role,
      ...(c.committeeName ? { committeeName: sanitizePlainText(c.committeeName, 120) } : {}),
      ...(c.countryOrPerson ? { countryOrPerson: sanitizePlainText(c.countryOrPerson, 120) } : {}),
      ...(c.delegateName ? { delegateName: sanitizePlainText(c.delegateName, 100) } : {}),
      ...(c.ocPosition ? { ocPosition: sanitizePlainText(c.ocPosition, 100) } : {}),
      ...(c.ocTeam ? { ocTeam: sanitizePlainText(c.ocTeam, 100) } : {}),
      ...(Array.isArray(c.countries)
        ? {
            countries: c.countries
              .slice(0, 100)
              .map((country) => sanitizePlainText(country, 120))
              .filter(Boolean),
          }
        : {}),
      ...(c.notes ? { notes: sanitizeTextInput(c.notes, 1000) } : {}),
      accentColor: /^#[0-9a-fA-F]{3,8}$/.test(c.accentColor) ? c.accentColor : '#4B76A8',
      density,
      ...(c.displayName ? { displayName: sanitizePlainText(c.displayName, 100) } : {}),
      ...(c.motto ? { motto: sanitizePlainText(c.motto, 160) } : {}),
      ...(c.conferenceDate ? { conferenceDate: sanitizePlainText(c.conferenceDate, 40) } : {}),
    };
  });

  return {
    schemaVersion: 1,
    app: 'Debatably',
    exportedAtIso: nowIso,
    conferences: sanitized,
  };
}

export function parseAndValidateBackup(
  rawJson: string
): { ok: true; data: DebatablyBackupPayload } | { ok: false; error: string } {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }
  if (rawJson.length > 2 * 1024 * 1024) {
    return { ok: false, error: 'Backup file exceeds the 2 MB safety limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup format is invalid.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'Debatably' || obj.schemaVersion !== 1 || !Array.isArray(obj.conferences)) {
    return { ok: false, error: 'Unsupported backup format. Export a fresh JSON backup from Debatably first.' };
  }
  if (obj.conferences.length > 100) {
    return { ok: false, error: 'Backup contains more than 100 conferences.' };
  }

  const normalized: ConferenceBackupRecord[] = [];
  for (const item of obj.conferences) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Backup contains a malformed conference record.' };
    }
    const rec = item as Record<string, unknown>;
    const name = sanitizePlainText(rec.name, 120);
    if (name.length < 2) {
      return { ok: false, error: 'Each backed-up conference needs a name of at least 2 characters.' };
    }
    const role: MunRole = rec.role === 'oc' || rec.role === 'chair' ? rec.role : 'delegate';
    const density: WorkspaceDensity = rec.density === 'compact' ? 'compact' : 'comfortable';
    const accentColor =
      typeof rec.accentColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(rec.accentColor)
        ? rec.accentColor
        : '#4B76A8';

    normalized.push({
      name,
      role,
      accentColor,
      density,
      ...(typeof rec.committeeName === 'string' && rec.committeeName.trim()
        ? { committeeName: sanitizePlainText(rec.committeeName, 120) }
        : {}),
      ...(typeof rec.countryOrPerson === 'string' && rec.countryOrPerson.trim()
        ? { countryOrPerson: sanitizePlainText(rec.countryOrPerson, 120) }
        : {}),
      ...(typeof rec.delegateName === 'string' && rec.delegateName.trim()
        ? { delegateName: sanitizePlainText(rec.delegateName, 100) }
        : {}),
      ...(typeof rec.ocPosition === 'string' && rec.ocPosition.trim()
        ? { ocPosition: sanitizePlainText(rec.ocPosition, 100) }
        : {}),
      ...(typeof rec.ocTeam === 'string' && rec.ocTeam.trim()
        ? { ocTeam: sanitizePlainText(rec.ocTeam, 100) }
        : {}),
      ...(Array.isArray(rec.countries)
        ? {
            countries: rec.countries
              .slice(0, 100)
              .map((c) => sanitizePlainText(c, 120))
              .filter(Boolean),
          }
        : {}),
      ...(typeof rec.notes === 'string' && rec.notes.trim()
        ? { notes: sanitizeTextInput(rec.notes, 1000) }
        : {}),
      ...(typeof rec.displayName === 'string' && rec.displayName.trim()
        ? { displayName: sanitizePlainText(rec.displayName, 100) }
        : {}),
      ...(typeof rec.motto === 'string' && rec.motto.trim()
        ? { motto: sanitizePlainText(rec.motto, 160) }
        : {}),
      ...(typeof rec.conferenceDate === 'string' && rec.conferenceDate.trim()
        ? { conferenceDate: sanitizePlainText(rec.conferenceDate, 40) }
        : {}),
    });
  }

  return {
    ok: true,
    data: {
      schemaVersion: 1,
      app: 'Debatably',
      exportedAtIso:
        typeof obj.exportedAtIso === 'string' ? obj.exportedAtIso : new Date().toISOString(),
      conferences: normalized,
    },
  };
}

export const COOKIE_CONSENT_STORAGE_KEY = 'debatably_cookie_consent_v1';
export const EMAIL_PREFS_STORAGE_KEY = 'debatably_email_prefs_v1';

export interface CookieConsentState {
  essential: true;
  preferences: boolean;
  analytics: boolean;
  decidedAtIso: string;
}

export interface EmailPreferencesState {
  linkedinEmailsUnsubscribed: boolean;
  updatedAtIso: string;
}

export function parseCookieConsent(raw: string | null): CookieConsentState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (typeof parsed.preferences !== 'boolean' || typeof parsed.analytics !== 'boolean') {
      return null;
    }
    return {
      essential: true,
      preferences: parsed.preferences,
      analytics: parsed.analytics,
      decidedAtIso:
        typeof parsed.decidedAtIso === 'string' ? parsed.decidedAtIso : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function parseEmailPreferences(raw: string | null): EmailPreferencesState {
  if (!raw) {
    return { linkedinEmailsUnsubscribed: false, updatedAtIso: '' };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<EmailPreferencesState>;
    return {
      linkedinEmailsUnsubscribed: Boolean(parsed.linkedinEmailsUnsubscribed),
      updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : '',
    };
  } catch {
    return { linkedinEmailsUnsubscribed: false, updatedAtIso: '' };
  }
}

export function buildIdempotencyKey(prefix: string): string {
  const randomPart =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}_${randomPart}`;
}

export function createDuplicateSubmissionGuard(cooldownMs = 1500) {
  const lastSeen = new Map<string, number>();
  return {
    tryAcquire(key: string, nowMs: number = Date.now()): boolean {
      const prev = lastSeen.get(key);
      if (prev !== undefined && nowMs - prev < cooldownMs) {
        return false;
      }
      if (lastSeen.size > 500) {
        for (const [k, ts] of lastSeen.entries()) {
          if (nowMs - ts >= cooldownMs) lastSeen.delete(k);
        }
      }
      lastSeen.set(key, nowMs);
      return true;
    },
    release(key: string) {
      lastSeen.delete(key);
    },
  };
}

/** Simple fetch wrapper with AbortController timeout so requests never hang indefinitely. */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 30000
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('The request timed out. Please try again in a moment.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}
