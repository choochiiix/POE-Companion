import { gemCard, gemParts } from './gem-card.ts';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { duplicateSkillGroup, readSkillGroups, supportCompatibility } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';

const active = (id: string): SkillGem => ({
  id, name: id, kind: 'active', gemType: 'active', itemClass: 'Skill Gem', releaseState: 'released',
  selectable: true, tags: [], tagLabels: [], description: '', grantIds: [`${id}Player`],
  requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 }, weaponTypes: [], maxQuality: 0,
  qualityApplicable: false, skillDefinitions: [{ id: `${id}Player`, displayName: id, description: '', types: ['Spell'],
    manuallyCasted: true, weaponRestrictions: [], castTimeMs: 1000, statSets: [], primary: true }], recommendedSupportIds: [],
});

test('skill groups keep an independent selected group per weapon set', () => {
  const gems = [active('fireball'), active('icebolt')];
  const groups = readSkillGroups([
    { groupId: 'one', skillId: 'fireball', selected: true, weaponSet: 1 },
    { groupId: 'two', skillId: 'icebolt', selected: true, weaponSet: 2 },
  ], gems);
  assert.deepEqual(groups.map(group => group.selected), [true, true]);
  assert.deepEqual(groups.map(group => group.weaponSet), [1, 2]);
});

test('normalizing and duplicating a group retains the selected calculation part', () => {
  const groups = readSkillGroups([
    { groupId: 'one', skillId: 'fireball', selected: true, weaponSet: 1, skillPart: 2,
      skillDefinitionId: 'fireballPlayer', statSetId: 'selected-set' },
  ], [active('fireball')]);
  assert.equal(groups[0].skillPart, 2);
  assert.equal(groups[0].skillDefinitionId, 'fireballPlayer');
  assert.equal(groups[0].statSetId, 'selected-set');
  const copies = duplicateSkillGroup(groups, groups[0]);
  assert.equal(copies[1].skillPart, 2);
  assert.equal(readSkillGroups(copies, [active('fireball')])[1].skillPart, 2);
});

test('support metadata follows membership and duplicates independently', () => {
  const support = { ...active('support'), kind: 'support' as const, gemType: 'support' as const };
  const groups = readSkillGroups([{ groupId: 'one', skillId: 'fireball', enabled: false,
    supports: ['support'], supportMetadata: { support: { level: 3, quality: 10, enabled: false, statSetId: 'support-set' }, removed: { level: 5 } } }], [active('fireball'), support]);
  assert.equal(groups[0].enabled, false);
  assert.deepEqual(groups[0].supportMetadata, { support: { level: 3, quality: 10, enabled: false, statSetId: 'support-set' } });
  const copy = duplicateSkillGroup(groups, groups[0]);
  assert.deepEqual(copy[1].supportMetadata, groups[0].supportMetadata);
  assert.notEqual(copy[1].supportMetadata, groups[0].supportMetadata);
});

test('duplicate skill group copies its setup and selects a uniquely named same-set comparison', () => {
  const original = { groupId: 'fireball', name: 'Fireball', skillId: 'fireball', level: 18, quality: 12,
    supports: ['support-a'], selected: true, weaponSet: 1 };
  const otherSet = { ...original, groupId: 'other', name: 'Other', selected: true, weaponSet: 2 };
  const result = duplicateSkillGroup([original, otherSet], original);
  assert.deepEqual(result.map(group => group.selected), [false, true, true]);
  assert.equal(result[2].groupId, 'fireball-copy');
  assert.equal(result[2].name, 'Fireball copy');
  assert.equal(result[2].skillId, 'fireball');
  assert.equal(result[2].level, 18);
  assert.deepEqual(result[2].supports, ['support-a']);
  assert.notEqual(result[2].supports, original.supports);
  assert.equal(result[1].selected, true, 'another weapon set selection is untouched');
});

test('support compatibility resolves exact postfix type rules and leaves dynamic conditions unverified', () => {
  const support: SkillGem = {
    ...active('support'), id: 'support', kind: 'support', gemType: 'support',
    skillDefinitions: [{ ...active('support').skillDefinitions[0], supportRules: {
      allowedTypes: ['Spell'], excludedTypes: ['Triggered'], addedTypes: null, supportsGemsOnly: false,
    } }],
  };
  assert.equal(supportCompatibility(active('fireball'), support, ['Spell', 'Attack', 'Triggered']).state, 'eligible');
  assert.equal(supportCompatibility({ ...active('triggered'), skillDefinitions: [{ ...active('triggered').skillDefinitions[0], types: ['Spell', 'Triggered'] }] }, support, ['Spell', 'Triggered']).state, 'ineligible');
  const unknown: SkillGem = { ...support, skillDefinitions: [{ ...support.skillDefinitions[0], supportRules: {
    allowedTypes: ['SupportedByUnknownCondition'], excludedTypes: null, addedTypes: null, supportsGemsOnly: false,
  } }] };
  assert.equal(supportCompatibility(active('fireball'), unknown, ['Spell']).state, 'unverified');
});

