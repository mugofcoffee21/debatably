import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countResourcesByCategory,
  filterPublicResources,
  getResourceDomainLabel,
  isValidResourceCategory,
  parseSavedResourceIds,
  type PublicResource,
} from './resourcesLogic';

const SAMPLE_RESOURCES: PublicResource[] = [
  {
    id: 'un-1',
    title: 'Universal Declaration of Human Rights',
    category: 'un_resolutions',
    sourceName: 'United Nations',
    url: 'https://www.un.org/en/about-us/universal-declaration-of-human-rights',
    description: 'Landmark General Assembly resolution.',
    referenceCode: 'A/RES/217(III)',
    yearLabel: '1948',
  },
  {
    id: 'ec-1',
    title: 'Economic Survey of India',
    category: 'economic_surveys',
    sourceName: 'Ministry of Finance, India',
    url: 'https://www.indiabudget.gov.in/economicsurvey/',
    description: 'Annual review of India macroeconomic performance.',
    yearLabel: 'Annual',
  },
  {
    id: 'df-1',
    title: 'r/MUN Public Forum',
    category: 'debate_forums',
    sourceName: 'Reddit Forum',
    url: 'https://www.reddit.com/r/MUN/',
    description: 'Public delegate and chair forum.',
  },
];

test('isValidResourceCategory validates only the 6 supported categories', () => {
  assert.equal(isValidResourceCategory('un_resolutions'), true);
  assert.equal(isValidResourceCategory('economic_surveys'), true);
  assert.equal(isValidResourceCategory('debate_forums'), true);
  assert.equal(isValidResourceCategory('invalid'), false);
  assert.equal(isValidResourceCategory(null), false);
});

test('filterPublicResources filters by category, search query, and saved reading list', () => {
  assert.equal(
    filterPublicResources(SAMPLE_RESOURCES, { category: 'un_resolutions', query: '' }).length,
    1
  );
  assert.equal(
    filterPublicResources(SAMPLE_RESOURCES, { category: 'all', query: 'A/RES/217' })[0]?.id,
    'un-1'
  );
  assert.equal(
    filterPublicResources(SAMPLE_RESOURCES, { category: 'all', query: 'macroeconomic' })[0]?.id,
    'ec-1'
  );
  assert.equal(
    filterPublicResources(SAMPLE_RESOURCES, {
      category: 'all',
      query: '',
      savedOnly: true,
      savedIds: new Set(['df-1']),
    }).length,
    1
  );
});

test('countResourcesByCategory tallies every category cleanly', () => {
  const counts = countResourcesByCategory(SAMPLE_RESOURCES);
  assert.equal(counts.un_resolutions, 1);
  assert.equal(counts.economic_surveys, 1);
  assert.equal(counts.debate_forums, 1);
  assert.equal(counts.un_agencies, 0);
});

test('parseSavedResourceIds and getResourceDomainLabel handle valid and malformed input', () => {
  assert.deepEqual(parseSavedResourceIds('["un-1", 42, "", "ec-1"]'), ['un-1', 'ec-1']);
  assert.deepEqual(parseSavedResourceIds('not-json'), []);
  assert.equal(getResourceDomainLabel('https://www.un.org/en/mun'), 'un.org');
  assert.equal(getResourceDomainLabel('invalid-url'), '');
});
