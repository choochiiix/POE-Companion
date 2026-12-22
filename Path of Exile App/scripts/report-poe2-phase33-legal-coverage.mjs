import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtimeArg = process.argv.indexOf('--runtime-root');
const gemIdsArg = process.argv.indexOf('--gem-ids');
const includeHitProfiles = process.argv.includes('--hit-profiles');
if (runtimeArg !== -1) assert.ok(process.argv[runtimeArg + 1], '--runtime-root requires an app directory');
const gemIds = gemIdsArg === -1 ? undefined : new Set(JSON.parse(process.argv[gemIdsArg + 1]));
const runtime = runtimeArg === -1 ? new URL('../', import.meta.url)
  : pathToFileURL(resolve(process.argv[runtimeArg + 1]) + sep);
const { evaluateBuild, evaluateBuildMetricEligibility } = await import(new URL('renderer/src/features/poe2/evaluation.ts', runtime));
const { legalSkillScenarios } = await import(new URL('scripts/poe2-phase33-legal-contexts.mjs', runtime));
const ref = new URL('calculation-engine/poe2/validation/reference-driven/', runtime);
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, JSON.parse(readFileSync(new URL('renderer/public/poe2/' + path, runtime)))]));
const eligible = new Set();
const positiveDpsProfiles = [];
const positiveHitProfiles = [];
const statuses = {};
for (const file of readdirSync(ref).filter(name => /^phase33-.*-inputs\.json$/.test(name))) {
  const input = JSON.parse(readFileSync(new URL(file, ref)));
  for (const fixture of input.fixtures ?? []) {
    if (!fixture.companionBuild) continue;
    const evaluation = evaluateBuild(fixture.companionBuild, data);
    const status = evaluateBuildMetricEligibility(evaluation, 'offence.dps').status;
    statuses[status] = (statuses[status] ?? 0) + 1;
    if (status !== 'eligible') continue;
    for (const skill of fixture.companionBuild.poe2Skills ?? []) if (skill.selected)
      eligible.add(skill.skillId);
  }
}
const fixture = JSON.parse(readFileSync(new URL('phase33-melee-support-inputs.json', ref))).fixtures[0].companionBuild;
const aliases = { Quarterstaff: 'Warstaff' };
const weapons = new Map();
const attributes = ['strength', 'dexterity', 'intelligence'];
const classes = data.tree.classes.filter(row => data.characters.classes.some(c => c.name === row.name));
const slots = ['ring-one', 'ring-two', 'amulet', 'helmet', 'gloves', 'boots', 'body-armour'];
const slotTags = ['ring', 'ring', 'amulet', 'helmet', 'gloves', 'boots', 'body_armour'];
const modsById = new Map(data.items.mods.map(mod => [mod.id, mod]));
const gearOptions = slotTags.map(tag => {
  const options = [];
  for (const base of data.items.bases) {
    if (base.availability !== 'released' || !base.tags.includes(tag) || base.tags.includes('not_for_sale') ||
        Object.values(base.requirements ?? {}).some(n => typeof n === 'number' && n > 1)) continue;
    for (const id of base.modPool ?? []) {
      const mod = modsById.get(id);
      if (!mod || mod.requiredLevel > 90 || mod.stats?.length !== 1) continue;
      const stat = mod.stats[0];
      const attribute = attributes.find(a => stat.id === 'additional_' + a);
      if (attribute && stat.max > 0) options.push({ base, mod, attribute, value: stat.max, statId: stat.id });
    }
  }
  return options.sort((a,b) => b.value - a.value);
});
function prepareContext(build, gem, row) {
  const weights = gem.requirementWeights ?? {};
  const required = Object.fromEntries(attributes.map(a => {
    const weight = weights[a];
    const raw = Number.isFinite(weight) ? Math.floor((5 + (row.requiredLevel - 3) * 1.7) *
      (weight / 100) ** 0.9 + 0.5) + 4 : 0;
    return [a, raw < 8 ? 0 : raw];
  }));
  const bestClass = [...classes].sort((a,b) => {
    const deficit = c => attributes.reduce((sum, attr) => sum + Math.max(0, required[attr] - c.baseAttributes[attr]), 0);
    return deficit(a) - deficit(b);
  })[0];
  build.className = bestClass.name;
  build.tree = { ...build.tree, className: bestClass.name, allocatedNodeIds: [bestClass.startNodeId] };
  build.level = Math.max(1, row.requiredLevel ?? 1, row.level === 1 ? 1 : 90);
  build.equipment = {};
  const have = { ...bestClass.baseAttributes };
  for (let i = 0; i < slots.length; i++) {
    const option = gearOptions[i].find(o => have[o.attribute] < required[o.attribute]);
    if (!option) continue;
    const { base, mod, attribute, value, statId } = option;
    build.equipment[slots[i]] = { itemId: base.id, baseId: base.id, baseType: base.baseType,
      itemClass: base.itemClass, name: base.name, rarity: 'Rare', requirements: base.requirements,
      explicit: [{ id: mod.id, text: mod.text, stats: [{ id: statId, value }] }] };
    have[attribute] += value;
  }
}
for (const base of data.items.bases) {
  if (base.availability !== 'released' || !base.tags.includes('weapon') ||
      Object.values(base.requirements ?? {}).some(value => typeof value === 'number' && value > 1)) continue;
  if (!weapons.has(base.itemClass)) weapons.set(base.itemClass, base);
}

