import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateQuestionnaireStep,
  searchMessagesByQuery,
  formatDateDDMMYY,
  formatDateDDMMYYYY,
  isIndiaLocality,
  sortDirectoryConferences,
  buildAnalyticsSeries,
  getCarouselIndex,
  getCarouselOffsetPercent,
  getCoverflowPlacement,
  filterRosterEntries,
  computeRosterSummary,
  getRosterSubtitle,
  validateFeedbackDraft,
  isEmailVerificationRequired,
  parseDocumentBlocks,
  buildPdfFilename,
  isSpeechTimerVisible,
  formatTimerDisplay,
  getTimerPhase,
  tickSpeechTimerState,
  MODERATED_MOTION_PRESETS,
  calculateMotionSlots,
  advanceSpeechQueue,
  MOTION_CHIME_TONES,
  shouldPlayMotionZeroChime,
  getSpeechPresetsForRole,
  sanitizeExternalUrl,
  extractJsonObject,
  type QuestionnaireDraft,
  type ChatMessageItem,
  type DirectoryItem,
  type RosterEntryItem,
} from './munLogic';

const baseDraft: QuestionnaireDraft = {
  name: 'Yale MUN LII',
  role: 'delegate',
  committeeName: 'DISEC',
  countryOrPerson: 'Norway',
  delegateName: 'Maya Lin',
  ocPosition: '',
  ocTeam: '',
  countries: [],
  notes: '',
  accentColor: '#1F5BFF',
  density: 'comfortable',
  displayName: 'Maya Lin',
  motto: 'Brief, bold, diplomatic.',
  conferenceDate: '2027-01-22',
  initialTaskTitle: '',
};

test('validateQuestionnaireStep validates conference name and role branching', () => {
  assert.ok(validateQuestionnaireStep(1, { ...baseDraft, name: 'A' }));
  assert.equal(validateQuestionnaireStep(1, baseDraft), null);

  assert.ok(validateQuestionnaireStep(2, { ...baseDraft, role: '' }));
  assert.equal(validateQuestionnaireStep(2, baseDraft), null);

  assert.ok(validateQuestionnaireStep(3, { ...baseDraft, countryOrPerson: '' }));
  assert.equal(validateQuestionnaireStep(3, baseDraft), null);

  assert.ok(
    validateQuestionnaireStep(3, {
      ...baseDraft,
      role: 'chair',
      committeeName: 'UNSC',
      countries: [],
    })
  );
  assert.equal(
    validateQuestionnaireStep(3, {
      ...baseDraft,
      role: 'chair',
      committeeName: 'UNSC',
      countries: ['France', 'Kenya'],
    }),
    null
  );
});

test('searchMessagesByQuery filters by word, phrase, and docType', () => {
  const msgs: ChatMessageItem[] = [
    { id: '1', sender: 'user', text: 'Draft a position paper on autonomous drones for Norway' },
    { id: '2', sender: 'assistant', text: 'Operative Clause 1 urges transparency...', docType: 'Draft Resolution' },
    { id: '3', sender: 'assistant', text: 'Venue logistics checklist for Opening Ceremony' },
  ];
  assert.equal(searchMessagesByQuery(msgs, 'norway drones').length, 1);
  assert.equal(searchMessagesByQuery(msgs, 'resolution').length, 1);
  assert.equal(searchMessagesByQuery(msgs, '').length, 3);
});

test('sortDirectoryConferences filters and sorts cleanly', () => {
  const list: DirectoryItem[] = [
    { id: 'a', name: 'HMUN', locality: 'Boston, USA', dateIso: '2027-01-28', committee: 'UNSC' },
    { id: 'b', name: 'THIMUN', locality: 'The Hague, Netherlands', dateIso: '2027-01-25', committee: 'GA1 DISEC' },
    { id: 'c', name: 'YMUN', locality: 'New Haven, USA', dateIso: '2027-01-21', committee: 'ECOSOC' },
  ];
  const usaOnly = sortDirectoryConferences(list, 'date', 'USA', '');
  assert.equal(usaOnly.length, 2);
  assert.equal(usaOnly[0].name, 'YMUN');

  const byLocality = sortDirectoryConferences(list, 'locality', '', '');
  assert.equal(byLocality[0].locality, 'Boston, USA');
});

