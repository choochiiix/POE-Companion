import { readFileSync } from 'node:fs';
import { addLineModifiers, globalItemStat, parsePoe2StatLine, poe2GemLevelStatScopes, resolvedLocalItemStat } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { mapScopedStatLine } from '../calculation-engine/poe2/scoped-stat-lines.ts';
import { conditionalDefenceDomains, conditionalOffenceDomains, deferredPassiveFamily, routingPassiveDomains } from '../calculation-engine/poe2/passive-stat-lines.ts';
import { deferredTreeMechanicDomains } from '../calculation-engine/poe2/deferred-tree-mechanics.ts';
import { deferredTriggerDomains } from '../calculation-engine/poe2/deferred-trigger-mechanics.ts';
import { deferredActorMechanicDomains } from '../calculation-engine/poe2/deferred-actor-mechanics.ts';
import { deferredExtraDomains } from '../calculation-engine/poe2/deferred-extra-mechanics.ts';
import { deferredExtraTreeMechanicDomains } from '../calculation-engine/poe2/scoped-extra-mechanics.ts';
import { deferredResourceMechanic } from '../calculation-engine/poe2/deferred-resource-mechanics.ts';
import { parsePassiveGemLevelLine, resolvePassiveGemLevels } from '../calculation-engine/poe2/passive-gem-levels.ts';
import { mapSocketedSupportResistance } from '../calculation-engine/poe2/socketed-support-resistances.ts';
import { mapNonIdolAugmentResistance } from '../calculation-engine/poe2/equipment-augment-count.ts';
import { parseSmallPassiveSkillEffect, resolveSmallPassiveSkillEffect } from '../calculation-engine/poe2/small-passive-effect.ts';
import { mapWildsurgeIncantation } from '../calculation-engine/poe2/wildsurge-incantation.ts';
import { isScopedCriticalTravelLine } from '../calculation-engine/poe2/scoped-critical-travel.ts';
import { deferredSourceMechanicDomains } from '../calculation-engine/poe2/deferred-source-mechanics.ts';
import { isPassiveVariantInstruction } from '../calculation-engine/poe2/passive-variant-instructions.ts';
import { attributeAlternativeModifiers, hasTravellersWisdom, isTravellersWisdomDescription } from '../calculation-engine/poe2/attribute-alternatives.ts';
import { equippedDefenceIncrease } from '../calculation-engine/poe2/equipped-defence-mapping.ts';
import { mapAddedDamageStats } from '../calculation-engine/poe2/added-damage-mapping.ts';
import { contextualItemStat, itemStatDeferredFamily } from '../calculation-engine/poe2/item-stat-mapping.ts';
import { auditGlobalItemRuntime, auditLocalDefenceRuntime, auditDeferredItemRuntime, auditBlockItemRuntime } from './poe2-phase33-item-runtime-audit.mjs';
import { auditItemExclusionEvidence } from './poe2-phase33-item-exclusion-evidence.mjs';
import { createFamilyInventory, modifierShape, statTextShape } from './poe2-phase33-evidence.mjs';
import { checkItemPassiveSweep } from './poe2-phase33-item-passive-gate.mjs';

