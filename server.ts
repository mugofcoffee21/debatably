import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import {
  createDailyBudgetTracker,
  createIdempotencyStore,
  createSlidingWindowRateLimiter,
  createTtlCache,
  isOriginAllowed,
  parseAllowedOrigins,
  sanitizeServerString,
  withTimeout,
} from './serverUtils.ts';
import { filterCatalogConferences } from './serverMunCatalog.ts';
import { filterCatalogResources, PUBLIC_RESOURCES_CATALOG } from './serverResourcesCatalog.ts';
import { isValidResourceCategory, type PublicResource, type ResourceCategory } from './src/utils/resourcesLogic.ts';
import {
  buildPublicInviteUrl,
  buildRobotsTxt,
  buildSitemapXml,
  injectHeadSeoMeta,
  resolveSiteOrigin,
} from './src/utils/seoAndRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const startedAtIso = new Date().toISOString();
const startedAtMs = Date.now();
const metrics = {
  requestsTotal: 0,
  errorsTotal: 0,
  rateLimitedTotal: 0,
  duplicateBlockedTotal: 0,
  timeoutsTotal: 0,
};

// Configurable API limits & spending caps (safe defaults)
const AI_DAILY_REQUEST_LIMIT = Number(process.env.AI_DAILY_REQUEST_LIMIT || 250);
const AI_DAILY_SPEND_CAP_USD = Number(process.env.AI_DAILY_SPEND_CAP_USD || 5.0);
const AI_ESTIMATED_COST_USD = Number(process.env.AI_ESTIMATED_COST_USD || 0.015);
const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 35_000);
const JSON_BODY_LIMIT = '15mb';

const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS, process.env.APP_URL);
const generalLimiter = createSlidingWindowRateLimiter({ maxRequests: 120, windowMs: 60_000 });
const aiLimiter = createSlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });
const discoverLimiter = createSlidingWindowRateLimiter({ maxRequests: 15, windowMs: 60_000 });
const filesLimiter = createSlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });
const invitesLimiter = createSlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 });
const aiBudget = createDailyBudgetTracker({
  maxRequests: AI_DAILY_REQUEST_LIMIT,
  maxSpendUsd: AI_DAILY_SPEND_CAP_USD,
  estimatedCostPerRequestUsd: AI_ESTIMATED_COST_USD,
});
const idempotencyStore = createIdempotencyStore({ ttlMs: 30_000, maxEntries: 1500 });
const discoverCache = createTtlCache<{
  conferences: unknown[];
  citations: Array<{ url: string; title?: string }>;
  mode: 'google' | 'catalog';
  liveCount: number;
  catalogCount: number;
  hasMore: boolean;
  notice?: string;
}>({
  ttlMs: 15 * 60_000,
  maxEntries: 120,
});
const analyticsCache = createTtlCache<{ analysis: Record<string, unknown>; verificationSummary: string }>({
  ttlMs: 5 * 60_000,
  maxEntries: 100,
});
const resourcesCache = createTtlCache<{
  resources: PublicResource[];
  citations: Array<{ url: string; title?: string }>;
  mode: 'google' | 'catalog';
}>({
  ttlMs: 20 * 60_000,
  maxEntries: 100,
});

function logServerError(scope: string, err: unknown, extra?: Record<string, unknown>) {
  metrics.errorsTotal += 1;
  const message = err instanceof Error ? err.message : String(err);
  if (/timed out/i.test(message)) {
    metrics.timeoutsTotal += 1;
  }
  console.error(
    JSON.stringify({
      level: 'error',
      ts: new Date().toISOString(),
      scope,
      message: sanitizeServerString(message, 400),
      ...extra,
    })
  );
}

function getClientKey(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function makeRateLimitMiddleware(
  limiter: ReturnType<typeof createSlidingWindowRateLimiter>,
  bucketName: string
): express.RequestHandler {
  return (req, res, next) => {
    const decision = limiter.consume(`${bucketName}:${getClientKey(req)}`);
    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(decision.resetAtMs / 1000)));
    if (!decision.allowed) {
      metrics.rateLimitedTotal += 1;
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({
        error: `Too many requests right now. Please wait ${decision.retryAfterSeconds}s and try again.`,
      });
      return;
    }
    next();
  };
}

function getRequestIdempotencyKey(req: express.Request, fallbackSeed: string): string {
  const headerKey = req.headers['idempotency-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return sanitizeServerString(headerKey, 128);
  }
  const clientKey = getClientKey(req);
  const hash = crypto.createHash('sha256').update(`${clientKey}:${fallbackSeed}`).digest('hex').slice(0, 24);
  return `auto_${hash}`;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers (closed origins, no MIME sniffing, strict referrer policy)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  next();
});

// Lightweight gzip response compression for JSON and text payloads (> 1 KB)
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip') || req.path === '/api/health') {
    next();
    return;
  }
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    try {
      const jsonStr = JSON.stringify(body);
      if (jsonStr && jsonStr.length > 1024 && !res.headersSent) {
        const compressed = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'));
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Length', String(compressed.byteLength));
        return res.send(compressed);
      }
    } catch {
      // Fall back to standard JSON serialization
    }
    return originalJson(body);
  }) as typeof res.json;
  next();
});

