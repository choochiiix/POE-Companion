import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeSpellDamage } from './active-spell-damage.ts';
import { skillMechanicProfile } from './active-mechanic-profile.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
function definition(name: string) {
  return catalog.gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0];
}

test('paired source ranges normalize exact levels across elemental spell families', () => {
  for (const name of ['Fireball', 'Ice Nova', 'Arc']) {
    const def = definition(name);
    const set = def.statSets.find((s: { id: string }) => !s.id.includes('Infused')) ?? def.statSets[0];
    for (const index of [0, 4, 19]) {
      const level = set.levels[index];
      const result = activeSpellDamage(level);
      assert.deepEqual(result.issues, [], name);
      const line = level.statLines.find((l: { sourceIds?: string[] }) => l.sourceIds?.some(id => id.startsWith('spell_minimum_base_')));
      assert.ok(line, name);
      const element = line.sourceIds[0].split('_')[3];
      assert.deepEqual(result.damage[element as keyof typeof result.damage], { min: line.values[0], max: line.values[1] });
    }
  }
});

test('source identities and values govern ranges even when display text changes', () => {
  const level = definition('Fireball').statSets[0].levels[0];
  const line = level.statLines[0];
  assert.deepEqual(activeSpellDamage({ ...level, statLines: [{ ...line, text: 'changed' }] }), activeSpellDamage(level));
  assert.ok(activeSpellDamage({ ...level, statLines: [line, line] }).issues.length);
  assert.ok(activeSpellDamage({ ...level, statLines: [{ ...line, values: [20, 10] }] }).issues.length);
  assert.ok(activeSpellDamage({ ...level, statLines: [{ ...line, values: [20] }] }).issues.length);
});

test('pinned active spell hit level ranges are internally consistent', () => {
  let ranges = 0;
  let missing = 0;
  for (const gem of catalog.gems) {
    if (gem.kind !== 'active') continue;
    for (const def of gem.skillDefinitions) {
      if (!def.types.includes('Spell') || !def.types.includes('Hit')) continue;
      for (const set of def.statSets) {
        for (const level of set.levels) {
          const result = activeSpellDamage(level);
          assert.deepEqual(result.issues, [], def.id + '/' + set.id + '/' + level.level);
          if (Object.keys(result.damage).length) ranges++;
          else missing++;
          for (const range of Object.values(result.damage)) {
            assert.ok(range.min >= 0 && range.max >= range.min);
          }
        }
      }
    }
  }
  assert.ok(ranges > 1000);
  assert.ok(missing > 0); // Secondary and non-hit definitions require separate handling.
});

test('projectile hit and delivery are distinct and conditional effects stay unresolved', () => {
  const def = definition('Fireball');
  const set = def.statSets[0];
  const level = set.levels[0];
  const profile = skillMechanicProfile(def, set, level, 1, 'spell');
  assert.deepEqual(profile?.hitReasons, []);
  assert.ok(profile?.dpsReasons.length);
  const changed = { ...set, staticLines: [...set.staticLines, { sourceIds: ['damage_conversion_unknown'] }] };
  assert.ok(skillMechanicProfile(def, changed, level, 1, 'spell')?.hitReasons.length);
});

test('utility and ailment effects preserve direct spell hits across levels', () => {
  const sets = { 'Chaos Bolt': 'WeaponGrantedChaosboltPlayer', 'Frost Darts': 'FrostDartsPlayer',
    Reap: 'ReapPlayer', Frostbolt: 'FrostboltPlayer', Firebolt: 'FireboltPlayer' };
  for (const [name, setId] of Object.entries(sets)) {
    const def = definition(name);
    const set = def.statSets.find((s: { id: string }) => s.id === setId);
    assert.ok(set, name);
    {
      for (const index of [0, 4, 19]) {
        const level = set.levels[index];
        if (!level) continue;
        const profile = skillMechanicProfile(def, set, level, level.level, 'spell');
        assert.deepEqual(profile?.hitReasons, [], name + '/' + set.id + '/' + level.level);
        if (name === 'Chaos Bolt' || name === 'Reap') assert.deepEqual(profile?.dpsReasons, []);
        else assert.ok(profile?.dpsReasons.length, name);
        assert.ok(Object.keys(activeSpellDamage(level).damage).length, name);
      }
    }
  }
});

