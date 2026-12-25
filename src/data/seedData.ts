import type { DirectoryItem } from '../utils/munLogic';

export interface SeedCommunityMember {
  id: string;
  uid: string;
  displayName: string;
  school: string;
  roleFocus: 'Delegate' | 'OC Member' | 'Chair' | 'Faculty Advisor';
  motto: string;
  bio: string;
  conferencesCount: number;
  awardsCount: number;
  portfolioUrl?: string;
  linkedinUrl?: string;
  featuredConference: string;
  isExample?: boolean;
}

export interface SeedForumPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  title: string;
  body: string;
  topicTag: string;
  upvotes: number;
  commentCount: number;
  createdAtLabel: string;
  isExample?: boolean;
  comments: Array<{
    id: string;
    authorUid?: string;
    authorName: string;
    body: string;
    createdAtLabel: string;
  }>;
}

// No fake profiles, fake quotes, or fake articles — only real user-submitted records are shown.
export const SEED_COMMUNITY_MEMBERS: SeedCommunityMember[] = [];

export const SEED_FORUM_POSTS: SeedForumPost[] = [];

// Initial India-first directory snapshot of real conferences (more load via /api/conferences/discover).
export const SEED_DIRECTORY_CONFERENCES: DirectoryItem[] = [
  {
    id: 'dir-hmun-india-2026',
    name: 'Harvard Model United Nations India (HMUN India)',
    locality: 'Hyderabad, India',
    dateIso: '2026-08-14',
    committee: 'UNSC / DISEC / ECOSOC / WHO',
    websiteUrl: 'https://www.hmunindia.org',
    description: 'High school conference in India featuring General Assembly, ECOSOC, and specialized crisis committees.',
    source: 'google',
  },
  {
    id: 'dir-iimun-2026',
    name: 'Indian International Model United Nations (IIMUN)',
    locality: 'Mumbai, India',
    dateIso: '2026-08-21',
    committee: 'UNSC / DISEC / Lok Sabha / UNEP',
    websiteUrl: 'https://www.iimun.in',
    description: 'Large multi-city school conference circuit headquartered in Mumbai with Indian and global agendas.',
    source: 'google',
  },
  {
    id: 'dir-dsmun-2026',
    name: 'The Doon School Model United Nations (DSMUN)',
    locality: 'Dehradun, India',
    dateIso: '2026-08-19',
    committee: 'UNSC / DISEC / Historical / ICJ',
    websiteUrl: 'https://www.doonschool.com',
    description: 'Residential high school conference held annually on campus in Dehradun.',
    source: 'google',
  },
  {
    id: 'dir-mcmun-2026',
    name: 'Mayo College Model United Nations (MCMUN)',
    locality: 'Ajmer, Rajasthan, India',
    dateIso: '2026-09-18',
    committee: 'UNSC / Lok Sabha / UNHRC / Crisis',
    websiteUrl: 'https://www.mayocollege.com',
    description: 'Heritage boarding school conference in Rajasthan welcoming school delegations nationwide.',
    source: 'google',
  },
  {
    id: 'dir-kiit-2026',
    name: 'KIIT International Model United Nations',
    locality: 'Bhubaneswar, Odisha, India',
    dateIso: '2026-10-09',
    committee: 'UNGA / UNSC / UNEP / Lok Sabha',
    websiteUrl: 'https://kiitmun.org',
    description: 'Large eastern India student conference hosted by KIIT University in Bhubaneswar.',
    source: 'google',
  },
  {
    id: 'dir-iitb-2026',
    name: 'IIT Bombay Model United Nations (IITB MUN)',
    locality: 'Mumbai, India',
    dateIso: '2026-10-16',
    committee: 'UNSC / UNHRC / AIPPM / Crisis',
    websiteUrl: 'https://www.iitbmun.com',
    description: 'Student-run collegiate and high school conference hosted at the IIT Bombay Powai campus.',
    source: 'google',
  },
  {
    id: 'dir-iitd-2026',
    name: 'IIT Delhi Model United Nations (IITD MUN)',
    locality: 'New Delhi, India',
    dateIso: '2026-10-23',
    committee: 'UNGA / UNSC / Lok Sabha / UNCSW',
    websiteUrl: 'https://www.iitdmun.org',
    description: 'Annual conference at IIT Delhi featuring Indian parliamentary and international UN committees.',
    source: 'google',
  },
  {
    id: 'dir-dpsrkp-2026',
    name: 'DPS R.K. Puram Model United Nations',
    locality: 'New Delhi, India',
    dateIso: '2026-11-06',
    committee: 'UNSC / DISEC / AIPPM / JCC',
    websiteUrl: 'https://dpsrkp.net',
    description: 'Well-known Delhi school conference with training tracks for first-time delegates.',
    source: 'google',
  },
  {
    id: 'dir-christ-2027',
    name: 'Christ University Model United Nations (CULMUN)',
    locality: 'Bengaluru, India',
    dateIso: '2027-01-22',
    committee: 'UNSC / DISEC / UNHRC / Lok Sabha',
    websiteUrl: 'https://christuniversity.in',
    description: 'Collegiate conference hosted at Christ University Central Campus in Bengaluru.',
    source: 'google',
  },
  {
    id: 'dir-bits-pilani-2027',
    name: 'BITS Pilani Model United Nations (BITSMUN)',
    locality: 'Pilani, India',
    dateIso: '2027-02-19',
    committee: 'UNSC / DISEC / AIPPM / JCC',
    websiteUrl: 'https://bitsmun.in',
    description: 'Collegiate conference hosted during the spring semester at BITS Pilani.',
    source: 'google',
  },
  {
    id: 'dir-hmun-2027',
    name: 'Harvard Model United Nations (HMUN)',
    locality: 'Boston, USA',
    dateIso: '2027-01-28',
    committee: 'UNSC / DISEC / ECOSOC',
    websiteUrl: 'https://harvardmun.org',
    description: 'Four-day international high school conference featuring General Assembly, ECOSOC, and Specialized Agencies.',
    source: 'google',
  },
  {
    id: 'dir-thimun-2027',
    name: 'THIMUN The Hague',
    locality: 'The Hague, Netherlands',
    dateIso: '2027-01-25',
    committee: 'GA1 / Human Rights / ICJ',
    websiteUrl: 'https://www.thimun.org',
    description: 'International student conference hosted at the World Forum in The Hague following THIMUN rules of procedure.',
    source: 'google',
  },
];
