import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveSupportEffect } from './support-effects.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';

test('ordinary support source effects retain signed values and actor scope', () => {
  const resolve = (text: string, source: string, value: number) =>
    resolveSupportEffect({ text, sourceIds: [source], valuesById: { [source]: value } }, 'test');
  assert.deepEqual(resolve('Supported Spells deal 35% more Damage',
    'support_slow_cast_spell_damage_+%_final', 35),
    [{ id: 'test:damage', stat: 'damage', kind: 'MORE', value: 35, skillKind: 'spell' }]);
  assert.deepEqual(resolve('Supported Skills have 20% less Skill Speed',
    'support_fusillade_skill_speed_+%_final', -20)?.map(m => [m.stat, m.value]),
    [['attackSpeed', -20], ['castSpeed', -20]]);
  assert.equal(resolve('Supported Skills have 75% increased Critical Damage Bonus',
    'base_critical_strike_multiplier_+', 75)?.[0]?.kind, 'INC');
  assert.equal(resolve('Supported Skills have 40% more chance to Critically Hit',
    'support_crit_cooldown_crit_chance_+%_final', 40)?.[0]?.stat, 'critChance');
  assert.equal(resolve('Supported Skills have 20% less Skill Speed',
    'support_fusillade_skill_speed_+%_final', 20), undefined);
  assert.equal(resolve('Supported Skills deal 30% more Damage against Bleeding enemies',
    'support_bloodlust_damage_+%_final_vs_bleeding_enemies', 30), undefined);
  assert.equal(resolve('Supported Skills deal 30% more Damage',
    'support_bloodlust_damage_+%_final_vs_bleeding_enemies', 30), undefined);
});

test('base critical chance is a flat percentage point bonus', () => {
  const source = 'additional_base_critical_strike_chance';
  const line = { text: '+5% to Critical Hit Chance', sourceIds: [source], valuesById: { [source]: 500 } };
  const modifiers = resolveSupportEffect(line, 'base')!;
  assert.deepEqual(modifiers, [{ id: 'base:critChance', stat: 'critChance', kind: 'BASE', value: 5 }]);
  assert.equal(resolveSupportEffect({ ...line, valuesById: { [source]: 5 } }, 'base'), undefined);
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {},
    skill: { id: 'spell', kind: 'spell', baseTime: 1, baseCritChance: 5,
      damage: { fire: { min: 100, max: 100 } } },
    sources: [{ id: 'support', kind: 'skill', modifiers }],
  }).offence!;
  assert.equal(result.criticalChance, 10);
});

test('Rigwald attack speed follows the selected weapon set', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines = gems.find((g: { name: string }) => g.name === "Rigwald's Ferocity")
    .skillDefinitions[0].statSets[0].staticLines;
  assert.equal(resolveSupportEffect(lines[0], 'rigwald'), undefined);
  assert.deepEqual(lines.flatMap((line: Parameters<typeof resolveSupportEffect>[0]) =>
    resolveSupportEffect(line, 'rigwald', 1) ?? []).map((m: { value: number }) => m.value), [30]);
  assert.deepEqual(lines.flatMap((line: Parameters<typeof resolveSupportEffect>[0]) =>
    resolveSupportEffect(line, 'rigwald', 2) ?? []).map((m: { value: number }) => m.value), [-10]);
});

test('all pinned resolved support lines agree with their source values', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  let resolved = 0;
  for (const gem of gems.filter((g: { kind: string }) => g.kind === 'support')) {
    for (const definition of gem.skillDefinitions) for (const set of definition.statSets) {
      for (const line of [...set.staticLines, ...set.levels.flatMap((level: { statLines: unknown[] }) => level.statLines)]) {
        if (resolveSupportEffect(line, gem.id)) resolved++;
      }
    }
  }
  assert.ok(resolved >= 20, String(resolved));
});