const read = name => JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + name, import.meta.url), 'utf8'));
const items = read('items/items.json');
const tree = read('tree/tree.json');
const counts = {};
const components = [];
const gateRows = [];
const globalRuntime = auditGlobalItemRuntime(items);
const localRuntime = auditLocalDefenceRuntime(items);
const deferredRuntime = auditDeferredItemRuntime(items);
const blockRuntime = auditBlockItemRuntime(items);
const itemExclusionEvidence = auditItemExclusionEvidence(items);
const familyInventory = createFamilyInventory();
// Fishing equipment rewards and fishing interactions do not contribute to
// character build calculations. Keep the pinned identities explicit.
const fishingItemStats = new Set([
  'fishing_line_strength_+%', 'fishing_pool_consumption_+%', 'fishing_lure_type',
  'fishing_hook_type', 'fishing_range_+%', 'fish_quantity_+%', 'fish_rarity_+%',
]);
function itemExclusion(id) {
  if (fishingItemStats.has(id)) return 'outside-character-domain';
  if (/^(?:base_life_regeneration_rate_per_minute|mana_regeneration_rate_\+%|base_life_gained_on_enemy_death|base_mana_gained_on_enemy_death|base_life_leech_amount_\+%|damage_taken_goes_to_life_over_4_seconds_%|damage_taken_goes_to_mana_%)$/.test(id)) return 'deferred-recovery-or-routing';
  if (/^(?:non_skill_base_all_damage_%_to_gain_as_(?:physical|fire|cold|lightning|chaos)|base_chance_to_pierce_%|ignite_chance_\+%|shock_chance_\+%|hit_damage_freeze_multiplier_\+%)$/.test(id)) return 'deferred-damage-mechanic';
  if (/^(?:base_movement_velocity_\+%|base_projectile_speed_\+%|light_radius_\+%|base_item_found_rarity_\+%|flask_charges_gained_\+%|charm_charges_gained_\+%)$/.test(id)) return 'outside-requested-metrics';
  if (/^(?:minion_maximum_life_\+%|minion_skill_gem_level_\+%)$/.test(id)) return 'other-actor';
  return undefined;
}
function treeExclusion(text) {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key, display) => display ?? key);
  if (/^Minions (?:deal|have|gain|are)\b/.test(plain)) return 'other-actor';
  if (/^\d+% (?:increased|reduced) Attack Area Damage$/.test(plain)) return 'supported-attack-area-context';
  if (/^\d+% (?:increased|reduced) (?:(?:Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (?:Flails|Bows|Spears|Swords|Daggers|Crossbows|Axes)$/.test(plain))
    return 'supported-weapon-class-context';
  if (/^\d+% (?:increased|reduced) Damage with (?:One|Two) Handed (?:Melee )?Weapons$/.test(plain))
    return 'supported-weapon-hands-context';
  if (/^\d+% (?:increased|reduced) (?:Melee|Projectile) Damage$/.test(plain)) return 'supported-delivery-context';
  if (/^\d+% (?:increased|reduced) Attack Area Damage$/.test(plain)) return 'supported-unambiguous-area-context';
  if (/^\d+% (?:increased|reduced) (?:(?:Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (?:(?:One|Two) Handed (?:Melee )?Weapons|Flails|Bows|Spears|Swords|Daggers|Crossbows|Axes)$/.test(plain)) return 'supported-weapon-context';
  if (/^\d+% (?:increased|reduced) (?:Mana Regeneration Rate|Life Regeneration rate|Life Recovery from Flasks|Mana Recovery from Flasks|faster start of Energy Shield Recharge)$/.test(plain) ||
      /^\d+% faster start of Energy Shield Recharge$/.test(plain)) return 'deferred-recovery';
  if (/^\d+% (?:increased|reduced) (?:Movement Speed|Skill Effect Duration|Area of Effect for Attacks|Presence Area of Effect)$/.test(plain)) return 'outside-requested-metrics';
  if (/^\d+% (?:increased|reduced) (?:Freeze Buildup|Stun Buildup|Stun Threshold|Block chance|chance to Shock|Magnitude of Poison you inflict|Flammability Magnitude)$/.test(plain)) return 'deferred-mechanic';
  if (/^Damage Penetrates \d+% (?:Fire|Cold|Lightning|Chaos|Elemental) Resistance$/.test(plain)) return 'deferred-penetration';
  return undefined;
}
function safetyEvidence(row) {
  if (row.safety) return row.safety;
  const itemEvidence = row.modifierId && itemExclusionEvidence.get(
    JSON.stringify([row.modifierId, row.componentIndex]));
  if (itemEvidence) return itemEvidence;
  if (row.nodeId && row.runtimeIssues?.length && !row.runtimeUnsupported?.length &&
      row.runtimeIssues.every(issue => Array.isArray(issue.domains))) return 'production-tree-domain-gating';
  if (row.deferredRuntimeVerified !== undefined) {
    if (!row.deferredRuntimeVerified) return undefined;
    const family = itemStatDeferredFamily(row.statId);
    if (family?.domains.length) return 'production-adapter-domain-gating';
    // Radius and form-stat effects can change arbitrary player statistics.
    // Their empty domain list deliberately blocks every dependent metric.
    if (/^(?:shapeshift_form_stats_effect_\+%|local_jewel_(?:small_passive_in_radius_effect_\+%|notable_passive_in_radius_effect_\+%|effect_base_radius|display_radius_change))$/.test(row.statId)) {
      return 'runtime-unknown-scope-fails-closed';
    }
    return undefined;
  }
  // Each domain below is exercised by the focused runtime dependency test.
  const independent = new Set(['recovery', 'minion', 'ailment', 'movement', 'duration', 'area', 'stunThreshold', 'cost', 'thorns']);
  if (row.statId && fishingItemStats.has(row.statId)) return 'fishing-outside-character-domain';
  if (row.statId && row.disposition === 'outside-character-domain' &&
      !['item', 'misc'].includes(row.domain)) return 'non-equipment-source-domain';
  if (row.runtimeIssues?.length && !row.runtimeUnsupported?.length &&
      row.runtimeIssues.every(issue => issue.domains.length))
    return 'runtime-domain-gating';
  const family = row.statId && itemStatDeferredFamily(row.statId);
  if (family && family.domains.length && family.domains.every(d => independent.has(d)))
    return 'runtime-independent-domains';
  return undefined;
}
function add(row) {
  row.id = JSON.stringify(row.modifierId !== undefined
    ? ['item', row.modifierId, row.statId, row.componentIndex]
    : ['tree', row.nodeId, row.line ?? 'mastery']);
  gateRows.push({ id: row.id, statId: row.statId, domain: row.domain, min: row.min, max: row.max,
    disposition: row.disposition,
    runtimeIssues: row.runtimeIssues, runtimeUnsupported: row.runtimeUnsupported,
    runtimeMapping: row.statId === undefined ? row.runtimeMapping : row.mapping ?? (row.effects?.length ? row.effects :
      row.disposition === 'supported-attribute-choice-context' ? { choice: true } :
      ['supported-local-context', 'supported-added-pair-context', 'supported-gem-context',
        'supported-local-critical-main-hand-context', 'supported-bow-context',
        'supported-equipped-defence-context', 'supported-item-requirement-context'].includes(row.disposition)
        ? { resolver: row.disposition } : undefined),
    safety: safetyEvidence(row),
    unsafe: !!row.runtimeUnsupported?.length && row.disposition.startsWith('supported-') && !row.runtimeMapping,
    mismatch: !!row.runtimeMismatch || (!!row.runtimeIssues?.length && row.disposition.startsWith('supported-') && !row.runtimeMapping),
  });
  counts[row.disposition] = (counts[row.disposition] ?? 0) + 1;
  const problems = [];
  if (row.statId !== undefined && (!Number.isFinite(row.min) || !Number.isFinite(row.max) || row.min > row.max))
    problems.push('Invalid source roll bounds');
  if (/^unreviewed/.test(row.disposition)) problems.push('Unmapped source semantics');
  familyInventory.add(row.statId !== undefined
    ? row.mapping ? ['item', row.disposition, row.mapping]
      : ['item', row.disposition, row.statId]
    : row.effects?.length ? ['tree', row.disposition, row.effects.map(modifierShape)]
      : ['tree', row.disposition, row.text ? statTextShape(row.text) : 'mastery'], row.id, problems);
  components.push(row);
}
const basesByMod = new Map();
for (const base of items.bases) for (const id of base.modPool ?? []) {
  const bases = basesByMod.get(id) ?? [];
  bases.push(base);
  basesByMod.set(id, bases);
}
function localContext(id, mod) {
  return (basesByMod.get(mod.id) ?? []).some(base => {
    const stats = base.baseStats ?? {};
    const pools = {};
    for (const [source, target] of [['armour','armour'], ['evasion','evasion'],
      ['energy_shield','energyShield'], ['spirit','spirit']])
      if (Number.isFinite(stats[source])) pools[target] = stats[source];
    if (Number.isFinite(stats.physical_damage_reduction_rating))
      pools.armour = stats.physical_damage_reduction_rating;
    if (Number.isFinite(stats.evasion_rating)) pools.evasion = stats.evasion_rating;
    return resolvedLocalItemStat(id, Number(stats.physical_damage_min) > 0, pools);
  });
}
for (const mod of items.mods) {
  for (const [componentIndex, stat] of (mod.stats ?? []).entries()) {
    const id = stat.id;
    const mapping = globalItemStat(id);
    const contextual = contextualItemStat(id);
    const pairs = mapAddedDamageStats((mod.stats ?? []).map(s => ({ id: s.id, value: s.min })), mod.id);
    const paired = pairs.consumed.includes(componentIndex);
    const disposition = mod.domain !== 'item' && !(mod.domain === 'misc' && mod.id.startsWith('Jewel'))
      ? mod.domain === 'flask' ? 'deferred-flask-domain' : 'outside-character-domain'
      : id === 'block_chance_+%' ? 'supported-block-context' :
      mapping ? 'supported-global-context' : contextual ? 'supported-scoped-context' :
      equippedDefenceIncrease(id, stat.min) ? 'supported-equipped-defence-context' :
      id === 'local_attribute_requirements_+%' ? 'supported-item-requirement-context' :
      Object.hasOwn(poe2GemLevelStatScopes, id) ? 'supported-gem-context' :
      id === 'local_critical_strike_multiplier_+' ? 'supported-local-critical-main-hand-context' :
      id === 'damage_+%_with_bow_skills' ? 'supported-bow-context' :
      paired ? 'supported-added-pair-context' :
      localContext(id, mod) ? 'supported-local-context' :
      /^stun_threshold_\+(?:%)?$/.test(id) ? 'deferred-stun-threshold' :
      /^(?:map_|heist_|sanctum_|expedition_|delirium_|ritual_|abyss_)/.test(id) ? 'outside-character-domain' :
      /^(?:allies_in_presence_|nearby_allies_)/.test(id) ? 'other-actor' :
      itemStatDeferredFamily(id) ? 'deferred-' + itemStatDeferredFamily(id).family :
      itemExclusion(id) ??
      'unreviewed';
    const runtime = globalRuntime.get(JSON.stringify([mod.id, componentIndex]));
    const local = localRuntime.get(JSON.stringify([mod.id, componentIndex]));
    const deferred = deferredRuntime.get(JSON.stringify([mod.id, componentIndex]));
    add({ modifierId: mod.id, statId: id, componentIndex, min: stat.min, max: stat.max,
      ...(disposition === 'supported-block-context' ? { mapping: { stat: 'blockChance', kind: 'INC' },
        runtimeMismatch: !blockRuntime.get(JSON.stringify([mod.id, componentIndex])) } : {}),
      ...(mapping && disposition === 'supported-global-context' ? { runtimeMismatch: !runtime?.verified } : {}),
      ...(local && disposition === 'supported-local-context' ? { runtimeMismatch: !local.verified } : {}),
      ...(disposition.startsWith('deferred-') && itemStatDeferredFamily(id)
        ? { deferredRuntimeVerified: deferred?.verified ?? false } : {}),
      domain: mod.domain, tags: mod.tags, disposition,
      ...((disposition.startsWith('supported-') && (mapping || contextual)) ? { mapping: mapping ?? contextual } : {}) });
  }
}
for (const [id, node] of Object.entries(tree.nodes)) {
  for (const [index, text] of (node.stats ?? []).entries()) {
    const runtimeMapping = [];
    const unsupported = [];
    const issues = [];
    const passiveGem = parsePassiveGemLevelLine(text);
    const socketResistance = mapSocketedSupportResistance(text, id + ':' + index, { r: 5, g: 5, b: 5 });
    const augmentResistance = mapNonIdolAugmentResistance(text, id + ':' + index, 1);
    const bodyRestriction = /^Can only use a \[ItemRarity\|Normal\] Body Armour$/.test(text);
    const variantInstruction = isPassiveVariantInstruction(text, node) &&
      node.variantEffects.some(variant => Number.isInteger(variant.effectId) && variant.stats?.length);
    const attributeUnlock = isTravellersWisdomDescription(text, id) &&
      hasTravellersWisdom({ allocatedNodeIds: [id] }, 1) &&
      attributeAlternativeModifiers('damage', 'audit', true)?.length > 0;
    const smallPassiveEffect = parseSmallPassiveSkillEffect(text) !== undefined &&
      resolveSmallPassiveSkillEffect({ tree: { allocatedNodeIds: [id] }, treeData: tree,
        className: 'Warrior', weaponSet: 1 }) > 0;
    // Exercise the positive normal-body-armour context for this conditional rule.
    const wildsurgeContext = mapWildsurgeIncantation(text, 'audit', undefined)
      ? { id: 'audit', kind: 'spell', skillTypes: ['Storm'] } : undefined;
    if (!passiveGem && !socketResistance && !augmentResistance && !attributeUnlock && !variantInstruction) addLineModifiers(runtimeMapping, unsupported, text, id + ':' + index, wildsurgeContext, issues, undefined, true, true);
    const passiveGemVerified = passiveGem && resolvePassiveGemLevels({
      tree: { allocatedNodeIds: [id] }, treeData: tree, className: 'Witch', weaponSet: 1,
      gemTags: [passiveGem.tag],
    }).handled.some(row => row.nodeId === id && row.lineIndex === index);
    const effects = runtimeMapping;
    const contexts = [
      { id: 'audit', kind: 'attack', bow: true, weaponClass: 'Bows', melee: false, projectile: true, attackArea: true, weaponHands: 2, meleeWeapon: false, holdingShield: true, dualWielding: true, channel: true, herald: true, skillTypes: ['Plant', 'Grenade', 'Hazard', 'ShieldSkill'] },
      { id: 'audit', kind: 'attack', bow: false, weaponClass: 'Warstaff', melee: true, projectile: false,
        attackArea: true, weaponHands: 2, meleeWeapon: true, martialWeapon: true, channel: true },
      ...['Spear','Sword','Dagger','Crossbow','Axe','Mace','Flail','Claw','Warstaff','Staff','Wand'].map(weaponClass =>
        ({ id: 'audit', bow: false, kind: 'attack', weaponClass: weaponClass + 's', melee: true, projectile: false, attackArea: true, weaponHands: 1, meleeWeapon: true, martialWeapon: true })),
      { id: 'audit', bow: false, kind: 'spell', martialWeapon: true, spellArea: true, channel: true, herald: true, triggeredSpell: true,
        skillTypes: ['Fire', 'Cold', 'Lightning', 'Chaos', 'Physical', 'Detonator'] },
    ];
    function findScoped() {
      if (effects.length || node.isGenericAttribute) return undefined;
      const distances = /\b(?:within|further than)\b/i.test(text) ? [undefined, 1, 7] : [undefined];
      for (const context of contexts) for (const movement of [undefined, 'moving', 'stationary'])
        for (const enemyDistanceMeters of distances) {
        const mapped = [], unknown = [], unresolved = [];
        addLineModifiers(mapped, unknown, text, id + ':' + index, { ...context, enemyDistanceMeters }, unresolved, movement);
        if (mapped.length && !unknown.length && !unresolved.length) return mapped;
      }
      return undefined;
    }
    const scoped = findScoped();
    const choice = node.isGenericAttribute && /^\+\d+ to any \[Attributes\|Attribute\]$/.test(text);
    const contextualDefence = conditionalDefenceDomains(text);
    const missingArmourFlags = id === '9988' && index === 1 &&
      deferredTreeMechanicDomains(text)?.includes('armour');
    add({ nodeId: id, line: index, text,
      ...(missingArmourFlags ? { safety: 'pinned-tree-lacks-applyToArmour-flags' } : {}),
      disposition: variantInstruction ? 'supported-variant-selection-context' : attributeUnlock ? 'supported-attribute-unlock-context' : smallPassiveEffect ? 'supported-small-passive-context' : augmentResistance ? 'supported-augment-count-context' : bodyRestriction ? 'supported-item-requirement-context' :
      socketResistance ? 'supported-socket-count-context' :
      passiveGemVerified ? 'supported-passive-gem-context' :
      isScopedCriticalTravelLine(text) && issues.some(issue => issue.domains.includes('offence')) ? 'missing-source-skill-scope' :
      missingArmourFlags ? 'missing-source-armour-flags' : unsupported.length && effects.length ?
      'unreviewed-tree-line' : issues.length && effects.length && !unsupported.length ?
      'deferred-mixed-tree' : choice ?
      'supported-attribute-choice-context' : effects.length ? 'supported-text-context' : scoped?.length ? 'supported-scoped-context' :
      deferredSourceMechanicDomains(text) ? 'deferred-source-mechanic' :
      routingPassiveDomains(text) ? 'deferred-routing' :
      contextualDefence ? 'deferred-conditional-defence' :
      conditionalOffenceDomains(text) ? 'deferred-conditional-offence' :
      deferredTreeMechanicDomains(text) ? 'deferred-tree-mechanic' :
      deferredActorMechanicDomains(text) ? 'deferred-actor-mechanic' :
      deferredTriggerDomains(text) ? 'deferred-trigger-mechanic' :
      deferredExtraDomains(text) || deferredExtraTreeMechanicDomains(text) ? 'deferred-extra-mechanic' :
      deferredResourceMechanic(text) ? 'deferred-resource-' + deferredResourceMechanic(text).family :
      deferredPassiveFamily(text) ? 'deferred-' + deferredPassiveFamily(text) :
      (treeExclusion(text)?.startsWith('supported-') ? 'unreviewed-tree-line' : treeExclusion(text)) ?? 'unreviewed-tree-line',
      ...(effects.length ? { effects } : scoped?.length ? { effects: scoped } : {}),
      runtimeMapping: variantInstruction ? { variantInstruction: true } : attributeUnlock ? { attributeUnlock: true } : smallPassiveEffect ? { smallPassiveEffect: true } : augmentResistance ? { augmentResistance } : bodyRestriction ? { bodyRestriction: true } : socketResistance ? { socketResistance } : passiveGemVerified ? { passiveGem } : choice ? { choice: true } : scoped?.length ? scoped :
        unsupported.length || issues.length ? undefined : effects.length ? effects : undefined,
      runtimeIssues: issues, runtimeUnsupported: unsupported });
  }
  if (node.isMastery) add({ nodeId: id, disposition: 'missing-mastery-effect-data',
    safety: !node.masteryEffects && !node.masteries ? 'pinned-marker-without-selectable-records' : undefined });
}
const treeNodeCoverage = { statBearing: 0, fullySupported: 0, reviewed: 0, unresolved: 0 };
const treeRows = new Map();
for (const row of gateRows) {
  const [kind, id] = JSON.parse(row.id);
  if (kind !== 'tree') continue;
  const rows = treeRows.get(id) ?? [];
  rows.push(row);
  treeRows.set(id, rows);
}
for (const [id, node] of Object.entries(tree.nodes)) {
  if (!node.stats?.length) continue;
  treeNodeCoverage.statBearing++;
  const rows = treeRows.get(id) ?? [];
  const reviewed = rows.length > 0 && rows.every(row => !checkItemPassiveSweep([row.id], [row]).length);
  if (!reviewed) treeNodeCoverage.unresolved++;
  else {
    treeNodeCoverage.reviewed++;
    if (rows.every(row => row.disposition.startsWith('supported-'))) treeNodeCoverage.fullySupported++;
  }
}
if (process.argv.includes('--gate-data')) {
  const expectedIds = [];
  for (const mod of items.mods) for (const [index, stat] of (mod.stats ?? []).entries())
    expectedIds.push(JSON.stringify(['item', mod.id, stat.id, index]));
  for (const [id, node] of Object.entries(tree.nodes)) {
    for (const index of (node.stats ?? []).keys()) expectedIds.push(JSON.stringify(['tree', id, index]));
    if (node.isMastery) expectedIds.push(JSON.stringify(['tree', id, 'mastery']));
  }
  console.log(JSON.stringify({ expectedIds, rows: gateRows, counts, treeNodeCoverage }));
} else console.log(JSON.stringify({ schemaVersion: 1, counts, treeNodeCoverage,
  ...(process.argv.includes('--families') ? { familyInventory: familyInventory.result() } : {}),
  limitations: ['Context categories require actual item, roll, scope and selected skill checks. Local classification requires a matching pooled base; selected equipment must still be verified. Unreviewed records remain open.',
    'Tree text recognition does not establish numerical correctness or selected variant effects.'],
  ...(!process.argv.includes('--summary') && !process.argv.includes('--families') ? { components } : {}) }, null, 2));
