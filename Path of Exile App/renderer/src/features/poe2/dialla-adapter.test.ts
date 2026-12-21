import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const gem = (name: string) => skills.gems.find((row: { name: string }) => row.name === name);
const dialla = gem("Dialla's Desire");

function adapt(name: string, quality: number) {
  const active = gem(name);
  return adaptPoe2Build({
    level: 70,
    weaponSets: { '1': { 'main-hand': { itemId: 'shortsword', baseId: 'shortsword' } } },
    poe2Skills: [{
      skillId: active.id, level: 1, quality, selected: true, supports: [dialla.id],
      supportMetadata: { [dialla.id]: { level: 1, quality: 0, verified: true } },
    }],
  }, { skills, items: { bases: [{ id: 'shortsword', name: 'Shortsword', itemClass: 'One Hand Sword',
    allowedSlots: ['main-hand'], requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 },
    baseStats: { physical_damage_min: 6, physical_damage_max: 9, attack_time: 645, critical_strike_chance: 500 } }] } });
}

test('Dialla applies active gem level and quality before hit normalization', () => {
  const active = gem('Flicker Strike');
  const set = active.skillDefinitions[0].statSets[0];
  const input = adapt('Flicker Strike', 5);
  const quality = input.sources.find(source => source.id === 'quality:' + active.id);
  assert.equal(quality?.modifiers.find(mod => mod.stat === 'critChance')?.value, 10);
  assert.equal(set.levels.find((row: { level: number }) => row.level === 2).damageMultiplier, 88);
  assert.equal(input.skill?.damageEffectiveness, 0.88);
  assert.ok(!input.sources.find(source => source.id === 'skill:' + active.id)?.unsupported?.some(
    issue => issue.includes('supported_active_skill_gem_') || issue.includes('Quality of Supported Skills'),
  ));
});

test('Dialla quality affects pinned Cast on Critical reservation efficiency', () => {
  const input = adapt('Cast on Critical', 0);
  const group = input.reservationGroups?.[0];
  assert.equal(group?.level, 2);
  assert.equal(group?.baseSpirit, 100);
  assert.equal(group?.reservationEfficiency, 2);
});
