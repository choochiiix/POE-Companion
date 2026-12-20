import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { reviewedSupportLine } from './calculations-adapter.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));

test('pinned unconditional support effects require matching identity and value', () => {
  const ids = new Set([
    'support_brutality_physical_damage_+%_final',
    'support_multicast_cast_speed_+%_final',
    'support_attack_skills_elemental_damage_+%_final',
    'support_crit_cooldown_crit_chance_+%_final',
    'support_fusillade_skill_speed_+%_final',
    'support_mobile_assault_skill_speed_+%_final',
    'support_scattershot_skill_speed_+%_final',
    'support_additional_fissures_skill_speed_+%_final',
    'support_dual_cascade_aftershocks_attack_speed_+%_final',
    'support_fire_and_lightning_damage_+%_final',
    'support_cold_and_lightning_damage_+%_final',
    'support_cold_and_fire_damage_+%_final',
  ]);
  const found = new Set<string>();
  for (const gem of catalog.gems) {
    if (gem.gemType !== 'support') continue;
    for (const definition of gem.skillDefinitions ?? []) {
      for (const set of definition.statSets ?? []) {
        for (const line of [...(set.staticLines ?? []), ...(set.levels?.[0]?.statLines ?? [])]) {
          const id = line.sourceIds?.[0];
          if (!ids.has(id)) continue;
          found.add(id);
          assert.equal(reviewedSupportLine(line), true, id);
          assert.equal(reviewedSupportLine({ ...line, text: line.text + ' while on Full Life' }), false);
        }
      }
    }
  }
  assert.deepEqual(found, ids);
});
