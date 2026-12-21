import { readFileSync } from 'node:fs';
import { globalItemStat, parsePoe2StatLine, poe2GemLevelStatScopes, resolvedLocalItemStat } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { mapScopedStatLine } from '../calculation-engine/poe2/scoped-stat-lines.ts';
import { deferredPassiveFamily, mapOrdinaryPassiveStatLine } from '../calculation-engine/poe2/passive-stat-lines.ts';
import { equippedDefenceIncrease } from '../calculation-engine/poe2/equipped-defence-mapping.ts';
import { mapAddedDamageStats } from '../calculation-engine/poe2/added-damage-mapping.ts';
import { contextualItemStat, itemStatDeferredFamily } from '../calculation-engine/poe2/item-stat-mapping.ts';
import { createFamilyInventory, modifierShape } from './poe2-phase33-evidence.mjs';

const read = name => JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + name, import.meta.url), 'utf8'));
const items = read('items/items.json');
const tree = read('tree/tree.json');
const counts = {};
const components = [];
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
function add(row) {
  row.id = JSON.stringify(row.modifierId !== undefined
    ? ['item', row.modifierId, row.statId, row.componentIndex]
    : ['tree', row.nodeId, row.line ?? 'mastery']);
  counts[row.disposition] = (counts[row.disposition] ?? 0) + 1;
  const problems = [];
  if (row.statId !== undefined && (!Number.isFinite(row.min) || !Number.isFinite(row.max) || row.min > row.max))
    problems.push('Invalid source roll bounds');
  if (/^unreviewed/.test(row.disposition)) problems.push('Unmapped source semantics');
  familyInventory.add(row.statId !== undefined
    ? row.mapping ? ['item', row.disposition, row.mapping]
      : ['item', row.disposition, row.statId]
    : row.effects?.length ? ['tree', row.disposition, row.effects.map(modifierShape)]
      : ['tree', row.disposition, row.text?.replace(/[-+]?\d+(?:\.\d+)?/g, '#') ?? 'mastery'], row.id, problems);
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
      : mapping ? 'supported-global-context' : contextual ? 'supported-scoped-context' :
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
    add({ modifierId: mod.id, statId: id, componentIndex, min: stat.min, max: stat.max,
      domain: mod.domain, tags: mod.tags, disposition,
      ...((disposition.startsWith('supported-') && (mapping || contextual)) ? { mapping: mapping ?? contextual } : {}) });
  }
}
for (const [id, node] of Object.entries(tree.nodes)) {
  for (const [index, text] of (node.stats ?? []).entries()) {
    const effects = mapOrdinaryPassiveStatLine(text, id + ':' + index) ?? parsePoe2StatLine(text, id + ':' + index);
    const scoped = effects.length ? undefined : [
      { skillId: 'audit', kind: 'attack', weaponClass: 'Bow', melee: true, projectile: true, attackArea: true, weaponHands: 2, meleeWeapon: true, holdingShield: true, dualWielding: true },
      ...['Spear','Sword','Dagger','Crossbow','Axe','Mace','Flail','Claw','Warstaff','Staff','Wand'].map(weaponClass =>
        ({ skillId: 'audit', kind: 'attack', weaponClass, melee: true, projectile: true, attackArea: true, weaponHands: 1, meleeWeapon: true })),
      { skillId: 'audit', kind: 'spell', martialWeapon: true, spellArea: true },
    ].map(context => mapScopedStatLine(text, id + ':' + index, context)).find(result => result?.length);
    add({ nodeId: id, line: index, text, disposition: node.isGenericAttribute ?
      'supported-attribute-choice-context' : effects.length ? 'supported-text-context' : scoped?.length ? 'supported-scoped-context' :
      deferredPassiveFamily(text) ? 'deferred-' + deferredPassiveFamily(text) :
      (treeExclusion(text)?.startsWith('supported-') ? 'unreviewed-tree-line' : treeExclusion(text)) ?? 'unreviewed-tree-line',
      ...(effects.length ? { effects } : scoped?.length ? { effects: scoped } : {}) });
  }
  if (node.isMastery) add({ nodeId: id, disposition: 'missing-mastery-effect-data' });
}
console.log(JSON.stringify({ schemaVersion: 1, counts,
  ...(process.argv.includes('--families') ? { familyInventory: familyInventory.result() } : {}),
  limitations: ['Context categories require actual item, roll, scope and selected skill checks. Local classification requires a matching pooled base; selected equipment must still be verified. Unreviewed records remain open.',
    'Tree text recognition does not establish numerical correctness or selected variant effects.'],
  ...(!process.argv.includes('--summary') && !process.argv.includes('--families') ? { components } : {}) }, null, 2));
