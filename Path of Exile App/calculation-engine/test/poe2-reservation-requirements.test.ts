import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { globalItemStat } from '../poe2/item-stat-mapping.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState, Poe2Modifier, Poe2ReservationGroupInput } from '../poe2/model.ts';
import { mapReservationScope } from '../poe2/reservation-scope-mapping.ts';

const group: Poe2ReservationGroupInput = {
  sourceId: 'skill-group:herald', skillId: 'Metadata/Items/Gems/SkillGemHeraldOfAsh',
  level: 1, weaponSet: 1, enabled: true, persistent: true, baseSpirit: 90,
  skillTypes: ['Herald'],
};

function itemEfficiency(sourceId: string): Poe2Modifier {
  const mapping = globalItemStat(sourceId)!;
  assert.equal(mapping.stats.length, 1);
  return { id: sourceId, stat: mapping.stats[0]!, kind: mapping.kind!, value: 50,
    ...(mapping.reservationSkillType ? { reservationSkillType: mapping.reservationSkillType } : {}) };
}

function calculate(modifier: Poe2Modifier, level: number, requirementsKnown: boolean,
  reservation: Poe2ReservationGroupInput = group) {
  return calculatePoe2({ version: 1, ruleset: poe2Rules.id, character: { level }, pools: { spirit: 100, life: 1000 },
    campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState,
    sources: [{ id: 'equipment:amulet', kind: 'equipment', modifiers: [modifier] }],
    equipment: [{ sourceId: 'equipment:amulet', slot: 'amulet', requiredLevel: 10, requirementsKnown }],
    reservationGroups: [reservation] });
}

test('applicable generic, Herald and Spirit efficiency require met item prerequisites', () => {
  const applicable = [itemEfficiency('base_reservation_efficiency_+%'),
    itemEfficiency('base_spirit_reservation_efficiency_+%'),
    itemEfficiency('reservation_efficiency_+%_of_herald_skills'),
    ...mapReservationScope('50% more Reservation Efficiency of Herald Skills', 'herald-more')!,
    ...mapReservationScope('Non-Minion Skills have 50% more Reservation Efficiency', 'non-minion-more')!];
  for (const modifier of applicable) {
    const unmet = calculate(modifier, 1, true);
    const unknown = calculate(modifier, 10, false);
    const met = calculate(modifier, 10, true);
    for (const result of [unmet, unknown, met]) {
      assert.equal(result.reservation.used.value, 60, modifier.id);
      assert.equal(result.validity['reservation.capacity']?.status, 'verified', modifier.id);
    }
    assert.equal(unmet.validity['reservation.used']?.status, 'illegal', modifier.id);
    assert.equal(unknown.validity['reservation.used']?.status, 'conditional', modifier.id);
    assert.equal(met.validity['reservation.used']?.status, 'verified', modifier.id);
  }
});

test('reservation requirement closure respects scope, enabled groups and Life conversion', () => {
  const minionEfficiency = itemEfficiency('reservation_efficiency_+%_of_minion_skills');
  const unrelated = calculate(minionEfficiency, 1, true);
  assert.equal(unrelated.reservation.used.value, 90);
  assert.equal(unrelated.validity['reservation.used']?.status, 'verified');
  const minion = calculate(minionEfficiency, 1, true, { ...group, skillTypes: ['Minion'] });
  assert.equal(minion.reservation.used.value, 60);
  assert.equal(minion.validity['reservation.used']?.status, 'illegal');
  const disabled = calculate(minionEfficiency, 1, true, { ...group, skillTypes: ['Minion'], enabled: false });
  assert.equal(disabled.reservation.used.value, 0);
  assert.equal(disabled.validity['reservation.used']?.status, 'verified');

  const conversion = { ...group, supports: [{ id: 'Metadata/Items/Gem/SupportGemAtzirisCommunion', lifePercentPerSpirit: 0.66 }] };
  const generic = calculate(itemEfficiency('base_reservation_efficiency_+%'), 1, true, conversion);
  const spiritOnly = calculate(itemEfficiency('base_spirit_reservation_efficiency_+%'), 1, true, conversion);
  assert.equal(generic.reservation.lifeReserved, 396);
  assert.equal(generic.validity['reservation.remaining']?.status, 'illegal');
  assert.equal(spiritOnly.reservation.lifeReserved, 594);
  assert.equal(spiritOnly.validity['reservation.used']?.status, 'verified');
});