test('buildAnalyticsSeries computes role counts and bounded readiness', () => {
  const { roleDistribution, timeline } = buildAnalyticsSeries([
    { id: '1', name: 'YMUN', role: 'delegate', accentColor: '#1F5BFF', density: 'comfortable', messageCount: 4, fileCount: 2, taskCount: 0 },
    { id: '2', name: 'BMUN', role: 'chair', accentColor: '#1F5BFF', density: 'compact', messageCount: 6, fileCount: 3, taskCount: 2 },
  ]);
  assert.equal(roleDistribution.length, 2);
  assert.equal(timeline.length, 2);
  assert.ok(timeline[0].readiness <= 98 && timeline[0].readiness >= 42);
});

test('carousel helpers wrap indices, clamp offset, and compute coverflow slots', () => {
  assert.equal(getCarouselIndex(0, -1, 4), 3);
  assert.equal(getCarouselIndex(3, 1, 4), 0);
  assert.equal(getCarouselIndex(1, 2, 4), 3);

  assert.equal(getCarouselOffsetPercent(0, 4, 62), 0);
  assert.equal(getCarouselOffsetPercent(1, 4, 62), 62);
  assert.equal(getCarouselOffsetPercent(3, 4, 62), 148);
  assert.equal(getCarouselOffsetPercent(2, 4, 100), 200);

  assert.equal(getCoverflowPlacement(0, 0, 4), 'center');
  assert.equal(getCoverflowPlacement(1, 0, 4), 'right');
  assert.equal(getCoverflowPlacement(3, 0, 4), 'left');
  assert.equal(getCoverflowPlacement(2, 0, 4), 'back');
});

test('filterRosterEntries filters by query and status and sorts alphabetically', () => {
  const roster: RosterEntryItem[] = [
    { id: '1', country: 'Norway', delegateName: 'Maya Lin', bloc: 'Nordic', status: 'Present & Voting' },
    { id: '2', country: 'Brazil', delegateName: 'Lucas Costa', bloc: 'Global South', status: 'Present' },
    { id: '3', country: 'Australia', bloc: 'CANZUK', status: 'Absent' },
    { id: '4', country: 'France', delegateName: 'Camille Moreau', bloc: 'European Bloc', status: 'Present & Voting' },
  ];

  const allSorted = filterRosterEntries(roster, '', 'All');
  assert.deepEqual(
    allSorted.map((r) => r.country),
    ['Australia', 'Brazil', 'France', 'Norway']
  );

  const pvOnly = filterRosterEntries(roster, '', 'Present & Voting');
  assert.deepEqual(
    pvOnly.map((r) => r.country),
    ['France', 'Norway']
  );

  const blocSearch = filterRosterEntries(roster, 'global south', 'All');
  assert.equal(blocSearch.length, 1);
  assert.equal(blocSearch[0].country, 'Brazil');

  const delegateSearch = filterRosterEntries(roster, 'maya', 'Present & Voting');
  assert.equal(delegateSearch.length, 1);
  assert.equal(delegateSearch[0].country, 'Norway');
});

test('computeRosterSummary computes attendance counts and MUN voting majorities', () => {
  const empty = computeRosterSummary([]);
  assert.deepEqual(empty, {
    total: 0,
    presentAndVoting: 0,
    present: 0,
    absent: 0,
    inRoom: 0,
    simpleMajority: 0,
    twoThirdsMajority: 0,
  });

  const roster: RosterEntryItem[] = [
    { id: '1', country: 'France', status: 'Present & Voting' },
    { id: '2', country: 'Brazil', status: 'Present & Voting' },
    { id: '3', country: 'Kenya', status: 'Present & Voting' },
    { id: '4', country: 'Norway', status: 'Present' },
    { id: '5', country: 'Japan', status: 'Present' },
    { id: '6', country: 'Germany', status: 'Absent' },
  ];
  const summary = computeRosterSummary(roster);
  assert.equal(summary.total, 6);
  assert.equal(summary.presentAndVoting, 3);
  assert.equal(summary.present, 2);
  assert.equal(summary.absent, 1);
  assert.equal(summary.inRoom, 5);
  assert.equal(summary.simpleMajority, 3);
  assert.equal(summary.twoThirdsMajority, 4);
});

