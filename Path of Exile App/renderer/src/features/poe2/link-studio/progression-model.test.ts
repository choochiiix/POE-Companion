import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { levelChanges, observedSegments, progressionTracks } from './progression-model.ts';
import type { SkillStatSet } from '../skills-types.ts';

const set: SkillStatSet = { id: 'example', label: 'Skill', qualityLines: [], alternateQualityLines: [], levels: [
  { level: 1, costs: { Mana: 10 }, requiredLevel: 0, valuesById: {}, statLines: [{ text: 'Deals 9 to 13 Fire Damage', sourceIds: ['min_fire', 'max_fire'], values: [9, 13] }] },
  { level: 2, costs: { Mana: 12 }, requiredLevel: 3, valuesById: { min_fire: 14 }, statLines: [{ text: 'Deals 12 to 18 Fire Damage', sourceIds: ['min_fire', 'max_fire'], values: [12, 18] }] },
  { level: 3, costs: {}, valuesById: {}, statLines: [{ text: 'Qualitative effect', sourceIds: ['unpaired'], values: [1, 2] }] },
  { level: 4, costs: { Mana: 18 }, requiredLevel: 8, valuesById: {}, statLines: [{ text: 'Deals 20 to 29 Fire Damage', valuesById: { min_fire: 20, max_fire: 29 } }] },
] };

test('source progression retains zero, raw stat values and explicit missing costs', () => {
  const tracks = progressionTracks(set);
  assert.deepEqual([...tracks.find(row => row.id === 'stat:min_fire')!.values], [[1,9],[2,14],[4,20]]);
  assert.deepEqual([...tracks.find(row => row.id === 'cost:Mana')!.values], [[1,10],[2,12],[4,18]]);
  assert.equal(tracks.find(row => row.id === 'field:requiredLevel')?.values.get(1), 0);
  assert.equal(tracks.some(row => row.id === 'stat:unpaired'), false);
});

test('breakpoints and chart lines preserve source gaps without inferred values', () => {
  const track = progressionTracks(set).find(row => row.id === 'stat:max_fire')!;
  assert.deepEqual(levelChanges(track, set.levels), [
    { before: 1, after: 2, from: 13, to: 18, gap: false },
    { before: 2, after: 4, from: 18, to: 29, gap: true },
  ]);
  assert.deepEqual(observedSegments(track, 1, 4), [[{ level: 1, value: 13 }, { level: 2, value: 18 }], [{ level: 4, value: 29 }]]);
});
