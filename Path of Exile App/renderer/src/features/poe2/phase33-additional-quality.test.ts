import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveAdditionalActiveQuality, resolveAdditionalReservationQuality } from './phase33-additional-quality.ts';

const { gems } = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
function lines(name: string) {
  return gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0].statSets[0].alternateQualityLines;
}

test('additional quality resolves only exact unconditional source hit modifiers', () => {
  const armourBreaker = lines('Armour Breaker');
  assert.deepEqual(resolveAdditionalActiveQuality(armourBreaker, 20), {
    effects: [{ sourceId: 'active_skill_physical_damage_+%_final', kind: 'hit',
      effect: { stat: 'physicalDamage', kind: 'MORE', value: 20 } }], unresolved: 0,
  });
  assert.equal(resolveAdditionalActiveQuality([{ ...armourBreaker[0], text: armourBreaker[0].text + ' while moving' }], 20).unresolved, 1);
  assert.equal(resolveAdditionalActiveQuality(lines('Arc'), 20).unresolved, 1);
  assert.equal(resolveAdditionalActiveQuality(lines('Frost Wall'), 20).unresolved, 1);
  assert.deepEqual(resolveAdditionalActiveQuality(lines('Arc'), 0), { effects: [], unresolved: 0 });
  assert.equal(resolveAdditionalActiveQuality(undefined, 20).unresolved, 1);
  assert.equal(resolveAdditionalActiveQuality(armourBreaker, -1).unresolved, 1);
});

test('additional reservation quality resolves pinned generic and Spirit efficiency', () => {
  const cast = lines('Cast on Elemental Ailment');
  const rage = lines('Eternal Rage');
  assert.deepEqual(resolveAdditionalReservationQuality(cast, 20), { efficiency: 40, spiritEfficiency: 0, unresolved: 0 });
  assert.deepEqual(resolveAdditionalReservationQuality(rage, 20), { efficiency: 0, spiritEfficiency: 15, unresolved: 0 });
  assert.deepEqual(resolveAdditionalReservationQuality([...cast, ...rage], 7), { efficiency: 14, spiritEfficiency: 5, unresolved: 0 });
  assert.equal(resolveAdditionalReservationQuality([{ ...rage[0], text: rage[0].text + ' while moving' }], 20).unresolved, 1);
  assert.equal(resolveAdditionalReservationQuality(lines('Frost Wall'), 20).unresolved, 1);
  assert.deepEqual(resolveAdditionalReservationQuality(lines('Frost Wall'), 0), { efficiency: 0, spiritEfficiency: 0, unresolved: 0 });
});