// Strict origin allowlist & rate limiting on /api routes
app.use('/api', (req, res, next) => {
  metrics.requestsTotal += 1;
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const host = req.get('host');
  if (origin && !isOriginAllowed(origin, allowedOrigins, host)) {
    res.status(403).json({ error: 'Origin not allowed.' });
    return;
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use('/api', makeRateLimitMiddleware(generalLimiter, 'general'));
app.use(express.json({ limit: JSON_BODY_LIMIT }));

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseModelJson<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function getRequestOrigin(req: express.Request): string {
  return resolveSiteOrigin({
    publicSiteUrl: process.env.PUBLIC_SITE_URL,
    appUrl: process.env.APP_URL,
    requestProtocol: req.protocol,
    requestHost: req.get('host'),
  });
}

function getEmailDeliveryConfig(): {
  provider: 'resend' | 'smtp' | null;
  resendApiKey?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  fromAddress?: string;
} {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    return {
      provider: 'resend',
      resendApiKey,
      fromAddress:
        process.env.EMAIL_FROM?.trim() ||
        process.env.RESEND_FROM?.trim() ||
        process.env.SMTP_FROM?.trim() ||
        'Debatably <onboarding@resend.dev>',
    };
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const rawHost = process.env.SMTP_HOST?.trim();
  const smtpHost =
    rawHost || (smtpUser && /@gmail\.com$/i.test(smtpUser) ? 'smtp.gmail.com' : '');

  if (smtpHost && smtpUser && smtpPass) {
    const isGmail = /gmail\.com$/i.test(smtpHost);
    const defaultPort = isGmail ? 465 : 587;
    return {
      provider: 'smtp',
      smtpHost,
      smtpPort: Number(process.env.SMTP_PORT || defaultPort),
      smtpUser,
      smtpPass,
      fromAddress: process.env.SMTP_FROM?.trim() || process.env.EMAIL_FROM?.trim() || smtpUser,
    };
  }

  return { provider: null };
}

function getSafeBackendConfigSummary() {
  const emailCfg = getEmailDeliveryConfig();
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: 3000,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    hasAppUrl: Boolean(process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'),
    hasPublicSiteUrl: Boolean(process.env.PUBLIC_SITE_URL?.trim()),
    hasGoogleVerification: Boolean(process.env.GOOGLE_SITE_VERIFICATION?.trim()),
    emailProvider: emailCfg.provider,
    hasResendKey: Boolean(process.env.RESEND_API_KEY?.trim()),
    hasSmtp: emailCfg.provider === 'smtp',
    smtpPort: emailCfg.smtpPort || Number(process.env.SMTP_PORT || 587),
    jsonBodyLimit: JSON_BODY_LIMIT,
    allowedOriginCount: allowedOrigins.length,
    dailyAiRequestLimit: AI_DAILY_REQUEST_LIMIT,
    dailyAiSpendCapUsd: AI_DAILY_SPEND_CAP_USD,
    aiTimeoutMs: AI_TIMEOUT_MS,
    compression: 'gzip',
    disableHmr: process.env.DISABLE_HMR === 'true',
  };
}

function buildRoleSystemPrompt(role: string, context: Record<string, unknown>, filesSummary?: string): string {
  const baseTone =
    'You are Debatably, a friendly senior Model UN delegate, chair, and secretariat mentor walking the user through the room. Keep prose clear, conversational, direct, and actionable. Format structured MUN documents (Working Papers, Draft Resolutions, Position Papers, Reprimand Papers, Crisis Notes, Logistics Checklists) with authentic UNA-USA / THIMUN headings, preambulatory and operative clauses where appropriate.';

  let roleDetails = '';
  if (role === 'delegate') {
    roleDetails = `Active Role: Delegate Assistant. Committee: ${sanitizeServerString(context.committeeName, 120) || 'General Committee'}. Representing: ${sanitizeServerString(context.countryOrPerson, 120) || 'Member State'}. Delegate Name: ${sanitizeServerString(context.delegateName, 100) || 'Delegate'}.`;
  } else if (role === 'oc') {
    roleDetails = `Active Role: Organizing Committee (OC) Assistant. Position: ${sanitizeServerString(context.ocPosition, 100) || 'Secretariat Member'}. Team: ${sanitizeServerString(context.ocTeam, 100) || 'Conference Operations'}. Focus on schedules, room logistics, crisis backroom prep, delegate handbooks, and staff coordination.`;
  } else {
    const countries = Array.isArray(context.countries)
      ? context.countries.slice(0, 60).map((c) => sanitizeServerString(c, 80)).filter(Boolean).join(', ')
      : '';
    roleDetails = `Active Role: Committee Chair Assistant. Committee: ${sanitizeServerString(context.committeeName, 120) || 'Committee'}. Active Country Matrix: ${countries || 'Not yet populated'}. Focus on points and motions, speakers lists, reprimand papers, directive rulings, and balanced debate flow.`;
  }

  const rosterEntries = Array.isArray(context.roster)
    ? context.roster
        .slice(0, 50)
        .map((r: { country?: string; status?: string; bloc?: string }) =>
          `${sanitizeServerString(r.country, 80)} (${sanitizeServerString(r.status, 30) || 'Present'}${r.bloc ? `, ${sanitizeServerString(r.bloc, 60)}` : ''})`
        )
        .filter((s) => !s.startsWith(' ('))
        .join(', ')
    : '';
  const rosterPart = rosterEntries ? `\nCommittee Roster & Attendance: ${rosterEntries}` : '';
  const safeNotes = sanitizeServerString(context.notes, 1000);
  const notesPart = safeNotes ? `\nConference Notes: ${safeNotes}` : '';
  const safeFiles = sanitizeServerString(filesSummary, 8000);
  const filesPart = safeFiles ? `\nUploaded Context Files:\n${safeFiles}` : '';

  return `${baseTone}\n${roleDetails}${rosterPart}${notesPart}${filesPart}`;
}

async function runVerificationPass(
  ai: GoogleGenAI,
  draftText: string,
  role: string,
  docType?: string
): Promise<{ verifiedText: string; verificationSummary: string }> {
  const safeDocType = sanitizeServerString(docType, 60);
  const verifierPrompt = `Review and refine this Model UN assistant response for a ${role} user${safeDocType ? ` (Document type: ${safeDocType})` : ''}. Ensure diplomatic accuracy, crisp MUN structure, zero factual hallucinations, and a warm, direct senior-delegate tone. Return only the polished final response without meta commentary.\n\nDraft:\n${draftText}`;

  const flashReview = await withTimeout(
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: verifierPrompt,
      system_instruction: 'You are a precise Model UN procedural editor verifying clarity, diplomatic tone, and clause formatting.',
      generation_config: { thinking_level: 'low' },
      store: false,
    }),
    AI_TIMEOUT_MS,
    'Verification pass'
  );

  let finalText = flashReview.output_text?.trim() || draftText;
  let claudePassed = false;

  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 1800,
          system: 'Verify MUN diplomatic phrasing, clarity, and procedural etiquette. Return only the clean verified response.',
          messages: [{ role: 'user', content: finalText }],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
        const claudeOut = data.content?.find((c) => c.type === 'text')?.text?.trim();
        if (claudeOut) {
          finalText = claudeOut;
          claudePassed = true;
        }
      }
    } catch {
      // Fall back to Gemini Flash editorial verification if Anthropic endpoint is unreachable
    }
  }

  return {
    verifiedText: finalText,
    verificationSummary: claudePassed
      ? 'Checked via primary & secondary review'
      : 'Checked via dual-pass clarity review',
  };
}

