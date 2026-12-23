import test from 'node:test';
import assert from 'node:assert/strict';
import type { ItemModPoolLink, ItemRecord, ModRecord } from '../items-types.ts';
import { affixAvailability, affixBreakpoints, affixFamilies, highestLevelEntries, visibleAffixFamilies } from './affix-model.ts';

const link = (id: string, requiredItemLevel: number | null, affixType: ItemModPoolLink['affixType'] = 'prefix'): ItemModPoolLink =>
  ({ id, requiredItemLevel, family: 'Life', affixType });
const mod = (id: string, text: string): ModRecord => ({
  id, text, name: id, domain: 'item', affixType: 'prefix', family: 'Life', groups: [], tags: [],
  requiredLevel: 1, spawnWeights: [], generationWeights: [], levelRange: null, tier: null,
  stats: [{ id: 'maximum_life', min: 6, max: 10 }], sourceRecord: {},
});
const index = new Map([['lesser', mod('lesser', '+(6-10) to Maximum Life')], ['greater', mod('greater', '+(10-20) to Maximum Life')]]);
const base = { modPoolLinks: [link('greater', 40), link('lesser', 10), link('greater', 40), link('suffix', 20, 'suffix'), link('unknown', null)] } as ItemRecord;

test('affix grouping keeps prefix and suffix families separate and orders entries by actual thresholds', () => {
  const families = affixFamilies(base, index);
  assert.equal(families.length, 2);
  assert.deepEqual(families[0].entries.map(entry => entry.link.id), ['lesser', 'greater', 'unknown']);
  assert.deepEqual(affixBreakpoints(families), [{ level: 10, count: 1 }, { level: 20, count: 1 }, { level: 40, count: 1 }]);
});

test('tier availability distinguishes equality, both directions, and unknown thresholds', () => {
  assert.equal(affixAvailability(link('x', 40), 20, 40), 'only-b');
  assert.equal(affixAvailability(link('x', 40), 40, 20), 'only-a');
  assert.equal(affixAvailability(link('x', 40), 40, 40), 'both');
  assert.equal(affixAvailability(link('x', 40), 20, 39), 'neither');
  assert.equal(affixAvailability(link('x', null), 20, 40), 'unknown');
});

test('search and changed availability preserve matched individual source tiers', () => {
  const families = affixFamilies(base, index);
  const results = visibleAffixFamilies(families, 'maximum_life', 'prefix', 'changes', 20, 40);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].entries.map(entry => entry.link.id), ['greater']);
  assert.deepEqual(visibleAffixFamilies(families, 'unknown', 'prefix', 'available-b', 20, 40), []);
});

test('highest eligible thresholds use base-specific levels and preserve exact source roll ranges', () => {
  const [family] = affixFamilies(base, index);
  assert.deepEqual(highestLevelEntries(family, 9), []);
  assert.equal(highestLevelEntries(family, 10)[0].link.id, 'lesser');
  assert.equal(highestLevelEntries(family, 40)[0].mod?.text, '+(10-20) to Maximum Life');
});
