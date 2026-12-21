import { adaptPoe2Build } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { globalItemStat, itemStatDeferredFamily } from '../calculation-engine/poe2/item-stat-mapping.ts';

// Check every deferred component through the same adapter used for equipped items.
export function auditDeferredItemRuntime(items) {
  const ring = items.bases.find(base => base.itemClass === 'Ring' && base.availability === 'released');
  if (!ring) throw new Error('No released ring base');
  const results = new Map();
  const mods = items.mods.filter(mod => (mod.domain === 'item' ||
    (mod.domain === 'misc' && mod.id.startsWith('Jewel'))) &&
    mod.stats?.some(stat => itemStatDeferredFamily(stat.id)));
  for (const endpoint of ['min', 'max']) {
    const input = adaptPoe2Build({ equipment: { ring: {
      baseId: ring.id,
      explicitMods: mods.map(mod => ({ id: mod.id, text: mod.text,
        stats: mod.stats.map(stat => ({ id: stat.id, value: stat[endpoint] })) })),
    } } }, { items });
    const source = input.sources.find(row => row.id === 'equipment:ring');
    if (!source) throw new Error('Item adapter omitted deferred audit ring');
    for (const [index, mod] of mods.entries()) {
      for (const [statIndex, stat] of mod.stats.entries()) {
        const family = itemStatDeferredFamily(stat.id);
        if (!family) continue;
        const effect = 'equipment:ring:explicitMods:' + index + ': ' + family.family + ' ' + stat.id;
        const issue = source.unsupportedIssues?.find(row => row.effect === effect);
        const verified = !!issue && JSON.stringify(issue.domains) === JSON.stringify(family.domains);
        const key = JSON.stringify([mod.id, statIndex]);
        results.set(key, { verified: verified && (results.get(key)?.verified ?? true),
          domains: family.domains, effect });
      }
    }
  }
  return results;
}

// Exercise the actual item adapter with source identities, preserving all sibling stats.
// A ring provides a non-weapon context for global modifiers.
export function auditGlobalItemRuntime(items) {
  const ring = items.bases.find(base => base.itemClass === 'Ring' && base.availability === 'released');
  if (!ring) throw new Error('No released ring base');
  const mods = items.mods.filter(mod => mod.stats?.some(stat => globalItemStat(stat.id)));
  const results = new Map();
  for (const endpoint of ['min', 'max']) {
  const input = adaptPoe2Build({ equipment: { ring: {
    baseId: ring.id,
    explicitMods: mods.map(mod => ({ id: mod.id, text: mod.text,
      stats: mod.stats.map(stat => ({ id: stat.id, value: stat[endpoint] })) })),
  } } }, { items });
  const source = input.sources.find(row => row.id === 'equipment:ring');
  if (!source) throw new Error('Item adapter omitted audit ring');
  for (const [index, mod] of mods.entries()) {
    const prefix = 'equipment:ring:explicitMods:' + index + ':';
    const emitted = source.modifiers.filter(m => m.id.startsWith(prefix));
    const available = [...emitted];
    for (const [statIndex, stat] of mod.stats.entries()) {
      const mapping = globalItemStat(stat.id);
      if (!mapping) continue;
      const missing = [];
      for (const target of mapping.stats) {
        const match = available.findIndex(m => m.stat === target && m.kind === mapping.kind &&
          m.value === stat[endpoint] && m.skillKind === mapping.skillKind && m.scope === 'global');
        if (match < 0) missing.push(target);
        else available.splice(match, 1);
      }
      const key = JSON.stringify([mod.id, statIndex]);
      results.set(key, { verified: !missing.length && (results.get(key)?.verified ?? true),
        missing, baseId: ring.id, roll: stat[endpoint] });
    }
  }
  }
  return results;
}

import { resolvedLocalItemStat } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { resolvePoe2Item } from '../calculation-engine/poe2/equipment.ts';

function defenceBases(base) {
  const raw = base.baseStats ?? {};
  return Object.fromEntries([
    ['armour', raw.armour ?? raw.armour_rating ?? raw.physical_damage_reduction_rating],
    ['evasion', raw.evasion ?? raw.evasion_rating],
    ['energyShield', raw.energy_shield],
    ['spirit', raw.spirit],
  ].filter(([, value]) => Number.isFinite(value) && value > 0));
}

// Compare adapter output with the canonical local-property resolver on linked bases.
export function auditLocalDefenceRuntime(items) {
  const results = new Map();
  const byMod = new Map();
  for (const base of items.bases) {
    if (base.availability !== 'released' || base.baseStats?.physical_damage_min > 0) continue;
    const pools = defenceBases(base);
    if (!Object.keys(pools).length) continue;
    for (const id of base.modPool ?? []) {
      if (!byMod.has(id)) byMod.set(id, []);
      byMod.get(id).push({ base, pools });
    }
  }
  for (const mod of items.mods) {
    for (const [index, stat] of (mod.stats ?? []).entries()) {
      if (!stat.id.startsWith('local_')) continue;
      const match = byMod.get(mod.id)?.find(({ pools }) => resolvedLocalItemStat(stat.id, false, pools));
      if (!match) continue;
      const { base, pools } = match;
      const key = JSON.stringify([mod.id, index]);
      let verified = true;
      for (const endpoint of ['min', 'max']) {
        const localStats = mod.stats.filter(s => resolvedLocalItemStat(s.id, false, pools))
          .map(s => ({ id: s.id === 'local_physical_damage_reduction_rating_+%' ? 'local_armour_+%' : s.id,
            value: s[endpoint] }));
        const expected = resolvePoe2Item({ sourceId: 'audit', slot: 'helmet', baseStats: pools,
          explicit: [{ id: mod.id, text: mod.text, stats: localStats }] });
        const input = adaptPoe2Build({ equipment: { helmet: { baseId: base.id,
          explicitMods: [{ id: mod.id, text: mod.text,
            stats: mod.stats.map(s => ({ id: s.id, value: s[endpoint] })) }],
        } } }, { items });
        const source = input.sources.find(s => s.id === 'equipment:helmet');
        for (const [pool, value] of Object.entries(expected.properties)) {
          if (!(pool in pools)) continue;
          const actual = source?.modifiers.find(m => m.id === 'equipment:helmet:resolved:' + pool)?.value;
          if (actual !== value) verified = false;
        }
        if (expected.diagnostics.length) verified = false;
      }
      results.set(key, { verified, baseId: base.id });
    }
  }
  return results;
}