test('alternate nova origin and conditional damage do not establish a single activation', () => {
  const def = definition('Ice Nova');
  const alternate = def.statSets.find((s: { id: string }) => s.id === 'IceNovaPlayerOnFrostbolt');
  const profile = skillMechanicProfile(def, alternate, alternate.levels[0], 1, 'spell');
  assert.ok(profile?.dpsReasons.length);
  const base = def.statSets[0];
  const changed = { ...base, staticLines: [...base.staticLines,
    { sourceIds: ['active_skill_damage_+%_final_vs_chilled_enemies'] }] };
  assert.ok(skillMechanicProfile(def, changed, base.levels[0], 1, 'spell')?.hitReasons.length);
});

test('direct area impacts support one activation without assuming repeated hits', () => {
  const def = definition('Comet');
  for (const id of ['CometPlayer', 'CometFireInfusionPlayer']) {
    const set = def.statSets.find((s: { id: string }) => s.id === id);
    assert.ok(set);
    for (const index of [0, 4, 19]) {
      const level = set.levels[index];
      const profile = skillMechanicProfile(def, set, level, level.level, 'spell', undefined, undefined, false,
        { skillInfusion: id === 'CometPlayer' ? 'none' : 'fire' });
      assert.deepEqual(profile?.hitReasons, []);
      assert.deepEqual(profile?.dpsReasons, []);
      assert.ok(Object.keys(activeSpellDamage(level).damage).length);
    }
  }
  const set = def.statSets[0];
  const changed = { ...set, staticLines: [...set.staticLines, { sourceIds: ['repeat_impact_count'] }] };
  const changedDef = { ...def, statSets: [changed] };
  const profile = skillMechanicProfile(changedDef, changed, set.levels[0], 1, 'spell');
  assert.ok(profile?.hitReasons.length);
  assert.ok(profile?.dpsReasons.length);
});

test('default projectile attacks distinguish direct hits from crossbow reload timing', () => {
  for (const name of ['Bow Shot', 'Crossbow Shot']) {
    const gem = catalog.gems.find((g: { name: string }) => g.name === name);
    const def = gem.skillDefinitions[0];
    const set = def.statSets[0];
    const profile = skillMechanicProfile(def, set, set.levels[0], 1, 'attack', undefined, gem.id);
    assert.deepEqual(profile?.hitReasons, []);
    if (name === 'Bow Shot') assert.deepEqual(profile?.dpsReasons, []);
    else assert.ok(profile?.dpsReasons.some(reason => reason.includes('reload')));
    const unverified = skillMechanicProfile(def, set, set.levels[0], 1, 'attack');
    assert.ok(unverified?.dpsReasons.length);
  }
});

test('static damage belongs to the selected stat set and is not duplicated by levels', () => {
  for (const [name, setId, element] of [
    ['Blazing Glare', 'BlazingGlarePlayer', 'fire'],
    ['Ice Nova', 'IceNovaPlayerOnFrostbolt', 'cold'],
  ]) {
    const gem = catalog.gems.find((entry: { name: string }) => entry.name === name);
    const set = gem.skillDefinitions[0].statSets.find((entry: { id: string }) => entry.id === setId);
    for (const level of [1, 10, 20]) {
      const row = set.levels.find((entry: { level: number }) => entry.level === level);
      const result = activeSpellDamage(row, set);
      assert.deepEqual(result.issues, []);
      assert.ok(result.damage[element as keyof typeof result.damage]);
      const staticRange = set.staticLines.find((line: { sourceIds: string[] }) =>
        line.sourceIds.includes('spell_minimum_base_' + element + '_damage'));
      assert.deepEqual(result.damage[element as keyof typeof result.damage],
        { min: staticRange.values[0], max: staticRange.values[1] });
    }
    const range = set.staticLines.find((line: { sourceIds: string[] }) =>
      line.sourceIds.includes('spell_minimum_base_' + element + '_damage'));
    assert.ok(activeSpellDamage({ ...set.levels[0], statLines: [range] }, set).issues.length);
  }
});

test('numeric source values override display-derived positional values', () => {
  const row = { valuesById: { spell_minimum_base_fire_damage: 12, spell_maximum_base_fire_damage: 18 },
    statLines: [{ sourceIds: ['spell_minimum_base_fire_damage', 'spell_maximum_base_fire_damage'], values: [1, 2] }] };
  assert.deepEqual(activeSpellDamage(row).damage.fire, { min: 12, max: 18 });
});
