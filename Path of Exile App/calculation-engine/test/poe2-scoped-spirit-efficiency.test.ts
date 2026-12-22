import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePoe2ScopedSpiritEfficiency } from '../poe2/scoped-spirit-efficiency.ts';
import { resolvePoe2ReservationCosts, resolvePoe2SpiritSupportLines } from '../poe2/spirit-reservation.ts';
import { mapReservationScope } from '../poe2/reservation-scope-mapping.ts';
import { globalItemStat } from '../poe2/item-stat-mapping.ts';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const minion = 'reservation_efficiency_+%_of_minion_skills';
const companion = 'reservation_efficiency_+%_of_companion_skills';
const undead = 'reservation_efficiency_+%_of_undead_minion_skills';
const meta = 'reservation_efficiency_+%_of_meta_skills';
const herald = 'reservation_efficiency_+%_of_herald_skills';
const lines = [minion, companion, undead, meta, herald].map((id, i) => ({
  sourceIds: [id], valuesById: { [id]: i + 10 },
}));

test('scoped efficiency applies only to the exact source skill types', () => {
  assert.deepEqual(resolvePoe2ScopedSpiritEfficiency(lines, ['Minion', 'CreatesUndeadMinion']), {
    efficiency: 22, unresolved: [],
  });
  assert.deepEqual(resolvePoe2ScopedSpiritEfficiency(lines, ['Companion']), { efficiency: 0, unresolved: [] });
  assert.deepEqual(resolvePoe2ScopedSpiritEfficiency(lines, ['CreatesCompanion', 'Meta', 'Herald']), {
    efficiency: 38, unresolved: [],
  });
});

test('unknown types and missing values remain unresolved', () => {
  assert.equal(resolvePoe2ScopedSpiritEfficiency(lines, undefined).unresolved.length, 5);
  assert.equal(resolvePoe2ScopedSpiritEfficiency([{ sourceIds: [minion] }], ['Minion']).unresolved.length, 1);
  assert.deepEqual(resolvePoe2ScopedSpiritEfficiency([{ sourceIds: [minion], valuesById: { [minion]: -10 } }], ['Minion']),
    { efficiency: -10, unresolved: [] });
});

test('Spirit-only efficiency is removed before Life reservation efficiency is applied', () => {
  const effects = resolvePoe2SpiritSupportLines([{
    sourceIds: ['base_spirit_reservation_efficiency_+%'], valuesById: { 'base_spirit_reservation_efficiency_+%': 100 },
  }]);
  const group = { sourceId: 'test', skillId: 'test', level: 1, weaponSet: 1,
    enabled: true, persistent: true, baseSpirit: 60, reservationEfficiency: 20, ...effects };
  assert.deepEqual(resolvePoe2ReservationCosts(group), { cost: 27, lifePercent: 0 });
  assert.deepEqual(resolvePoe2ReservationCosts({ ...group, supports: [{ id: 'conversion', lifePercentPerSpirit: 0.66 }] }),
    { cost: 0, lifePercent: 33 });
});

test('pinned scoped item and passive modifiers apply to matching reservation groups', () => {
  const item = globalItemStat('reservation_efficiency_+%_of_companion_skills');
  assert.equal(item?.reservationSkillType, 'CreatesCompanion');
  const more = mapReservationScope('30% more [Reservation] [Efficiency] of [Companion] Skills', 'more')!;
  const less = mapReservationScope('20% less [Reservation] [Efficiency] of non-[Companion] Skills', 'less')!;
  const group = { sourceId: 'test', skillId: 'test', level: 1, weaponSet: 1,
    enabled: true, persistent: true, baseSpirit: 60 };
  const result = (skillTypes?: string[]) => calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { spirit: 100 }, sources: [{ id: 'source', kind: 'passive', modifiers: [
      { id: 'item', stat: 'reservationEfficiency', kind: 'INC', value: 20, reservationSkillType: 'CreatesCompanion' },
      ...more, ...less,
    ] }], reservationGroups: [{ ...group, ...(skillTypes ? { skillTypes } : {}) }] }).reservation.groups[0]?.cost;
  assert.equal(result(['CreatesCompanion']), 38);
  assert.equal(result(['Spell']), 75);
  assert.equal(result(), null);
});