test('source type lists match any remaining postfix stack entry', () => {
  const support: SkillGem = {
    ...active('support'), kind: 'support', gemType: 'support',
    skillDefinitions: [{ ...active('support').skillDefinitions[0], supportRules: {
      allowedTypes: ['Spell'], excludedTypes: ['Triggered', 'Persistent', 'FixedCastTime'],
      addedTypes: null, supportsGemsOnly: false,
    } }],
  };
  const known = ['Spell', 'Triggered', 'Persistent', 'FixedCastTime'];
  const persistent = active('persistent');
  persistent.skillDefinitions[0].types.push('Persistent');
  assert.equal(supportCompatibility(active('spell'), support, known).state, 'eligible');
  assert.equal(supportCompatibility(persistent, support, known).state, 'ineligible');
  assert.equal(supportCompatibility(active('spell'), support, ['Spell']).state, 'unverified');
});

test('support compatibility can evaluate the selected grant without assuming other grants', () => {
  const gem = active('multi');
  gem.skillDefinitions.push({ ...gem.skillDefinitions[0], id: 'attack', types: ['Attack'], primary: false });
  const support: SkillGem = { ...active('support'), kind: 'support', gemType: 'support',
    skillDefinitions: [{ ...active('support').skillDefinitions[0], supportRules: {
      allowedTypes: ['Spell'], excludedTypes: null, addedTypes: null, supportsGemsOnly: false,
    } }] };
  assert.equal(supportCompatibility(gem, support, ['Spell', 'Attack']).state, 'unverified');
  assert.equal(supportCompatibility(gem, support, ['Spell', 'Attack'], 'multiPlayer').state, 'eligible');
  assert.equal(supportCompatibility(gem, support, ['Spell', 'Attack'], 'attack').state, 'ineligible');
  assert.equal(supportCompatibility(gem, support, ['Spell', 'Attack'], 'missing').state, 'unverified');
});

test('pinned gem snapshot excludes DNT rows and supplies per-level spell damage and local art', () => {
  type Damage = Record<string, { min: number; max: number }>;
  type Level = { level: number; damage?: Damage };
  type Gem = {
    id: string; name: string; gemType: string; icon: string | null;
    skillDefinitions: Array<{ kind?: string; calculation?: { levels?: Level[] } }>;
  };
  type Snapshot = {
    patch: string; sourceVersion: string;
    gemCounts: { active: number; spirit: number; support: number; excluded: number };
    artwork: { available: number; missing: number };
    gems: Gem[];
  };
  const snapshot = JSON.parse(readFileSync(path.resolve(process.cwd(), 'renderer/public/poe2/skills/data.json'), 'utf8')) as Snapshot;
  assert.equal(snapshot.patch, '1.0.0 Hotfix 9');
  assert.equal(snapshot.sourceVersion, '1.0.0.2.8');
  assert.deepEqual(snapshot.gemCounts, { active: 632, spirit: 49, support: 717, excluded: 94 });
  assert.equal(snapshot.gems.length, 1398);
  assert.equal(snapshot.gems.some(gem => /DNT|UNUSED/i.test(gem.name)), false);
  const fireball = snapshot.gems.find(gem => gem.name === 'Fireball');
  assert.ok(fireball?.icon);
  const damage = fireball?.skillDefinitions[0]?.calculation?.levels?.find(level => level.level === 20)?.damage?.fire;
  assert.deepEqual(damage, { min: 266, max: 399 });
  const iconPath = path.resolve(process.cwd(), 'renderer/public', fireball!.icon!.replace(/^\//, ''));
  assert.equal(existsSync(iconPath), true);
  assert.ok(snapshot.artwork.available > 1000);
  assert.ok(snapshot.artwork.missing > 0);
});

test('game cards use the pinned level, static lines, reservations and quality', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as { gems: SkillGem[] };
  const cull = gemCard(gems.find(g => g.name === 'Cull The Weak')!, 3, 0);
  const facts = Object.fromEntries(cull.facts);
  assert.equal(facts.Cost, '8 Mana');
  assert.equal(facts.Weapon, 'Spear');
  assert.equal(facts.Requires, 'Level 6, 14 Dex');
  assert.equal(facts['Attack damage'], '109%');
  assert.ok(cull.effects.includes('Culling Strike'));
  const trinity = gemCard(gems.find(g => g.name === 'Trinity')!, 23, 20);
  assert.equal(Object.fromEntries(trinity.facts).Reservation, '100 Spirit');
  assert.match(trinity.qualityEffects[0], /^15 /);
  for (const gem of gems) {
    const card = gemCard(gem, 1, 0);
    assert.ok(!card.qualityEffects.some(text => text.includes('{')), gem.name);
  }
});

test('skill parts separate same-skill stat sets from additional grants', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as { gems: SkillGem[] };
  const shot = gems.find(g => g.name === 'Ice Shot')!;
  const parts = gemParts(shot);
  assert.deepEqual(parts.map(part => part.name), ['Arrow', 'Shards']);
  assert.match(gemCard(shot, 9, 0, parts[0]).effects.join(' '), /Chill/);
  assert.match(gemCard(shot, 9, 0, parts[1]).effects.join(' '), /Fires 7 Projectiles/);
  const plague = gems.find(g => g.name === 'Plague Bearer')!;
  const [bearer, nova] = gemParts(plague);
  assert.equal(nova.name, 'Plague Nova');
  assert.match(gemCard(plague, 4, 0, bearer).effects.join(' '), /Stores/);
  assert.match(gemCard(plague, 4, 0, nova).effects.join(' '), /Nova radius/);
  assert.equal(Object.fromEntries(gemCard(plague, 4, 0, nova).facts).Reservation, undefined);
});
