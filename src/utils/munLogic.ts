export type MunRole = 'delegate' | 'oc' | 'chair';

export type WorkspaceDensity = 'comfortable' | 'compact';

export interface QuestionnaireDraft {
  name: string;
  role: MunRole | '';
  committeeName: string;
  countryOrPerson: string;
  delegateName: string;
  ocPosition: string;
  ocTeam: string;
  countries: string[];
  notes: string;
  accentColor: string;
  density: WorkspaceDensity;
  displayName: string;
  motto: string;
  conferenceDate: string;
  initialTaskTitle: string;
}

export interface ConferenceSummary {
  id: string;
  name: string;
  role: MunRole;
  committeeName?: string;
  countryOrPerson?: string;
  ocPosition?: string;
  ocTeam?: string;
  countries?: string[];
  conferenceDate?: string;
  accentColor: string;
  density: WorkspaceDensity;
  messageCount?: number;
  taskCount?: number;
  completedTaskCount?: number;
  fileCount?: number;
}

export interface ChatMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  docType?: string;
  verificationSummary?: string;
  createdAt?: string;
}

export interface DirectoryItem {
  id: string;
  name: string;
  locality: string;
  dateIso: string;
  committee: string;
  websiteUrl?: string;
  description?: string;
  source?: 'google' | 'community' | 'catalog';
}

export function validateQuestionnaireStep(step: number, draft: QuestionnaireDraft): string | null {
  if (step === 1) {
    const trimmed = draft.name.trim();
    if (trimmed.length < 2) {
      return 'Give your conference a name (at least 2 characters) so you can spot it in your workspace.';
    }
    if (trimmed.length > 120) {
      return 'Conference name must be 120 characters or fewer.';
    }
    return null;
  }

  if (step === 2) {
    if (!draft.role) {
      return 'Pick your role for this conference: Delegate, OC Member, or Chair.';
    }
    return null;
  }

  if (step === 3) {
    if (draft.role === 'delegate') {
      if (!draft.committeeName.trim()) return 'Enter your committee name (for example, DISEC or UNSC).';
      if (!draft.countryOrPerson.trim()) return 'Enter the country or character you represent.';
      if (!draft.delegateName.trim()) return 'Enter your delegate name.';
    } else if (draft.role === 'oc') {
      if (!draft.ocPosition.trim()) return 'Enter your Organizing Committee position.';
      if (!draft.ocTeam.trim()) return 'Enter the OC team you lead or belong to.';
    } else if (draft.role === 'chair') {
      if (!draft.committeeName.trim()) return 'Enter the committee name you are chairing.';
      if (draft.countries.length === 0) return 'Add at least one country or delegation to your committee matrix.';
    }
    return null;
  }

  if (step === 4) {
    if (draft.notes.length > 1000) {
      return 'Please keep your extra notes under 1,000 characters.';
    }
    return null;
  }

  if (step === 5) {
    if (!draft.accentColor) {
      return 'Choose an accent color for your workspace.';
    }
    return null;
  }

  return null;
}

