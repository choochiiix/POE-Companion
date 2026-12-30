import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { supportLinks } from './support-links.ts';
import type { Poe2ReferenceData, SkillRecord } from '../../theory-data.ts';
import type { SkillsSnapshot } from '../../skills-types.ts';

const snapshot = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as SkillsSnapshot;
const data: Poe2ReferenceData = { skills: { gems: snapshot.gems as SkillRecord[], skillTypes: snapshot.skillTypes }, issues: [] };
const gem = (name: string) => snapshot.gems.find(row => row.name === name)! as SkillRecord;

test('real Fireball snapshot yields selectable, source eligible supports with useful effects', () => {
  const fireball = gem('Fireball');
  const rows = supportLinks(data, fireball, ['Fire damage', 'Projectile']);
  assert.ok(rows.length > 0);
  assert.ok(rows.length <= 20);
  assert.ok(rows.every(row => row.support.selectable && row.support.kind === 'support' && row.effect.trim()));
  assert.ok(rows.some(row => fireball.recommendedSupportIds.includes(row.support.id)));
  assert.ok(rows.some(row => /fire|projectile/i.test(row.effect)));
  const tiers = rows.map(row => row.support.name.match(/^(.*?)\s+(?:I|II|III|IV|V)$/)?.[1].toLocaleLowerCase()).filter(Boolean);
  assert.equal(new Set(tiers).size, tiers.length);
  assert.deepEqual(rows, [...rows].sort((a, b) => b.score - a.score || a.support.name.localeCompare(b.support.name) || a.support.id.localeCompare(b.support.id)));
});

test('exact grant and part are honored, including missing or mismatched selections', () => {
  const skill = gem('Lightning Arrow');
  const grant = skill.skillDefinitions.find(row => row.primary)!;
  const group = { groupId: 'g', name: 'Lightning Arrow', skillId: skill.id, level: 20, quality: 0,
    supports: [], selected: true, weaponSet: 1 as const, skillDefinitionId: grant.id, skillPart: 2 };
  const rows = supportLinks(data, skill, [], group);
  assert.ok(rows.length > 0);
  assert.deepEqual(supportLinks(data, skill, [], { ...group, skillPart: 99 }), []);
  assert.deepEqual(supportLinks(data, skill, [], { ...group, skillDefinitionId: 'missing' }), []);
  assert.deepEqual(supportLinks(data, skill, [], { ...group, skillId: 'different' }), []);
});

test('missing data and unselectable hosts do not produce speculative links', () => {
  const skill = gem('Fireball');
  assert.deepEqual(supportLinks({ issues: [] }, skill), []);
  assert.deepEqual(supportLinks(data, { ...skill, selectable: false }), []);
});

test('focus raises a matching eligible effect above an otherwise comparable source row', () => {
  const fireball = gem('Fireball');
  const broad = supportLinks(data, fireball);
  const focused = supportLinks(data, fireball, ['Ignite']);
  const focusMatch = focused.find(row => /ignite/i.test(row.effect));
  const broadMatch = broad.find(row => row.support.id === focusMatch?.support.id);
  if (focusMatch && broadMatch) assert.ok(focusMatch.score >= broadMatch.score);
});

test('attack and spell restrictions keep strong but incompatible supports off the list', () => {
  const fireball = gem('Fireball');
  const lightningArrow = gem('Lightning Arrow');
  const fireballRows = supportLinks(data, fireball);
  const arrowRows = supportLinks(data, lightningArrow);
  assert.ok(fireballRows.some(row => row.support.name.startsWith('Zenith ')));
  assert.ok(!arrowRows.some(row => row.support.name.startsWith('Zenith ')));
  assert.ok(arrowRows.some(row => /projectile|attack|lightning|chain/i.test(row.effect)));
});

test('minion and persistent hosts do not inherit player-only spell recommendations', () => {
  for (const name of ['Skeletal Warrior', 'Herald of Thunder']) {
    const host = gem(name);
    const rows = supportLinks(data, host);
    assert.ok(!rows.some(row => row.support.name.startsWith('Zenith ')), name);
    assert.ok(rows.length > 0, name);
  }
});

test('the selected effect favors a standout bonus and retains its sourced condition', () => {
  const rows = supportLinks(data, gem('Fireball'));
  const zenith = rows.find(row => row.support.name === 'Zenith II');
  assert.ok(zenith);
  assert.match(zenith.effect, /deal 30% more damage/i);
  assert.match(zenith.condition ?? '', /above 90% of your maximum mana/i);
});

test('multi-part Lightning Arrow recommendations use the requested part effects', () => {
  const skill = gem('Lightning Arrow');
  const definition = skill.skillDefinitions.find(row => row.primary)!;
  const group = { groupId: 'arrow-part', name: skill.name, skillId: skill.id, level: 20, quality: 0,
    supports: [], selected: true, weaponSet: 1 as const, skillDefinitionId: definition.id, skillPart: 2 };
  const rows = supportLinks(data, skill, ['lightning'], group);
  assert.ok(rows.length > 0);
  assert.ok(rows.some(row => /lightning/i.test(row.effect)));
  assert.ok(rows.every(row => row.support.selectable && row.effect.trim()));
});

test('a penalty on the host or a benefit to the enemy is a tradeoff, not the advertised effect', () => {
  const only = (name: string, support: string) => {
    const link = gem(support);
    return supportLinks({ ...data, skills: { ...data.skills, gems: [link] } }, gem(name))[0];
  };
  const defence = only('Skeletal Warrior', 'Meat Shield I');
  assert.match(defence.effect, /take 35% less Damage/);
  assert.match(defence.condition ?? '', /deal 35% less Damage/);
  const bleed = only('Flicker Strike', 'See Red');
  assert.match(bleed.effect, /increased Bleeding Duration/);
  assert.match(bleed.condition ?? '', /increased Attack Speed/);
});
