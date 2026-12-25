import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicInviteUrl,
  buildRobotsTxt,
  buildSitemapXml,
  getRoutePath,
  injectHeadSeoMeta,
  parseInviteParamsFromSearch,
  parseRouteFromLocation,
  resolveSiteOrigin,
  rewriteUrlToPublicOrigin,
  ROUTE_SEO_LIST,
} from './seoAndRoutes';

test('parseRouteFromLocation handles clean paths, trailing slashes, legacy ?page=, and autostart', () => {
  assert.equal(parseRouteFromLocation('/'), 'home');
  assert.equal(parseRouteFromLocation('/about'), 'about');
  assert.equal(parseRouteFromLocation('/directory/'), 'directory');
  assert.equal(parseRouteFromLocation('/resources'), 'resources');
  assert.equal(parseRouteFromLocation('/portfolio'), 'portfolio');
  assert.equal(parseRouteFromLocation('/legal'), 'legal');
  assert.equal(parseRouteFromLocation('/', '?page=floor'), 'floor');
  assert.equal(parseRouteFromLocation('/', '?autostart=1'), 'workspace');
  assert.equal(parseRouteFromLocation('/unknown-path'), 'home');
  assert.equal(getRoutePath('portfolio'), '/portfolio');
  assert.equal(getRoutePath('resources'), '/resources');
});

test('buildSitemapXml includes only the 8 indexable public URLs and excludes private routes', () => {
  const xml = buildSitemapXml('https://debatably.pages.dev', '2026-12-24');
  assert.ok(xml.includes('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/about</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/resources</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/directory</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/floor</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/community</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/feedback</loc>'));
  assert.ok(xml.includes('<loc>https://debatably.pages.dev/legal</loc>'));
  assert.equal(xml.includes('/workspace'), false);
  assert.equal(xml.includes('/analytics'), false);
  assert.equal(xml.includes('/invite'), false);
  assert.equal(xml.includes('/portfolio'), false);
  assert.equal(ROUTE_SEO_LIST.filter((r) => r.indexable).length, 8);
});

test('buildRobotsTxt blocks private app paths and /api/ and links to sitemap.xml', () => {
  const txt = buildRobotsTxt('https://live.example.com');
  assert.ok(txt.includes('Allow: /'));
  assert.ok(txt.includes('Disallow: /api/'));
  assert.ok(txt.includes('Disallow: /portfolio'));
  assert.ok(txt.includes('Disallow: /workspace'));
  assert.ok(txt.includes('Sitemap: https://live.example.com/sitemap.xml'));
});

test('resolveSiteOrigin prefers PUBLIC_SITE_URL and otherwise defaults to debatably.pages.dev', () => {
  assert.equal(
    resolveSiteOrigin({
      publicSiteUrl: 'https://debatably.org/',
      appUrl: 'https://ais.run.app',
      requestHost: 'localhost:3000',
    }),
    'https://debatably.org'
  );
  assert.equal(
    resolveSiteOrigin({
      publicSiteUrl: '',
      appUrl: 'https://ais-dev-example.run.app',
      requestHost: 'localhost:3000',
    }),
    'https://debatably.pages.dev'
  );
  assert.equal(
    resolveSiteOrigin({
      publicSiteUrl: '',
      appUrl: 'MY_APP_URL',
      requestProtocol: 'http',
      requestHost: 'localhost:3000',
    }),
    'https://debatably.pages.dev'
  );
  assert.equal(
    buildPublicInviteUrl('db_abc123', 'conf-1'),
    'https://debatably.pages.dev/?invite=db_abc123&conf=conf-1'
  );
  assert.equal(
    rewriteUrlToPublicOrigin('https://ais-dev-xyz.run.app/?invite=db_abc123&conf=conf-1'),
    'https://debatably.pages.dev/?invite=db_abc123&conf=conf-1'
  );
});

test('injectHeadSeoMeta sets route title, canonical, noindex on private pages, and optional verification token', () => {
  const baseHtml = `<!doctype html><html><head>
    <title>Old</title>
    <meta name="description" content="old" />
    <meta property="og:title" content="old" />
    <meta property="og:description" content="old" />
    <meta property="og:url" content="https://old/" />
    <link rel="canonical" href="https://old/" />
    <meta name="twitter:title" content="old" />
    <meta name="twitter:description" content="old" />
  </head><body></body></html>`;

  const pub = injectHeadSeoMeta(baseHtml, {
    origin: 'https://debatably.pages.dev',
    pathname: '/directory',
    googleSiteVerification: 'abc_123-XYZ',
  });
  assert.ok(pub.includes('<title>Conferences Directory — Debatably</title>'));
  assert.ok(pub.includes('<link rel="canonical" href="https://debatably.pages.dev/directory" />'));
  assert.ok(pub.includes('<meta name="google-site-verification" content="abc_123-XYZ" />'));
  assert.equal(pub.includes('noindex'), false);

  const priv = injectHeadSeoMeta(baseHtml, {
    origin: 'https://debatably.pages.dev',
    pathname: '/portfolio',
  });
  assert.ok(priv.includes('<meta name="robots" content="noindex, nofollow" />'));
});

test('parseInviteParamsFromSearch extracts valid invite codes and rejects malformed values', () => {
  assert.deepEqual(
    parseInviteParamsFromSearch('?invite=db_a1b2c3d4e5f6&conf=conf-123'),
    { code: 'db_a1b2c3d4e5f6', conferenceId: 'conf-123' }
  );
  assert.deepEqual(
    parseInviteParamsFromSearch('?invite=db_a1b2c3d4e5f6'),
    { code: 'db_a1b2c3d4e5f6', conferenceId: undefined }
  );
  assert.equal(parseInviteParamsFromSearch(''), null);
  assert.equal(parseInviteParamsFromSearch('?invite=bad'), null);
  assert.equal(parseInviteParamsFromSearch('?invite=db_ok$bad'), null);
  assert.deepEqual(
    parseInviteParamsFromSearch('?invite=db_a1b2c3d4e5f6&conf=bad/id'),
    { code: 'db_a1b2c3d4e5f6', conferenceId: undefined }
  );
});