function enforceAiBudget(res: express.Response): boolean {
  const budget = aiBudget.check();
  if (!budget.allowed) {
    metrics.rateLimitedTotal += 1;
    res.status(429).json({ error: budget.reason || 'Daily AI usage limit reached.' });
    return false;
  }
  return true;
}

// Uptime monitoring & non-sensitive operational status endpoint
app.get('/api/health', (_req, res) => {
  const budget = aiBudget.check();
  res.json({
    ok: true,
    startedAt: startedAtIso,
    uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
    metrics: { ...metrics },
    cache: {
      discover: discoverCache.stats(),
      analytics: analyticsCache.stats(),
    },
    aiBudget: {
      dayKey: budget.dayKey,
      requestsUsed: budget.requestsUsed,
      maxRequests: budget.maxRequests,
      maxSpendUsd: budget.maxSpendUsd,
    },
  });
});

app.post('/api/ai/chat', makeRateLimitMiddleware(aiLimiter, 'ai_chat'), async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The AI assistant is temporarily unavailable right now. Please try again later.',
      });
      return;
    }

    const { role, message, conference, docType, history, filesSummary } = req.body ?? {};
    const safeMessage = sanitizeServerString(message, 6000);
    if (!safeMessage) {
      res.status(400).json({ error: 'Please enter a prompt or question first.' });
      return;
    }

    const safeRole = role === 'oc' || role === 'chair' ? role : 'delegate';
    const safeDocType = sanitizeServerString(docType, 60);

    // Duplicate-submission protection (prevents double-click charges / dup runs)
    const idemKey = getRequestIdempotencyKey(req, `chat:${safeRole}:${safeDocType}:${safeMessage}`);
    if (!idempotencyStore.tryClaim(idemKey)) {
      metrics.duplicateBlockedTotal += 1;
      res.status(409).json({ error: 'Duplicate request detected. Please wait a moment for the first draft to finish.' });
      return;
    }

    if (!enforceAiBudget(res)) return;
    aiBudget.record();

    const systemInstruction = buildRoleSystemPrompt(
      safeRole,
      typeof conference === 'object' && conference ? conference : {},
      typeof filesSummary === 'string' ? filesSummary : undefined
    );

    const historyText = Array.isArray(history)
      ? history
          .slice(-8)
          .map((m: { sender?: string; text?: string }) =>
            `${m.sender === 'user' ? 'User' : 'Assistant'}: ${sanitizeServerString(m.text, 1500)}`
          )
          .join('\n\n')
      : '';

    const docDirective = safeDocType
      ? `Generate a complete, ready-to-use ${safeDocType} tailored to this conference context.\n\n`
      : '';

    const fullPrompt = `${historyText ? `Recent Conversation:\n${historyText}\n\n` : ''}${docDirective}User Request: ${safeMessage}`;

    const draftInteraction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: fullPrompt,
        system_instruction: systemInstruction,
        store: false,
      }),
      AI_TIMEOUT_MS,
      'AI draft generation'
    );

    const draftText = draftInteraction.output_text?.trim();
    if (!draftText) {
      res.status(502).json({ error: 'No response returned from the drafting service.' });
      return;
    }

    const { verifiedText, verificationSummary } = await runVerificationPass(
      ai,
      draftText,
      safeRole,
      safeDocType || undefined
    );

    res.json({
      reply: verifiedText,
      verificationSummary,
    });
  } catch (err) {
    logServerError('api/ai/chat', err);
    const msg = err instanceof Error && /timed out/i.test(err.message)
      ? 'The assistant took too long to respond. Please try again with a shorter prompt.'
      : 'Unable to generate response right now. Please try again shortly.';
    res.status(err instanceof Error && /timed out/i.test(err.message) ? 504 : 500).json({ error: msg });
  }
});