test('getRosterSubtitle returns distinct role-appropriate descriptions for chair, oc, and delegate', () => {
  const chairText = getRosterSubtitle('chair');
  const ocText = getRosterSubtitle('oc');
  const delegateText = getRosterSubtitle('delegate');
  assert.ok(chairText.length > 0 && ocText.length > 0 && delegateText.length > 0);
  assert.notEqual(chairText, ocText);
  assert.notEqual(ocText, delegateText);
  assert.ok(ocText.toLowerCase().includes('check-in'));
});

test('validateFeedbackDraft checks category, rating, subject, and message bounds', () => {
  assert.ok(
    validateFeedbackDraft({
      category: '',
      rating: 4,
      pageArea: 'Home',
      subject: 'Great vibe',
      message: 'Love the calm ombre palette and new fonts!',
    })
  );
  assert.ok(
    validateFeedbackDraft({
      category: 'Design & feel',
      rating: 0,
      pageArea: 'Home',
      subject: 'Great vibe',
      message: 'Love the calm ombre palette and new fonts!',
    })
  );
  assert.ok(
    validateFeedbackDraft({
      category: 'Bug report',
      rating: 2,
      pageArea: 'Workspace',
      subject: 'Hi',
      message: 'Too short headline test message.',
    })
  );
  assert.ok(
    validateFeedbackDraft({
      category: 'Bug report',
      rating: 3,
      pageArea: 'Workspace',
      subject: 'Broken button',
      message: 'Short',
    })
  );
  assert.equal(
    validateFeedbackDraft({
      category: 'Feature idea',
      rating: 5,
      pageArea: 'Committee Roster',
      subject: 'Export roster to PDF',
      message: 'Would love a clean one-click printable sheet for our chair dais.',
    }),
    null
  );
});

test('isEmailVerificationRequired allows verified and Google accounts and gates unverified email logins', () => {
  assert.equal(
    isEmailVerificationRequired({ emailVerified: true, providerIds: ['password'] }),
    false
  );
  assert.equal(
    isEmailVerificationRequired({ emailVerified: false, providerIds: ['google.com'] }),
    false
  );
  assert.equal(
    isEmailVerificationRequired({ emailVerified: false, providerIds: ['password'] }),
    true
  );
});

test('parseDocumentBlocks parses headings, bullets, operative clauses, dividers, and inline markdown', () => {
  const sample = [
    '# Position Paper: Norway',
    '',
    '### Topic Background',
    'Norway **strongly supports** international transparency.',
    '- **Goal:** Reduce autonomous weapons risk.',
    '1. Calls upon Member States to publish review protocols;',
    '---',
    'Works cited go here.',
  ].join('\n');

  const blocks = parseDocumentBlocks(sample);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].text, 'Position Paper: Norway');
  assert.equal(blocks[1].type, 'spacer');
  assert.equal(blocks[2].type, 'subheading');
  assert.equal(blocks[3].type, 'paragraph');
  assert.equal(blocks[3].text, 'Norway strongly supports international transparency.');
  assert.equal(blocks[4].type, 'bullet');
  assert.equal(blocks[4].boldPrefix, 'Goal:');
  assert.equal(blocks[5].type, 'clause');
  assert.equal(blocks[5].marker, '1.');
  assert.equal(blocks[6].type, 'divider');
  assert.equal(blocks[7].type, 'paragraph');
});

