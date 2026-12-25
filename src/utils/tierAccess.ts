import type { ConferenceSummary } from './munLogic';
import type { SeedCommunityMember } from '../data/seedData';

export const ADMIN_EMAIL = 'mugofcoffee21@gmail.com';

export type AccessPlan = 'free' | 'premium';

export interface PremiumFeatureItem {
  id:
    | 'resources'
    | 'portfolio'
    | 'multi_analytics'
    | 'crisis_toggle'
    | 'floor'
    | 'directory_personalization'
    | 'community_matches';
  title: string;
  area: string;
  summary: string;
}

export const PREMIUM_FEATURES: PremiumFeatureItem[] = [
  {
    id: 'resources',
    title: 'Resources Library',
    area: 'Resources',
    summary: 'Curated UN Digital Library links, passed resolutions, economic surveys, and live web search.',
  },
  {
    id: 'portfolio',
    title: 'Portfolio & Resume Tracker',
    area: 'Portfolio',
    summary: 'Awards, verbal mentions, position papers, appreciations, leads, growth chart, and PDF resume export.',
  },
  {
    id: 'multi_analytics',
    title: 'Multi-Conference Analytics',
    area: 'Analytics',
    summary: 'Compare 2 or more conferences together with trend lines, role breakdowns, and combined AI briefings.',
  },
  {
    id: 'crisis_toggle',
    title: 'Crisis Mode & Backroom Tools',
    area: 'Workspace',
    summary: 'Unlock the Crisis toggle, Crisis Backroom task category, and rapid crisis update prompts.',
  },
  {
    id: 'floor',
    title: 'The Floor Blog & Blocks',
    area: 'The Floor',
    summary: 'Read and publish full MUN articles, guides, topic blocks, upvotes, and threaded comments.',
  },
  {
    id: 'directory_personalization',
    title: 'Personalized Directory Sorting',
    area: 'Directory',
    summary: 'Turn on the Personalized toggle to automatically rank conferences matching your committees and circuit.',
  },
  {
    id: 'community_matches',
    title: 'Best Fits & Personalized Messages',
    area: 'Community',
    summary: 'LinkedIn-style peer recommendations and tailored outreach message openers for faster networking.',
  },
];

export function normalizeEmail(email?: string | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isAdminEmail(email?: string | null): boolean {
  return normalizeEmail(email) === ADMIN_EMAIL;
}

export function isEmailVerifiedAdmin(
  email?: string | null,
  emailVerified?: boolean | null
): boolean {
  return isAdminEmail(email) && emailVerified === true;
}

export interface AccessTierInfo {
  isAdmin: boolean;
  isPremium: boolean;
  plan: AccessPlan;
  tierLabel: 'Admin (Full Access)' | 'Premium' | 'Free';
}

export function resolveAccessTier(input: {
  email?: string | null;
  emailVerified?: boolean | null;
  entitlementPlan?: AccessPlan | null;
}): AccessTierInfo {
  const isAdmin = isEmailVerifiedAdmin(input.email, input.emailVerified);
  if (isAdmin) {
    return {
      isAdmin: true,
      isPremium: true,
      plan: 'premium',
      tierLabel: 'Admin (Full Access)',
    };
  }
  const hasPremiumGrant = input.entitlementPlan === 'premium';
  return {
    isAdmin: false,
    isPremium: hasPremiumGrant,
    plan: hasPremiumGrant ? 'premium' : 'free',
    tierLabel: hasPremiumGrant ? 'Premium' : 'Free',
  };
}

export interface CommunityMatchRecommendation {
  member: SeedCommunityMember;
  score: number;
  reasons: string[];
}

function tokenizeKeywords(text: string): Set<string> {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'about', 'have',
    'will', 'into', 'more', 'also', 'mun', 'model', 'member', 'active', 'debatably',
  ]);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
  return new Set(tokens);
}

/**
 * LinkedIn-style match scorer ranking real Debatably community members against
 * the viewer's own profile and workspace conferences.
 */