export function searchMessagesByQuery(messages: ChatMessageItem[], rawQuery: string): ChatMessageItem[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return messages;
  const tokens = query.split(/\s+/).filter(Boolean);
  return messages.filter((msg) => {
    const haystack = `${msg.text} ${msg.docType || ''}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

/**
 * Formats any ISO or natural conference date string strictly as DDMMYY (e.g. 280127).
 */
export function formatDateDDMMYY(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return 'TBD';
  const trimmed = raw.trim();
  if (!trimmed) return 'TBD';

  // Already DDMMYY
  if (/^\d{6}$/.test(trimmed)) return trimmed;

  // YYYY-MM-DD (or YYYY/MM/DD)
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const yy = isoMatch[1].slice(-2);
    const mm = isoMatch[2].padStart(2, '0');
    const dd = isoMatch[3].padStart(2, '0');
    return `${dd}${mm}${yy}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yy = dmyMatch[3].slice(-2).padStart(2, '0');
    return `${dd}${mm}${yy}`;
  }

  // "Month DD, YYYY" or "DD Month YYYY" or "Month YYYY"
  const lower = trimmed.toLowerCase().replace(/,/g, '');
  const mdy = lower.match(/^([a-z]+)\s+(\d{1,2})(?:\s+\d{1,2})?\s+(\d{4})$/);
  if (mdy && MONTH_MAP[mdy[1]]) {
    return `${mdy[2].padStart(2, '0')}${MONTH_MAP[mdy[1]]}${mdy[3].slice(-2)}`;
  }
  const dmyWord = lower.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (dmyWord && MONTH_MAP[dmyWord[2]]) {
    return `${dmyWord[1].padStart(2, '0')}${MONTH_MAP[dmyWord[2]]}${dmyWord[3].slice(-2)}`;
  }
  const my = lower.match(/^([a-z]+)\s+(\d{4})$/);
  if (my && MONTH_MAP[my[1]]) {
    return `01${MONTH_MAP[my[1]]}${my[2].slice(-2)}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yy = String(parsed.getFullYear()).slice(-2);
    return `${dd}${mm}${yy}`;
  }

  return trimmed.slice(0, 6);
}

/**
 * Formats any ISO, DDMMYY, or natural conference date string as DD-MM-YYYY (e.g. 28-01-2027).
 */
export function formatDateDDMMYYYY(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return 'TBD';
  const trimmed = raw.trim();
  if (!trimmed) return 'TBD';

  // Already DD-MM-YYYY
  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) return trimmed;

  // Compact DDMMYY
  const compact = trimmed.match(/^(\d{2})(\d{2})(\d{2})$/);
  if (compact) {
    return `${compact[1]}-${compact[2]}-20${compact[3]}`;
  }

  // YYYY-MM-DD (or YYYY/MM/DD)
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const yyyy = isoMatch[1];
    const mm = isoMatch[2].padStart(2, '0');
    const dd = isoMatch[3].padStart(2, '0');
    return `${dd}-${mm}-${yyyy}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yyyy = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${dd}-${mm}-${yyyy}`;
  }

  // "Month DD, YYYY" or "DD Month YYYY" or "Month YYYY"
  const lower = trimmed.toLowerCase().replace(/,/g, '');
  const mdy = lower.match(/^([a-z]+)\s+(\d{1,2})(?:\s+\d{1,2})?\s+(\d{4})$/);
  if (mdy && MONTH_MAP[mdy[1]]) {
    return `${mdy[2].padStart(2, '0')}-${MONTH_MAP[mdy[1]]}-${mdy[3]}`;
  }
  const dmyWord = lower.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (dmyWord && MONTH_MAP[dmyWord[2]]) {
    return `${dmyWord[1].padStart(2, '0')}-${MONTH_MAP[dmyWord[2]]}-${dmyWord[3]}`;
  }
  const my = lower.match(/^([a-z]+)\s+(\d{4})$/);
  if (my && MONTH_MAP[my[1]]) {
    return `01-${MONTH_MAP[my[1]]}-${my[2]}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = String(parsed.getFullYear());
    return `${dd}-${mm}-${yyyy}`;
  }

  return trimmed;
}

export function isIndiaLocality(locality?: string | null): boolean {
  if (!locality) return false;
  return /\bindia\b|delhi|mumbai|bengaluru|bangalore|hyderabad|chennai|pune|kolkata|jaipur|manipal|pilani|vellore|chandigarh|ahmedabad|kochi|lucknow|indore|guwahati|kanpur|kharagpur|roorkee|dehradun|bhubaneswar|noida|gurgaon|gurugram|ajmer|goa|sancoale|uttarakhand|kerala|gujarat|rajasthan|maharashtra|karnataka|telangana|tamil nadu|west bengal|assam|odisha/i.test(
    locality
  );
}

export interface DirectorySortOptions {
  indiaFirst?: boolean;
  personalized?: boolean;
  preferredCommittees?: string[];
  preferredLocalities?: string[];
}

export function sortDirectoryConferences(
  items: DirectoryItem[],
  sortBy: 'date' | 'locality' | 'committee',
  localityFilter: string,
  committeeFilter: string,
  options: DirectorySortOptions = {}
): DirectoryItem[] {
  const loc = localityFilter.trim().toLowerCase();
  const com = committeeFilter.trim().toLowerCase();
  const indiaFirst = options.indiaFirst !== false;
  const prefCommittees = (options.preferredCommittees || [])
    .map((c) => c.trim().toLowerCase())
    .filter((c) => c.length >= 2);
  const prefLocalities = (options.preferredLocalities || [])
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l.length >= 2);

  const filtered = items.filter((item) => {
    const matchesLoc = !loc || item.locality.toLowerCase().includes(loc) || item.name.toLowerCase().includes(loc);
    const matchesCom = !com || item.committee.toLowerCase().includes(com);
    return matchesLoc && matchesCom;
  });

  const scoreMatch = (item: DirectoryItem): number => {
    let score = 0;
    if (indiaFirst && isIndiaLocality(item.locality)) score += 3;
    if (options.personalized) {
      const hayCom = `${item.committee} ${item.description || ''}`.toLowerCase();
      const hayLoc = `${item.locality} ${item.name}`.toLowerCase();
      for (const token of prefCommittees) {
        if (hayCom.includes(token)) score += 5;
      }
      for (const token of prefLocalities) {
        if (hayLoc.includes(token)) score += 4;
      }
      if (isIndiaLocality(item.locality)) score += 2;
      if (/school|lok sabha|aippm|beginner|first-time/i.test(`${item.committee} ${item.description || ''}`)) {
        score += 1;
      }
    }
    return score;
  };

  return [...filtered].sort((a, b) => {
    if (options.personalized || indiaFirst) {
      const scoreDiff = scoreMatch(b) - scoreMatch(a);
      if (scoreDiff !== 0) return scoreDiff;
    }
    if (sortBy === 'locality') return a.locality.localeCompare(b.locality);
    if (sortBy === 'committee') return a.committee.localeCompare(b.committee);
    return a.dateIso.localeCompare(b.dateIso);
  });
}