test('buildPdfFilename produces safe lowercase slugified pdf names', () => {
  assert.equal(
    buildPdfFilename('Yale MUN LII!', 'Norway — Position Paper'),
    'yale-mun-lii-norway-position-paper.pdf'
  );
  assert.equal(buildPdfFilename('   ', ''), 'debatably-committee-document.pdf');
});

test('Chair speech timer helpers restrict visibility to chairs and manage dual countdowns', () => {
  assert.equal(isSpeechTimerVisible('chair'), true);
  assert.equal(isSpeechTimerVisible('delegate'), false);
  assert.equal(isSpeechTimerVisible('oc'), false);

  assert.equal(formatTimerDisplay(90), '01:30');
  assert.equal(formatTimerDisplay(5), '00:05');
  assert.equal(formatTimerDisplay(-12), '00:00');
  assert.equal(formatTimerDisplay(615), '10:15');

  assert.equal(getTimerPhase(60, 60, false), 'ready');
  assert.equal(getTimerPhase(45, 60, true), 'active');
  assert.equal(getTimerPhase(12, 60, true), 'warning');
  assert.equal(getTimerPhase(0, 60, true), 'expired');

  const mid = tickSpeechTimerState({
    speakerRemaining: 10,
    caucusRemaining: 120,
    usesSpeakerTimer: true,
    usesCaucusTimer: true,
  });
  assert.equal(mid.speakerRemaining, 9);
  assert.equal(mid.caucusRemaining, 119);
  assert.equal(mid.shouldStop, false);

  const endSpeaker = tickSpeechTimerState({
    speakerRemaining: 1,
    caucusRemaining: 100,
    usesSpeakerTimer: true,
    usesCaucusTimer: true,
  });
  assert.equal(endSpeaker.speakerRemaining, 0);
  assert.equal(endSpeaker.caucusRemaining, 99);
  assert.equal(endSpeaker.speakerExpired, true);
  assert.equal(endSpeaker.shouldStop, true);
});

test('sanitizeExternalUrl blocks unsafe schemes and preserves valid http/https URLs', () => {
  assert.equal(sanitizeExternalUrl('https://example.org/mun'), 'https://example.org/mun');
  assert.equal(sanitizeExternalUrl('http://example.org/info'), 'http://example.org/info');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('not-a-url'), null);
  assert.equal(sanitizeExternalUrl(''), null);
});

test('extractJsonObject strips markdown code fences and falls back cleanly on invalid JSON', () => {
  assert.deepEqual(
    extractJsonObject('```json\n{"headline":"Ready","score":88}\n```', { headline: '', score: 0 }),
    { headline: 'Ready', score: 88 }
  );
  assert.deepEqual(
    extractJsonObject('not json at all', { conferences: [] }),
    { conferences: [] }
  );
  assert.deepEqual(extractJsonObject('', { ok: true }), { ok: true });
});

test('motion presets, slot calculation, and speech queue advancement behave accurately', () => {
  assert.ok(MODERATED_MOTION_PRESETS.length >= 4);
  assert.equal(calculateMotionSlots(600, 60), 10);
  assert.equal(calculateMotionSlots(600, 45), 13);
  assert.equal(calculateMotionSlots(300, 30), 10);
  assert.equal(calculateMotionSlots(0, 60), 0);
  assert.equal(calculateMotionSlots(600, 0), 0);

  const popped = advanceSpeechQueue(['Brazil', 'Kenya'], 'Norway', ['France', 'Norway', 'Japan']);
  assert.deepEqual(popped, {
    nextSpeaker: 'Brazil',
    remainingQueue: ['Kenya'],
    finishedSpeaker: 'Norway',
  });

  const fallback = advanceSpeechQueue([], 'Norway', ['France', 'Norway', 'Japan']);
  assert.deepEqual(fallback, {
    nextSpeaker: 'Japan',
    remainingQueue: [],
    finishedSpeaker: 'Norway',
  });
});

