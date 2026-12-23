import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deliveryFacts } from './delivery.ts';
import type { Candidate, Profile } from './types.ts';
import type { SkillRecord } from '../theory-data.ts';

const pinned = JSON.parse(readFileSync(new URL('../../../../public/poe2/skills/data.json', import.meta.url), 'utf8')) as { gems: SkillRecord[] };
const gem = (name: string) => pinned.gems.find(record => record.name === name)!;
const profile = (types: string[]): Profile => ({
  skill: gem('Spark'), group: { weaponSet: 1, level: 1 }, draft: {},
  types: new Set(types), components: new Set(['Lightning' as const]),
  attack: types.includes('Attack'), spell: types.includes('Spell'), hit: true, dot: false, minion: false,
  manual: true, blocked: [], unknown: [],
});
function candidate(name: string, types: string[], linked: SkillRecord[] = []): Candidate {
  const support = gem(name);
  const set = support.skillDefinitions.find(definition => definition.primary)!.statSets[0];
  return { profile: profile(types), support, linked, encounter: { penalty: 0, enemy: 0 },
    lines: [...(set.staticLines ?? []), ...(set.levels[0]?.statLines ?? [])].map(line => line.text),
    costMultiplier: support.skillDefinitions.find(definition => definition.primary)?.supportRules?.costMultiplier,
  };
}

test('pinned delivery effects require compatible scope and preserve tradeoffs', () => {
  const projectile = ['Projectile', 'Spell', 'Hit'];
  const area = deliveryFacts(candidate('Magnified Area II', ['Spell', 'Area']));
  assert.equal(area.benefits[0]?.goal, 'clear');
  assert.match(area.tradeoffs.join(' '), /130%/);
  assert.equal(deliveryFacts(candidate('Concentrated Area', ['Spell', 'Area'])).benefits.length, 0);
  const multishot = deliveryFacts(candidate('Multishot II', projectile));
  assert.equal(multishot.benefits[0]?.goal, 'clear');
  assert.match(multishot.tradeoffs.join(' '), /20% less Skill Speed/);
  assert.equal(deliveryFacts(candidate('Multishot II', projectile, [gem('Ricochet III')])).benefits.length, 0);
  assert.equal(deliveryFacts(candidate('Multishot II', [...projectile, 'ProjectilesNumberModifiersNotApplied'])).benefits.length, 0);
  assert.equal(deliveryFacts(candidate('Chain III', projectile, [gem('Pierce III')])).benefits.length, 0);
  assert.ok(deliveryFacts(candidate('Chain II', projectile)).benefits[0]?.condition);
  assert.equal(deliveryFacts(candidate('Rapid Casting II', ['Spell'])).benefits[0]?.goal, 'speed');
  assert.equal(deliveryFacts(candidate('Rapid Casting II', ['Spell', 'FixedCastTime'])).benefits.length, 0);
  assert.equal(deliveryFacts(candidate('Rapid Attacks II', ['Spell'])).benefits.length, 0);
  assert.equal(deliveryFacts(candidate('Cooldown Recovery II', ['Spell', 'Cooldown'])).benefits[0]?.goal, 'speed');
  assert.equal(deliveryFacts(candidate('Cooldown Recovery II', ['Spell'])).benefits.length, 0);
});
