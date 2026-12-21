import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { independentActiveHitEffects } from './active-mechanic-profile.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const reviewed = [
  'base_skill_area_of_effect_+%', 'active_skill_area_of_effect_+%_final',
  'active_skill_poison_effect_+%_final', 'active_skill_ignite_effect_+%_final',
  'active_skill_impale_magnitude_+%_final', 'base_chance_to_inflict_bleeding_%',
  'base_chance_to_poison_on_hit_%', 'attacks_inflict_bleeding_on_hit',
  'global_poison_on_hit', 'global_maim_on_hit', 'attacks_chance_to_blind_on_hit_%',
  'global_chance_to_blind_on_hit_%', 'base_knockback_distance',
  'active_skill_stun_threshold_+%_while_performing_action',
];

test('utility and ailment effects have real active source records', () => {
  const seen = new Set<string>();
  for (const gem of catalog.gems.filter((entry: { gemType: string; selectable: boolean }) => entry.gemType === 'active' && entry.selectable)) {
    for (const definition of gem.skillDefinitions) for (const set of definition.statSets) {
      for (const line of [...set.staticLines, ...set.levels[0].statLines, ...set.qualityLines]) {
        if (line.sourceIds?.length === 1 && reviewed.includes(line.sourceIds[0])) {
          seen.add(line.sourceIds[0]);
          assert.equal(independentActiveHitEffects(line.sourceIds), true);
        }
      }
    }
  }
  assert.deepEqual([...seen].sort(), [...reviewed].sort());
});

test('damage changes and delivery remain gated alongside utility', () => {
  for (const id of ['active_skill_base_physical_damage_%_to_convert_to_fire',
    'active_skill_damage_+%_final_while_dual_wielding', 'base_number_of_projectiles',
    'active_skill_aftershock_damage_+%_final']) {
    assert.equal(independentActiveHitEffects(['global_maim_on_hit', id]), false);
  }
});
