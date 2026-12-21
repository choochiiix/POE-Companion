import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapAccuracyPenalty } from '../poe2/accuracy-penalty-mapping.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const increased = mapAccuracyPenalty(tree.nodes['4709'].stats[1], 'increased')!;
const reduced = mapAccuracyPenalty(tree.nodes['35477'].stats[0], 'reduced')!;
const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
  character: { level: 1, baseAccuracy: 1000 },
  skill: { id: 'attack', kind: 'attack' as const, baseTime: 1, damage: { physical: { min: 10, max: 10 } } },
  enemy: { evasion: 1000, distanceMeters: 5.5 } };

test('source modifiers scale the range penalty before interpolation', () => {
  const result = (modifiers: typeof increased, distanceMeters: number) => calculatePoe2({
    ...input, enemy: { ...input.enemy, distanceMeters }, sources: [{ id: 'tree', kind: 'passive', modifiers }],
  }).defences.outgoingChanceToHit;
  assert.equal(result(increased, 5.5).breakdown?.components?.find(c => c.id === 'distance-adjusted-accuracy')?.value, 415);
  assert.equal(result(reduced, 5.5).breakdown?.components?.find(c => c.id === 'distance-adjusted-accuracy')?.value, 690);
  assert.equal(result(increased, 9).value, 5);
  assert.equal(result(increased, 2).value, result([], 2).value);
});

test('unknown target distance remains conditional for the modified penalty', () => {
  const result = calculatePoe2({ ...input, enemy: { evasion: 1000 },
    sources: [{ id: 'tree', kind: 'passive', modifiers: increased }] });
  assert.equal(result.validity['defences.outgoingChanceToHit']?.status, 'conditional');
  assert.equal(result.validity['offence.averageHit']?.status, 'conditional');
  assert.equal(mapAccuracyPenalty('30% increased penalty to Accuracy Rating at range while moving', 'bad'), undefined);
});