export function scoreCommunityMatches(options: {
  viewerUid: string | null;
  viewerRoleFocus?: string | null;
  viewerSchool?: string | null;
  viewerBio?: string | null;
  viewerConferences: ConferenceSummary[];
  candidates: SeedCommunityMember[];
  connectedUids?: Record<string, string>;
}): CommunityMatchRecommendation[] {
  const {
    viewerUid,
    viewerRoleFocus,
    viewerSchool,
    viewerBio,
    viewerConferences,
    candidates,
    connectedUids = {},
  } = options;

  const viewerRoles = new Set<string>();
  if (viewerRoleFocus) {
    viewerRoles.add(viewerRoleFocus.toLowerCase());
  }
  for (const conf of viewerConferences) {
    if (conf.role === 'delegate') viewerRoles.add('delegate');
    if (conf.role === 'oc') viewerRoles.add('oc member');
    if (conf.role === 'chair') viewerRoles.add('chair');
  }

  const viewerKeywords = tokenizeKeywords(
    [
      viewerSchool || '',
      viewerBio || '',
      ...viewerConferences.map((c) => `${c.name} ${c.committeeName || ''} ${c.ocTeam || ''}`),
    ].join(' ')
  );

  const normalizedSchool = (viewerSchool || '').trim().toLowerCase();
  const viewerConfCount = viewerConferences.length;

  return candidates
    .filter((member) => member.uid !== viewerUid && !connectedUids[member.uid])
    .map((member) => {
      let score = 48;
      const reasons: string[] = [];

      const memberRole = member.roleFocus.toLowerCase();
      if (viewerRoles.has(memberRole)) {
        score += 18;
        reasons.push(`Same focus: ${member.roleFocus}`);
      } else if (
        (viewerRoles.has('delegate') && memberRole === 'chair') ||
        (viewerRoles.has('chair') && memberRole === 'oc member') ||
        (viewerRoles.has('oc member') && memberRole === 'delegate')
      ) {
        score += 12;
        reasons.push(`Complementary seat (${member.roleFocus})`);
      }

      if (normalizedSchool && member.school.toLowerCase().includes(normalizedSchool)) {
        score += 15;
        reasons.push(`Shared circuit: ${member.school}`);
      }

      const memberKeywords = tokenizeKeywords(`${member.school} ${member.bio} ${member.motto}`);
      const sharedTerms: string[] = [];
      for (const word of memberKeywords) {
        if (viewerKeywords.has(word)) {
          sharedTerms.push(word);
        }
      }
      if (sharedTerms.length > 0) {
        score += Math.min(20, sharedTerms.length * 7);
        reasons.push(`Shared topics: ${sharedTerms.slice(0, 3).join(', ')}`);
      }

      const expGap = Math.abs(member.conferencesCount - viewerConfCount);
      if (expGap <= 2) {
        score += 8;
        reasons.push('Similar conference experience');
      } else if (member.conferencesCount > viewerConfCount + 2) {
        score += 5;
        reasons.push('Strong mentor potential');
      }

      if (member.portfolioUrl || member.linkedinUrl) {
        score += 4;
        reasons.push('Shares portfolio / links');
      }

      if (reasons.length === 0) {
        reasons.push(`Active ${member.roleFocus} on Debatably`);
      }

      return {
        member,
        score: Math.max(45, Math.min(98, Math.round(score))),
        reasons: reasons.slice(0, 3),
      };
    })
    .sort((a, b) => b.score - a.score || b.member.conferencesCount - a.member.conferencesCount);
}

export interface PersonalizedMessageTemplate {
  id: string;
  label: string;
  body: string;
}

export function buildPersonalizedMessageTemplates(options: {
  recipient: SeedCommunityMember;
  senderName: string;
  senderConferences: ConferenceSummary[];
}): PersonalizedMessageTemplate[] {
  const { recipient, senderName, senderConferences } = options;
  const firstName = recipient.displayName.split(' ')[0] || recipient.displayName;
  const safeSender = senderName.trim() || 'a fellow debater';
  const latestConf = senderConferences[0];
  const confRef = latestConf?.committeeName
    ? `${latestConf.committeeName} at ${latestConf.name}`
    : latestConf?.name || 'my upcoming MUN';

  return [
    {
      id: 'committee-swap',
      label: 'Committee prep swap',
      body: `Hi ${firstName}! I’m ${safeSender} preparing for ${confRef}. I noticed your focus as a ${recipient.roleFocus} at ${recipient.school}—would love to connect and swap notes or committee tips.`,
    },
    {
      id: 'oc-collab',
      label: 'Conference / EB invite',
      body: `Hi ${firstName}, great seeing your profile from ${recipient.school}. I’m ${safeSender}, and I’d love to keep in touch for future ${recipient.roleFocus} openings, Secretariat collaborations, or mock sessions.`,
    },
    {
      id: 'mentor-note',
      label: 'Quick feedback ask',
      body: `Hello ${firstName}! I saw your experience (${recipient.conferencesCount} confs as ${recipient.roleFocus}). If you ever have 5 minutes to share feedback on a speech or prep strategy, I’d really appreciate connecting.`,
    },
  ];
}
