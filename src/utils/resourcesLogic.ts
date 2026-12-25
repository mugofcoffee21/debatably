export type ResourceCategory =
  | 'un_resolutions'
  | 'un_agencies'
  | 'economic_surveys'
  | 'position_papers'
  | 'mun_guides'
  | 'debate_forums';

export interface PublicResource {
  id: string;
  title: string;
  category: ResourceCategory;
  sourceName: string;
  url: string;
  description: string;
  referenceCode?: string;
  yearLabel?: string;
  isLiveResult?: boolean;
}

export interface ResourceCategoryMeta {
  key: ResourceCategory;
  label: string;
  shortLabel: string;
  accentHex: string;
  textHex: string;
  softBgHex: string;
  borderHex: string;
  activeClass: string;
  softBadgeClass: string;
  dotClass: string;
}

export const RESOURCE_CATEGORIES: ResourceCategoryMeta[] = [
  {
    key: 'un_resolutions',
    label: 'UN Resolutions & Docs',
    shortLabel: 'UN Resolutions',
    accentHex: '#4B76A8',
    textHex: '#2E5078',
    softBgHex: '#E6F0FA',
    borderHex: '#4B76A8',
    activeClass: 'bg-[#4B76A8] text-white border-[#4B76A8]',
    softBadgeClass: 'bg-[#E6F0FA] text-[#2E5078] border-[#4B76A8]/35',
    dotClass: 'bg-[#4B76A8]',
  },
  {
    key: 'un_agencies',
    label: 'UN Library & Reports',
    shortLabel: 'UN Library',
    accentHex: '#835FD6',
    textHex: '#4E2F9A',
    softBgHex: '#F1EBFF',
    borderHex: '#835FD6',
    activeClass: 'bg-[#835FD6] text-white border-[#835FD6]',
    softBadgeClass: 'bg-[#F1EBFF] text-[#4E2F9A] border-[#835FD6]/35',
    dotClass: 'bg-[#835FD6]',
  },
  {
    key: 'economic_surveys',
    label: 'Economic Surveys & Data',
    shortLabel: 'Economic Surveys',
    accentHex: '#2FA87C',
    textHex: '#1A6A4E',
    softBgHex: '#E3F9F0',
    borderHex: '#2FA87C',
    activeClass: 'bg-[#2FA87C] text-white border-[#2FA87C]',
    softBadgeClass: 'bg-[#E3F9F0] text-[#1A6A4E] border-[#2FA87C]/35',
    dotClass: 'bg-[#2FA87C]',
  },
  {
    key: 'position_papers',
    label: 'Position Papers & Drafting',
    shortLabel: 'Position Papers',
    accentHex: '#E65B94',
    textHex: '#9B1F52',
    softBgHex: '#FFE9F2',
    borderHex: '#E65B94',
    activeClass: 'bg-[#E65B94] text-white border-[#E65B94]',
    softBadgeClass: 'bg-[#FFE9F2] text-[#9B1F52] border-[#E65B94]/35',
    dotClass: 'bg-[#E65B94]',
  },
  {
    key: 'mun_guides',
    label: 'MUN Procedure & Guides',
    shortLabel: 'MUN Guides',
    accentHex: '#EC7F35',
    textHex: '#9C4510',
    softBgHex: '#FFF0E3',
    borderHex: '#EC7F35',
    activeClass: 'bg-[#EC7F35] text-white border-[#EC7F35]',
    softBadgeClass: 'bg-[#FFF0E3] text-[#9C4510] border-[#EC7F35]/35',
    dotClass: 'bg-[#EC7F35]',
  },
  {
    key: 'debate_forums',
    label: 'Debate Forums & Archives',
    shortLabel: 'Debate Forums',
    accentHex: '#FACC15',
    textHex: '#854D0E',
    softBgHex: '#FEF9C3',
    borderHex: '#EAB308',
    activeClass: 'bg-[#FACC15] text-[#111018] border-[#EAB308]',
    softBadgeClass: 'bg-[#FEF9C3] text-[#854D0E] border-[#EAB308]/45',
    dotClass: 'bg-[#EAB308]',
  },
];

export const RESOURCE_CATEGORY_MAP: Record<ResourceCategory, ResourceCategoryMeta> =
  RESOURCE_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<ResourceCategory, ResourceCategoryMeta>
  );

export function isValidResourceCategory(value: unknown): value is ResourceCategory {
  return typeof value === 'string' && value in RESOURCE_CATEGORY_MAP;
}

export function filterPublicResources(
  resources: PublicResource[],
  options: {
    category: 'all' | ResourceCategory;
    query: string;
    savedOnly?: boolean;
    savedIds?: Set<string>;
  }
): PublicResource[] {
  const q = options.query.trim().toLowerCase();
  return resources.filter((item) => {
    if (options.savedOnly && options.savedIds && !options.savedIds.has(item.id)) {
      return false;
    }
    if (options.category !== 'all' && item.category !== options.category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.title,
      item.sourceName,
      item.description,
      item.referenceCode || '',
      item.yearLabel || '',
      RESOURCE_CATEGORY_MAP[item.category]?.label || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function countResourcesByCategory(resources: PublicResource[]): Record<ResourceCategory, number> {
  const counts: Record<ResourceCategory, number> = {
    un_resolutions: 0,
    un_agencies: 0,
    economic_surveys: 0,
    position_papers: 0,
    mun_guides: 0,
    debate_forums: 0,
  };
  for (const item of resources) {
    if (item.category in counts) {
      counts[item.category] += 1;
    }
  }
  return counts;
}

export function parseSavedResourceIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 200);
  } catch {
    return [];
  }
}

export function getResourceDomainLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}
