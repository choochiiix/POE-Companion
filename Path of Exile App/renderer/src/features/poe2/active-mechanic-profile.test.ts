import test from 'node:test';
import assert from 'node:assert/strict';
import { skillMechanicProfile } from './active-mechanic-profile.ts';

test('unidentified active lines cannot qualify as pin effects', () => {
  const level = { level: 1, statLines: [] };
  const set = { id: 'set', levels: [level], staticLines: [{ sourceIds: [], text: 'Unknown effect' }] };
  const definition = { id: 'skill', types: ['Spell', 'Hit'], statSets: [set] };
  const profile = skillMechanicProfile(definition, set, level, 1, 'spell');
  assert.ok(profile?.hitReasons.some(reason => reason.includes('Unknown effect')));
});

test('identified pin effects remain hit-neutral', () => {
  const level = { level: 1, statLines: [] };
  const set = { id: 'set', levels: [level], staticLines: [
    { sourceIds: ['active_skill_pins_as_though_dealt_damage_+%_final'] },
  ] };
  const definition = { id: 'skill', types: ['Spell', 'Hit'], statSets: [set] };
  assert.deepEqual(skillMechanicProfile(definition, set, level, 1, 'spell')?.hitReasons, []);
});
