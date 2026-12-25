import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  buildPersonalizedMessageTemplates,
  isAdminEmail,
  isEmailVerifiedAdmin,
  PREMIUM_FEATURES,
  resolveAccessTier,
  scoreCommunityMatches,
} from './tierAccess.ts';

test('recognizes mugofcoffee21@gmail.com case-insensitively as admin', () => {
  assert.equal(ADMIN_EMAIL, 'mugofcoffee21@gmail.com');
  assert.equal(isAdminEmail('mugofcoffee21@gmail.com'), true);
  assert.equal(isAdminEmail('MugOfCoffee21@Gmail.com '), true);
  assert.equal(isAdminEmail('other@example.com'), false);
  assert.equal(isEmailVerifiedAdmin('mugofcoffee21@gmail.com', true), true);
  assert.equal(isEmailVerifiedAdmin('mugofcoffee21@gmail.com', false), false);
});

test('only verified admin gets free automatic premium; all others default to free', () => {
  const adminTier = resolveAccessTier({
    email: 'mugofcoffee21@gmail.com',
    emailVerified: true,
    entitlementPlan: null,
  });
  assert.equal(adminTier.isAdmin, true);
  assert.equal(adminTier.isPremium, true);

  const unverifiedAdmin = resolveAccessTier({
    email: 'mugofcoffee21@gmail.com',
    emailVerified: false,
    entitlementPlan: null,
  });
  assert.equal(unverifiedAdmin.isAdmin, false);
  assert.equal(unverifiedAdmin.isPremium, false);

  const regularFree = resolveAccessTier({
    email: 'student@school.edu',
    emailVerified: true,
    entitlementPlan: null,
  });
  assert.equal(regularFree.isAdmin, false);
  assert.equal(regularFree.isPremium, false);
  assert.equal(regularFree.plan, 'free');

  const grantedPremium = resolveAccessTier({
    email: 'student@school.edu',
    emailVerified: true,
    entitlementPlan: 'premium',
  });
  assert.equal(grantedPremium.isAdmin, false);
  assert.equal(grantedPremium.isPremium, true);
  assert.equal(grantedPremium.plan, 'premium');
});

test('lists all 7 requested premium features', () => {
  const ids = PREMIUM_FEATURES.map((f) => f.id);
  assert.ok(ids.includes('resources'));
  assert.ok(ids.includes('portfolio'));
  assert.ok(ids.includes('multi_analytics'));
  assert.ok(ids.includes('crisis_toggle'));
  assert.ok(ids.includes('floor'));
  assert.ok(ids.includes('directory_personalization'));
  assert.ok(ids.includes('community_matches'));
});

test('scoreCommunityMatches ranks shared topics and role highest and excludes self/connected', () => {
  const matches = scoreCommunityMatches({
    viewerUid: 'me',
    viewerRoleFocus: 'Delegate',
    viewerSchool: 'Delhi Public School',
    viewerBio: 'Interested in climate diplomacy and UNSC',
    viewerConferences: [
      { id: 'c1', name: 'IITD MUN', role: 'delegate', committeeName: 'UNSC', accentColor: '#2D72D2', density: 'comfortable' },
    ],
    connectedUids: { already: 'conn1' },
    candidates: [
      {
        id: 'me',
        uid: 'me',
        displayName: 'Me',
        school: 'Delhi Public School',
        roleFocus: 'Delegate',
        motto: '',
        bio: 'UNSC',
        conferencesCount: 1,
        awardsCount: 0,
        featuredConference: '',
      },
      {
        id: 'already',
        uid: 'already',
        displayName: 'Connected Friend',
        school: 'Delhi Public School',
        roleFocus: 'Delegate',
        motto: '',
        bio: 'UNSC climate',
        conferencesCount: 1,
        awardsCount: 0,
        featuredConference: '',
      },
      {
        id: 'best',
        uid: 'best',
        displayName: 'Ananya Rao',
        school: 'Delhi Public School',
        roleFocus: 'Delegate',
        motto: '',
        bio: 'Passionate about UNSC and climate diplomacy',
        conferencesCount: 2,
        awardsCount: 1,
        portfolioUrl: 'https://example.com',
        featuredConference: '',
      },
      {
        id: 'other',
        uid: 'other',
        displayName: 'Rohan Iyer',
        school: 'Other College',
        roleFocus: 'Faculty Advisor',
        motto: '',
        bio: 'General guidance',
        conferencesCount: 12,
        awardsCount: 0,
        featuredConference: '',
      },
    ],
  });

  assert.equal(matches.length, 2);
  assert.equal(matches[0].member.uid, 'best');
  assert.ok(matches[0].score > matches[1].score);
  assert.ok(matches[0].reasons.length > 0);
});

test('buildPersonalizedMessageTemplates interpolates recipient and conference context', () => {
  const templates = buildPersonalizedMessageTemplates({
    recipient: {
      id: 'u2',
      uid: 'u2',
      displayName: 'Meera Nair',
      school: 'Christ University',
      roleFocus: 'Chair',
      motto: '',
      bio: 'Chairs UNHRC',
      conferencesCount: 7,
      awardsCount: 3,
      featuredConference: '',
    },
    senderName: 'Aarav',
    senderConferences: [
      { id: 'c1', name: 'HMUN India', role: 'delegate', committeeName: 'UNHRC', accentColor: '#2D72D2', density: 'comfortable' },
    ],
  });
  assert.equal(templates.length, 3);
  assert.match(templates[0].body, /Meera/);
  assert.match(templates[0].body, /UNHRC at HMUN India/);
  assert.match(templates[0].body, /Christ University/);
});
