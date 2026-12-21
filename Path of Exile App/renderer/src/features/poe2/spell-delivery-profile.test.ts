import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedSpellDelivery } from './spell-delivery-profile.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const definition = (name: string) => catalog.gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0];

test('Firebolt explosion establishes one impact across source levels', () => {
  const skill = definition('Firebolt');
  const explosion = skill.statSets[1];
  for (const level of [1, 10, 20]) {
    const source = explosion.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(reviewedSpellDelivery(skill, explosion, source), true);
    assert.equal(reviewedSpellDelivery(skill, skill.statSets[0], skill.statSets[0].levels[level - 1]), false);
  }
});

test('other projectiles and additional effects cannot inherit Firebolt delivery', () => {
  const skill = definition('Firebolt');
  const explosion = skill.statSets[1];
  const source = explosion.levels[0];
  assert.equal(reviewedSpellDelivery(skill, explosion, {
    ...source, statLines: [...source.statLines, { sourceIds: ['base_number_of_projectiles'] }],
  }), false);
  const other = definition('Fireball');
  assert.equal(reviewedSpellDelivery(other, other.statSets[1], other.statSets[1].levels[0]), false);
  assert.equal(reviewedSpellDelivery({ ...skill, types: [...skill.types, 'Triggered'] }, explosion, source), false);
});

import { spellSecondaryEffect } from './spell-delivery-profile.ts';

test('secondary spell effects preserve hit magnitude without accepting damage conversions', () => {
  for (const ids of [
    ['base_secondary_skill_effect_duration'], ['spell_damage_modifiers_apply_to_skill_dot'],
    ['cast_speed_modifiers_apply_to_over_time_cost'], ['infusions_have_infinite_pickup_range'],
    ['base_fire_damage_to_deal_per_minute'], ['inflict_impale_X_times_on_hit'],
  ]) assert.equal(spellSecondaryEffect(ids), true);
  assert.equal(spellSecondaryEffect(['base_fire_damage_to_deal_per_minute',
    'active_skill_base_physical_damage_%_to_convert_to_fire']), false);
  assert.equal(spellSecondaryEffect(['active_skill_damage_+%_final_per_stage']), false);
  assert.equal(spellSecondaryEffect([]), false);
});

test('secondary effects are present in the pinned selectable spell records', () => {
  const seen = new Set<string>();
  for (const gem of catalog.gems.filter((entry: { selectable: boolean; gemType: string }) =>
    entry.selectable && entry.gemType === 'active')) {
    for (const skill of gem.skillDefinitions) for (const set of skill.statSets)
      for (const line of [...set.staticLines, ...set.levels[0].statLines])
        if (spellSecondaryEffect(line.sourceIds ?? [])) for (const id of line.sourceIds) seen.add(id);
  }
  assert.ok(seen.has('spell_damage_modifiers_apply_to_skill_dot'));
  assert.ok(seen.has('base_secondary_skill_effect_duration'));
  assert.ok(seen.has('cast_speed_modifiers_apply_to_over_time_cost'));
});

import { additiveSpellCastTimeSeconds } from './spell-delivery-profile.ts';

test('selected spell cast-time addition uses the source milliseconds', () => {
  const spark = catalog.gems.flatMap((gem: { skillDefinitions: any[] }) => gem.skillDefinitions)
    .find((skill: { statSets: any[] }) => skill.statSets.some(set =>
      set.staticLines.some((line: { sourceIds: string[] }) => line.sourceIds.includes('base_spell_cast_time_ms'))));
  const infused = spark.statSets.find((set: { staticLines: any[] }) => set.staticLines.some(line =>
    line.sourceIds.includes('base_spell_cast_time_ms')));
  for (const level of [1, 10, 20]) {
    const source = infused.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(additiveSpellCastTimeSeconds(infused, source), 0.5);
    assert.equal(additiveSpellCastTimeSeconds(spark.statSets[0], spark.statSets[0].levels[level - 1]), undefined);
  }
  const line = infused.staticLines.find((entry: { sourceIds: string[] }) =>
    entry.sourceIds.includes('base_spell_cast_time_ms'));
  assert.equal(additiveSpellCastTimeSeconds({ staticLines: [line, line] }, {}), undefined);
  assert.equal(additiveSpellCastTimeSeconds({ staticLines: [{ ...line, valuesById: {} }] }, {}), undefined);
  assert.equal(additiveSpellCastTimeSeconds({ staticLines: [{ ...line,
    valuesById: { base_spell_cast_time_ms: -500 } }] }, {}), undefined);
});

test('projectile re-hit timing and created mortars are separate from one hit', () => {
  for (const id of ['spark_min_time_between_target_clearing_ms', 'frost_darts_explode_creates_X_mortars']) {
    let found = false;
    for (const gem of catalog.gems) for (const skill of gem.skillDefinitions) for (const set of skill.statSets)
      for (const line of [...set.staticLines, ...set.levels[0].statLines])
        if (line.sourceIds?.includes(id)) {
          assert.equal(spellSecondaryEffect(line.sourceIds), true);
          found = true;
        }
    assert.equal(found, true);
    assert.equal(spellSecondaryEffect([id, 'active_skill_damage_+%_final_per_stage']), false);
  }
});

import { spellSeparateEffectFlag } from './spell-delivery-profile.ts';

test('separate spell flags describe secondary effects without authorizing actors or scaling', () => {
  for (const flag of ['Sustained', 'CreatesGroundRune', 'DamageOverTime', 'AppliesDecay',
    'GeneratesInfusion', 'GeneratesRemnants', 'Movement', 'GamepadDoNotForceSkillAtLocation']) {
    assert.equal(spellSeparateEffectFlag(flag), true);
    assert.ok(catalog.gems.some((gem: { skillDefinitions: { types: string[] }[] }) =>
      gem.skillDefinitions.some(skill => skill.types.includes(flag))));
  }
  for (const flag of ['Minion', 'Triggered', 'Channel', 'SkillConsumesShock', 'Unknown'])
    assert.equal(spellSeparateEffectFlag(flag), false);
});