import { contextualItemStat } from '../calculation-engine/poe2/item-stat-mapping.ts';

// The adapter handles this source identity separately from deferred mitigation.
export function auditBlockItemRuntime(items) {
  const ring = items.bases.find(base => base.itemClass === 'Ring' && base.availability === 'released');
  if (!ring) throw new Error('No released ring base');
  const mods = items.mods.filter(mod => (mod.domain === 'item' ||
    (mod.domain === 'misc' && mod.id.startsWith('Jewel'))) && mod.stats?.some(s => s.id === 'block_chance_+%'));
  const results = new Map();
  for (const endpoint of ['min', 'max']) {
    const input = adaptPoe2Build({ equipment: { ring: { baseId: ring.id,
      explicitMods: mods.map(mod => ({ id: mod.id, text: mod.text,
        stats: mod.stats.map(s => ({ id: s.id, value: s[endpoint] })) })) } } }, { items });
    const source = input.sources.find(s => s.id === 'equipment:ring');
    for (const [index, mod] of mods.entries()) for (const [statIndex, stat] of mod.stats.entries()) {
      if (stat.id !== 'block_chance_+%') continue;
      const key = JSON.stringify([mod.id, statIndex]);
      const verified = !!source?.modifiers.some(m => m.id.startsWith('equipment:ring:explicitMods:' + index + ':') &&
        m.stat === 'blockChance' && m.kind === 'INC' && m.value === stat[endpoint] && m.scope === 'global');
      results.set(key, verified && (results.get(key) ?? true));
    }
  }
  return results;
}

export function auditScopedItemRuntime(items, skills) {
  const results = new Map();
  const ring = items.bases.find(base => base.itemClass === 'Ring' && base.availability === 'released');
  const skill = name => skills.gems.find(gem => gem.name === name &&
    gem.skillDefinitions?.some(def => def.primary && def.types?.some(t => t === 'Attack' || t === 'Spell'))) ??
    skills.gems.find(gem => gem.name === name);
  const contexts = {
    bow: ['Bow Shot', 'bow'], crossbow: ['Armour Piercing Rounds', 'crossbow'],
    dagger: ['Armour Breaker', 'dagger'], mace: ['Armour Breaker', 'mace'],
    quarterstaff: ['Armour Breaker', 'warstaff'], spear: ['Armour Breaker', 'spear'],
    sword: ['Armour Breaker', 'sword'], melee: ['Armour Breaker', 'mace'],
    projectile: ['Bow Shot', 'bow'], herald: ['Herald of Ash', 'mace'],
  };
  for (const mod of items.mods) for (const [index, stat] of (mod.stats ?? []).entries()) {
    const mapping = contextualItemStat(stat.id);
    if (!mapping) continue;
    const scope = mapping.scope;
    const name = scope.weapon ?? scope.delivery ?? scope.skillTag;
    const selected = contexts[name];
    if (!selected) continue;
    const gem = skill(selected[0]);
    const weapon = items.bases.find(base => base.availability === 'released' &&
      base.tags?.includes(selected[1]) && base.baseStats?.physical_damage_min > 0);
    if (!gem || !weapon || !ring) continue;
    let verified = true;
    for (const endpoint of ['min', 'max']) {
      const build = (gem, weapon) => adaptPoe2Build({
        weaponSets: { '1': { 'main-hand': { baseId: weapon.id } } },
        equipment: { ring: { baseId: ring.id, explicitMods: [{ id: mod.id, text: mod.text,
          stats: mod.stats.map(s => ({ id: s.id, value: s[endpoint] })) }] } },
        poe2Skills: [{ skillId: gem.id, selected: true, level: 1 }],
      }, { items, skills });
      const positive = build(gem, weapon).sources.find(s => s.id === 'equipment:ring');
      const negativeGem = skill('Power Siphon');
      const negative = negativeGem && build(negativeGem, weapon).sources.find(s => s.id === 'equipment:ring');
      const expected = mapping.stats.every(target => positive?.modifiers.some(m =>
        m.stat === target && m.kind === mapping.kind && m.value === stat[endpoint] && m.skillId === gem.id &&
        (!mapping.skillKind || gem.skillDefinitions?.some(def => def.primary && def.types?.includes('Attack')))));
      // A spell is inapplicable to weapon/delivery attack scopes. Herald and bow skill tags
      // are likewise absent from the selected Power Siphon source.
      const excluded = !!negative && !negative.modifiers.some(m => m.skillId === negativeGem.id);
      if (!expected || !excluded) verified = false;
    }
    results.set(JSON.stringify([mod.id, index]), { verified, skillId: gem.id, baseId: weapon.id });
  }
  return results;
}
