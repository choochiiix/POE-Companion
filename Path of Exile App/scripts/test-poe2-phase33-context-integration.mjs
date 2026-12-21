import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const data = Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],
  ['items','items/items.json'],['skills','skills/data.json']].map(([k,p]) => [k,read('../renderer/public/poe2/'+p)]));
const dir = '../calculation-engine/poe2/validation/reference-driven/';
const spell = read(dir+'phase33-direct-spells-inputs.json').fixtures[0].companionBuild;
const melee = read(dir+'phase33-melee-support-inputs.json').fixtures[0].companionBuild;
function buildFor(name, template = spell) {
  const build = structuredClone(template);
  const gem = data.skills.gems.find(g => g.name === name && g.selectable);
  const def = gem.skillDefinitions[0];
  Object.assign(build.poe2Skills[0], { skillId: gem.id, name, skillDefinitionId: def.id,
    statSetId: def.statSets[0].id, skillPart: 1, level: 1, quality: 0, supports: [], supportMetadata: {} });
  delete build.poe2Skills[0].skillInfusion;
  return build;
}
const evaluate = (build, context = {}) => evaluateBuild(build, data, 0, 0, undefined, context);
const status = (e, metric) => evaluateBuildMetricEligibility(e, metric).status;
test('Arc requires explicit infusion and isolated target for complete DPS', () => {
  const build = buildFor('Arc');
  for (const infusion of [undefined, 'fire', 'cold']) {
    build.poe2Skills[0].skillInfusion = infusion;
    assert.notEqual(status(evaluate(build, { noOtherTargets: true }), 'offence.averageHit'), 'eligible');
  }
  build.poe2Skills[0].skillInfusion = 'none';
  const none = evaluate(build, { noOtherTargets: true });
  assert.equal(status(none, 'offence.averageHit'), 'eligible');
  assert.equal(status(none, 'offence.dps'), 'eligible');
  assert.equal(status(evaluate(build, { noOtherTargets: false }), 'offence.dps'), 'unknown');
  assert.equal(status(evaluate(build), 'offence.dps'), 'unknown');
  build.poe2Skills[0].skillInfusion = 'lightning';
  const lightning = evaluate(build, { noOtherTargets: true });
  assert.equal(status(lightning, 'offence.dps'), 'eligible');
  assert.equal(lightning.result.offence.averageHit, none.result.offence.averageHit * 2);
  assert.equal(lightning.result.offence.dps, none.result.offence.dps * 2);
});
test('Power Siphon requires an explicitly cullable target', () => {
  const build = buildFor('Power Siphon');
  for (const targetInCullingRange of [undefined, false, 'yes']) {
    const e = evaluate(build, { targetInCullingRange });
    assert.notEqual(status(e, 'offence.averageHit'), 'eligible');
    assert.notEqual(status(e, 'offence.dps'), 'eligible');
  }
  const e = evaluate(build, { targetInCullingRange: true });
  assert.equal(status(e, 'offence.averageHit'), 'eligible');
  assert.equal(status(e, 'offence.dps'), 'eligible');
});
test('Fireball without infusion has one explosion; infused delivery remains unresolved', () => {
  const build = buildFor('Fireball');
  build.poe2Skills[0].statSetId = 'FireballExplosionPlayer';
  build.poe2Skills[0].skillPart = 2;
  build.poe2Skills[0].skillInfusion = 'none';
  const none = evaluate(build);
  assert.equal(status(none, 'offence.averageHit'), 'eligible');
  assert.equal(status(none, 'offence.dps'), 'eligible');
  build.poe2Skills[0].skillInfusion = 'fire';
  const fire = evaluate(build);
  assert.equal(status(fire, 'offence.averageHit'), 'eligible');
  assert.notEqual(status(fire, 'offence.dps'), 'eligible');
});
test('real dual maces resolve independently with explicit legal equipment', () => {
  const build = buildFor('Armour Breaker', melee);
  const single = evaluate(build);
  const main = build.weaponSets['1']['main-hand'];
  build.weaponSets['1']['off-hand'] = { ...structuredClone(main), itemId: 'second-mace' };
  const dual = evaluate(build);
  assert.equal(status(dual, 'offence.dps'), 'eligible');
  assert.ok(dual.result.offence.dps > single.result.offence.dps);
  build.weaponSets['1']['off-hand'].baseId = 'missing-base';
  build.weaponSets['1']['off-hand'].itemClass = 'Unknown';
  assert.notEqual(status(evaluate(build), 'offence.dps'), 'eligible');
});



