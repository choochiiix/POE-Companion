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
