import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skillMechanicProfile } from './active-mechanic-profile.ts';
import { activeSpellDamage } from './active-spell-damage.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));

for (const name of ['Power Siphon', 'Chaos Bolt', 'Bone Cage', 'Freezing Shards', 'Reap']) {
  test(name + ' resolves the selected landed hit at multiple source levels', () => {
    const definition = catalog.gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0];
    const set = definition.statSets[0];
    for (const level of [1, 10, 20]) {
      const row = set.levels.find((entry: { level: number }) => entry.level === level);
      const profile = skillMechanicProfile(definition, set, row, level, 'spell', undefined, undefined, undefined,
        name === 'Power Siphon' ? { targetInCullingRange: true } : undefined);
      assert.deepEqual(profile?.hitReasons, []);
      const damage = activeSpellDamage(row);
      assert.deepEqual(damage.issues, []);
      assert.ok(Object.keys(damage.damage).length);
      if (['Bone Cage', 'Freezing Shards'].includes(name)) assert.ok(profile?.dpsReasons.length);
      if (name === 'Reap') assert.deepEqual(profile?.dpsReasons, []);
    }
  });
}

test('unreviewed effects still block the landed hit', () => {
  const definition = catalog.gems.find((gem: { name: string }) => gem.name === 'Bone Cage').skillDefinitions[0];
  const set = definition.statSets[0];
  const altered = { ...set, staticLines: [...set.staticLines, { sourceIds: ['unknown_pin_damage_modifier'] }] };
  assert.ok(skillMechanicProfile(definition, altered, set.levels[0], 1, 'spell')?.hitReasons.length);
});
