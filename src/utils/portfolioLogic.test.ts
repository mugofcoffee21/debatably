import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrowthTrajectory,
  computePortfolioStats,
  extractPortfolioYears,
  filterAndSortPortfolioEntries,
  groupEntriesForResume,
  validatePortfolioDraft,
  type PortfolioEntry,
} from './portfolioLogic';

const SAMPLE_ENTRIES: PortfolioEntry[] = [
  {
    id: '1',
    ownerUid: 'u1',
    title: 'Best Delegate',
    category: 'award',
    conferenceName: 'DSMUN',
    dateIso: '2026-08-19',
    committee: 'UNSC',
    role: 'delegate',
    summary: 'Authored primary draft resolution.',
  },
  {
    id: '2',
    ownerUid: 'u1',
    title: 'Best Position Paper',
    category: 'position_paper',
    conferenceName: 'DSMUN',
    dateIso: '2026-08-19',
    committee: 'UNSC',
    role: 'delegate',
  },
  {
    id: '3',
    ownerUid: 'u1',
    title: 'Chair Note on Diplomacy',
    category: 'appreciation',
    conferenceName: 'HMUN India',
    dateIso: '2026-09-12',
    role: 'delegate',
  },
  {
    id: '4',
    ownerUid: 'u1',
    title: 'Secretariat Mentor Contact',
    category: 'lead',
    conferenceName: 'IITB MUN',
    dateIso: '2026-10-03',
    role: 'oc',
    leadContact: 'Faculty Coordinator',
    leadStatus: 'connected',
  },
  {
    id: '5',
    ownerUid: 'u1',
    title: 'Opening Speech Recording',
    category: 'link',
    conferenceName: 'IITB MUN',
    dateIso: '2026-10-04',
    role: 'chair',
    externalUrl: 'https://example.com/speech',
  },
];

test('validatePortfolioDraft enforces blueprint bounds and safe URL schemes', () => {
  assert.equal(
    validatePortfolioDraft({
      title: 'Best Delegate',
      category: 'award',
      conferenceName: 'DSMUN',
      dateIso: '2026-08-19',
      committee: 'UNSC',
      role: 'delegate',
      summary: 'Led the bloc.',
      externalUrl: 'https://example.com/cert',
      leadContact: '',
      leadStatus: 'open',
    }),
    null
  );
  assert.ok(
    validatePortfolioDraft({
      title: 'A',
      category: 'award',
      conferenceName: 'DSMUN',
      dateIso: '2026-08-19',
      committee: '',
      role: 'delegate',
      summary: '',
      externalUrl: '',
      leadContact: '',
      leadStatus: 'open',
    })
  );
  assert.ok(
    validatePortfolioDraft({
      title: 'Speech Clip',
      category: 'link',
      conferenceName: 'DSMUN',
      dateIso: '2026-08-19',
      committee: '',
      role: 'delegate',
      summary: '',
      externalUrl: 'javascript:alert(1)',
      leadContact: '',
      leadStatus: 'open',
    })
  );
});

test('computePortfolioStats tallies categories, unique conferences, and lead statuses accurately', () => {
  const stats = computePortfolioStats(SAMPLE_ENTRIES);
  assert.equal(stats.totalEntries, 5);
  assert.equal(stats.awardsCount, 1);
  assert.equal(stats.papersCount, 1);
  assert.equal(stats.appreciationsCount, 1);
  assert.equal(stats.leadsCount, 1);
  assert.equal(stats.linksCount, 1);
  assert.equal(stats.conferencesCount, 3);
  assert.equal(stats.connectedLeadsCount, 1);
  assert.equal(stats.openLeadsCount, 0);
});

test('buildGrowthTrajectory computes monthly cumulative counts and weighted growth', () => {
  assert.deepEqual(buildGrowthTrajectory([]), []);
  const pts = buildGrowthTrajectory(SAMPLE_ENTRIES);
  assert.equal(pts.length, 3);
  assert.equal(pts[0].cumulativeEntries, 2);
  assert.equal(pts[0].cumulativeWeighted, 7); // award (4) + paper (3)
  assert.equal(pts[1].cumulativeEntries, 3);
  assert.equal(pts[1].cumulativeWeighted, 9); // + appreciation (2)
  assert.equal(pts[2].cumulativeEntries, 5);
  assert.equal(pts[2].cumulativeWeighted, 11); // + lead (1) + link (1)
});

test('filterAndSortPortfolioEntries, extractPortfolioYears, and groupEntriesForResume work cleanly', () => {
  const onlyAwards = filterAndSortPortfolioEntries(SAMPLE_ENTRIES, { category: 'award' });
  assert.equal(onlyAwards.length, 1);
  assert.equal(onlyAwards[0].title, 'Best Delegate');

  const searchRes = filterAndSortPortfolioEntries(SAMPLE_ENTRIES, { query: 'speech' });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].id, '5');

  const years = extractPortfolioYears(SAMPLE_ENTRIES);
  assert.deepEqual(years, ['2026']);

  const groups = groupEntriesForResume(SAMPLE_ENTRIES);
  assert.equal(groups.length, 5);
  assert.equal(groups[0].category.id, 'award');
});