// Default attack gems often omit card.weapons and weaponRestrictions.
// Their pinned item metadata namespace identifies the actual weapon class.
const defaultWeapons = {
  '1HAxe': ['One Hand Axe'], '2HAxe': ['Two Hand Axe'], AxeAxe: ['One Hand Axe', 'One Hand Axe'],
  Bow: ['Bow'], Claw: ['Claw'], ClawClaw: ['Claw', 'Claw'], Crossbow: ['Crossbow'],
  Dagger: ['Dagger'], DaggerDagger: ['Dagger', 'Dagger'], Flail: ['Flail'],
  '1HMace': ['One Hand Mace'], '2HMace': ['Two Hand Mace'], MaceMace: ['One Hand Mace', 'One Hand Mace'],
  Quarterstaff: ['Warstaff'], Spear: ['Spear'], SpearOffHand: ['Spear'],
  SpearThrow: ['Spear'], '1HSword': ['One Hand Sword'], '2HSword': ['Two Hand Sword'],
  SwordShield: ['One Hand Sword'], SwordSword: ['One Hand Sword', 'One Hand Sword'],
  GrenadeLauncher: ['Crossbow'], Unarmed: [],
};
function defaultWeaponClasses(gem) {
  const suffix = /^Metadata\/Items\/Gem\/SkillGemPlayerDefault(.+)$/.exec(String(gem.id))?.[1];
  return suffix === undefined ? undefined : defaultWeapons[suffix] ?? null;
}
if (process.argv.includes('--check-weapon-selection')) {
  const { strict: assert } = await import('node:assert');
  for (const [suffix, classes] of Object.entries(defaultWeapons)) {
    const gem = data.skills.gems.find(g => g.id === 'Metadata/Items/Gem/SkillGemPlayerDefault' + suffix);
    assert.ok(gem, suffix);
    assert.deepEqual(defaultWeaponClasses(gem), classes);
    for (const itemClass of classes) assert.ok(weapons.has(itemClass), itemClass);
  }
  assert.equal(defaultWeaponClasses({ id: 'unrelated' }), undefined);
  assert.equal(defaultWeaponClasses({ id: 'Metadata/Items/Gem/SkillGemPlayerDefaultUnknown' }), null);
  console.log('Default weapon selection checks passed.');
  process.exit(0);
}
const metricCounter = () => ({ gems: new Set(), sets: new Set(), rows: 0, innateRows: 0 });
const sweep = { sets: 0, rows: 0, hit: metricCounter(),
  dps: metricCounter(), failures: {}, noWeapon: 0 };
