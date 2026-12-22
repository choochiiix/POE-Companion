import {readFileSync} from 'node:fs';
import {evaluateBuild, evaluateBuildMetricEligibility} from '../renderer/src/features/poe2/evaluation.ts';

/** Explicit selected-skill assumptions for scenarios that require them.
 * These fields belong to the canonical skill group. The scenario is also
 * carried through the evaluation harness for reproducible evidence.
 */
function baseLegalSkillScenarios(gem, definition, set) {
  let scenarios = [{}];
  if (set.staticLines?.some(line => line.sourceIds?.includes('active_skill_damage_+%_final_vs_immobilised_enemies')))
    return [{ supportCombat: { enemyImmobilised: true } }, { supportCombat: { enemyImmobilised: false } }];
  if (set.qualityLines?.some(line => line.sourceIds?.includes('active_skill_damage_+%_final_vs_fully_broken_armour')))
    return [{ supportCombat: { targetArmourFullyBroken: true } }];
  if (definition.id === 'ice_nova') {
    if (set.id === 'IceNovaPlayer') scenarios = [{ skillInfusion: 'none', nearFrostbolt: false }];
    else if (set.id === 'IceNovaPlayerOnFrostbolt') scenarios = [{ skillInfusion: 'none', nearFrostbolt: true }];
    else if (set.id === 'IceNovaColdInfusedPlayer') scenarios = [{ skillInfusion: 'cold', nearFrostbolt: false }];
  } else if (definition.id === 'comet') scenarios = [{ skillInfusion: set.id === 'CometFireInfusionPlayer' ? 'fire' : 'none' }];
  else if (definition.id === 'fireball') scenarios = [{ skillInfusion: 'none' }];
  else if (definition.id === 'projectile_arc') scenarios = [{ skillInfusion: 'none', noOtherTargets: true }];
  else if (definition.id === 'rolling_slam') scenarios = [{ supportCombat: { bothRollingSlamImpacts: true, rollingSlamSecondHeavyStunned: false } }];
  else if (['ice_strike','tempest_flurry'].includes(definition.id)) scenarios = [{ supportCombat: { completeStrikeCombo: true } }];
  if (['flash_grenade','explosive_grenade','shock_grenade','cluster_grenade','sulphite_grenade'].includes(definition.id))
    return [{ supportCombat: { oneGrenadeHit: true, heat: 0, playerOutsideGrenadeBlast: true } }];
  if (definition.id === 'frost_darts' && set.id === 'FrostDartsPlayer')
    return [{ skillInfusion: 'none', projectileHits: 1, supportCombat: { targetFrozen: false, targetChilled: false } }];
  if (definition.id === 'lightning_conduit' && set.id === 'LightningConduitPlayer')
    return [{ noOtherTargets: true, supportCombat: { targetShocked: false } }];
  if (definition.id === 'bone_blast' && set.id === 'BoneBlastPlayer')
    return [{ noOtherTargets: true, supportCombat: { boneBlastOneRuneHit: true } }];
  if (definition.id === 'blade_conduit' && set.id === 'BladeConduitPlayer')
    return [{ noOtherTargets: true, supportCombat: { targetShocked: false } }];
  if (definition.id === 'his_foul_emergence' && set.id === 'HisFoulEmergencePlayer')
    return [{ noOtherTargets: true, supportCombat: { targetWithered: false } }];
  if (definition.id === 'spark' && set.id === 'SparkPlayer')
    return [{ skillInfusion: 'none', noOtherTargets: true, supportCombat: { sparkSingleHit: true } }];
  if (['phantasmal_arrow', 'stormcaller_arrow'].includes(definition.id))
    return [{ noOtherTargets: true, supportCombat: { bothDelayedArrowHits: true, targetShocked: false } }];
  if (definition.id === 'lightning_arrow') return [{ noOtherTargets: true }];
  if (definition.id === 'blood_hunt') return [{ supportCombat: { targetHasBloodLoss: false } }];
  if (definition.id === 'disengage') return [{ supportCombat: { targetParried: false } }];
  if (definition.id === 'engage') return [{ supportCombat: { targetParried: false } }];
  if (definition.id === 'fangs_of_frost' && set.id === 'FangsOfFrostPlayer')
    return [{ supportCombat: { targetParried: false } }];
  if (definition.id === 'siphoning_strike') return [{ supportCombat: { targetShocked: false } }];
  if (definition.id === 'power_siphon') return [{ targetInCullingRange: true }];
  if (definition.id === 'ethereal_knives') return [{ fromStealth: false, projectileHits: 1 }];
  if (definition.id === 'whirling_blades') return [{ darknessSpent: 0, projectileHits: 1 }];
  if (definition.id === 'bone_cage' && set.id === 'BoneCagePlayer')
    return [{ boneCageSingleSpike: true }];
  if (definition.id === 'hexblast' && set.id === 'HexblastPlayer')
    return [{ hexblastIsolatedTarget: true, hexblastCurseReapplied: true, hexblastCurseExpiredFraction: 0.5 }];
  if (definition.id === 'freezing_salvo' && set.id === 'FreezingSalvoPlayer')
    return [{ seals: 0 }];
  if (definition.id === 'exsanguinate' && set.id === 'ExsanguinatePlayer')
    return [{ noOtherTargets: true }];
  if (definition.id === 'player_ranged_spear' && set.id === 'SpearThrowPlayer')
    return [{ frenzyCharges: 0 }];
  if (definition.id === 'falling_thunder' && set.id === 'FallingThunderPlayer') return [{ powerCharges: 0 }];
  if (definition.id === 'flicker_strike' && set.id === 'FlickerStrikePlayer')
    return [{ powerCharges: 0 }];
  if ((definition.id === 'lightning_spear' && set.id === 'LightningSpearPlayer') ||
      (definition.id === 'glacial_lance' && set.id === 'GlacialLancePlayer'))
    return [{ frenzyCharges: 0 }];
  if (definition.id === 'frost_bolt' && set.id === 'FrostboltPlayer')
    return [{ firstEnemyHit: true, terrainExplosionHitsTarget: false }];
  if (definition.id === 'freezing_shards' && set.id === 'FreezingShardsPlayer')
    return [{ projectileHits: 1 }];
  return scenarios;
}

