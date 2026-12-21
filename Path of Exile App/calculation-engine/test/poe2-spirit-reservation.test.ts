import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPoe2ReservationInWeaponSet, resolvePoe2SpiritCost, resolvePoe2ReservationCosts, resolvePoe2SpiritSupportLines } from '../poe2/spirit-reservation.ts';

const group = { sourceId: 'group:ash', skillId: 'ash', level: 1, weaponSet: 1,
  enabled: true, persistent: true, baseSpirit: 30 };

test('pinned all-set reservations persist across weapon swaps', () => {
  const data = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const name of ['Blink', 'Convalescence', 'Eternal Rage', 'Sacrifice']) {
    const gem = data.gems.find((row: { name: string }) => row.name === name);
    const types: string[] = gem.skillDefinitions[0].types;
    assert.ok(types.includes('ReserveInAllSets'), name);
    assert.equal(isPoe2ReservationInWeaponSet(1, 2, types), true, name);
    assert.equal(isPoe2ReservationInWeaponSet(2, 1, types), true, name);
  }
  const ash = data.gems.find((row: { name: string; id: string }) => row.name === 'Herald of Ash' && row.id.includes('/SkillGem'));
  assert.equal(isPoe2ReservationInWeaponSet(1, 2, ash.skillDefinitions[0].types), false);
  assert.equal(isPoe2ReservationInWeaponSet(1, 1, ash.skillDefinitions[0].types), true);
  assert.equal(isPoe2ReservationInWeaponSet(1, 2), false);
});

test('pinned Atziri conversion has a distinct life cost and cannot be treated as neutral', () => {
  const data = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const support = data.gems.find((g: { id: string }) => g.id === 'Metadata/Items/Gem/SupportGemAtzirisCommunion');
  const ash = data.gems.find((g: { id: string }) => g.id === 'Metadata/Items/Gems/SkillGemHeraldOfAsh');
  const lines = support.skillDefinitions[0].statSets[0].staticLines;
  const effects = resolvePoe2SpiritSupportLines(lines);
  const spirit = ash.skillDefinitions[0].statSets[0].levels[0].reservations.spirit;
  assert.equal(spirit, 30);
  assert.equal(effects.lifePercentPerSpirit, 0.66);
  assert.equal(spirit * effects.lifePercentPerSpirit!, 19.8);
  const converted = resolvePoe2ReservationCosts({ ...group, supports: [{ id: support.id, ...effects }] });
  assert.deepEqual(converted, { cost: 0, lifePercent: 19.8 });
  const second = resolvePoe2ReservationCosts({ ...group, baseSpirit: 25, supports: [
    { id: support.id, ...effects, addedSpirit: 5, multiplier: 1.2 },
  ] });
  assert.deepEqual(second, { cost: 0, lifePercent: 23.76 });
  // Reference sums percentages before rounding the reserved life pool.
  assert.equal(Math.ceil(1000 * (converted.lifePercent! + second.lifePercent!) / 100), 436);
});

test('flat additions precede reservation multipliers and integer rounding', () => {
  assert.equal(resolvePoe2SpiritCost({ ...group, supports: [
    { id: 'flat', addedSpirit: 5 }, { id: 'mult', multiplier: 1.15 },
  ] }).cost, 40);
  assert.equal(resolvePoe2SpiritCost({ ...group, baseSpirit: 25, supports: [
    { id: 'mult', multiplier: 1.2 },
  ] }).cost, 30);
  assert.equal(resolvePoe2SpiritCost({ ...group, enabled: false, unresolved: ['unknown'] }).cost, 0);
  assert.equal(resolvePoe2SpiritCost({ ...group, unresolved: ['unknown'] }).cost, null);
});

test('independent pinned trigger reservations compose with conversion and disabled groups', () => {
  const data = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const costs = ['Cast on Critical', 'Cast on Freeze', 'Cast on Minion Death'].map(name => {
    const gem = data.gems.find((row: { name: string }) => row.name === name);
    return gem.skillDefinitions[0].statSets[0].levels[0].reservations.spirit as number;
  });
  assert.deepEqual(costs, [100, 60, 30]);
  const results = costs.map((baseSpirit, index) => resolvePoe2ReservationCosts({
    ...group, sourceId: String(index), baseSpirit, enabled: index !== 2,
    supports: index === 1 ? [{ id: 'conversion', lifePercentPerSpirit: 0.66 }] : [],
  }));
  assert.deepEqual(results, [
    { cost: 100, lifePercent: 0 }, { cost: 0, lifePercent: 39.6 }, { cost: 0, lifePercent: 0 },
  ]);
});

test('missing conversion values remain unknown and zero conversion leaves Spirit unchanged', () => {
  const effect = resolvePoe2SpiritSupportLines([{
    sourceIds: ['skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit'],
  }]);
  assert.ok(effect.unresolved?.length);
  assert.equal(resolvePoe2ReservationCosts({ ...group, supports: [{ id: 'missing', ...effect }] }).cost, null);
  assert.deepEqual(resolvePoe2ReservationCosts({ ...group, supports: [{ id: 'zero', lifePercentPerSpirit: 0 }] }),
    { cost: 30, lifePercent: 0 });
});

test('reservation efficiency scales Spirit and converted life after the multiplier', () => {
  const input = { ...group, baseSpirit: 100, reservationEfficiency: 2,
    supports: [{ id: 'multiplier', multiplier: 0.9 }] };
  assert.deepEqual(resolvePoe2ReservationCosts(input), { cost: 88, lifePercent: 0 });
  assert.deepEqual(resolvePoe2ReservationCosts({ ...input, supports: [
    ...input.supports, { id: 'conversion', lifePercentPerSpirit: 0.66 },
  ] }), { cost: 0, lifePercent: 58.24 });
  assert.equal(resolvePoe2ReservationCosts({ ...input, reservationEfficiency: -100 }).cost, null);
});

test('source-backed support reservation efficiency adds to skill efficiency', () => {
  const effects = resolvePoe2SpiritSupportLines([{
    sourceIds: ['base_spirit_reservation_efficiency_+%'],
    valuesById: { 'base_spirit_reservation_efficiency_+%': 25 },
  }]);
  assert.equal(effects.spiritReservationEfficiency, 25);
  assert.deepEqual(resolvePoe2ReservationCosts({ ...group, baseSpirit: 100,
    reservationEfficiency: 25, supports: [{ id: 'efficiency', ...effects }] }),
  { cost: 67, lifePercent: 0 });
  assert.ok(resolvePoe2SpiritSupportLines([{ sourceIds: ['base_reservation_efficiency_+%'] }]).unresolved);
});