const perGem = new Map();
const categories = new Map();
function categoryOf(reason) {
  if (/critical chance must be/.test(reason)) return 'invalid numeric source';
  if (/Source requirement data is incomplete/.test(reason)) return 'missing requirement data';
  if (/Spirit reservation|reservation legality/.test(reason)) return 'reservation or persistent effects';
  if (/skill legality|skill-group:.*requirement/.test(reason)) return 'skill legality';
  if (/profile|authoritative numeric/.test(reason)) return 'unavailable calculation profile';
  return 'metric or source effect';
}
function failure(metric, reason, gem) {
  const key = metric + ': ' + reason;
  const entry = sweep.failures[key] ??= { rows: 0, gems: new Set(), examples: [] };
  entry.rows++;
  entry.gems.add(gem.id);
  if (entry.examples.length < 3 && !entry.examples.includes(gem.name)) entry.examples.push(gem.name);
  const category = metric + ': ' + categoryOf(reason);
  const group = categories.get(category) ?? { gems: new Set(), reasons: new Set() };
  group.gems.add(gem.id);
  group.reasons.add(reason);
  categories.set(category, group);
  const detail = perGem.get(gem.id) ?? { name: gem.name, reasons: new Set() };
  detail.reasons.add(key);
  perGem.set(gem.id, detail);
}
const activeGems = data.skills.gems.filter(g => g.selectable && g.kind === 'active' && (!gemIds || gemIds.has(g.id)));
if (gemIds) assert.equal(new Set(activeGems.map(gem => gem.id)).size, gemIds.size, 'Unknown gem in the selected sweep');
for (const gem of activeGems) {
  // Retain the previous fixture selection for controlled coverage comparisons.
  const defaultClasses = process.argv.includes('--legacy-weapon-selection') ? undefined : defaultWeaponClasses(gem);
  const restrictions = String(gem.card?.weapons ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const restrictedWeapon = restrictions.length
    ? restrictions.map(name => weapons.get(aliases[name] ?? name)).find(Boolean)
    : undefined;
  if (defaultClasses === null || (defaultClasses?.some(name => !weapons.has(name))) ||
      (defaultClasses === undefined && restrictions.length && !restrictedWeapon && !restrictions.includes('Unarmed'))) sweep.noWeapon++;
  for (const definition of gem.skillDefinitions ?? []) for (const set of definition.statSets ?? []) {
    const types = definition.types ?? [];
    const inferredClass = types.includes('Bow') ? 'Bow' : types.includes('CrossbowSkill') ? 'Crossbow'
      : types.includes('Spear') ? 'Spear' : 'One Hand Mace';
    const weapon = defaultClasses !== undefined ? (defaultClasses?.[0] ? weapons.get(defaultClasses[0]) : undefined)
      : restrictedWeapon ?? (!restrictions.length && types.includes('Attack') &&
      !types.includes('NonWeaponAttack') ? weapons.get(inferredClass) : undefined);
    sweep.sets++;
    const levels = (set.levels ?? []).filter(row => process.argv.includes('--all-levels') ||
      row.level === 1 || row.level === 20 || (process.argv.includes('--midpoints') && row.level === 10));
    for (const row of levels) {
      // Level 20 gems require a high-level character. The fixture's empty
      // tree remains legal; equipment uses a real low-requirement base.
      const build = structuredClone(fixture);
      prepareContext(build, gem, row);
      build.weaponSets = { '1': {}, '2': {}, '3': {} };
      if (weapon) build.weaponSets['1']['main-hand'] = {
        itemId: weapon.id, baseId: weapon.id, baseType: weapon.baseType,
        itemClass: weapon.itemClass, name: weapon.name, rarity: 'Normal',
        requirements: weapon.requirements, explicit: [],
      };
      const offHand = defaultClasses?.[1] ? weapons.get(defaultClasses[1]) : undefined;
      if (offHand) build.weaponSets['1']['off-hand'] = {
        itemId: offHand.id, baseId: offHand.id, baseType: offHand.baseType,
        itemClass: offHand.itemClass, name: offHand.name, rarity: 'Normal',
        requirements: offHand.requirements, explicit: [],
      };
      const qualities = process.argv.includes('--quality-boundaries') && gem.maxQuality > 0
        ? [...new Set([0, Math.floor(gem.maxQuality / 2), gem.maxQuality])] : [0];
      for (const quality of qualities) {
      const scenario = legalSkillScenarios(gem, definition, set)[0];
      build.poe2Skills = [{ groupId: 'sweep', name: gem.name, skillId: gem.id,
        skillDefinitionId: definition.id, statSetId: set.id, level: row.level, quality,
        supports: [], selected: true, enabled: true, weaponSet: 1, ...scenario }];
      let evaluation;
      try { evaluation = evaluateBuild(build, data, undefined, undefined, undefined, scenario); }
      catch (error) {
        sweep.rows++;
        failure('evaluation', error.message, gem);
        continue;
      }
      sweep.rows++;
      for (const [metric, path] of [['hit', 'offence.averageHit'], ['dps', 'offence.dps']]) {
        const eligibility = evaluateBuildMetricEligibility(evaluation, path);
        if (eligibility.status === 'eligible') {
          const averageHit = evaluation.result.offence?.averageHit;
          if (includeHitProfiles && metric === 'hit' && Number.isFinite(averageHit) && averageHit > 0) {
            positiveHitProfiles.push({ gemId: gem.id, definitionId: definition.id, statSetId: set.id,
              level: row.level, quality, scenario, averageHit });
          }
          if (metric === 'dps' && Number.isFinite(evaluation.result.offence?.dps) && evaluation.result.offence.dps > 0) {
            positiveDpsProfiles.push({ gemId: gem.id, definitionId: definition.id, statSetId: set.id,
              level: row.level, quality, scenario, dps: evaluation.result.offence.dps,
              manuallyCasted: definition.manuallyCasted === true });
          }
          sweep[metric].gems.add(gem.id);
          sweep[metric].sets.add(JSON.stringify([gem.id, definition.id, set.id]));
          sweep[metric].rows++;
          if (String(gem.id).startsWith('Metadata/Items/Gem/SkillGemPlayerDefault')) sweep[metric].innateRows++;
        } else {
          for (const reason of eligibility.reasons) {
            failure(metric, reason, gem);
          }
        }
      }
      }
    }
  }
}
const summarize = metric => {
  const innateIds = [...metric.gems].filter(id => id.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault'));
  const innateSets = [...metric.sets].filter(key =>
    JSON.parse(key)[0].startsWith('Metadata/Items/Gem/SkillGemPlayerDefault')).length;
  return { gems: metric.gems.size, sets: metric.sets.size, rows: metric.rows,
  innateWeaponAttacks: { gems: innateIds.length, sets: innateSets, rows: metric.innateRows },
  otherActiveGems: { gems: metric.gems.size - innateIds.length, sets: metric.sets.size - innateSets,
    rows: metric.rows - metric.innateRows },
  skillIds: [...metric.gems].sort() };
};
console.log(JSON.stringify({ sweep: { sets: sweep.sets, rows: sweep.rows, noWeapon: sweep.noWeapon,
  positiveDpsProfiles,
  ...(includeHitProfiles ? { positiveHitProfiles } : {}),
  hit: summarize(sweep.hit), dps: summarize(sweep.dps),
  failures: Object.entries(sweep.failures).map(([reason, value]) => ({
    reason, rows: value.rows, gems: value.gems.size, examples: value.examples,
  })).sort((a,b) => b.gems - a.gems || b.rows - a.rows),
  categories: [...categories].map(([category, value]) => ({
    category, gems: value.gems.size, distinctReasons: value.reasons.size,
  })).sort((a,b) => b.gems - a.gems),
  ...(process.argv.includes('--details') ? { perGem: [...perGem].map(([id, value]) => ({
    id, name: value.name, reasons: [...value.reasons].sort(),
  })) } : {}),
  scope: 'Class chosen from pinned starting attributes, real low-requirement base gear with source attribute affixes where needed, one matching weapon or no weapon for spells. No supports. Levels 1 and 20 by default, with --midpoints or --all-levels; --quality-boundaries adds available midpoint and maximum quality. Context failures do not prove global ineligibility.' },
  statuses, distinctEligibleSelectedSkills: eligible.size,
  skillIds: [...eligible].sort(), scope: 'Existing reference input fixtures evaluated through production eligibility; repeated fixtures are counted as rows.' }, null, 2));
