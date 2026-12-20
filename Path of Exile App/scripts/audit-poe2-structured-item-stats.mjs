import { readFileSync } from 'node:fs';
import { globalItemStat, poe2GemLevelStatScopes, resolvedLocalItemStat, structuredAttackRange } from '../renderer/src/features/poe2/calculations-adapter.ts';

const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'));
const representativeBases = { armour: 1, evasion: 1, energyShield: 1, spirit: 1 };
const counts = {};
const itemDomainCounts = {};
const itemDomainUnresolvedFamilies = {};
const ids = new Map();
const records = [];
function unresolvedFamily(id) {
  if (/allies_in_presence|minion|companion|totem/.test(id)) return 'other-actor';
  if (/regenerat|recovery|leech|gained_on|gain_per|recoup/.test(id)) return 'recovery';
  if (/gain_as|convert|penetrat|exposure|ailment|poison|ignite|shock|freeze|bleed/.test(id)) return 'conversion-or-ailment';
  if (/skill_gem_level|skill_level/.test(id)) return 'gem-level';
  if (/physical_damage_reduction|armour_.*applies|deflection_rating/.test(id)) return 'defence-mechanic';
  if (/critical_strike|critical_damage/.test(id)) return 'critical-scope-or-condition';
  if (/damage_.*(?:attack|spell|bow|melee|projectile)|(?:attack|spell)_.*damage/.test(id)) return 'skill-scoped-damage';
  if (/spirit/.test(id)) return 'local-or-reservation-spirit';
  if (/flask|charm|charge|cooldown|stun|block|deflect|movement|projectile_speed|rarity|light_radius/.test(id)) return 'other-mechanic';
  if (/local_|_mod_|_with_|_when_|_if_|_while_|_vs_/.test(id)) return 'context-or-scope-unresolved';
  return 'unreviewed-identity';
}
for (const mod of catalog.mods) {
  const attackRange = structuredAttackRange((mod.stats ?? []).map(stat => ({ id: stat.id, value: stat.min })));
  const effects = (mod.stats ?? []).map(stat => {
    const global = globalItemStat(stat.id);
    const local = !global && resolvedLocalItemStat(stat.id, true, representativeBases);
    const gemLevel = !global && !local ? poe2GemLevelStatScopes[stat.id] : undefined;
    const contextual = stat.id === 'local_critical_strike_multiplier_+' ? 'local-weapon' :
      stat.id === 'damage_+%_with_bow_skills' ? 'bow-skill' : undefined;
    const scope = global ? 'global' : local ? 'local' : gemLevel ? 'skill-level' : contextual ?? 'unknown';
    const entry = ids.get(stat.id) ?? { scope, records: 0, example: mod.id };
    entry.records++;
    ids.set(stat.id, entry);
    return { id: stat.id, scope, min: stat.min, max: stat.max,
      reason: global ? 'Exact global stat mapping; requires an exact roll.' :
        local ? 'Exact local stat mapping; requires matching item properties and an exact roll.' :
        gemLevel ? `Exact item-granted gem-level mapping; requires selected skill ${gemLevel.label} applicability and an exact roll.` :
        contextual === 'local-weapon' ? 'Requires the selected main-hand weapon and exact translation.' :
        contextual === 'bow-skill' ? 'Requires a resolved selected skill definition with the Bow type.' :
          `No reviewed mapping for this identity: ${unresolvedFamily(stat.id)}.`,
      ...(scope === 'unknown' ? { family: unresolvedFamily(stat.id) } : {}),
      ...(global ? { mapping: global } : {}),
      ...(gemLevel ? { skillLevelScope: gemLevel } : {}),
      ...(local ? { requires: stat.id.includes('damage') || stat.id.includes('speed') ||
        stat.id.includes('critical') || stat.id.includes('accuracy') ? 'weapon or matching defence base' : 'matching defence base' } : {}) };
  });
  const scopes = new Set(effects.map(effect => effect.scope));
  const classification = !effects.length ? 'no-structured-stats' : scopes.has('unknown') ? 'unresolved' :
    scopes.size === 1 && scopes.has('local-weapon') ? 'local-weapon-context-required' :
    scopes.size === 1 && scopes.has('bow-skill') ? 'bow-skill-context-required' :
    scopes.size === 1 && scopes.has('skill-level') ? 'skill-level-context-required' :
    attackRange ? 'attack-range-roll-required' : scopes.size > 1 ? 'mixed-context-required' : scopes.has('local') ? 'local-context-required' : 'global-mapped';
  const resolvedClassification = attackRange ? 'attack-range-roll-required' : classification;
  counts[resolvedClassification] = (counts[resolvedClassification] ?? 0) + 1;
  if (mod.domain === 'item') itemDomainCounts[resolvedClassification] = (itemDomainCounts[resolvedClassification] ?? 0) + 1;
  if (mod.domain === 'item' && resolvedClassification === 'unresolved') {
    const families = [...new Set(effects.filter(effect => effect.scope === 'unknown').map(effect => effect.family))].sort();
    // A record can contain multiple families. Count the exact combination once.
    const family = families.join(' + ') || 'unclassified';
    const entry = itemDomainUnresolvedFamilies[family] ??= { records: 0, examples: [] };
    entry.records++;
    if (entry.examples.length < 4) entry.examples.push({ id: mod.id, text: mod.text });
  }
  records.push({ id: mod.id, classification: resolvedClassification, effects });
}
const output = {
  source: 'renderer/public/poe2/items/items.json',
  patch: catalog.patch, totalModifiers: catalog.mods.length, distinctStatIds: ids.size, counts, itemDomainCounts,
  itemDomainUnresolvedFamilies,
  interpretation: 'Identity coverage only. Local mappings require matching item context and exact rolls; mixed, unknown, unrolled ranges and conditional applicability require separate resolution.',
  ...(!process.argv.includes('--summary') ? { statIds: [...ids].map(([id, entry]) => ({ id, ...entry })).sort((a, b) => b.records - a.records) } : {}),
  ...(process.argv.includes('--records') ? { records } : {}),
};
process.stdout.write(JSON.stringify(output, null, 2) + '\n');
