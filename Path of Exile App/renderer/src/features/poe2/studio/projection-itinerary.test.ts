import test from 'node:test';
import assert from 'node:assert/strict';
import type { Poe2ItemRequirementInput, Poe2RequirementResult } from '../../../../../calculation-engine/poe2/model.ts';
import { projectionRequirements } from './projection-model.ts';
import { buildItinerary, itineraryHtml, itineraryMarkdown, type ItineraryDocument } from './projection-itinerary.ts';

const input: Poe2ItemRequirementInput[] = [
  { sourceId: 'met', slot: 'helmet', requiredLevel: 10, requirementsKnown: true },
  { sourceId: 'attribute', slot: 'boots', requiredLevel: 10, requiredAttributes: { strength: 40 }, requirementsKnown: true },
  { sourceId: 'later', slot: 'active-gem', requiredLevel: 30, requirementsKnown: true },
  { sourceId: 'gap', slot: 'support-gem', requirementsKnown: false },
];
const results: Poe2RequirementResult[] = [
  { sourceId: 'met', slot: 'helmet', status: 'met', deficits: {}, reasons: [] },
  { sourceId: 'attribute', slot: 'boots', status: 'unmet', deficits: { strength: 5 }, reasons: ['Strength unmet'] },
  { sourceId: 'later', slot: 'active-gem', status: 'unmet', deficits: { level: 10 }, reasons: [] },
  { sourceId: 'gap', slot: 'support-gem', status: 'unknown', deficits: {}, reasons: ['Source unavailable'] },
];

test('itinerary groups current blockers, upcoming level thresholds and gaps without claiming eligibility', () => {
  const requirements = projectionRequirements(input, results, 20);
  const itinerary = buildItinerary(requirements, 20, true, [], row => row.sourceId);
  assert.deepEqual(itinerary.groups.map(group => group.id), ['now', 'level-30', 'unknown']);
  assert.equal(itinerary.nextLevel, 30);
  assert.equal(itinerary.gaps, 1);
  assert.equal(itinerary.entries.length, 3);
  assert.equal(itinerary.entries.find(row => row.title === 'attribute')?.details.includes('strength 5'), true);
  const reviewed = buildItinerary(requirements, 20, true, [itinerary.entries[0].key], row => row.sourceId);
  assert.equal(reviewed.completed, 1);
  assert.equal(reviewed.blockers, itinerary.blockers);
  assert.equal(buildItinerary(requirements, 20, false, [], row => row.sourceId).entries.length, 4);
});

test('printable itinerary and Markdown preserve review states and safely escape source names', () => {
  const malicious = '<script>evil()</script>';
  const itinerary = buildItinerary(projectionRequirements(input, results, 20), 20, true, [], () => malicious);
  const doc: ItineraryDocument = { activeName: malicious, targetName: 'Test build', gear: true, skills: false, level: 20, weaponSet: 1, blockersOnly: true, groups: itinerary.groups };
  const html = itineraryHtml(doc);
  assert.match(html, /@media print/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  const md = itineraryMarkdown(doc);
  assert.match(md, /- \[ \]/);
  assert.match(md, /Source gap/);
  assert.doesNotMatch(md, /<script>/);
});