test('paired elemental and attack-scoped effects retain their distinct scopes', () => {
  const resolve = (text: string, source: string, value: number) =>
    resolveSupportEffect({ text, sourceIds: [source], valuesById: { [source]: value } }, 'test');
  assert.deepEqual(resolve('Supported Skills deal 50% less Fire and Lightning Damage',
    'support_fire_and_lightning_damage_+%_final', -50)?.map(m => [m.stat, m.value]),
    [['fireDamage', -50], ['lightningDamage', -50]]);
  assert.equal(resolve('Supported Skills deal 20% more Elemental Attack damage',
    'support_attack_skills_elemental_damage_+%_final', 20)?.[0]?.skillKind, 'attack');
  assert.equal(resolve('Supported Spells deal 30% more Hit Damage',
    'support_controlled_destruction_spell_damage_+%_final', 30)?.[0]?.skillKind, 'spell');
  assert.equal(resolve('Supported Spells deal 30% more Hit Damage',
    'support_controlled_destruction_spell_damage_+%_final_while_full', 30), undefined);
});

test('pinned support values drive typed hits, speed and critical chance', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines = (name: string) => {
    const gem = gems.find((g: { name: string }) => g.name === name);
    return gem.skillDefinitions[0].statSets[0].staticLines as Parameters<typeof resolveSupportEffect>[0][];
  };
  const modifiers = [
    ...lines('Cold Attunement').flatMap(line => resolveSupportEffect(line, 'cold') ?? []),
    ...lines('Rapid Casting II').flatMap(line => resolveSupportEffect(line, 'cast') ?? []),
    ...lines('Pinpoint Critical').flatMap(line => resolveSupportEffect(line, 'crit') ?? []),
  ];
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {},
    skill: { id: 'spell', kind: 'spell', baseTime: 1, baseCritChance: 5,
      damage: { fire: { min: 100, max: 100 }, cold: { min: 100, max: 100 },
        physical: { min: 100, max: 100 } } },
    sources: [{ id: 'supports', kind: 'skill', modifiers }],
  }).offence!;
  assert.equal(result.damage.fire.afterResistance, 50);
  assert.equal(result.damage.cold.afterResistance, 100);
  assert.equal(result.damage.physical.afterResistance, 100);
  assert.equal(result.rate, 1.2);
  assert.equal(result.criticalChance, 8);
});

test('pinned Precision and Heightened Accuracy resolve distinct accuracy operations', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const resolve = (name: string) => {
    const gem = gems.find((g: { name: string }) => g.name === name);
    return gem.skillDefinitions[0].statSets[0].staticLines.flatMap(
      (line: Parameters<typeof resolveSupportEffect>[0]) => resolveSupportEffect(line, name) ?? [],
    );
  };
  assert.deepEqual(resolve('Precision II').map((m: { stat: string; kind: string; value: number }) =>
    [m.stat, m.kind, m.value]), [['accuracy', 'INC', 50]]);
  assert.deepEqual(resolve('Heightened Accuracy II').map((m: { stat: string; kind: string; value: number }) =>
    [m.stat, m.kind, m.value]), [['accuracy', 'MORE', 50]]);
  assert.equal(resolveSupportEffect({
    text: 'Supported Skills have 30% more Accuracy Rating if used while Empowered',
    sourceIds: ['support_discount_accuracy_rating_+%_final_if_empowered'],
    valuesById: { 'support_discount_accuracy_rating_+%_final_if_empowered': 30 },
  }, 'conditional'), undefined);
});

test('Pure Brutality removes elemental and chaos hits without removing physical damage', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = gems.find((row: { name: string }) => row.name === 'Pure Brutality');
  const modifiers = gem.skillDefinitions[0].statSets[0].staticLines.flatMap(
    (line: Parameters<typeof resolveSupportEffect>[0]) => resolveSupportEffect(line, 'brutality') ?? [],
  );
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {},
    skill: { id: 'spell', kind: 'spell', baseTime: 1, baseCritChance: 0,
      damage: { physical: { min: 100, max: 100 }, fire: { min: 100, max: 100 },
        chaos: { min: 100, max: 100 } } },
    sources: [{ id: 'support', kind: 'skill', modifiers }],
  }).offence!;
  assert.equal(result.damage.physical.afterResistance, 130);
  assert.equal(result.damage.fire.afterResistance, 0);
  assert.equal(result.damage.chaos.afterResistance, 0);
});