export function buildAnalyticsSeries(conferences: ConferenceSummary[]) {
  const roleDistribution = [
    { role: 'Delegate', count: conferences.filter((c) => c.role === 'delegate').length },
    { role: 'OC Member', count: conferences.filter((c) => c.role === 'oc').length },
    { role: 'Chair', count: conferences.filter((c) => c.role === 'chair').length },
  ].filter((d) => d.count > 0);

  const timeline = conferences.map((conf, idx) => {
    const docsScore = (conf.messageCount ?? 2) * 12;
    const filesScore = (conf.fileCount ?? 1) * 15;
    const tasksScore = (conf.completedTaskCount ?? 1) * 14;
    const readiness = Math.min(98, 42 + docsScore + filesScore + tasksScore);
    return {
      label: conf.name.length > 14 ? `${conf.name.slice(0, 14)}…` : conf.name,
      index: idx + 1,
      readiness,
      activity: (conf.messageCount ?? 0) + (conf.taskCount ?? 0) + (conf.fileCount ?? 0),
    };
  });

  return { roleDistribution, timeline };
}

export function getCarouselIndex(current: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  return (((current + delta) % total) + total) % total;
}

export function getCarouselOffsetPercent(
  activeIndex: number,
  totalSlides: number,
  slideWidthPercent: number
): number {
  if (totalSlides <= 1 || slideWidthPercent <= 0) return 0;
  const clampedIdx = Math.max(0, Math.min(activeIndex, totalSlides - 1));
  const maxOffset = Math.max(0, totalSlides * slideWidthPercent - 100);
  return Math.min(clampedIdx * slideWidthPercent, maxOffset);
}

export type CoverflowSlot = 'center' | 'left' | 'right' | 'back';

export function getCoverflowPlacement(
  index: number,
  activeIndex: number,
  totalSlides: number
): CoverflowSlot {
  if (totalSlides <= 1) return 'center';
  const diff = (((index - activeIndex) % totalSlides) + totalSlides) % totalSlides;
  if (diff === 0) return 'center';
  if (diff === 1) return 'right';
  if (diff === totalSlides - 1) return 'left';
  return 'back';
}

export type RosterStatus = 'Present & Voting' | 'Present' | 'Absent';

export const ROSTER_STATUSES: RosterStatus[] = ['Present & Voting', 'Present', 'Absent'];

export interface RosterEntryItem {
  id: string;
  country: string;
  delegateName?: string;
  bloc?: string;
  status: RosterStatus;
  notes?: string;
}

export interface RosterSummary {
  total: number;
  presentAndVoting: number;
  present: number;
  absent: number;
  inRoom: number;
  simpleMajority: number;
  twoThirdsMajority: number;
}

export const STARTER_ROSTER_COUNTRIES: Array<{ country: string; bloc: string; status: RosterStatus }> = [
  { country: 'France', bloc: 'European Bloc', status: 'Present & Voting' },
  { country: 'Brazil', bloc: 'Global South', status: 'Present & Voting' },
  { country: 'Japan', bloc: 'Asia-Pacific', status: 'Present' },
  { country: 'Kenya', bloc: 'African Group', status: 'Present & Voting' },
  { country: 'Norway', bloc: 'Nordic Group', status: 'Present' },
  { country: 'Germany', bloc: 'European Bloc', status: 'Absent' },
];