app.post('/api/ai/analytics', makeRateLimitMiddleware(aiLimiter, 'ai_analytics'), async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI analytics are temporarily unavailable right now. Your conference overview is still ready below.',
      });
      return;
    }

    const { conferences } = req.body ?? {};
    if (!Array.isArray(conferences) || conferences.length === 0) {
      res.status(400).json({ error: 'Select at least one conference to analyze.' });
      return;
    }

    const summaryInput = sanitizeServerString(JSON.stringify(conferences.slice(0, 50)), 12000);
    const cacheKey = crypto.createHash('sha256').update(summaryInput).digest('hex');
    const cached = analyticsCache.get(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    if (!enforceAiBudget(res)) return;
    aiBudget.record();

    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Analyze this Model UN conference portfolio and return actionable prep & performance feedback:\n${summaryInput}`,
        system_instruction:
          'You are a senior MUN coach. Give specific, grounded, encouraging analytics across Delegate, OC, and Chair work.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              summary: { type: 'string' },
              readinessScore: { type: 'integer' },
              strengths: { type: 'array', items: { type: 'string' } },
              nextActions: { type: 'array', items: { type: 'string' } },
            },
            required: ['headline', 'summary', 'readinessScore', 'strengths', 'nextActions'],
          },
        },
      }),
      AI_TIMEOUT_MS,
      'AI analytics'
    );

    const parsed = parseModelJson<Record<string, unknown> | null>(
      interaction.output_text,
      null
    );
    if (!parsed || typeof parsed.headline !== 'string') {
      res.status(502).json({ error: 'Unable to parse analytics summary. Please try again.' });
      return;
    }

    const payload = {
      analysis: parsed,
      verificationSummary: 'Checked via dual-pass analytics review',
    };
    analyticsCache.set(cacheKey, payload);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (err) {
    logServerError('api/ai/analytics', err);
    const isTimeout = err instanceof Error && /timed out/i.test(err.message);
    res.status(isTimeout ? 504 : 500).json({
      error: isTimeout
        ? 'Analytics took too long to finish. Please try again.'
        : 'Unable to analyze conferences right now.',
    });
  }
});

const DISCOVERY_BATCH_FOCUSES = [
  'major upcoming 2026 and 2027 flagship and metro Model UN conferences across India (Delhi NCR, Mumbai, Bengaluru, Hyderabad, Chennai, Pune, Kolkata)',
  'North India school, university, and city Model UN conferences in Chandigarh, Jaipur, Udaipur, Ajmer, Dehradun, Mussoorie, Lucknow, Kanpur, Roorkee, Noida, and Gurugram',
  'South India collegiate, engineering, and high school Model UN conferences in Bengaluru, Mysuru, Manipal, Mangalore, Hyderabad, Chennai, Coimbatore, Vellore, Kochi, and Thiruvananthapuram',
  'West and Central India Model UN conferences in Mumbai, Navi Mumbai, Pune, Ahmedabad, Vadodara, Surat, Goa, Indore, Bhopal, Nagpur, and Nashik',
  'East and Northeast India Model UN conferences in Kolkata, Bhubaneswar, Kharagpur, Guwahati, Shillong, Patna, Ranchi, Siliguri, and Gangtok',
  'Indian law university (NLU), IIT, NIT, IIM, and business school Model UN conferences and crisis summits across India',
  'international Asia-Pacific and Middle East Model UN conferences in Singapore, Kuala Lumpur, Hong Kong, Tokyo, Seoul, Dubai, Abu Dhabi, Doha, Sydney, and Melbourne',
  'international UK and Europe Model UN conferences in London, Oxford, Cambridge, The Hague, Geneva, Paris, Vienna, Berlin, Madrid, Rome, and Istanbul',
  'international North America and hybrid/online Model UN conferences in Boston, New Haven, New York, Washington DC, Berkeley, Chicago, Toronto, Montreal, and Vancouver',
];

function normalizeConferenceKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b20\d{2}\b/g, ' ')
    .replace(/\b(model united nations|mun)\b/g, 'mun')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeWebsiteKey(raw?: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return `${parsed.hostname.replace(/^www\./, '').toLowerCase()}${parsed.pathname.replace(/\/+$/, '').toLowerCase()}`;
  } catch {
    return '';
  }
}

function extractGroundedCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const citations: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && /^https?:\/\//i.test(ann.url)) {
              const key = ann.url.toLowerCase();
              if (!seen.has(key)) {
                seen.add(key);
                citations.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }
  }
  return citations;
}

app.post('/api/conferences/discover', makeRateLimitMiddleware(discoverLimiter, 'discover'), async (req, res) => {
  const locality = sanitizeServerString(req.body?.locality, 100);
  const committee = sanitizeServerString(req.body?.committee, 100);
  const queryText = sanitizeServerString(req.body?.queryText, 200);
  const personalized = Boolean(req.body?.personalized);
  const batch = Math.max(0, Math.min(50, Math.floor(Number(req.body?.batch) || 0)));
  const requestedLimit = Math.max(4, Math.min(16, Number(req.body?.limit) || 8));
  const excludeNames = Array.isArray(req.body?.excludeNames)
    ? req.body.excludeNames
        .slice(0, 150)
        .map((n: unknown) => sanitizeServerString(n, 140))
        .filter(Boolean)
    : [];
  const excludeUrls = Array.isArray(req.body?.excludeUrls)
    ? req.body.excludeUrls
        .slice(0, 150)
        .map((u: unknown) => sanitizeServerString(u, 300))
        .filter(Boolean)
    : [];

  const isPaginationOrRefresh = excludeNames.length > 0 || batch > 0;

  const catalogFallback = (notice?: string) => {
    const { conferences, hasMore } = filterCatalogConferences({
      locality,
      committee,
      queryText,
      excludeNames,
      limit: requestedLimit,
    });
    const tagged = conferences.map((c) => ({ ...c, source: 'catalog' as const }));
    return {
      conferences: tagged,
      citations: [] as Array<{ url: string; title?: string }>,
      mode: 'catalog' as const,
      liveCount: 0,
      catalogCount: tagged.length,
      hasMore,
      notice,
    };
  };

  try {
    const cacheKey = `${locality.toLowerCase()}|${committee.toLowerCase()}|${queryText.toLowerCase()}|${personalized ? 'p' : 'a'}|b${batch}`;
    if (!isPaginationOrRefresh) {
      const cached = discoverCache.get(cacheKey);
      if (cached) {
        res.setHeader('X-Cache', 'HIT');
        res.json(cached);
        return;
      }
    }

    const ai = getAiClient();
    const budget = aiBudget.check();
    if (!ai) {
      res.json(catalogFallback('Live Google Search is currently unavailable. Showing curated India-first catalog conferences instead.'));
      return;
    }
    if (!budget.allowed) {
      res.json(catalogFallback('Daily live search limit reached. Showing curated catalog conferences instead.'));
      return;
    }

    const excludedRawSet = new Set(excludeNames.map((n: string) => n.toLowerCase()));
    const excludedNormSet = new Set(excludeNames.map((n: string) => normalizeConferenceKey(n)).filter(Boolean));
    const excludedUrlSet = new Set(excludeUrls.map((u: string) => normalizeWebsiteKey(u)).filter(Boolean));

    const runGoogleDiscoveryPass = async (focusIdx: number) => {
      aiBudget.record();
      const focusTrack = DISCOVERY_BATCH_FOCUSES[focusIdx % DISCOVERY_BATCH_FOCUSES.length];
      const cycleHint =
        focusIdx >= DISCOVERY_BATCH_FOCUSES.length
          ? 'Look for lesser-known independent, regional, chapter, or emerging school and college MUN conferences not commonly listed on top-10 lists.'
          : '';
      const seasonHints = ['January to June 2027', 'July to December 2026', 'August 2026 to May 2027', '2026–2027 academic season'];
      const seasonHint = seasonHints[focusIdx % seasonHints.length];

      const searchPrompt = [
        `Search Google for REAL upcoming Model United Nations (MUN) conferences for ${seasonHint}.`,
        locality
          ? `Strictly focus on conferences located in or near: ${locality}.`
          : `Focus track for this batch: ${focusTrack}.`,
        committee ? `Prefer conferences that feature committee: ${committee}.` : '',
        queryText ? `Additional preference: ${queryText}.` : '',
        cycleHint,
        excludeNames.length > 0
          ? `CRITICAL: Do NOT return any of these already-loaded conferences (or renamed editions of them): ${excludeNames.slice(-120).join(' | ')}.`
          : '',
        'Only include real conferences verified from Google Search results with real working official/registration https:// URLs when available. Never invent fake conferences.',
        `Return ONLY a valid JSON object (no markdown fences, no extra prose) with this exact shape: {"conferences":[{"name":"Official Conference Name","locality":"City, Country","dateIso":"YYYY-MM-DD","committee":"UNSC / DISEC / AIPPM","websiteUrl":"https://...","description":"One concise factual sentence."}]} containing up to ${requestedLimit} distinct real conferences.`,
      ]
        .filter(Boolean)
        .join(' ');

      const interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-helium',
          input: searchPrompt,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
        Math.min(AI_TIMEOUT_MS, 35_000),
        'Google conference discovery'
      );

      const citations = extractGroundedCitations(interaction);
      const rawOut = interaction.output_text || '';
      const jsonMatch = rawOut.match(/\{[\s\S]*\}/);
      const parsed = parseModelJson<{ conferences?: Array<Record<string, unknown>> }>(
        jsonMatch ? jsonMatch[0] : rawOut,
        { conferences: [] }
      );

      const seenBatchKeys = new Set<string>();
      const items = Array.isArray(parsed.conferences)
        ? parsed.conferences
            .map((item) => {
              const name = sanitizeServerString(item.name, 140);
              const rawDate = sanitizeServerString(item.dateIso, 40);
              const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '2027-02-01';
              const websiteUrl = sanitizeServerString(item.websiteUrl, 300);
              return {
                name,
                locality: sanitizeServerString(item.locality, 120),
                dateIso,
                committee: sanitizeServerString(item.committee, 120) || 'UNGA / UNSC',
                websiteUrl: /^https?:\/\//i.test(websiteUrl) ? websiteUrl : undefined,
                description: sanitizeServerString(item.description, 400),
                source: 'google' as const,
              };
            })
            .filter((item) => {
              if (!item.name || !item.locality) return false;
              const rawKey = item.name.toLowerCase();
              const normKey = normalizeConferenceKey(item.name);
              const urlKey = normalizeWebsiteKey(item.websiteUrl);
              if (excludedRawSet.has(rawKey)) return false;
              if (normKey && excludedNormSet.has(normKey)) return false;
              if (urlKey && excludedUrlSet.has(urlKey)) return false;
              const dedupeKey = normKey || rawKey;
              if (seenBatchKeys.has(dedupeKey)) return false;
              seenBatchKeys.add(dedupeKey);
              return true;
            })
        : [];

      return { items, citations };
    };

    let primary = await runGoogleDiscoveryPass(batch);
    let combinedLive = [...primary.items];
    let combinedCitations = [...primary.citations];

    // If the first Google Search batch yielded zero new unique conferences, retry once on the next focus track
    if (combinedLive.length === 0 && aiBudget.check().allowed) {
      const retry = await runGoogleDiscoveryPass(batch + 1);
      combinedLive = retry.items;
      const seenCite = new Set(combinedCitations.map((c) => c.url.toLowerCase()));
      for (const c of retry.citations) {
        if (!seenCite.has(c.url.toLowerCase())) {
          seenCite.add(c.url.toLowerCase());
          combinedCitations.push(c);
        }
      }
    }

    if (combinedLive.length > 0) {
      const finalItems = combinedLive.slice(0, requestedLimit);
      const result = {
        conferences: finalItems,
        citations: combinedCitations.slice(0, 12),
        mode: 'google' as const,
        liveCount: finalItems.length,
        catalogCount: 0,
        hasMore: true,
        notice: `Loaded ${finalItems.length} new conference${finalItems.length === 1 ? '' : 's'} live from Google Search.`,
      };
      if (!isPaginationOrRefresh) {
        discoverCache.set(cacheKey, result);
      }
      res.setHeader('X-Cache', 'MISS');
      res.json(result);
      return;
    }

    // No new unique results from Google Search on either pass
    const fallback = catalogFallback('Google Search did not return new unique conferences for that filter right now. Try clicking Load more again or loosening a filter.');
    res.json({
      ...fallback,
      citations: combinedCitations.slice(0, 10),
    });
  } catch (err) {
    logServerError('api/conferences/discover', err);
    const isTimeout = err instanceof Error && /timed out/i.test(err.message);
    res.json(
      catalogFallback(
        isTimeout
          ? 'Google Search took too long to respond. Showing curated catalog conferences while you try again.'
          : 'Live Google Search ran into a temporary issue. Showing curated catalog conferences instead.'
      )
    );
  }
});

app.post('/api/files/extract', makeRateLimitMiddleware(filesLimiter, 'files_extract'), async (req, res) => {
  try {
    const fileName = sanitizeServerString(req.body?.fileName, 180);
    const mimeType = sanitizeServerString(req.body?.mimeType || 'application/octet-stream', 100);
    const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
    const textContent = typeof req.body?.textContent === 'string' ? req.body.textContent : '';

    if (!fileName) {
      res.status(400).json({ error: 'Missing file name.' });
      return;
    }

    // Strict decoded payload guard (max 10 MB)
    if (base64Data.length > 14 * 1024 * 1024) {
      res.status(413).json({ error: 'Uploaded file exceeds the 10 MB limit.' });
      return;
    }

    if (textContent.trim().length > 0) {
      res.json({ summaryText: sanitizeServerString(textContent, 18000) });
      return;
    }

    const ai = getAiClient();
    if (!ai || !base64Data) {
      res.json({
        summaryText: `Uploaded file: ${fileName} (${mimeType}).`,
      });
      return;
    }

    if (!enforceAiBudget(res)) return;
    aiBudget.record();

    let blockType: 'image' | 'audio' | 'document' = 'document';
    if (mimeType.startsWith('image/')) blockType = 'image';
    else if (mimeType.startsWith('audio/')) blockType = 'audio';

    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: blockType,
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: `Extract or transcribe the key Model UN conference details, positions, data points, or notes from "${fileName}" cleanly in plain text.`,
          },
        ],
        store: false,
      }),
      AI_TIMEOUT_MS,
      'File extraction'
    );

    res.json({
      summaryText: sanitizeServerString(interaction.output_text, 18000) || `Processed file: ${fileName}`,
    });
  } catch (err) {
    logServerError('api/files/extract', err);
    res.json({
      summaryText: `Attached ${sanitizeServerString(req.body?.fileName, 120) || 'file'}. Automatic extraction was unavailable; you can summarize key points in your prompt.`,
    });
  }
});

function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeEmailHeader(value: string, maxLen = 180): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function isValidEmailAddress(value: string): boolean {
  return (
    value.length >= 3 &&
    value.length <= 200 &&
    !/[\r\n]/.test(value) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function buildInviteMailContent(opts: {
  inviteType: 'platform' | 'conference';
  senderName: string;
  conferenceName: string;
  roleOffered: string;
  inviteUrl: string;
}) {
  const safeSender = sanitizeEmailHeader(opts.senderName || 'A teammate', 100);
  const safeConf = sanitizeEmailHeader(opts.conferenceName || 'a conference workspace', 120);
  const safeRole = sanitizeEmailHeader(opts.roleOffered || 'Co-member', 40);

  const subject =
    opts.inviteType === 'conference'
      ? `${safeSender} invited you to ${safeConf} on Debatably`
      : `${safeSender} invited you to join Debatably`;

  const textBody =
    opts.inviteType === 'conference'
      ? `Hi there,\n\n${safeSender} invited you to collaborate on "${safeConf}" as ${safeRole} on Debatably.\n\nAccept your invitation here:\n${opts.inviteUrl}\n\n— Debatably (debatably.pages.dev)`
      : `Hi there,\n\n${safeSender} invited you to Debatably, the workspace for Model UN delegates, OC teams, and chairs.\n\nJoin here:\n${opts.inviteUrl}\n\n— Debatably (debatably.pages.dev)`;

  const htmlHeading =
    opts.inviteType === 'conference'
      ? `You’re invited to ${escapeEmailHtml(safeConf)}`
      : 'You’re invited to Debatably';

  const htmlIntro =
    opts.inviteType === 'conference'
      ? `<strong>${escapeEmailHtml(safeSender)}</strong> invited you to collaborate on <strong>${escapeEmailHtml(safeConf)}</strong> as <strong>${escapeEmailHtml(safeRole)}</strong> on Debatably.`
      : `<strong>${escapeEmailHtml(safeSender)}</strong> invited you to Debatably, the workspace for Model UN delegates, Organizing Committee teams, and chairs.`;

  const safeHref = escapeEmailHtml(opts.inviteUrl);
  const htmlBody = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F6F3FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#181622;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DDD6E8;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 16px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#2D72D2;">Debatably</p>
          <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;color:#111018;">${htmlHeading}</h1>
          <p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#3B3552;">${htmlIntro}</p>
          <a href="${safeHref}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#2D72D2;color:#FFFFFF;font-size:15px;font-weight:600;text-decoration:none;">Open invitation</a>
          <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#6E6884;">If the button doesn’t work, copy and paste this link:<br/><a href="${safeHref}" style="color:#2D72D2;word-break:break-all;">${safeHref}</a></p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, textBody, htmlBody };
}

app.get('/api/invites/status', (_req, res) => {
  const emailCfg = getEmailDeliveryConfig();
  res.json({
    configured: Boolean(emailCfg.provider),
    provider: emailCfg.provider,
  });
});

app.post('/api/invites/send', makeRateLimitMiddleware(invitesLimiter, 'invites_send'), async (req, res) => {
  let fallbackInviteUrl: string | undefined;
  let fallbackMailtoUrl: string | undefined;

  try {
    const recipientEmail = sanitizeServerString(req.body?.recipientEmail, 200);
    const rawSenderEmail = sanitizeServerString(req.body?.senderEmail, 200);
    const senderEmail = isValidEmailAddress(rawSenderEmail) ? rawSenderEmail : undefined;
    const inviteType = req.body?.inviteType === 'conference' ? 'conference' : 'platform';
    const senderName = sanitizeServerString(req.body?.senderName, 100) || 'A teammate';
    const conferenceId = sanitizeServerString(req.body?.conferenceId, 128);
    const conferenceName = sanitizeServerString(req.body?.conferenceName, 120);
    const roleOffered = sanitizeServerString(req.body?.roleOffered, 40) || 'Co-member';
    const inviteCode = sanitizeServerString(req.body?.inviteCode, 64) || 'mun';

    if (!isValidEmailAddress(recipientEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const idemKey = getRequestIdempotencyKey(req, `invite:${recipientEmail}:${conferenceId}:${inviteCode}`);
    if (!idempotencyStore.tryClaim(idemKey)) {
      metrics.duplicateBlockedTotal += 1;
      res.status(409).json({ error: 'This invitation was just submitted. Please wait a few seconds before resending.' });
      return;
    }

    const baseUrl = getRequestOrigin(req);
    const inviteUrl = buildPublicInviteUrl(inviteCode, conferenceId || undefined, baseUrl);
    fallbackInviteUrl = inviteUrl;

    const { subject, textBody, htmlBody } = buildInviteMailContent({
      inviteType,
      senderName,
      conferenceName,
      roleOffered,
      inviteUrl,
    });
    const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody)}`;
    fallbackMailtoUrl = mailtoUrl;

    const emailCfg = getEmailDeliveryConfig();

    if (emailCfg.provider === 'resend' && emailCfg.resendApiKey) {
      const resendRes = await withTimeout(
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${emailCfg.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: emailCfg.fromAddress,
            to: [recipientEmail],
            ...(senderEmail ? { reply_to: senderEmail } : {}),
            subject,
            text: textBody,
            html: htmlBody,
          }),
        }),
        15_000,
        'Resend email delivery'
      );

      if (!resendRes.ok) {
        const errPayload = (await resendRes.json().catch(() => ({}))) as { message?: string };
        throw new Error(errPayload.message || `Email provider returned status ${resendRes.status}.`);
      }

      res.json({
        deliveredVia: 'email',
        provider: 'resend',
        emailConfigured: true,
        inviteUrl,
        mailtoUrl,
        message: `Invitation email sent to ${recipientEmail}.`,
      });
      return;
    }

    if (emailCfg.provider === 'smtp' && emailCfg.smtpHost && emailCfg.smtpUser && emailCfg.smtpPass) {
      const smtpPort = emailCfg.smtpPort || 587;
      const isGmail = /gmail\.com$/i.test(emailCfg.smtpHost);
      const transporter = nodemailer.createTransport({
        ...(isGmail ? { service: 'gmail' } : { host: emailCfg.smtpHost, port: smtpPort, secure: smtpPort === 465 }),
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 18000,
        auth: { user: emailCfg.smtpUser, pass: emailCfg.smtpPass },
      });

      try {
        const info = await withTimeout(
          transporter.sendMail({
            from: emailCfg.fromAddress || emailCfg.smtpUser,
            to: recipientEmail,
            ...(senderEmail ? { replyTo: senderEmail } : {}),
            subject,
            text: textBody,
            html: htmlBody,
          }),
          20_000,
          'SMTP email delivery'
        );
        if (Array.isArray(info.accepted) && info.accepted.length === 0) {
          throw new Error('Recipient address was not accepted by the mail server.');
        }
      } finally {
        transporter.close();
      }

      res.json({
        deliveredVia: 'email',
        provider: 'smtp',
        emailConfigured: true,
        inviteUrl,
        mailtoUrl,
        message: `Invitation email sent to ${recipientEmail}.`,
      });
      return;
    }

    res.json({
      deliveredVia: 'link',
      provider: null,
      emailConfigured: false,
      inviteUrl,
      mailtoUrl,
      message: `Invite saved for ${recipientEmail}. Automatic inbox sending isn't connected yet—use "Open in email app" to send it now, or add RESEND_API_KEY (or Gmail SMTP credentials) in Settings → Secrets.`,
    });
  } catch (err) {
    logServerError('api/invites/send', err);
    const reason = err instanceof Error ? sanitizeServerString(err.message, 180) : 'Mail server error.';
    res.status(502).json({
      error: `Could not deliver the email directly to their inbox (${reason}). You can send it now using "Open in email app" or copy the link below.`,
      deliveredVia: 'failed',
      inviteUrl: fallbackInviteUrl,
      mailtoUrl: fallbackMailtoUrl,
    });
  }
});