test('motion-zero chime gating and speech preset templates cover every role', () => {
  assert.equal(MOTION_CHIME_TONES.length, 3);
  assert.equal(
    shouldPlayMotionZeroChime({
      caucusExpired: true,
      soundOn: true,
      motionChimeEnabled: true,
      usesCaucusTimer: true,
    }),
    true
  );
  assert.equal(
    shouldPlayMotionZeroChime({
      caucusExpired: true,
      soundOn: true,
      motionChimeEnabled: false,
      usesCaucusTimer: true,
    }),
    false
  );
  assert.equal(
    shouldPlayMotionZeroChime({
      caucusExpired: true,
      soundOn: false,
      motionChimeEnabled: true,
      usesCaucusTimer: true,
    }),
    false
  );
  assert.ok(getSpeechPresetsForRole('chair').length >= 4);
  assert.ok(getSpeechPresetsForRole('delegate').length >= 3);
  assert.ok(getSpeechPresetsForRole('oc').length >= 2);
});

test('formatDateDDMMYY formats ISO, slash, and prose dates strictly as DDMMYY', () => {
  assert.equal(formatDateDDMMYY('2027-01-28'), '280127');
  assert.equal(formatDateDDMMYY('2026-11-05'), '051126');
  assert.equal(formatDateDDMMYY('05/03/2027'), '050327');
  assert.equal(formatDateDDMMYY('January 16, 2027'), '160127');
  assert.equal(formatDateDDMMYY('14 February 2027'), '140227');
  assert.equal(formatDateDDMMYY('March 2027'), '010327');
  assert.equal(formatDateDDMMYY('280127'), '280127');
  assert.equal(formatDateDDMMYY(''), 'TBD');
});

test('formatDateDDMMYYYY formats ISO, compact, slash, and prose dates as DD-MM-YYYY', () => {
  assert.equal(formatDateDDMMYYYY('2027-01-28'), '28-01-2027');
  assert.equal(formatDateDDMMYYYY('2026-11-05'), '05-11-2026');
  assert.equal(formatDateDDMMYYYY('05/03/2027'), '05-03-2027');
  assert.equal(formatDateDDMMYYYY('January 16, 2027'), '16-01-2027');
  assert.equal(formatDateDDMMYYYY('14 February 2027'), '14-02-2027');
  assert.equal(formatDateDDMMYYYY('March 2027'), '01-03-2027');
  assert.equal(formatDateDDMMYYYY('280127'), '28-01-2027');
  assert.equal(formatDateDDMMYYYY('14-08-2026'), '14-08-2026');
  assert.equal(formatDateDDMMYYYY(''), 'TBD');
});

test('isIndiaLocality and sortDirectoryConferences prioritize India and personalized matches', () => {
  assert.equal(isIndiaLocality('Mumbai, India'), true);
  assert.equal(isIndiaLocality('Dehradun, Uttarakhand'), true);
  assert.equal(isIndiaLocality('Boston, USA'), false);

  const list: DirectoryItem[] = [
    { id: '1', name: 'HMUN', locality: 'Boston, USA', dateIso: '2026-08-01', committee: 'UNSC / DISEC' },
    { id: '2', name: 'IITB MUN', locality: 'Mumbai, India', dateIso: '2026-10-16', committee: 'UNSC / AIPPM' },
    { id: '3', name: 'CULMUN', locality: 'Bengaluru, India', dateIso: '2027-01-22', committee: 'WHO / Crisis' },
  ];

  const indiaFirst = sortDirectoryConferences(list, 'date', '', '', { indiaFirst: true });
  assert.equal(indiaFirst[0].name, 'IITB MUN');
  assert.equal(indiaFirst[1].name, 'CULMUN');
  assert.equal(indiaFirst[2].name, 'HMUN');

  const personalized = sortDirectoryConferences(list, 'date', '', '', {
    indiaFirst: true,
    personalized: true,
    preferredCommittees: ['Crisis'],
  });
  assert.equal(personalized[0].name, 'CULMUN');
});

