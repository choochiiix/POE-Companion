import { gemCard, gemParts, gemReference, supportCard } from './gem-card.ts';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { supportSockets, duplicateSkillGroup, readSkillGroups, supportCompatibility, skillInfusionOptions, hasFrostboltTargetOptions, hasFrenzyChargeOption, hasFlickerStrikeChargeOption, hasProjectileHitsOption, projectileHitLimit } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';

const active = (id: string): SkillGem => ({
  id, name: id, kind: 'active', gemType: 'active', itemClass: 'Skill Gem', releaseState: 'released',
  selectable: true, tags: [], tagLabels: [], description: '', grantIds: [`${id}Player`],
  requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 }, weaponTypes: [], maxQuality: 0,
  qualityApplicable: false, skillDefinitions: [{ id: `${id}Player`, displayName: id, description: '', types: ['Spell'],
    manuallyCasted: true, weaponRestrictions: [], castTimeMs: 1000, statSets: [], primary: true }], recommendedSupportIds: [],
});

test('infusion context is explicit, skill-specific and preserved through copies', () => {
  const arc = active('arc');
  arc.skillDefinitions[0].id = 'projectile_arc';
  const fireball = active('fireball');
  fireball.skillDefinitions[0].id = 'fireball';
  assert.deepEqual(skillInfusionOptions(arc), ['none', 'lightning']);
  assert.deepEqual(skillInfusionOptions(fireball), ['none', 'fire']);
  const groups = readSkillGroups([
    { groupId: 'a', skillId: 'arc', skillInfusion: 'lightning' },
    { groupId: 'b', skillId: 'fireball', skillInfusion: 'fire' },
    { groupId: 'c', skillId: 'fireball', skillInfusion: 'lightning' },
    { groupId: 'd', skillId: 'arc' },
    { groupId: 'e', skillId: 'arc', skillInfusion: 'none' },
  ], [arc, fireball]);
  assert.deepEqual(groups.map(group => group.skillInfusion), ['lightning', 'fire', undefined, undefined, 'none']);
  const copies = duplicateSkillGroup(groups, groups[0]);
  assert.equal(copies.at(-1)?.skillInfusion, 'lightning');
});

test('Frostbolt targeting context is tri-state and restricted to its source definition', () => {
  const frostbolt = active('frostbolt');
  frostbolt.skillDefinitions[0]!.id = 'frost_bolt';
  const other = active('other');
  assert.equal(hasFrostboltTargetOptions(frostbolt), true);
  assert.equal(hasFrostboltTargetOptions(other), false);
  const groups = readSkillGroups([
    { groupId: 'a', skillId: 'frostbolt', firstEnemyHit: true, terrainExplosionHitsTarget: false },
    { groupId: 'b', skillId: 'frostbolt', firstEnemyHit: 'true', terrainExplosionHitsTarget: 1 },
    { groupId: 'c', skillId: 'other', firstEnemyHit: true, terrainExplosionHitsTarget: true },
  ], [frostbolt, other]);
  assert.deepEqual(groups.map(group => [group.firstEnemyHit, group.terrainExplosionHitsTarget]),
    [[true, false], [undefined, undefined], [undefined, undefined]]);
  const copy = duplicateSkillGroup(groups, groups[0]!).at(-1)!;
  assert.equal(copy.firstEnemyHit, true);
  assert.equal(copy.terrainExplosionHitsTarget, false);
});

test('charge counts are explicit nonnegative integers restricted to the supported gems', () => {
  const spear = active('Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow');
  spear.skillDefinitions[0]!.id = 'player_ranged_spear';
  const flicker = active('Metadata/Items/Gems/SkillGemFlickerStrike');
  flicker.skillDefinitions[0]!.id = 'flicker_strike';
  assert.equal(hasFrenzyChargeOption(spear), true);
  assert.equal(hasFlickerStrikeChargeOption(flicker), true);
  const groups = readSkillGroups([
    { groupId: 'a', skillId: spear.id, frenzyCharges: 0, powerCharges: 4 },
    { groupId: 'b', skillId: flicker.id, powerCharges: 2, frenzyCharges: 3 },
    { groupId: 'c', skillId: flicker.id, powerCharges: -1 },
    { groupId: 'd', skillId: spear.id, frenzyCharges: '0' },
  ], [spear, flicker]);
  assert.deepEqual(groups.map(group => [group.frenzyCharges, group.powerCharges]),
    [[0, undefined], [undefined, 2], [undefined, undefined], [undefined, undefined]]);
  assert.equal(duplicateSkillGroup(groups, groups[1]!).at(-1)?.powerCharges, 2);
});

