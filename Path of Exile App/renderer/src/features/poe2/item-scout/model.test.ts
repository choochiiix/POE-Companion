import test from 'node:test';
import assert from 'node:assert/strict';
import type { ItemRecord, ModRecord } from '../items-types.ts';
import { scoutItems, initialScoutFilters, validateScoutSave, candidateLines } from './model.ts';

const line = (text: string) => ({ id: text, text, stats: [] });
const item = {
  id: 'test', requirements: { level: 30, strength: 40, dexterity: 5, intelligence: 0 },
  implicit: [], explicit: [],
  variants: [
    { id: 'a', label: 'A', implicit: [], explicit: [line('Fire Resistance')] },
    { id: 'b', label: 'B', implicit: [], explicit: [line('Maximum Life')] },
  ],
  modPoolLinks: [{ id: 'life', requiredItemLevel: 35, family: 'Life', affixType: 'prefix' }],
} as unknown as ItemRecord;
const mods = new Map([['life', { id: 'life', text: '+10 to Maximum Life' } as ModRecord]]);

test('scout effects must occur together in one item variant', () => {
  assert.deepEqual(scoutItems([item], { ...initialScoutFilters, modifiers: 'fire, life' }, mods), []);
  assert.deepEqual(scoutItems([item], { ...initialScoutFilters, modifiers: 'fire' }, mods), [item]);
  assert.deepEqual(candidateLines(item, { id: item.id, variantId: 'b' }).explicit, [line('Maximum Life')]);
});

test('scout applies requirement limits and linked affix source filters', () => {
  assert.deepEqual(scoutItems([item], { ...initialScoutFilters, limits: { ...initialScoutFilters.limits, strength: '35' } }, mods), []);
  const pool = { ...initialScoutFilters, source: 'pool' as const, modifiers: 'maximum life' };
  assert.deepEqual(scoutItems([item], pool, mods), [item]);
  assert.deepEqual(scoutItems([item], { ...pool, maxItemLevel: '34' }, mods), []);
  assert.deepEqual(scoutItems([item], { ...pool, affix: 'suffix' }, mods), []);
});

test('saved records reject invalid candidates, deduplicate identities, and normalize presets', () => {
  const candidate = { id: 'item', variantId: 'variant' };
  const result = validateScoutSave({ candidates: [candidate, candidate, null], searches: [{ label: ' Life ', scout: { limits: { level: 'bad', strength: '50' } } }] });
  assert.deepEqual(result.candidates, [candidate]);
  assert.equal(result.searches[0].label, 'Life');
  assert.equal(result.searches[0].scout.limits.strength, '50');
  assert.equal(result.searches[0].scout.limits.level, '');
});
