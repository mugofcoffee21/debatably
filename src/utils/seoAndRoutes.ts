export type SeoRouteKey =
  | 'home'
  | 'about'
  | 'resources'
  | 'directory'
  | 'floor'
  | 'community'
  | 'feedback'
  | 'legal'
  | 'portfolio'
  | 'workspace'
  | 'analytics'
  | 'invite'
  | 'admin';

export interface RouteSeoMeta {
  key: SeoRouteKey;
  path: string;
  title: string;
  description: string;
  indexable: boolean;
  priority: number;
  changefreq: 'daily' | 'weekly' | 'monthly';
}

export const DEFAULT_SITE_ORIGIN = 'https://debatably.pages.dev';

export const ROUTE_SEO_LIST: RouteSeoMeta[] = [
  {
    key: 'home',
    path: '/',
    title: 'Debatably — Your conference—three ways.',
    description:
      'Your conference—three ways. A calm three-way debate and MUN-focused workspace connecting delegates, Organizing Committee members, and chairs.',
    indexable: true,
    priority: 1.0,
    changefreq: 'weekly',
  },
  {
    key: 'about',
    path: '/about',
    title: 'About Us — Debatably',
    description:
      'Learn why Debatably built a calmer three-way debate and MUN-focused workspace for delegates, Organizing Committee teams, and chairs.',
    indexable: true,
    priority: 0.8,
    changefreq: 'monthly',
  },
  {
    key: 'resources',
    path: '/resources',
    title: 'MUN & Debate Resources Library — Debatably',
    description:
      'Public library of United Nations Digital Library links, passed UN resolutions, economic surveys, reports, position paper guides, and debate forums.',
    indexable: true,
    priority: 0.9,
    changefreq: 'daily',
  },
  {
    key: 'directory',
    path: '/directory',
    title: 'Conferences Directory — Debatably',
    description:
      'Discover upcoming India-first and international Model UN conferences with DD-MM-YYYY dates, committee filters, and community listings.',
    indexable: true,
    priority: 0.9,
    changefreq: 'daily',
  },
  {
    key: 'floor',
    path: '/floor',
    title: 'The Floor — Debatably',
    description:
      'Guides, committee recaps, procedure tips, and real discussions written by delegates, Organizing Committee members, and chairs.',
    indexable: true,
    priority: 0.8,
    changefreq: 'daily',
  },
  {
    key: 'community',
    path: '/community',
    title: 'MUN Community — Debatably',
    description:
      'Connect with real delegates, Secretariat organizers, chairs, and faculty advisors sharing portfolios and debate notes.',
    indexable: true,
    priority: 0.7,
    changefreq: 'weekly',
  },
  {
    key: 'feedback',
    path: '/feedback',
    title: 'Feedback — Debatably',
    description:
      'Share ideas, bug reports, design notes, or suggestions to help shape the Debatably debate and MUN workspace.',
    indexable: true,
    priority: 0.6,
    changefreq: 'monthly',
  },
  {
    key: 'legal',
    path: '/legal',
    title: 'Terms, Privacy & Compliance — Debatably',
    description:
      'Plain-language Terms & Conditions, Privacy Policy, Refund Policy, Cookie Policy, AI data practices, and security details for Debatably.',
    indexable: true,
    priority: 0.5,
    changefreq: 'monthly',
  },
  {
    key: 'portfolio',
    path: '/portfolio',
    title: 'Portfolio & Resume Tracker — Debatably',
    description:
      'Private dashboard tracking your debate awards, verbal mentions, best position papers, appreciations, links, leads, and growth trajectory.',
    indexable: false,
    priority: 0,
    changefreq: 'weekly',
  },
  {
    key: 'workspace',
    path: '/workspace',
    title: 'Workspace — Debatably',
    description: 'Private conference workspace for delegates, Organizing Committee members, and chairs.',
    indexable: false,
    priority: 0,
    changefreq: 'weekly',
  },
  {
    key: 'analytics',
    path: '/analytics',
    title: 'Analytics — Debatably',
    description: 'Private preparation analytics and conference trends for your Debatably workspace.',
    indexable: false,
    priority: 0,
    changefreq: 'weekly',
  },
  {
    key: 'invite',
    path: '/invite',
    title: 'Invite — Debatably',
    description: 'Invite co-chairs, Organizing Committee members, or fellow delegates to your Debatably workspace.',
    indexable: false,
    priority: 0,
    changefreq: 'monthly',
  },
  {
    key: 'admin',
    path: '/admin',
    title: 'Admin Console — Debatably',
    description: 'Restricted admin management console for Debatably.',
    indexable: false,
    priority: 0,
    changefreq: 'weekly',
  },
];

export const ROUTE_SEO_MAP: Record<SeoRouteKey, RouteSeoMeta> = ROUTE_SEO_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<SeoRouteKey, RouteSeoMeta>
);

const PATH_TO_ROUTE: Record<string, SeoRouteKey> = ROUTE_SEO_LIST.reduce(
  (acc, item) => {
    acc[item.path] = item.key;
    return acc;
  },
  {} as Record<string, SeoRouteKey>
);