test('pinned spear skills preserve explicit Frenzy Charge counts', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const spears: SkillGem[] = catalog.gems.filter((gem: SkillGem) =>
    gem.name === 'Lightning Spear' || gem.name === 'Glacial Lance');
  assert.equal(spears.length, 2);
  assert.ok(spears.every(hasFrenzyChargeOption));
  const groups = readSkillGroups(spears.map(gem => ({ skillId: gem.id, frenzyCharges: 0 })), spears);
  assert.deepEqual(groups.map(group => group.frenzyCharges), [0, 0]);
});

test('Freezing Shards projectile hit counts require an explicit value from one to five', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const shards: SkillGem = catalog.gems.find((gem: SkillGem) => gem.name === 'Freezing Shards');
  const other = active('other');
  assert.equal(hasProjectileHitsOption(shards), true);
  assert.equal(hasProjectileHitsOption(other), false);
  const groups = readSkillGroups([
    ...[1, 5, 0, 6, 1.5, '2', undefined].map((projectileHits, index) =>
      ({ groupId: String(index), skillId: shards.id, projectileHits })),
    { groupId: 'other', skillId: other.id, projectileHits: 3 },
  ], [shards, other]);
  assert.deepEqual(groups.map(group => group.projectileHits),
    [1, 5, undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.equal(duplicateSkillGroup(groups, groups[0]!).at(-1)?.projectileHits, 1);
});

test('multi-hit attack context is explicit and limited to its source gem', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const gems: SkillGem[] = catalog.gems.filter((gem: SkillGem) =>
    gem.name === 'Ethereal Knives' || gem.name === 'Whirling Blades');
  const knives = gems.find(gem => gem.name === 'Ethereal Knives')!;
  const blades = gems.find(gem => gem.name === 'Whirling Blades')!;
  assert.equal(projectileHitLimit(knives), 10);
  assert.equal(projectileHitLimit(blades), 20);
  const groups = readSkillGroups([
    { skillId: knives.id, projectileHits: 10, fromStealth: false, darknessSpent: 0 },
    { skillId: blades.id, projectileHits: 20, fromStealth: false, darknessSpent: 0 },
    { skillId: knives.id, projectileHits: 11, fromStealth: 'false' },
    { skillId: blades.id, projectileHits: 21, darknessSpent: -1 },
  ], gems);
  assert.deepEqual(groups.map(group => [group.projectileHits, group.fromStealth, group.darknessSpent]), [
    [10, false, undefined], [20, undefined, 0], [undefined, undefined, undefined], [undefined, undefined, undefined],
  ]);
});