test('new direct-hit profiles retain separate delivery and secondary effects', () => {
  for (const name of ['Frostbolt', 'Essence Drain', 'Bone Blast', 'Storm Wave']) {
    const build = buildFor(name, name === 'Storm Wave' ? melee : spell);
    if (name === 'Storm Wave') {
      const base = data.items.bases.find(b => b.itemClass === 'Warstaff' && b.availability === 'released' &&
        !Object.values(b.requirements ?? {}).some(v => typeof v === 'number' && v > 1));
      assert.ok(base);
      build.weaponSets['1'] = { 'main-hand': { itemId: base.id, baseId: base.id, baseType: base.baseType,
        itemClass: base.itemClass, name: base.name, rarity: 'Normal', requirements: base.requirements, explicit: [] } };
    }
    const e = evaluate(build);
    assert.equal(status(e, 'offence.averageHit'), 'eligible', name);
    assert.equal(status(e, 'offence.dps'), name === 'Storm Wave' ? 'eligible' : 'unknown', name);
    assert.ok(e.result.offence.averageHit > 0, name);
  }
});

test('secondary selections cannot silently replace the primary hit', () => {
  for (const name of ['Frostbolt', 'Essence Drain']) {
    const build = buildFor(name);
    const gem = data.skills.gems.find(g => g.name === name && g.selectable);
    const secondary = gem.skillDefinitions[0].statSets[1];
    Object.assign(build.poe2Skills[0], { statSetId: secondary.id, skillPart: 2 });
    const e = evaluate(build);
    assert.equal(status(e, 'offence.averageHit'), name === 'Frostbolt' ? 'eligible' : 'rejected');
    assert.notEqual(status(e, 'offence.dps'), 'eligible');
  }
});


test('unreviewed source effects cannot authorize a Bone Blast hit', () => {
  const build = buildFor('Bone Blast');
  const gem = structuredClone(data.skills.gems.find(g => g.name === 'Bone Blast' && g.selectable));
  gem.skillDefinitions[0].statSets[0].staticLines.push({
    text: 'Deals 100% more Damage', sourceIds: ['unreviewed_bone_blast_damage'], valuesById: { unreviewed_bone_blast_damage: 100 },
  });
  const mutated = { ...data, skills: { ...data.skills, gems: data.skills.gems.map(g => g.id === gem.id ? gem : g) } };
  const e = evaluateBuild(build, mutated, 0, 0);
  assert.notEqual(status(e, 'offence.averageHit'), 'eligible');
  assert.notEqual(status(e, 'offence.dps'), 'eligible');
});

function attackBuild(name, itemClass) {
  const build = buildFor(name, melee);
  const base = data.items.bases.find(b => b.itemClass === itemClass && b.availability === 'released' &&
    !Object.values(b.requirements ?? {}).some(v => typeof v === 'number' && v > 1));
  assert.ok(base, itemClass);
  build.weaponSets['1'] = { 'main-hand': { itemId: base.id, baseId: base.id, baseType: base.baseType,
    itemClass: base.itemClass, name: base.name, rarity: 'Normal', requirements: base.requirements, explicit: [] } };
  return build;
}
test('ordinary strikes and triggered followups', () => {
  for (const [name, weapon, hit, dps] of [
    ['Charged Slash','One Hand Sword','eligible','eligible'],
    ['Boneshatter','One Hand Mace','eligible','unknown'],
    ['Crushing Fear','Warstaff','unknown','unknown'],
    ["Viper's Bite",'Dagger','eligible','unknown'],
    ['Viper Strike','Dagger','eligible','unknown'],
    ['Whirling Assault','Warstaff','eligible','unknown'],
  ]) {
    const build = attackBuild(name, weapon);
    build.level = 10;
    build.poe2Skills[0].level = 2;
    addAttributes(build);
    const e = evaluate(build);
    assert.equal(status(e, 'offence.averageHit'), hit, name);
    assert.equal(status(e, 'offence.dps'), dps, name);
  }
});function addAttributes(build) {
  const mods = new Map(data.items.mods.map(m => [m.id, m]));
  for (const [slot, tag, attr] of [['ring-one','ring','strength'], ['ring-two','ring','dexterity'],
    ['amulet','amulet','intelligence']]) {
    const base = data.items.bases.find(b => b.availability === 'released' && b.tags.includes(tag) &&
      !b.tags.includes('not_for_sale') && !Object.values(b.requirements ?? {}).some(v => typeof v === 'number' && v > 1) &&
      (b.modPool ?? []).some(id => mods.get(id)?.stats?.length === 1 &&
        mods.get(id).stats[0].id === 'additional_' + attr && mods.get(id).requiredLevel <= 10));
    assert.ok(base);
    const mod = (base.modPool ?? []).map(id => mods.get(id)).find(m => m?.stats?.length === 1 &&
      m.stats[0].id === 'additional_' + attr && m.requiredLevel <= 10);
    build.equipment[slot] = { itemId: base.id, baseId: base.id, baseType: base.baseType, itemClass: base.itemClass,
      name: base.name, rarity: 'Rare', requirements: base.requirements,
      explicit: [{ id: mod.id, text: mod.text, stats: [{ id: mod.stats[0].id, value: mod.stats[0].max }] }] };
  }
}



