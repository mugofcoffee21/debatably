import { sanitizeExternalUrl } from './munLogic';

export type PortfolioCategory =
  | 'award'
  | 'verbal_mention'
  | 'position_paper'
  | 'appreciation'
  | 'link'
  | 'lead';

export type PortfolioRole = 'delegate' | 'oc' | 'chair' | 'other';
export type LeadStatus = 'open' | 'following_up' | 'connected';

export interface PortfolioEntry {
  id: string;
  ownerUid: string;
  title: string;
  category: PortfolioCategory;
  conferenceName: string;
  dateIso: string; // YYYY-MM-DD
  committee?: string;
  role: PortfolioRole;
  summary?: string;
  externalUrl?: string;
  leadContact?: string;
  leadStatus?: LeadStatus;
  createdAtMs?: number;
}

export interface PortfolioDraft {
  title: string;
  category: PortfolioCategory;
  conferenceName: string;
  dateIso: string;
  committee: string;
  role: PortfolioRole;
  summary: string;
  externalUrl: string;
  leadContact: string;
  leadStatus: LeadStatus;
}

export interface CategoryMeta {
  id: PortfolioCategory;
  label: string;
  shortLabel: string;
  weight: number;
  hex: string;
  textHex: string;
  softBg: string;
  border: string;
  activeClass: string;
  idleClass: string;
}

export const PORTFOLIO_CATEGORIES: CategoryMeta[] = [
  {
    id: 'award',
    label: 'Awards',
    shortLabel: 'Award',
    weight: 4,
    hex: '#FACC15',
    textHex: '#854D0E',
    softBg: 'bg-[#FEF08A]/55',
    border: 'border-[#EAB308]/60',
    activeClass: 'bg-[#FACC15] text-[#111018] border-[#EAB308]',
    idleClass: 'bg-white text-[#854D0E] border-[#EAB308]/55 hover:bg-[#111018] hover:text-white hover:border-[#111018]',
  },
  {
    id: 'verbal_mention',
    label: 'Verbal Mentions',
    shortLabel: 'Verbal Mention',
    weight: 3,
    hex: '#EC7F35',
    textHex: '#9C4510',
    softBg: 'bg-[#FFF0E3]',
    border: 'border-[#EC7F35]/45',
    activeClass: 'bg-[#EC7F35] text-white border-[#EC7F35]',
    idleClass: 'bg-white text-[#9C4510] border-[#EC7F35]/40 hover:bg-[#111018] hover:text-white hover:border-[#111018]',
  },
  {
    id: 'position_paper',
    label: 'Best Position Papers',
    shortLabel: 'Position Paper',
    weight: 3,
    hex: '#835FD6',
    textHex: '#4E2F9A',
    softBg: 'bg-[#F1EBFF]',
    border: 'border-[#835FD6]/45',
    activeClass: 'bg-[#835FD6] text-white border-[#835FD6]',
    idleClass: 'bg-white text-[#4E2F9A] border-[#835FD6]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018]',
  },
  {
    id: 'appreciation',
    label: 'Appreciations',
    shortLabel: 'Appreciation',
    weight: 2,
    hex: '#E65B94',
    textHex: '#9B1F52',
    softBg: 'bg-[#FFE9F2]',
    border: 'border-[#E65B94]/45',
    activeClass: 'bg-[#E65B94] text-white border-[#E65B94]',
    idleClass: 'bg-white text-[#9B1F52] border-[#E65B94]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018]',
  },
  {
    id: 'link',
    label: 'Links & Artifacts',
    shortLabel: 'Link',
    weight: 1,
    hex: '#4B76A8',
    textHex: '#2E5078',
    softBg: 'bg-[#E6F0FA]',
    border: 'border-[#4B76A8]/45',
    activeClass: 'bg-[#4B76A8] text-white border-[#4B76A8]',
    idleClass: 'bg-white text-[#2E5078] border-[#4B76A8]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018]',
  },
  {
    id: 'lead',
    label: 'Leads & Contacts',
    shortLabel: 'Lead',
    weight: 1,
    hex: '#2FA87C',
    textHex: '#1A6A4E',
    softBg: 'bg-[#E3F9F0]',
    border: 'border-[#2FA87C]/45',
    activeClass: 'bg-[#2FA87C] text-white border-[#2FA87C]',
    idleClass: 'bg-white text-[#1A6A4E] border-[#2FA87C]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018]',
  },
];

export const CATEGORY_MAP: Record<PortfolioCategory, CategoryMeta> = PORTFOLIO_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PortfolioCategory, CategoryMeta>
);

export const ROLE_LABELS: Record<PortfolioRole, string> = {
  delegate: 'Delegate',
  oc: 'OC Member',
  chair: 'Chair',
  other: 'Other',
};

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  open: 'Open lead',
  following_up: 'Following up',
  connected: 'Connected',
};

export function validatePortfolioDraft(draft: PortfolioDraft): string | null {
  const title = draft.title.trim();
  if (title.length < 2 || title.length > 120) {
    return 'Enter a title between 2 and 120 characters.';
  }
  const conf = draft.conferenceName.trim();
  if (conf.length < 2 || conf.length > 120) {
    return 'Enter a conference or event name between 2 and 120 characters.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateIso.trim())) {
    return 'Choose a valid date (YYYY-MM-DD).';
  }
  if (draft.committee.trim().length > 100) {
    return 'Committee name must be 100 characters or fewer.';
  }
  if (draft.summary.trim().length > 1000) {
    return 'Notes and resume bullet must be 1,000 characters or fewer.';
  }
  const url = draft.externalUrl.trim();
  if (url) {
    if (url.length > 300) {
      return 'Link URL must be 300 characters or fewer.';
    }
    if (!sanitizeExternalUrl(url)) {
      return 'Links must start with https:// or http://.';
    }
  }
  if (draft.leadContact.trim().length > 160) {
    return 'Contact details must be 160 characters or fewer.';
  }
  return null;
}

