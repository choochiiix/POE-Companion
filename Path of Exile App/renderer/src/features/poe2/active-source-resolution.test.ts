import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { skillMechanicProfile } from './active-mechanic-profile.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const definition = (name: string) => catalog.gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0];

test('shield damage requires an explicitly resolved equipment calculation', () => {
  const def = definition('Skewer');
  const original = def.statSets[0];
  const ids = ['off_hand_minimum_added_physical_damage_per_15_shield_armour',
    'off_hand_maximum_added_physical_damage_per_15_shield_armour'];
  const set = { ...original, staticLines: [...original.staticLines, { sourceIds: ids }] };
  const selected = { ...def, statSets: [set] };
  const unresolved = skillMechanicProfile(selected, set, set.levels[0], 1, 'attack', true);
  const resolved = skillMechanicProfile(selected, set, set.levels[0], 1, 'attack', true, undefined, true);
  assert.ok(unresolved?.hitReasons.some(reason => reason.includes(ids[0]!)));
  assert.ok(!resolved?.hitReasons.some(reason => reason.includes(ids[0]!)));
  const invalid = { ...set, staticLines: [...original.staticLines, { sourceIds: [ids[0], 'unknown'] }] };
  assert.ok(skillMechanicProfile({ ...def, statSets: [invalid] }, invalid, invalid.levels[0], 1,
    'attack', true, undefined, true)?.hitReasons.some(reason => reason.includes('unknown')));
});

test('selected supplementary speed is accepted only with a valid value', () => {
  const def = definition('Charged Slash');
  const set = def.statSets.find((candidate: { staticLines: { sourceIds: string[] }[] }) =>
    candidate.staticLines.some(line => line.sourceIds.includes('supplementary_stat_container_attack_speed_+%_final')));
  assert.ok(set);
  const id = 'supplementary_stat_container_attack_speed_+%_final';
  const profile = skillMechanicProfile(def, set, set.levels[0], 1, 'attack', true);
  assert.ok(!profile?.hitReasons.some(reason => reason.includes(id)));
  const broken = { ...set, staticLines: set.staticLines.map((line: { sourceIds: string[] }) =>
    line.sourceIds.includes(id) ? { ...line, valuesById: {} } : line) };
  assert.ok(skillMechanicProfile({ ...def, statSets: def.statSets.map((entry: { id: string }) =>
    entry.id === set.id ? broken : entry) }, broken, broken.levels[0], 1, 'attack', true)
    ?.hitReasons.some(reason => reason.includes(id)));
});