test('charged and triggered strike secondary sets cannot be treated as ordinary strikes', () => {
  for (const [name, weapon, part] of [['Charged Slash','One Hand Sword',1],
    ['Charged Slash','One Hand Sword',2], ['Boneshatter','One Hand Mace',1],
    ["Viper's Bite",'Dagger',1], ['Viper Strike','Dagger',1]]) {
    const build = attackBuild(name, weapon);
    build.level = 10;
    addAttributes(build);
    const gem = data.skills.gems.find(g => g.name === name && g.selectable);
    Object.assign(build.poe2Skills[0], { level: 2, skillPart: part + 1,
      statSetId: gem.skillDefinitions[0].statSets[part].id });
    assert.notEqual(status(evaluate(build), 'offence.dps'), 'eligible', name);
  }
});
test('wrong weapon and unreviewed source effects gate ordinary strike metrics', () => {
  const build = attackBuild('Charged Slash', 'One Hand Mace');
  assert.notEqual(status(evaluate(build), 'offence.averageHit'), 'eligible');
  const proper = attackBuild('Charged Slash', 'One Hand Sword');
  const gem = structuredClone(data.skills.gems.find(g => g.name === 'Charged Slash' && g.selectable));
  gem.skillDefinitions[0].statSets[0].staticLines.push({
    text: 'Deals 100% more Damage', sourceIds: ['unknown_charged_slash_effect'],
    valuesById: { unknown_charged_slash_effect: 100 },
  });
  const mutated = { ...data, skills: { ...data.skills, gems: data.skills.gems.map(g => g.id === gem.id ? gem : g) } };
  const e = evaluateBuild(proper, mutated, 0, 0);
  assert.notEqual(status(e, 'offence.averageHit'), 'eligible');
  assert.notEqual(status(e, 'offence.dps'), 'eligible');
});

test('uncharged attacks require explicit zero charges at both quality boundaries', () => {
  for (const [name, weapon, field] of [['Spear Throw','Spear','frenzyCharges'],
    ['Flicker Strike','Warstaff','powerCharges'], ['Lightning Spear','Spear','frenzyCharges'],
    ['Glacial Lance','Spear','frenzyCharges']]) {
    for (const quality of [0, 20]) {
      const build = attackBuild(name, weapon);
      build.level = 10;
      addAttributes(build);
      build.poe2Skills[0].quality = quality;
      build.poe2Skills[0][field] = 0;
      const positive = evaluate(build);
      assert.equal(status(positive, 'offence.averageHit'), 'eligible', name + ' q' + quality);
      assert.equal(status(positive, 'offence.dps'), 'eligible', name + ' q' + quality);
      for (const value of [undefined, 1, -1]) {
        build.poe2Skills[0][field] = value;
        const negative = evaluate(build);
        assert.notEqual(status(negative, 'offence.dps'), 'eligible', name + ' ' + value);
      }
    }
  }
});
test('Frostbolt first hit excludes terrain overlap and later quality scaling', () => {
  for (const quality of [0, 20]) {
    const build = buildFor('Frostbolt');
    Object.assign(build.poe2Skills[0], { quality, firstEnemyHit: true, terrainExplosionHitsTarget: false });
    const positive = evaluate(build);
    assert.equal(status(positive, 'offence.averageHit'), 'eligible');
    assert.equal(status(positive, 'offence.dps'), 'eligible');
    for (const [firstEnemyHit, terrainExplosionHitsTarget] of [[false,false], [true,true], [undefined,undefined]]) {
      Object.assign(build.poe2Skills[0], { firstEnemyHit, terrainExplosionHitsTarget });
      assert.notEqual(status(evaluate(build), 'offence.dps'), 'eligible');
    }
  }
});