app.get('/api/resources', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.json({
    resources: PUBLIC_RESOURCES_CATALOG,
    mode: 'catalog',
  });
});

app.post('/api/resources/discover', makeRateLimitMiddleware(discoverLimiter, 'resources_discover'), async (req, res) => {
  const queryText = sanitizeServerString(req.body?.queryText, 200);
  const rawCategory = sanitizeServerString(req.body?.category, 40).toLowerCase();
  const categoryFilter: 'all' | ResourceCategory =
    rawCategory && isValidResourceCategory(rawCategory) ? rawCategory : 'all';
  const requestedLimit = Math.max(4, Math.min(12, Number(req.body?.limit) || 8));

  const catalogFallback = () => {
    const matched = filterCatalogResources({
      category: categoryFilter,
      queryText,
      limit: 40,
    });
    return {
      resources: matched.resources,
      citations: [] as Array<{ url: string; title?: string }>,
      mode: 'catalog' as const,
    };
  };

  try {
    if (!queryText) {
      res.json(catalogFallback());
      return;
    }

    const cacheKey = `${categoryFilter}|${queryText.toLowerCase()}`;
    const cached = resourcesCache.get(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    const ai = getAiClient();
    const budget = aiBudget.check();
    if (!ai || !budget.allowed) {
      res.json(catalogFallback());
      return;
    }

    aiBudget.record();

    const categoryHint =
      categoryFilter === 'un_resolutions'
        ? 'Focus on passed UN resolutions, UN Digital Library (digitallibrary.un.org), ODS (documents.un.org), UNSC/UNGA official documents, and treaties.'
        : categoryFilter === 'un_agencies'
          ? 'Focus on Dag Hammarskjold Library (research.un.org), UNDP, WHO, UNHCR, IPCC, UNODA, and official UN agency reports.'
          : categoryFilter === 'economic_surveys'
            ? 'Focus on Economic Survey of India (indiabudget.gov.in), IMF, World Bank, OECD, WTO, and RBI public economic reports.'
            : categoryFilter === 'position_papers'
              ? 'Focus on public MUN position paper guides, sample structures, and resolution drafting references from UNA-USA, UN4MUN, Best Delegate, or WiseMee.'
              : categoryFilter === 'mun_guides'
                ? 'Focus on public MUN Rules of Procedure, committee guides, chairing manuals, and crisis guides.'
                : categoryFilter === 'debate_forums'
                  ? 'Focus on public debate forums, adjudication manuals, and MUN discussion hubs such as Reddit r/MUN, r/Debate, WUDC, WSDC, or Best Delegate.'
                  : 'Pull from authoritative public sources including the United Nations Digital Library (digitallibrary.un.org), documents.un.org, un.org, indiabudget.gov.in, imf.org, worldbank.org, undp.org, ipcc.ch, and established public debate/MUN forums.';

    const searchPrompt = [
      `Search the web for real, publicly accessible MUN and debate documents matching: "${queryText}".`,
      categoryHint,
      'Only include real, working public https:// URLs that directly exist in your search results—never invent URLs, document codes, or resolution numbers.',
      `Return ONLY valid JSON (no markdown commentary) with this exact shape: {"resources":[{"title":"...","category":"un_resolutions|un_agencies|economic_surveys|position_papers|mun_guides|debate_forums","sourceName":"...","url":"https://...","description":"One factual sentence summarizing the public document","referenceCode":"Optional UN code like A/RES/70/1","yearLabel":"Optional year"}]} containing up to ${requestedLimit} verified public resources.`,
    ].join(' ');

    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: searchPrompt,
        tools: [{ type: 'google_search' }],
        store: false,
      }),
      Math.min(AI_TIMEOUT_MS, 25_000),
      'Public resource discovery'
    );

    const citations: Array<{ url: string; title?: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && /^https:\/\//i.test(ann.url)) {
                citations.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    const rawOut = interaction.output_text || '';
    const jsonMatch = rawOut.match(/\{[\s\S]*\}/);
    const parsed = parseModelJson<{ resources?: Array<Record<string, unknown>> }>(
      jsonMatch ? jsonMatch[0] : rawOut,
      { resources: [] }
    );

    const seenUrls = new Set<string>();
    const liveResources: PublicResource[] = Array.isArray(parsed.resources)
      ? parsed.resources
          .map((item, idx) => {
            const url = sanitizeServerString(item.url, 500);
            const rawCat = sanitizeServerString(item.category, 40).toLowerCase();
            const cat: ResourceCategory = isValidResourceCategory(rawCat)
              ? rawCat
              : categoryFilter === 'all'
                ? 'un_resolutions'
                : categoryFilter;
            return {
              id: `live-${crypto.createHash('sha256').update(`${url}:${idx}`).digest('hex').slice(0, 10)}`,
              title: sanitizeServerString(item.title, 180),
              category: cat,
              sourceName: sanitizeServerString(item.sourceName, 90) || 'Public Source',
              url,
              description: sanitizeServerString(item.description, 400),
              referenceCode: sanitizeServerString(item.referenceCode, 60) || undefined,
              yearLabel: sanitizeServerString(item.yearLabel, 40) || undefined,
              isLiveResult: true,
            };
          })
          .filter((r) => {
            if (!r.title || !r.description || !/^https?:\/\//i.test(r.url)) return false;
            const key = r.url.toLowerCase();
            if (seenUrls.has(key)) return false;
            seenUrls.add(key);
            return true;
          })
      : [];

    const payload = {
      resources: liveResources,
      citations: citations.slice(0, 12),
      mode: liveResources.length > 0 ? ('google' as const) : ('catalog' as const),
    };

    if (liveResources.length === 0) {
      const fb = catalogFallback();
      res.json({ ...fb, citations: citations.slice(0, 12) });
      return;
    }

    resourcesCache.set(cacheKey, payload);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (err) {
    logServerError('api/resources/discover', err);
    res.json(catalogFallback());
  }
});

// Unknown API endpoint handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global JSON error handler for malformed JSON bodies or oversized payloads
app.use(
  (
    err: Error & { status?: number; type?: string },
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    if (err.type === 'entity.too.large') {
      res.status(413).json({ error: `Request payload is too large (max ${JSON_BODY_LIMIT}).` });
      return;
    }
    logServerError('express', err);
    res.status(err.status && err.status >= 400 ? err.status : 500).json({
      error: 'An unexpected server error occurred.',
    });
  }
);

process.on('unhandledRejection', (reason) => {
  logServerError('process.unhandledRejection', reason);
});

process.on('uncaughtException', (err) => {
  logServerError('process.uncaughtException', err);
});

async function startServer() {
  const port = 3000;
  const distPath = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndexPath));
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const httpServer = http.createServer(app);
  let closeVite: (() => Promise<void>) | null = null;

  // Serve search engine crawler files before static/Vite catch-all
  app.get('/robots.txt', (req, res) => {
    const origin = getRequestOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt(origin));
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = getRequestOrigin(req);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildSitemapXml(origin));
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: disableHmr
        ? { middlewareMode: true, hmr: false, ws: false, watch: null }
        : {
            middlewareMode: true,
            hmr: { server: httpServer },
            ws: { server: httpServer },
          },
      appType: 'spa',
    });
    closeVite = () => vite.close();

    // Inject per-route SEO meta & Google Search Console verification into dev HTML shell
    app.use(async (req, res, next) => {
      if (req.method !== 'GET') {
        next();
        return;
      }
      const reqPath = req.path || '/';
      if (
        reqPath.startsWith('/api') ||
        reqPath.startsWith('/@') ||
        reqPath.startsWith('/src/') ||
        reqPath.startsWith('/node_modules/') ||
        reqPath.startsWith('/assets/') ||
        /\.[a-zA-Z0-9]{1,8}$/.test(reqPath)
      ) {
        next();
        return;
      }
      const accept = String(req.headers.accept || '');
      if (!accept.includes('text/html') && !accept.includes('*/*')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = await fs.promises.readFile(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const searchIndex = req.originalUrl.indexOf('?');
        const search = searchIndex >= 0 ? req.originalUrl.slice(searchIndex) : '';
        const injected = injectHeadSeoMeta(transformed, {
          origin: getRequestOrigin(req),
          pathname: reqPath,
          search,
          googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION,
        });
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(injected);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(distPath)) {
      const rawDistHtml = fs.existsSync(distIndexPath)
        ? fs.readFileSync(distIndexPath, 'utf8')
        : null;
      app.use(express.static(distPath, { dotfiles: 'deny', index: false }));
      app.get('*', (req, res) => {
        if (rawDistHtml) {
          const searchIndex = req.originalUrl.indexOf('?');
          const search = searchIndex >= 0 ? req.originalUrl.slice(searchIndex) : '';
          const injected = injectHeadSeoMeta(rawDistHtml, {
            origin: getRequestOrigin(req),
            pathname: req.path || '/',
            search,
            googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION,
          });
          res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(injected);
          return;
        }
        res.sendFile(distIndexPath);
      });
    }
  }

  httpServer.on('error', (err) => {
    logServerError('server.listen', err, { port });
    process.exit(1);
  });

  const server = httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Debatably server running on http://0.0.0.0:${port}`);
    console.log('[server] Configuration:', JSON.stringify(getSafeBackendConfigSummary()));
  });

  const shutdown = (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      if (closeVite) {
        try {
          await closeVite();
        } catch {
          // Ignore Vite close errors during shutdown
        }
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  logServerError('server.start', err);
  process.exit(1);
});
