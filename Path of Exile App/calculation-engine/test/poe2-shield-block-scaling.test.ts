import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mapShieldBlockDamage, mapBlockChanceSource, resolveLocalShieldBlock, resolveAttackBlockChance } from '../poe2/shield-block-scaling.ts';
import { calculatePoe2 } from '../poe2/engine.ts';
import { poe2Rules } from '../poe2/rules.ts';

test('shield damage scales by complete intervals of attack block chance', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const line = tree.nodes['10500'].stats[0];
  const context = { skillId: 'shield', kind: 'attack' as const, skillTypes: ['Attack', 'ShieldSkill'] };
  assert.equal(mapShieldBlockDamage(line, 'node'), undefined);
  assert.deepEqual(mapShieldBlockDamage(line, 'node', { ...context, skillTypes: ['Attack'] }), []);
  const modifiers = mapShieldBlockDamage(line, 'node', context)!;
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {}, baseBlockChance: 25,
    sources: [{ id: 'tree', kind: 'passive' as const, modifiers }],
    skill: { id: 'shield', kind: 'attack' as const, damage: { physical: { min: 100, max: 100 } }, baseCritChance: 0 } };
  assert.equal(calculatePoe2(input).offence?.rawAverageHit, 136);
  const { baseBlockChance: _block, ...unknown } = input;
  assert.notEqual(calculatePoe2(unknown).validity['offence.averageHit']?.status, 'verified');
  const sources = [{ ...input.sources[0]!, unsupportedIssues: [{ effect: '10% increased Block chance', domains: ['mitigation' as const] }] }];
  assert.notEqual(calculatePoe2({ ...input, sources }).validity['offence.averageHit']?.status, 'verified');
});

test('local block, global increases and maximum overrides follow pinned PoB order', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const override = mapBlockChanceSource(tree.nodes['52068'].stats[1], 'cap')!;
  assert.equal(resolveLocalShieldBlock(26, 25), 32);
  const mods = [
    ...mapBlockChanceSource('+10% Chance to Block Attack Damage', 'flat')!,
    ...mapBlockChanceSource('50% increased Block chance', 'inc')!,
    ...mapBlockChanceSource('+5% to maximum Block chance', 'max')!,
  ];
  assert.equal(resolveAttackBlockChance(32, mods), 55);
  assert.equal(mapBlockChanceSource('+3% to Block chance', 'flat')?.[0]?.value, 3);
  assert.equal(resolveAttackBlockChance(50, [...mods, ...override]), 75);
  assert.equal(resolveAttackBlockChance(50, mods), 55);
  assert.equal(mapBlockChanceSource('10% increased Block chance while Sprinting', 'unknown'), undefined);
});