export function normalizePathname(pathname: string): string {
  const cleaned = (pathname || '/').split('?')[0].split('#')[0].trim().toLowerCase();
  if (!cleaned || cleaned === '/') return '/';
  return cleaned.endsWith('/') ? cleaned.slice(0, -1) : cleaned;
}

export function getRoutePath(route: SeoRouteKey): string {
  return ROUTE_SEO_MAP[route]?.path || '/';
}

export function parseRouteFromLocation(pathname: string, search = ''): SeoRouteKey {
  const normPath = normalizePathname(pathname);
  if (normPath !== '/' && PATH_TO_ROUTE[normPath]) {
    return PATH_TO_ROUTE[normPath];
  }

  const params = new URLSearchParams(search);
  const page = params.get('page')?.trim().toLowerCase();
  if (page && page in ROUTE_SEO_MAP) {
    return page as SeoRouteKey;
  }

  if (params.get('autostart') === '1') {
    return 'workspace';
  }

  return 'home';
}

export function sanitizeSiteOrigin(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveSiteOrigin(options: {
  publicSiteUrl?: string | null;
  appUrl?: string | null;
  requestProtocol?: string | null;
  requestHost?: string | null;
}): string {
  const fromPublic = sanitizeSiteOrigin(options.publicSiteUrl);
  if (fromPublic) return fromPublic;

  return DEFAULT_SITE_ORIGIN;
}

export function buildPublicInviteUrl(
  inviteCode: string,
  conferenceId?: string | null,
  origin?: string | null
): string {
  const base = sanitizeSiteOrigin(origin) || DEFAULT_SITE_ORIGIN;
  const code = encodeURIComponent(inviteCode || 'mun');
  if (conferenceId && conferenceId.trim()) {
    return `${base}/?invite=${code}&conf=${encodeURIComponent(conferenceId.trim())}`;
  }
  return `${base}/?invite=${code}`;
}

export interface PendingInviteParams {
  code: string;
  conferenceId?: string;
}

const INVITE_ID_REGEX = /^[a-zA-Z0-9_-]{6,64}$/;
const CONF_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function parseInviteParamsFromSearch(search: string): PendingInviteParams | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawCode = (params.get('invite') || '').trim();
  if (!rawCode || !INVITE_ID_REGEX.test(rawCode)) return null;
  const rawConf = (params.get('conf') || '').trim();
  const conferenceId = rawConf && CONF_ID_REGEX.test(rawConf) ? rawConf : undefined;
  return { code: rawCode, conferenceId };
}

export function rewriteUrlToPublicOrigin(rawUrl: string, origin?: string | null): string {
  const base = sanitizeSiteOrigin(origin) || DEFAULT_SITE_ORIGIN;
  try {
    const parsed = new URL(rawUrl);
    return `${base}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return rawUrl.startsWith('/') ? `${base}${rawUrl}` : rawUrl;
  }
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildSitemapXml(origin: string, lastmodIso = new Date().toISOString().slice(0, 10)): string {
  const base = sanitizeSiteOrigin(origin) || DEFAULT_SITE_ORIGIN;
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(lastmodIso) ? lastmodIso : new Date().toISOString().slice(0, 10);

  const urlNodes = ROUTE_SEO_LIST.filter((r) => r.indexable)
    .map((r) => {
      const loc = r.path === '/' ? `${base}/` : `${base}${r.path}`;
      return [
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${safeDate}</lastmod>`,
        `    <changefreq>${r.changefreq}</changefreq>`,
        `    <priority>${r.priority.toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urlNodes,
    '</urlset>',
    '',
  ].join('\n');
}

export function buildRobotsTxt(origin: string): string {
  const base = sanitizeSiteOrigin(origin) || DEFAULT_SITE_ORIGIN;
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /workspace',
    'Disallow: /analytics',
    'Disallow: /invite',
    'Disallow: /portfolio',
    'Disallow: /admin',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

export function injectHeadSeoMeta(
  html: string,
  options: {
    origin: string;
    pathname: string;
    search?: string;
    googleSiteVerification?: string | null;
  }
): string {
  const route = parseRouteFromLocation(options.pathname, options.search || '');
  const meta = ROUTE_SEO_MAP[route];
  const base = sanitizeSiteOrigin(options.origin) || DEFAULT_SITE_ORIGIN;
  const canonicalUrl = meta.path === '/' ? `${base}/` : `${base}${meta.path}`;
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeCanonical = escapeHtmlAttr(canonicalUrl);

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeCanonical}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    );

  const extraTags: string[] = [];
  if (!meta.indexable) {
    extraTags.push('    <meta name="robots" content="noindex, nofollow" />');
  }

  const verificationToken = (options.googleSiteVerification || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 128);
  if (verificationToken) {
    extraTags.push(`    <meta name="google-site-verification" content="${escapeHtmlAttr(verificationToken)}" />`);
  }

  if (extraTags.length > 0) {
    out = out.replace('</head>', `${extraTags.join('\n')}\n  </head>`);
  }

  return out;
}
