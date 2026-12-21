import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapDoubledInherentAttributeBonuses, mapHalvedLifeFromStrength, mapNoManaOverride } from '../poe2/inherent-attribute-bonuses.ts';

test('pinned doubled inherent bonuses multiply attribute contributions only', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats: string[] }>;
  };
  const flag = mapDoubledInherentAttributeBonuses(tree.nodes['58591']!.stats[1]!, 'flag');
  assert.ok(flag);
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
    character: { level: 10, baseLife: 50, baseMana: 40,
      baseAttributes: { strength: 20, dexterity: 15, intelligence: 30 } }, sources: [] };
  const base = calculatePoe2(input);
  const doubled = calculatePoe2({ ...input, sources: [{ id: 'tree', kind: 'passive',
    modifiers: [flag, { ...flag, id: 'duplicate' }] }] });
  assert.equal(base.resources.life.value, 210);
  assert.equal(doubled.resources.life.value, 250);
  assert.equal(base.resources.mana.value, 140);
  assert.equal(doubled.resources.mana.value, 200);
  assert.equal(base.defences.playerAccuracy.value, 144);
  assert.equal(doubled.defences.playerAccuracy.value, 234);
  assert.equal(doubled.attributes.strength.value, 20);
});

test('unrecognized or negated attribute bonus text is not mapped', () => {
  assert.equal(mapDoubledInherentAttributeBonuses('Inherent bonuses gained from Attributes are not doubled', 'x'), undefined);
});

test('halved Strength life combines with the doubled inherent bonus', () => {
  const half = mapHalvedLifeFromStrength('Inherent Life granted by [Strength] is halved', 'half');
  const double = mapDoubledInherentAttributeBonuses('Inherent bonuses gained from [Attributes] are doubled', 'double');
  assert.ok(half && double);
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
    character: { level: 10, baseLife: 50, baseMana: 40,
      baseAttributes: { strength: 20, dexterity: 15, intelligence: 30 } } };
  const source = { id: 'tree', kind: 'passive' as const, modifiers: [half] };
  assert.equal(calculatePoe2({ ...input, sources: [source] }).resources.life.value, 190);
  assert.equal(calculatePoe2({ ...input, sources: [{ ...source, modifiers: [half, double] }] }).resources.life.value, 210);
});

test('no Mana overrides even explicit pool and added Mana', () => {
  const flag = mapNoManaOverride('You have no Mana', 'no-mana');
  assert.ok(flag);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { mana: 100 },
    sources: [{ id: 'tree', kind: 'passive', modifiers: [flag, { id: 'mana', stat: 'mana', kind: 'BASE', value: 50 }] }] });
  assert.equal(result.resources.mana.value, 0);
  assert.equal(result.validity['resources.mana']?.status, 'verified');
  assert.equal(mapNoManaOverride('You have no Mana\nSkill Mana Costs Converted to Life Costs', 'x'), undefined);
});