export function filterRosterEntries(
  entries: RosterEntryItem[],
  searchQuery: string,
  statusFilter: RosterStatus | 'All'
): RosterEntryItem[] {
  const q = searchQuery.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  return entries
    .filter((entry) => {
      if (statusFilter !== 'All' && entry.status !== statusFilter) return false;
      if (tokens.length === 0) return true;
      const haystack = `${entry.country} ${entry.delegateName || ''} ${entry.bloc || ''} ${entry.notes || ''}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    })
    .sort((a, b) => a.country.localeCompare(b.country));
}

export function computeRosterSummary(entries: RosterEntryItem[]): RosterSummary {
  let presentAndVoting = 0;
  let present = 0;
  let absent = 0;

  for (const entry of entries) {
    if (entry.status === 'Present & Voting') presentAndVoting += 1;
    else if (entry.status === 'Present') present += 1;
    else absent += 1;
  }

  const inRoom = presentAndVoting + present;
  const simpleMajority = inRoom > 0 ? Math.floor(inRoom / 2) + 1 : 0;
  const twoThirdsMajority = inRoom > 0 ? Math.ceil((inRoom * 2) / 3) : 0;

  return {
    total: entries.length,
    presentAndVoting,
    present,
    absent,
    inRoom,
    simpleMajority,
    twoThirdsMajority,
  };
}

export function getRosterSubtitle(role: MunRole): string {
  if (role === 'chair') {
    return 'Manage attendee countries, roll-call statuses, bloc groupings, and voting quorum thresholds.';
  }
  if (role === 'oc') {
    return 'Coordinate delegate check-in, attendee country statuses, and room quorum across your conference.';
  }
  return 'View attendee countries, roll-call attendance statuses, and bloc allies across your committee.';
}

export type FeedbackCategory =
  | 'Bug report'
  | 'Feature idea'
  | 'Design & feel'
  | 'AI quality'
  | 'Other';

export const FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'Bug report',
  'Feature idea',
  'Design & feel',
  'AI quality',
  'Other',
];

export interface FeedbackDraft {
  category: FeedbackCategory | '';
  rating: number;
  pageArea: string;
  subject: string;
  message: string;
}

export function validateFeedbackDraft(draft: FeedbackDraft): string | null {
  if (!draft.category || !FEEDBACK_CATEGORIES.includes(draft.category)) {
    return 'Pick a feedback category so we can route your note to the right place.';
  }
  if (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5) {
    return 'Select a quick rating from 1 to 5.';
  }
  const subject = draft.subject.trim();
  if (subject.length < 3) {
    return 'Add a short headline (at least 3 characters).';
  }
  if (subject.length > 120) {
    return 'Keep your headline under 120 characters.';
  }
  const message = draft.message.trim();
  if (message.length < 10) {
    return 'Share at least 10 characters so we know what happened or what you’d love to see.';
  }
  if (message.length > 2000) {
    return 'Please keep your feedback message under 2,000 characters.';
  }
  if (draft.pageArea.trim().length > 60) {
    return 'Page area must be 60 characters or fewer.';
  }
  return null;
}

export function isEmailVerificationRequired(input: {
  emailVerified: boolean;
  providerIds: string[];
}): boolean {
  if (input.emailVerified) return false;
  if (input.providerIds.includes('google.com')) return false;
  return true;
}

export type PdfBlockType = 'heading' | 'subheading' | 'bullet' | 'clause' | 'paragraph' | 'divider' | 'spacer';

export interface PdfBlock {
  type: PdfBlockType;
  text: string;
  marker?: string;
  boldPrefix?: string;
}

export function stripMarkdownInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|\s)\*(?!\s)(.+?)(?<!\s)\*(?=$|[\s.,;:!?])/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function parseDocumentBlocks(rawText: string): PdfBlock[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const blocks: PdfBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (blocks.length > 0 && blocks[blocks.length - 1].type !== 'spacer') {
        blocks.push({ type: 'spacer', text: '' });
      }
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: 'divider', text: '' });
      continue;
    }

    const h1Match = trimmed.match(/^#{1,2}\s+(.+)$/);
    if (h1Match) {
      blocks.push({ type: 'heading', text: stripMarkdownInline(h1Match[1]) });
      continue;
    }

    const h3Match = trimmed.match(/^#{3,6}\s+(.+)$/);
    if (h3Match) {
      blocks.push({ type: 'subheading', text: stripMarkdownInline(h3Match[1]) });
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      const content = bulletMatch[1];
      const boldLead = content.match(/^\*\*(.+?)\*\*[:\s-]*(.*)$/);
      if (boldLead) {
        blocks.push({
          type: 'bullet',
          marker: '•',
          boldPrefix: boldLead[1].trim(),
          text: stripMarkdownInline(boldLead[2]),
        });
      } else {
        blocks.push({
          type: 'bullet',
          marker: '•',
          text: stripMarkdownInline(content),
        });
      }
      continue;
    }

    const clauseMatch = trimmed.match(/^(\d+\.|[a-z]\)|[a-z]\.)\s+(.+)$/i);
    if (clauseMatch) {
      const content = clauseMatch[2];
      const boldLead = content.match(/^\*\*(.+?)\*\*[:\s-]*(.*)$/);
      if (boldLead) {
        blocks.push({
          type: 'clause',
          marker: clauseMatch[1],
          boldPrefix: boldLead[1].trim(),
          text: stripMarkdownInline(boldLead[2]),
        });
      } else {
        blocks.push({
          type: 'clause',
          marker: clauseMatch[1],
          text: stripMarkdownInline(content),
        });
      }
      continue;
    }

    const boldLineMatch = trimmed.match(/^\*\*([^*]+)\*\*[:\s]+(.+)$/);
    if (boldLineMatch) {
      blocks.push({
        type: 'paragraph',
        boldPrefix: boldLineMatch[1].trim(),
        text: stripMarkdownInline(boldLineMatch[2]),
      });
      continue;
    }

    if (/^\*\*[^*]+\*\*$/.test(trimmed)) {
      blocks.push({
        type: 'subheading',
        text: stripMarkdownInline(trimmed),
      });
      continue;
    }

    blocks.push({ type: 'paragraph', text: stripMarkdownInline(trimmed) });
  }

  while (blocks.length > 0 && blocks[blocks.length - 1].type === 'spacer') {
    blocks.pop();
  }

  return blocks;
}

export function buildPdfFilename(conferenceName: string, docTitle: string): string {
  const slugify = (val: string) =>
    val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);

  const confPart = slugify(conferenceName) || 'debatably';
  const titlePart = slugify(docTitle) || 'committee-document';
  return `${confPart}-${titlePart}.pdf`;
}

export type TimerMode = 'gsl' | 'moderated' | 'unmoderated' | 'reply' | 'custom';

export interface TimerPreset {
  id: TimerMode;
  label: string;
  shortLabel: string;
  speakerSeconds: number;
  caucusSeconds: number;
  usesSpeakerTimer: boolean;
  usesCaucusTimer: boolean;
}

export const CHAIR_TIMER_PRESETS: TimerPreset[] = [
  {
    id: 'gsl',
    label: 'General Speakers List',
    shortLabel: 'GSL',
    speakerSeconds: 90,
    caucusSeconds: 0,
    usesSpeakerTimer: true,
    usesCaucusTimer: false,
  },
  {
    id: 'moderated',
    label: 'Moderated Caucus',
    shortLabel: 'Mod Caucus',
    speakerSeconds: 60,
    caucusSeconds: 600,
    usesSpeakerTimer: true,
    usesCaucusTimer: true,
  },
  {
    id: 'unmoderated',
    label: 'Unmoderated Caucus',
    shortLabel: 'Unmod',
    speakerSeconds: 0,
    caucusSeconds: 600,
    usesSpeakerTimer: false,
    usesCaucusTimer: true,
  },
  {
    id: 'reply',
    label: 'Right of Reply',
    shortLabel: 'Reply',
    speakerSeconds: 30,
    caucusSeconds: 0,
    usesSpeakerTimer: true,
    usesCaucusTimer: false,
  },
  {
    id: 'custom',
    label: 'Custom Timer',
    shortLabel: 'Custom',
    speakerSeconds: 120,
    caucusSeconds: 0,
    usesSpeakerTimer: true,
    usesCaucusTimer: false,
  },
];

export type TimerPhase = 'ready' | 'active' | 'warning' | 'expired';

export function isSpeechTimerVisible(role: MunRole): boolean {
  return role === 'chair';
}

export function formatTimerDisplay(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTimerPhase(remainingSeconds: number, totalSeconds: number, running: boolean): TimerPhase {
  if (totalSeconds > 0 && remainingSeconds <= 0) return 'expired';
  if (remainingSeconds > 0 && remainingSeconds <= 15 && (running || remainingSeconds < totalSeconds)) {
    return 'warning';
  }
  if (running) return 'active';
  return 'ready';
}

export interface DualTimerTickInput {
  speakerRemaining: number;
  caucusRemaining: number;
  usesSpeakerTimer: boolean;
  usesCaucusTimer: boolean;
}

export interface DualTimerTickResult {
  speakerRemaining: number;
  caucusRemaining: number;
  speakerExpired: boolean;
  caucusExpired: boolean;
  shouldStop: boolean;
}

export function tickSpeechTimerState(state: DualTimerTickInput): DualTimerTickResult {
  const nextSpeaker = state.usesSpeakerTimer ? Math.max(0, state.speakerRemaining - 1) : state.speakerRemaining;
  const nextCaucus = state.usesCaucusTimer ? Math.max(0, state.caucusRemaining - 1) : state.caucusRemaining;

  const speakerExpired = state.usesSpeakerTimer && state.speakerRemaining > 0 && nextSpeaker === 0;
  const caucusExpired = state.usesCaucusTimer && state.caucusRemaining > 0 && nextCaucus === 0;

  const shouldStop =
    (state.usesSpeakerTimer && nextSpeaker === 0) ||
    (state.usesCaucusTimer && nextCaucus === 0);

  return {
    speakerRemaining: nextSpeaker,
    caucusRemaining: nextCaucus,
    speakerExpired,
    caucusExpired,
    shouldStop,
  };
}

export interface MotionPreset {
  id: string;
  label: string;
  shortLabel: string;
  caucusSeconds: number;
  speakerSeconds: number;
}

export const MODERATED_MOTION_PRESETS: MotionPreset[] = [
  { id: '5-30', label: '5 min · 30s speaking', shortLabel: '5m / 30s', caucusSeconds: 300, speakerSeconds: 30 },
  { id: '10-45', label: '10 min · 45s speaking', shortLabel: '10m / 45s', caucusSeconds: 600, speakerSeconds: 45 },
  { id: '10-60', label: '10 min · 1m speaking', shortLabel: '10m / 1m', caucusSeconds: 600, speakerSeconds: 60 },
  { id: '15-60', label: '15 min · 1m speaking', shortLabel: '15m / 1m', caucusSeconds: 900, speakerSeconds: 60 },
  { id: '15-90', label: '15 min · 1m30s speaking', shortLabel: '15m / 90s', caucusSeconds: 900, speakerSeconds: 90 },
  { id: '20-60', label: '20 min · 1m speaking', shortLabel: '20m / 1m', caucusSeconds: 1200, speakerSeconds: 60 },
];

export function calculateMotionSlots(caucusSeconds: number, speakerSeconds: number): number {
  if (!Number.isFinite(caucusSeconds) || !Number.isFinite(speakerSeconds)) return 0;
  if (caucusSeconds <= 0 || speakerSeconds <= 0) return 0;
  return Math.floor(caucusSeconds / speakerSeconds);
}

export function advanceSpeechQueue(
  queue: string[],
  currentSpeaker: string,
  fallbackCountries: string[] = []
): { nextSpeaker: string; remainingQueue: string[]; finishedSpeaker: string | null } {
  const finished = currentSpeaker.trim() || null;
  if (queue.length > 0) {
    const [head, ...rest] = queue;
    return { nextSpeaker: head, remainingQueue: rest, finishedSpeaker: finished };
  }
  if (fallbackCountries.length > 0) {
    const idx = finished ? fallbackCountries.indexOf(finished) : -1;
    const nextSpeaker = fallbackCountries[(idx + 1) % fallbackCountries.length];
    return { nextSpeaker, remainingQueue: [], finishedSpeaker: finished };
  }
  return { nextSpeaker: finished ?? '', remainingQueue: [], finishedSpeaker: finished };
}

export type MotionChimeTone = 'chime' | 'bell' | 'gavel';

export const MOTION_CHIME_TONES: Array<{ id: MotionChimeTone; label: string; description: string }> = [
  { id: 'bell', label: 'Soft bell', description: 'Warm two-note bell tone' },
  { id: 'chime', label: 'Calm chime', description: 'Gentle rising harmonic chime' },
  { id: 'gavel', label: 'Double gavel', description: 'Two soft wooden tap pulses' },
];

export function shouldPlayMotionZeroChime(input: {
  caucusExpired: boolean;
  soundOn: boolean;
  motionChimeEnabled: boolean;
  usesCaucusTimer: boolean;
}): boolean {
  return Boolean(input.caucusExpired && input.soundOn && input.motionChimeEnabled && input.usesCaucusTimer);
}

export interface SpeechPresetTemplate {
  id: string;
  role: MunRole;
  title: string;
  durationSeconds: number;
  timerMode?: TimerMode;
  summary: string;
  script: string;
  assistantPrompt: string;
}

export const SPEECH_PRESET_TEMPLATES: SpeechPresetTemplate[] = [
  // Chair / Dais presets
  {
    id: 'chair-opening',
    role: 'chair',
    title: 'Opening Dais Welcome',
    durationSeconds: 90,
    timerMode: 'gsl',
    summary: 'Warm start setting quorum, etiquette, and speakers list flow.',
    script:
      'Honorable delegates, welcome to [Committee]. Quorum has been established, and the floor is now open for the General Speakers List with a speaking time of 90 seconds. Please raise your placards clearly, keep remarks diplomatic, and yield back to the Chair when finished.',
    assistantPrompt:
      'Write a warm 90-second opening dais welcome speech for my committee covering quorum, speaking order, and respectful debate etiquette.',
  },
  {
    id: 'chair-mod-intro',
    role: 'chair',
    title: 'Moderated Caucus Intro',
    durationSeconds: 60,
    timerMode: 'moderated',
    summary: 'Call a passing motion cleanly with total time, speaking limit, and topic.',
    script:
      'The motion for a [Total]-minute moderated caucus with a [Limit]-second speaking time on the topic of [Topic] has passed. Delegates wishing to be recognized, please raise your placards now. The Chair will note the first speakers and begin the motion countdown.',
    assistantPrompt:
      'Write a crisp chair announcement introducing a moderated caucus motion with timing reminders and clear placard protocol.',
  },
  {
    id: 'chair-unmod-wrap',
    role: 'chair',
    title: 'Unmod Wrap-Up & Return',
    durationSeconds: 60,
    timerMode: 'unmoderated',
    summary: 'Calmly call delegates back to seats after an unmoderated caucus.',
    script:
      'Delegates, unmoderated caucus time has elapsed. Thank you for your collaboration—please return to your seats, lower side conversations, and bring your working papers to order so the committee can entertain points or motions on the floor.',
    assistantPrompt:
      'Write a polite, firm 30-second chair script bringing delegates back from an unmoderated caucus into formal debate.',
  },
  {
    id: 'chair-decorum',
    role: 'chair',
    title: 'Time Elapsed & Decorum',
    durationSeconds: 30,
    timerMode: 'reply',
    summary: 'Diplomatic reminder when speaking time ends or debate drifts personal.',
    script:
      'Thank you, delegate—your time has elapsed, please wrap up your final sentence. The dais also kindly reminds all delegations to keep remarks in the third person and directed toward policy rather than fellow delegates.',
    assistantPrompt:
      'Draft two diplomatic chair scripts: one for gently cutting off a speaker at time elapsed, and one for reminding the room of third-person decorum.',
  },
  {
    id: 'chair-ror',
    role: 'chair',
    title: 'Right of Reply Ruling',
    durationSeconds: 30,
    timerMode: 'reply',
    summary: 'Clear explanation before granting a 30-second right of reply.',
    script:
      'The dais has received a written Right of Reply citing a direct reference to national sovereignty. This request is granted for 30 seconds. There is no right of reply to a right of reply—the floor now recognizes [Country].',
    assistantPrompt:
      'Write a clear, fair dais ruling script for granting or declining a Right of Reply under UNA-USA rules.',
  },
  {
    id: 'chair-closing',
    role: 'chair',
    title: 'Closing Session Remarks',
    durationSeconds: 90,
    timerMode: 'gsl',
    summary: 'Wrap up committee weekend with gratitude and constructive feedback.',
    script:
      'Delegates, thank you for a thoughtful, collaborative session in [Committee]. Over the past days you built strong resolutions, negotiated across blocs, and treated every room member with respect. The Chair entertains a motion to adjourn debate.',
    assistantPrompt:
      'Write an encouraging 90-second closing chair speech thanking delegates for collaboration and highlighting what strong diplomacy looks like.',
  },
  // Delegate presets
  {
    id: 'del-opening-hook',
    role: 'delegate',
    title: '60s Opening Hook',
    durationSeconds: 60,
    summary: 'Hook, country stance, one concrete statistic, and call to action.',
    script:
      'Honorable Chair, fellow delegates: [Hook about the urgency of the issue]. For [Country], this challenge is not abstract—it shapes [specific impact]. Today we call on this committee to focus on three practical steps: [Point 1], [Point 2], and [Point 3]. Thank you—I yield to the Chair.',
    assistantPrompt:
      'Write a compelling 60-second opening GSL speech for my assigned country with a memorable hook, clear policy stance, and call to collaborate.',
  },
  {
    id: 'del-mod-point',
    role: 'delegate',
    title: 'Moderated Caucus Point',
    durationSeconds: 45,
    summary: 'Sharp single-argument intervention for fast moderated caucuses.',
    script:
      'Thank you, Chair. On the topic of [Subtopic], [Country] believes the committee must address [core bottleneck]. Rather than broad pledges, we propose [specific mechanism] funded and tracked through [body]. We welcome co-sponsors from all regional blocs.',
    assistantPrompt:
      'Draft a focused 45-second moderated caucus speech making one sharp policy proposal and inviting bloc allies to merge ideas.',
  },
  {
    id: 'del-res-pitch',
    role: 'delegate',
    title: 'Draft Resolution Pitch',
    durationSeconds: 90,
    summary: 'Introduce your bloc draft resolution with funding and feasibility.',
    script:
      'Honorable Chair, delegates: Working Paper [Code] bridges perspectives from [Blocs] around three pillars: prevention, transparent monitoring, and equitable financing. Unlike competing drafts, Clause [X] ensures developing states receive technical support without undue burden. We urge the committee to vote in favor.',
    assistantPrompt:
      'Write a persuasive 90-second speech introducing our bloc draft resolution, emphasizing feasibility, inclusivity, and key operative clauses.',
  },
  {
    id: 'del-ror',
    role: 'delegate',
    title: 'Right of Reply Rebuttal',
    durationSeconds: 30,
    summary: 'Calm, factual 30-second correction without losing diplomatic poise.',
    script:
      'Thank you, Chair. [Country] rises to clarify a factual misstatement made by [Referring State]. Our government remains committed to [treaty/principle], and our official record reflects [concise fact]. We invite constructive policy debate going forward.',
    assistantPrompt:
      'Draft a calm, diplomatic 30-second Right of Reply rebutting a factual inaccuracy while maintaining formal UN poise.',
  },
  // OC presets
  {
    id: 'oc-morning-brief',
    role: 'oc',
    title: 'Morning Check-In Brief',
    durationSeconds: 60,
    summary: 'Fast staff huddle covering rooms, badges, AV, and crisis runners.',
    script:
      'Good morning, team! Before delegates arrive at [Time]: registration opens at [Desk], AV checks are live in [Rooms], and runners please confirm placard stacks with every dais. Flag any room hiccups in the backroom log right away.',
    assistantPrompt:
      'Write a crisp 60-second morning staff briefing script for my Organizing Committee team covering doors, AV, placards, and escalation.',
  },
  {
    id: 'oc-crisis-update',
    role: 'oc',
    title: 'Crisis Update Announcement',
    durationSeconds: 45,
    summary: 'Urgent backroom breaking update ready to read aloud in committee.',
    script:
      'Delegates, attention please—the Crisis Backroom is releasing an urgent update as of [Time]. [Summarize event in 2 factual sentences]. Your next directives should account for this development. Committee remains in session.',
    assistantPrompt:
      'Write a concise, dramatic 45-second breaking crisis announcement script for our OC backroom to deliver on the committee floor.',
  },
];

export function getSpeechPresetsForRole(role: MunRole): SpeechPresetTemplate[] {
  return SPEECH_PRESET_TEMPLATES.filter((t) => t.role === role);
}

/** Allow only http/https external links to prevent javascript:/data: injection. */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/** Safely parse JSON text that may be wrapped in markdown code fences. */
export function extractJsonObject<T>(raw: string | undefined | null, fallback: T): T {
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
