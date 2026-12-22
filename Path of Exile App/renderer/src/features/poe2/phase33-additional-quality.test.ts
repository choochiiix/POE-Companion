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

test('pinned fire damage and attack speed additional quality use their source values', () => {
  const rules = {
    'active_skill_fire_damage_+%_final': { stat: 'fireDamage', kind: 'MORE' },
    'active_skill_attack_speed_+%_final': { stat: 'attackSpeed', kind: 'MORE' },
  } as const;
  const found = new Map<string, number>();
  for (const gem of gems) for (const definition of gem.skillDefinitions ?? []) {
    for (const set of definition.statSets ?? []) for (const line of set.alternateQualityLines ?? []) {
      const id = line.sourceIds?.[0] as keyof typeof rules;
      if (line.sourceIds?.length !== 1 || !Object.hasOwn(rules, id)) continue;
      found.set(id, (found.get(id) ?? 0) + 1);
      for (const quality of [1, 13, 20]) {
        assert.deepEqual(resolveAdditionalActiveQuality([line], quality), {
          effects: [{ sourceId: id, kind: 'hit', effect: { ...rules[id],
            value: Math.trunc(line.valuesById[id] * quality / 1000) } }], unresolved: 0,
        });
      }
      assert.equal(resolveAdditionalActiveQuality([{ ...line, text: line.text + ' while moving' }], 20).unresolved, 1);
      assert.equal(resolveAdditionalActiveQuality([{ ...line, sourceIds: [id, 'unknown'] }], 20).unresolved, 1);
    }
  }
  assert.deepEqual([...found.entries()].sort(), [
    ['active_skill_attack_speed_+%_final', 2], ['active_skill_fire_damage_+%_final', 13],
  ]);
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

test('additional quality resolves every pinned unconditional gain-as-fire record', () => {
  const id = 'active_skill_base_all_damage_%_to_gain_as_fire';
  const matches = gems.flatMap((gem: any) => gem.skillDefinitions.flatMap((definition: any) =>
    definition.statSets.flatMap((set: any) => set.alternateQualityLines.filter((line: any) =>
      line.sourceIds?.length === 1 && line.sourceIds[0] === id))));
  assert.equal(matches.length, 6);
  for (const line of matches) {
    for (const quality of [1, 13, 20]) {
      assert.deepEqual(resolveAdditionalActiveQuality([line], quality), {
        effects: [{ sourceId: id, kind: 'gain', effect: { from: 'all', to: 'fire',
          value: Math.trunc(line.valuesById[id] * quality / 1000) } }], unresolved: 0,
      });
    }
    assert.equal(resolveAdditionalActiveQuality([{ ...line, text: line.text + ' while moving' }], 20).unresolved, 1);
  }
});