export interface PortfolioStats {
  totalEntries: number;
  awardsAndMentions: number;
  awardsCount: number;
  mentionsCount: number;
  papersAndAppreciations: number;
  papersCount: number;
  appreciationsCount: number;
  linksAndLeads: number;
  linksCount: number;
  leadsCount: number;
  conferencesCount: number;
  openLeadsCount: number;
  connectedLeadsCount: number;
  byCategory: Record<PortfolioCategory, number>;
}

export function computePortfolioStats(entries: PortfolioEntry[]): PortfolioStats {
  const byCategory: Record<PortfolioCategory, number> = {
    award: 0,
    verbal_mention: 0,
    position_paper: 0,
    appreciation: 0,
    link: 0,
    lead: 0,
  };
  const confs = new Set<string>();
  let openLeadsCount = 0;
  let connectedLeadsCount = 0;

  for (const e of entries) {
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    const normConf = e.conferenceName.trim().toLowerCase();
    if (normConf) confs.add(normConf);
    if (e.category === 'lead') {
      if (e.leadStatus === 'connected') connectedLeadsCount += 1;
      else openLeadsCount += 1;
    }
  }

  return {
    totalEntries: entries.length,
    awardsAndMentions: byCategory.award + byCategory.verbal_mention,
    awardsCount: byCategory.award,
    mentionsCount: byCategory.verbal_mention,
    papersAndAppreciations: byCategory.position_paper + byCategory.appreciation,
    papersCount: byCategory.position_paper,
    appreciationsCount: byCategory.appreciation,
    linksAndLeads: byCategory.link + byCategory.lead,
    linksCount: byCategory.link,
    leadsCount: byCategory.lead,
    conferencesCount: confs.size,
    openLeadsCount,
    connectedLeadsCount,
    byCategory,
  };
}

export interface TrajectoryPoint {
  dateIso: string;
  label: string;
  cumulativeEntries: number;
  cumulativeWeighted: number;
  monthCount: number;
  latestTitle: string;
  monthKey: string;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  const mon = MONTH_SHORT[idx] || m;
  return `${mon} ${y.slice(2)}`;
}

export function buildGrowthTrajectory(entries: PortfolioEntry[]): TrajectoryPoint[] {
  if (entries.length === 0) return [];

  const sorted = [...entries].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const byMonth = new Map<string, PortfolioEntry[]>();

  for (const e of sorted) {
    const key = /^\d{4}-\d{2}/.test(e.dateIso) ? e.dateIso.slice(0, 7) : 'Unknown';
    const list = byMonth.get(key) || [];
    list.push(e);
    byMonth.set(key, list);
  }

  let runningEntries = 0;
  let runningWeighted = 0;
  const points: TrajectoryPoint[] = [];

  for (const [monthKey, items] of byMonth.entries()) {
    runningEntries += items.length;
    for (const item of items) {
      runningWeighted += CATEGORY_MAP[item.category]?.weight || 1;
    }
    const last = items[items.length - 1];
    points.push({
      dateIso: last.dateIso,
      monthKey,
      label: monthKey === 'Unknown' ? 'Undated' : formatMonthLabel(monthKey),
      cumulativeEntries: runningEntries,
      cumulativeWeighted: runningWeighted,
      monthCount: items.length,
      latestTitle: last.title,
    });
  }

  return points;
}

export function filterAndSortPortfolioEntries(
  entries: PortfolioEntry[],
  options: {
    query?: string;
    category?: PortfolioCategory | 'all';
    role?: PortfolioRole | 'all';
    year?: string | 'all';
    sortBy?: 'newest' | 'oldest' | 'title';
  }
): PortfolioEntry[] {
  const q = (options.query || '').trim().toLowerCase();
  const category = options.category || 'all';
  const role = options.role || 'all';
  const year = options.year || 'all';
  const sortBy = options.sortBy || 'newest';

  const filtered = entries.filter((e) => {
    if (category !== 'all' && e.category !== category) return false;
    if (role !== 'all' && e.role !== role) return false;
    if (year !== 'all' && !e.dateIso.startsWith(year)) return false;
    if (q) {
      const hay = `${e.title} ${e.conferenceName} ${e.committee || ''} ${e.summary || ''} ${e.leadContact || ''} ${CATEGORY_MAP[e.category]?.label || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sortBy === 'oldest') {
    return filtered.sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  }
  if (sortBy === 'title') {
    return filtered.sort((a, b) => a.title.localeCompare(b.title));
  }
  return filtered.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

export function extractPortfolioYears(entries: PortfolioEntry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    if (/^\d{4}/.test(e.dateIso)) set.add(e.dateIso.slice(0, 4));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function groupEntriesForResume(entries: PortfolioEntry[]): Array<{
  category: CategoryMeta;
  items: PortfolioEntry[];
}> {
  const sorted = [...entries].sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  return PORTFOLIO_CATEGORIES.map((cat) => ({
    category: cat,
    items: sorted.filter((e) => e.category === cat.id),
  })).filter((group) => group.items.length > 0);
}
