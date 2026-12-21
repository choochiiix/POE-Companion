import { adaptPoe2Build } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { itemStatDeferredFamily } from '../calculation-engine/poe2/item-stat-mapping.ts';

// Exact identities from the pinned flask domain. These describe flask/charm
// use, charges, duration, recovery or a temporary guard on use.
const flaskStats = new Set([
  'charm_gain_X_guard_for_duration', 'charm_recover_X_life_when_used',
  'charm_recover_X_mana_when_used', 'local_%_chance_to_gain_flask_charge_on_kill',
  'local_charges_added_+%', 'local_charges_used_+%', 'local_charm_duration_+%',
  'local_flask_amount_to_recover_+%', 'local_flask_amount_to_recover_+%_when_on_low_life',
  'local_flask_amount_to_recover_+%_when_on_low_mana', 'local_flask_gain_X_charges_every_minute',
  'local_flask_life_to_recover_+%', 'local_flask_mana_to_recover_+%', 'local_flask_minion_heal_%',
  'local_flask_recovers_instantly', 'local_flask_recovery_amount_%_to_recover_instantly',
  'local_flask_recovery_speed_+%', 'local_flask_removes_%_of_life_recovery_from_mana_on_use',
  'local_flask_removes_%_of_mana_recovery_from_life_on_use', 'local_max_charges_+%',
]);
const gainAsStats = new Set(['fire', 'cold', 'lightning'].map(
  type => `non_skill_base_all_damage_%_to_gain_as_${type}`));

/** Evidence keys are the modifier identity and component index. */
export function auditItemExclusionEvidence(items) {
  const evidence = new Map();
  const ring = items.bases.find(base => base.itemClass === 'Ring' && base.availability === 'released');
  if (!ring) throw new Error('No released ring for item exclusion audit');
  const runtimeMods = [];
  for (const mod of items.mods) {
    for (const [index, stat] of (mod.stats ?? []).entries()) {
      const key = JSON.stringify([mod.id, index]);
      if (mod.domain === 'flask' && flaskStats.has(stat.id) &&
          (mod.tags?.includes('flask') || mod.tags?.includes('charm') ||
            stat.id === 'local_flask_gain_X_charges_every_minute') &&
          !items.bases.some(base => (base.tags?.includes('flask') || base.tags?.includes('charm')) &&
            base.availability === 'released')) {
        evidence.set(key, 'pinned-flask-domain-use-only');
      } else if (gainAsStats.has(stat.id) || stat.id === 'allies_in_presence_life_regeneration_rate_per_minute') {
        runtimeMods.push({ mod, index, stat, key });
      }
    }
  }
  for (const endpoint of ['min', 'max']) {
    const unique = [...new Map(runtimeMods.map(({ mod }) => [mod.id, mod])).values()];
    const build = adaptPoe2Build({ equipment: { ring: { baseId: ring.id,
      explicitMods: unique.map(mod => ({ id: mod.id, text: mod.text,
        stats: mod.stats.map(stat => ({ id: stat.id, value: stat[endpoint] })) })),
    } } }, { items });
    const source = build.sources.find(row => row.id === 'equipment:ring');
    for (const { mod, stat, key } of runtimeMods) {
      const family = itemStatDeferredFamily(stat.id);
      if (!family || !source) continue;
      const index = unique.findIndex(row => row.id === mod.id);
      const issue = source.unsupportedIssues?.find(row =>
        row.effect === `equipment:ring:explicitMods:${index}: ${family.family} ${stat.id}`);
      const expected = gainAsStats.has(stat.id) ? 'offence' : 'minion';
      if (issue?.domains.includes(expected) && family.domains.includes(expected)) {
        if (endpoint === 'min') evidence.set(key, 'production-adapter-domain-gating');
      } else evidence.delete(key);
    }
  }
  return evidence;
}
