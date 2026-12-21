import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: { life: 100 },
  sources: [
    { id: 'tree', kind: 'passive' as const, modifiers: [
      { id: 'effect', stat: 'quiverEffect' as const, kind: 'INC' as const, value: 20 },
    ] },
    { id: 'quiver', kind: 'equipment' as const, equipmentBaseClass: 'Quiver', modifiers: [
      { id: 'life', stat: 'life' as const, kind: 'BASE' as const, value: 7 },
      { id: 'fire', stat: 'fireResistance' as const, kind: 'BASE' as const, value: 11 },
    ] },
  ],
};

test('quiver effect adds separately truncated copies of quiver bonuses', () => {
  const result = calculatePoe2(input);
  assert.equal(result.resources.life.value, 108);
  assert.equal(result.resistances.fire.total, 13);
  const other = calculatePoe2({ ...input, sources: input.sources.map(source =>
    source.id === 'quiver' ? { ...source, equipmentBaseClass: 'Ring' } : source) });
  assert.equal(other.resources.life.value, 107);
});

test('unresolved quiver scaling blocks validity only when effect is active', () => {
  const sources = input.sources.map(source => source.id === 'quiver'
    ? { ...source, quiverScalingUnresolved: true } : source);
  const result = calculatePoe2({ ...input, sources, skill: { id: 'strike', kind: 'attack',
    baseTime: 1, damage: { physical: { min: 10, max: 10 } } } });
  assert.equal(result.validity['offence.averageHit']?.status, 'unsupported');
  assert.notEqual(result.validity['resources.life']?.status, 'unsupported');
  assert.notEqual(calculatePoe2({ ...input, sources: sources.slice(1) })
    .validity['resources.life']?.status, 'unsupported');
});

test('quiver effect item identity maps as increased and is not deferred', async () => {
  const { globalItemStat, itemStatDeferredFamily } = await import('../poe2/item-stat-mapping.ts');
  assert.deepEqual(globalItemStat('quiver_mod_effect_+%'), { stats: ['quiverEffect'], kind: 'INC' });
  assert.equal(itemStatDeferredFamily('quiver_mod_effect_+%'), undefined);
});

test('unsupported quiver modifier shapes gate their own dependencies', () => {
  const sources = input.sources.map(source => source.id === 'quiver' ? {
    ...source, modifiers: [...source.modifiers, { id: 'scaled-damage', stat: 'damage' as const,
      kind: 'INC' as const, value: 5, perAttribute: { attribute: 'strength' as const, divisor: 10 } }],
  } : source);
  const result = calculatePoe2({ ...input, sources, skill: { id: 'strike', kind: 'attack',
    baseTime: 1, damage: { physical: { min: 10, max: 10 } } } });
  assert.equal(result.validity['offence.averageHit']?.status, 'unsupported');
  assert.notEqual(result.validity['resources.life']?.status, 'unsupported');
});
