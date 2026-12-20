import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveSupportEffect } from './support-effects.ts';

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

test('all pinned resolved support lines agree with their source values', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  let resolved = 0;
  for (const gem of gems.filter((g: { kind: string }) => g.kind === 'support')) {
    for (const definition of gem.skillDefinitions) for (const set of definition.statSets) {
      for (const line of [...set.staticLines, ...(set.levels[0]?.statLines ?? [])]) {
        if (resolveSupportEffect(line, gem.id)) resolved++;
      }
    }
  }
  assert.ok(resolved >= 20, String(resolved));
});