test('Comet and Ice Nova preserve validated infusion and origin independently', () => {
  const comet = active('comet');
  comet.skillDefinitions[0].id = 'comet';
  const nova = active('nova');
  nova.skillDefinitions[0].id = 'ice_nova';
  assert.deepEqual(skillInfusionOptions(comet), ['none', 'fire']);
  assert.deepEqual(skillInfusionOptions(nova), ['none', 'cold']);
  const groups = readSkillGroups([
    { groupId: 'a', skillId: 'comet', skillInfusion: 'fire', nearFrostbolt: true },
    { groupId: 'b', skillId: 'nova', skillInfusion: 'cold', nearFrostbolt: false },
    { groupId: 'c', skillId: 'nova', skillInfusion: 'fire', nearFrostbolt: 'false' },
    { groupId: 'd', skillId: 'nova' },
  ], [comet, nova]);
  assert.deepEqual(groups.map(group => group.skillInfusion), ['fire', 'cold', undefined, undefined]);
  assert.deepEqual(groups.map(group => group.nearFrostbolt), [undefined, false, undefined, undefined]);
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

test('the gem reference separates shared requirements from the selected part without losing facts', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as { gems: SkillGem[] };
  const staff = gemReference(gems.find(g => g.name === 'Charged Staff')!, 1, 0);
  assert.deepEqual(staff.common, [['Weapon', 'Quarterstaff']]);
  assert.deepEqual(staff.pages[0].facts, [['Cost', '15 Mana'], ['Cast time', '0.75 s']]);
  assert.deepEqual(staff.pages[1].facts, [['Attack damage', '25%']]);
  for (const gem of gems) {
    const { common, pages } = gemReference(gem, 13, 0);
    for (const { part, facts } of pages) {
      const source = gemCard(gem, 13, 0, part).facts.filter(([label]) => !['Level', 'Quality'].includes(label));
      assert.deepEqual([...common, ...facts].sort(), source.sort(), gem.name);
    }
  }
});

test('support previews keep granted effects separate from the direct modifiers', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as { gems: SkillGem[] };
  const fire = supportCard(gems.find(g => g.name === 'Fiery Death')!);
  assert.match(fire.effects.join(' '), /60% chance/);
  assert.doesNotMatch(fire.effects.join(' '), /Explosion radius/);
  assert.deepEqual(fire.extra.map(part => part.name), ['Explosion']);
  assert.ok(fire.extra[0].lines.includes('Explosion radius is 2 metres'));
  assert.deepEqual(supportCard(gems.find(g => g.name === 'Controlled Destruction')!).extra, []);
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

test('socketed skill relationships preserve explicit emptiness and reject invalid imports', () => {
  const blasphemy = active('Metadata/Items/Gems/SkillGemBlasphemy');
  const curse = active('curse');
  curse.skillDefinitions[0].types = ['AppliesCurse'];
  const banner = active('banner');
  banner.skillDefinitions[0].types = ['Banner'];
  const gems = [blasphemy, curse, banner];
  const group = { groupId: 'one', skillId: blasphemy.id };
  assert.equal(readSkillGroups([group], gems)[0].socketedSkillIds, undefined);
  assert.deepEqual(readSkillGroups([{ ...group, socketedSkillIds: [] }], gems)[0].socketedSkillIds, []);
  const valid = readSkillGroups([{ ...group, socketedSkillIds: ['curse'] }], gems);
  assert.deepEqual(valid[0].socketedSkillIds, ['curse']);
  assert.equal(readSkillGroups([{ ...group, socketedSkillIds: ['curse', 'banner'] }], gems)[0].socketedSkillIds, undefined);
  assert.equal(readSkillGroups([{ ...group, socketedSkillIds: ['curse', 'curse'] }], gems)[0].socketedSkillIds, undefined);
  const copy = duplicateSkillGroup(valid, valid[0]);
  assert.deepEqual(copy[1].socketedSkillIds, ['curse']);
  assert.notEqual(copy[1].socketedSkillIds, valid[0].socketedSkillIds);
});

test('support sockets preserve sparse positions and fill legacy or conflicting links in order', () => {
  const ids = ['a', 'b', 'c'];
  const supports = ids.map(id => ({ ...active(id), kind: 'support' as const, gemType: 'support' as const }));
  const [group] = readSkillGroups([{ skillId: 'fireball', supports: ids, supportMetadata: {
    a: { socket: 4, quality: 15 }, b: { socket: 4 }, c: { socket: 6 },
  } }], [active('fireball'), ...supports]);
  assert.equal(group.supportMetadata?.c?.socket, undefined);
  assert.equal(group.supportMetadata?.a.quality, 15);
  assert.deepEqual(supportSockets(group.supports, group.supportMetadata), ['b', 'c', '', 'a', '']);
  assert.deepEqual(supportSockets(ids, undefined), ['a', 'b', 'c', '', '']);
});

test('gem effects preserve source modifier text for every catalog part and level', () => {
  const { gems }: { gems: SkillGem[] } = JSON.parse(readFileSync(
    new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const gem of gems.filter(row => row.name !== 'Coming Soon')) {
    const parts = gemParts(gem);
    if (gem.kind === 'support') {
      assert.ok(parts[0]?.skill.supportRules, gem.id);
      assert.deepEqual(gemCard(gem, 1, 0).effects, gemCard(gem, 1, 0, parts[0]).effects, gem.id);
    }
    for (const part of parts) {
      const { set } = part;
      for (const row of set.levels.length ? set.levels : [{ level: 1, statLines: [] }]) {
        const expected = new Set([...row.statLines, ...(set.staticLines ?? [])].map(line => line.text).filter(Boolean));
        assert.deepEqual(gemCard(gem, row.level, 0, part).effects, [...expected], gem.id);
      }
    }
  }
});
