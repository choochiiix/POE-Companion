import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';
import { resolveComponent } from '../poe2/components/impact.ts';
import fs from 'node:fs';

function source(ids: string[], values: number[]): ComponentSource {
  return {
    gemId: 'test',
    gemType: 'active',
    definitionId: 'test',
    setId: 'test',
    types: [],
    level: 20,
    quality: 0,
    section: 'static',
    index: 0,
    ids,
    text: '',
    raw: values,
    values,
    base: Object.create(null) as Record<string, number | undefined>,
  };
}

test('impact more, increased and staged rules preserve distinct operations', () => {
  const more = resolveComponent(source(['machinations_damage_+%_final'], [30]));
  assert.deepEqual(evaluateEquation(more!, [200]), [260]);
  const inc = resolveComponent(source(['damage_+%'], [30]));
  assert.deepEqual(evaluateEquation(inc!, [200, 20]), [50, 300]);
  const staged = resolveComponent(source(['incinerate_damage_+%_final_per_stage'], [30]));
  assert.deepEqual(evaluateEquation(staged!, [100, 4]), [220]);
  assert.equal(evaluateEquation(staged!, [100, -1]), undefined);
});

test('impact damage ranges and conditional lucky rolls validate independent inputs', () => {
  const range = resolveComponent(
    source(['attack_maximum_added_cold_damage', 'attack_minimum_added_cold_damage'], [11, 7]),
  );
  assert.deepEqual(evaluateEquation(range!, [5, 9, 2]), [12, 20, 32]);
  assert.equal(
    resolveComponent(
      source(['attack_minimum_added_cold_damage', 'attack_maximum_added_cold_damage'], [12, 11]),
    ),
    undefined,
  );
  const lucky = resolveComponent(
    source(['chance_for_extra_damage_roll_with_lightning_damage_%'], [25]),
  );
  assert.deepEqual(evaluateEquation(lucky!, [10, 14]), [11]);
  assert.equal(evaluateEquation(lucky!, [10, 8]), undefined);
  assert.equal(resolveComponent(source(['not_a_supported_impact_id'], [25])), undefined);
});

test('impact resolves a real pinned support tuple from source data', () => {
  const data = JSON.parse(
    fs.readFileSync(
      new URL('../../renderer/public/poe2/skills/data.json', import.meta.url),
      'utf8',
    ),
  ) as { gems: unknown[] };
  const gem = data.gems.find(
    (candidate) =>
      typeof candidate === 'object' &&
      candidate !== null &&
      'id' in candidate &&
      candidate.id === 'Metadata/Items/Gems/SupportGemGalvanisingBladesTwo',
  );
  assert.ok(gem && typeof gem === 'object' && 'skillDefinitions' in gem);
  const definitions = (
    gem as {
      skillDefinitions: {
        statSets: {
          id: string;
          staticLines: { sourceIds: string[]; valuesById: Record<string, number> }[];
        }[];
      }[];
    }
  ).skillDefinitions;
  const set = definitions
    .flatMap((definition) => definition.statSets)
    .find((item) => item.id === 'SupportGalvanisingBladesPlayerTwo');
  const line = set?.staticLines.find(
    (item) => item.sourceIds[0] === 'support_buried_blade_fountain_melee_weapon_damage_+%_final',
  );
  assert.ok(line);
  assert.equal(line.valuesById['support_buried_blade_fountain_melee_weapon_damage_+%_final'], 4);
  assert.equal(line.valuesById.buried_blade_damage_font_radius, 20);
  const pinnedSource = source(line.sourceIds, [4, 20]);
  assert.deepEqual(evaluateEquation(resolveComponent(pinnedSource)!, [100, 5]), [120]);
});

test('impact handles discrete endpoint rolls and bifurcated criticals', () => {
  const endpoint = resolveComponent(source(['lightning_damage_roll_always_min_or_max'], [1]));
  assert.deepEqual(evaluateEquation(endpoint!, [10, 20, 1]), [15]);
  assert.deepEqual(evaluateEquation(endpoint!, [10, 20, 2]), [17.5]);
  const bifurcated = resolveComponent(source(['attacks_roll_crits_twice'], [1]));
  const crit = evaluateEquation(bifurcated!, [20, 100]);
  assert.ok(crit);
  assert.ok(Math.abs(crit[0]! - 36) < 1e-10);
  assert.equal(crit[1], 1.4);
  assert.equal(evaluateEquation(bifurcated!, [101, 100]), undefined);
});