export function legalSkillScenarios(gem, definition, set) {
  return baseLegalSkillScenarios(gem, definition, set);
}

/** Generate legal representative active contexts from pinned catalog data.
 * Each context uses actual gear and attributes, and is checked by the normal evaluator.
 */
export function* legalPoe2Contexts(data) {
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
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

const shields = data.items.bases.filter(base => base.availability === 'released' &&
  base.tags.includes('shield') && !base.tags.includes('not_for_sale') &&
  !Object.values(base.requirements ?? {}).some(value => typeof value === 'number' && value > 1));
const shield = shields[0];

function asItem(base) {
  return { itemId: base.id, baseId: base.id, baseType: base.baseType,
    itemClass: base.itemClass, name: base.name, rarity: 'Normal',
    requirements: base.requirements, explicit: [] };
}

for (const gem of data.skills.gems.filter(g => g.selectable && g.kind === 'active')) {
  const defaults = defaultWeaponClasses(gem);
  const restrictions = String(gem.card?.weapons ?? '').split(',').map(s => s.trim()).filter(Boolean)
    .map(name => aliases[name] ?? name);
  if (defaults === null || defaults?.some(name => !weapons.has(name))) continue;
  for (const definition of gem.skillDefinitions ?? []) for (const set of definition.statSets ?? []) {
    const types = definition.types ?? [];
    const shieldSkill = types.includes('ShieldSkill');
    const attack = types.includes('Attack') && !types.includes('NonWeaponAttack');
    const inferred = types.includes('Bow') ? 'Bow' : types.includes('CrossbowSkill') ? 'Crossbow'
      : types.includes('Spear') ? 'Spear' : 'One Hand Mace';
    // Try each explicitly permitted class. For unqualified attacks, try the
    // inferred class first, then the remaining real classes if it fails.
    const candidates = defaults !== undefined ? [defaults]
      : shieldSkill ? [['One Hand Mace', 'shield'], [null, 'shield']]
      : restrictions.length ? restrictions.filter(name => weapons.has(name)).map(name => [name])
      : attack ? [[inferred]]
      : [[]];
    const levels = [...new Set(process.env.POE2_CONTEXT_MIDPOINTS ? [20, 1, 10] : [20, 1])].flatMap(level =>
      (set.levels ?? []).filter(row => row.level === level));
    if (!levels.length && set.levels?.length) levels.push(set.levels[0]);
    for (const row of levels) {
      for (const [main, off] of candidates) {
        if ((main && !weapons.has(main)) || (off === 'shield' && !shield) ||
            (off && off !== 'shield' && !weapons.has(off))) continue;
        const build = structuredClone(fixture);
        prepareContext(build, gem, row);
        build.weaponSets = { '1': {}, '2': {}, '3': {} };
        if (main) build.weaponSets['1']['main-hand'] = asItem(weapons.get(main));
        if (off) build.weaponSets['1']['off-hand'] = asItem(off === 'shield' ? shield : weapons.get(off));
        for (const scenario of legalSkillScenarios(gem, definition, set)) {
        build.poe2Skills = [{ groupId: 'sweep', name: gem.name, skillId: gem.id,
          skillDefinitionId: definition.id, statSetId: set.id, level: row.level, quality: 0,
          supports: [], selected: true, enabled: true, weaponSet: 1, ...scenario }];
        let evaluation;
        try { evaluation = evaluateBuild(build, data, undefined, undefined, undefined, scenario); } catch { continue; }
        const metric = ['offence.dps', 'offence.averageHit'].find(path =>
          evaluateBuildMetricEligibility(evaluation, path).status === 'eligible');
        if (!metric) continue;
        const value = metric === 'offence.dps' ? evaluation.result.offence?.dps : evaluation.result.offence?.averageHit;
        if (!(Number.isFinite(value) && value > 0)) continue;
        yield { build, group: build.poe2Skills[0], scenario, metric, baseline: evaluation.result.offence };
        }
        // One valid weapon per level suffices for unqualified skills. Explicit
        // weapon restrictions retain each legal class for support applicability.
        if (defaults !== undefined || !restrictions.length || shieldSkill) break;
      }
    }
  }
}
}