test('impact applies damage share above 100 percent from live level values', () => {
  const share = resolveComponent(source(['time_rip_damage_share_%'], [128]));
  assert.deepEqual(evaluateEquation(share!, [100]), [128]);
  const trinity = resolveComponent(
    source(['trinity_damage_+%_final_to_grant_per_50_resonance'], [1]),
  );
  assert.deepEqual(evaluateEquation(trinity!, [100, 30]), [101]);
});

test('impact turns source caps, hit flags and event counts into scenario calculations', () => {
  const alwaysHits = resolveComponent(source(['global_always_hit'], [1]));
  assert.deepEqual(evaluateEquation(alwaysHits!, [3]), [100, 3]);
  const stacks = resolveComponent(source(['apply_X_stacks_of_critical_weakness_on_hit'], [1]));
  assert.deepEqual(evaluateEquation(stacks!, [4]), [4]);
  const targets = resolveComponent(source(['final_strike_number_of_spirit_strikes'], [2]));
  assert.deepEqual(evaluateEquation(targets!, [1]), [1, 1]);
  const distance = resolveComponent(source(['cascade_attack_base_total_distance'], [48]));
  assert.deepEqual(evaluateEquation(distance!, [2.8]), [4.8, 2, 1]);
  const followUp = resolveComponent(source(['herald_of_thunder_storm_max_hits'], [2]));
  assert.deepEqual(evaluateEquation(followUp!, [5]), [2, 0]);
  const decay = resolveComponent(
    source(['skill_grants_apply_X_decay_on_hit_with_non_herald_attacks'], [4]),
  );
  assert.deepEqual(evaluateEquation(decay!, [3]), [12]);
  const windBlades = resolveComponent(source(['apply_x_wind_blade_stacks_on_hit'], [1]));
  assert.deepEqual(evaluateEquation(windBlades!, [4]), [4]);
  const incision = resolveComponent(source(['apply_X_incision_on_hit'], [1]));
  assert.deepEqual(evaluateEquation(incision!, [5]), [5]);
  const empoweredCap = resolveComponent(source(['imbue_weapon_max_exerts'], [12]));
  assert.deepEqual(evaluateEquation(empoweredCap!, [7]), [12, 5]);
  const boltCap = resolveComponent(source(['living_lightning_maximum_number_of_attacks'], [3]));
  assert.deepEqual(evaluateEquation(boltCap!, [1]), [3, 2]);
  const stageCap = resolveComponent(source(['sword_slam_maximum_number_of_stages'], [3]));
  assert.deepEqual(evaluateEquation(stageCap!, [2]), [3, 1]);
});

test('impact combines mark stacks, affinity and direct or quality-adjusted limits', () => {
  const mark = resolveComponent(
    source(
      ['apply_X_critical_weakness_when_your_marks_activate', 'critical_weakness_effect_+%'],
      [10, 25],
    ),
  );
  assert.deepEqual(evaluateEquation(mark!, [2, 5, 20, 10]), [3, 5, 12.5, 57.5]);
  assert.equal(evaluateEquation(mark!, [6, 5, 20, 10]), undefined);
  const trinity = resolveComponent(
    source(['trinity_resonance_to_grant', 'trinity_loss_per_hit'], [5, 3]),
  );
  assert.deepEqual(evaluateEquation(trinity!, [98, 5, 1, 100]), [2, 100, 2, 0]);
  const hitLimit = resolveComponent({ ...source(['bell_hit_limit'], [10]), section: 'static' });
  assert.deepEqual(evaluateEquation(hitLimit!, [7]), [10, 3]);
  const qualityLimit = resolveComponent({
    ...source(['anvil_hit_limit'], [2]),
    section: 'quality',
  });
  assert.deepEqual(evaluateEquation(qualityLimit!, [6, 7]), [8, 1]);
});
