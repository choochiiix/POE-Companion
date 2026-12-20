import { readFileSync } from 'node:fs';
import { qualityOutsideHitAndReservation, reviewedSupportLine, skillMechanicProfile } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { createFamilyInventory } from './poe2-phase33-evidence.mjs';

const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const summary = process.argv.includes('--summary');
const counts = {};
const components = [];
const families = createFamilyInventory();
function add(parts, disposition, details) {
  counts[disposition] = (counts[disposition] ?? 0) + 1;
  if (process.argv.includes('--families')) {
    const text = details.text?.replace(/[-+]?\d+(?:\.\d+)?/g, '#');
    const invalid = details.sourceIds && (!details.sourceIds.length ||
      details.sourceIds.some(id => typeof id !== 'string' || !id) ||
      details.sourceIds.some(id => details.valuesById?.[id] !== undefined &&
        !Number.isFinite(details.valuesById[id])));
    families.add(['skill', details.gemType, parts[4], disposition, details.sourceIds, text],
      parts, [...(invalid ? ['Invalid source identity or value'] : []),
        ...(/^(?:unreviewed|missing-)/.test(disposition) ? ['Unresolved source semantics'] : [])]);
  } else if (!summary) components.push({ id: JSON.stringify(parts), disposition, ...details });
}
for (const gem of catalog.gems.filter(gem => gem.selectable)) {
  if (!gem.skillDefinitions?.length) add([gem.id, 'definitions'], 'missing-definition', { gemType: gem.gemType });
  for (const definition of gem.skillDefinitions ?? []) {
    if (!definition.statSets?.length) add([gem.id, definition.id, 'stat-sets'], 'missing-stat-set', { gemType: gem.gemType });
    for (const set of definition.statSets ?? []) {
      if (!set.levels?.length) add([gem.id, definition.id, set.id, 'levels'], 'missing-levels', { gemType: gem.gemType });
      for (const level of set.levels ?? []) {
        const identity = [gem.id, definition.id, set.id, level.level];
        const kind = definition.types?.includes('Attack') ? 'attack' : 'spell';
        const profile = gem.gemType === 'active'
          ? skillMechanicProfile(definition, set, level, level.level, kind, true) : undefined;
        for (const [section, lines] of [
          ['static', set.staticLines], ['level', level.statLines],
          ['quality', set.qualityLines], ['alternate-quality', set.alternateQualityLines],
        ]) {
          for (const [index, line] of (lines ?? []).entries()) {
            const ids = line.sourceIds ?? [];
            let disposition = 'unreviewed';
            if (!ids.length) disposition = 'missing-source-identity';
            else if (section === 'alternate-quality') disposition = 'alternate-quality-unresolved';
            else if (ids.every(id => /^(?:.*_to_convert_to_|.*_damage_%_to_gain_as_|.*_damage_%_to_convert_to_)/.test(id)))
              disposition = 'deferred-conversion-candidate';
            else if (ids.every(id => /^(?:base_skill_effect_duration|base_number_of_projectiles|number_of_chains|always_pierce)$/.test(id)))
              disposition = 'delivery-context';
            else if (section === 'quality' && qualityOutsideHitAndReservation({ qualityLines: [line] }))
              disposition = 'quality-outside-hit-and-reservation';
            else if (section !== 'quality' && gem.gemType === 'support' && reviewedSupportLine(line))
              disposition = 'reviewed-support-line';
            else if (section !== 'quality' && profile && !profile.hitReasons.length)
              disposition = 'profile-hit-context';
            add([...identity, section, index], disposition, { gemType: gem.gemType, sourceIds: ids,
              text: line.text, valuesById: line.valuesById });
          }
        }
        add([...identity, 'reservation'], Number.isFinite(level.reservations?.spirit)
          ? 'explicit-spirit-cost' : 'no-explicit-spirit-cost', { costs: level.costs, reservations: level.reservations });
      }
    }
  }
}
console.log(JSON.stringify({ schemaVersion: 1, counts,
  ...(process.argv.includes('--families') ? { familyInventory: families.result() } : {}),
  limitations: ['Profile context does not prove each line independently applies.',
    'Absent Spirit cost may mean a non-reserving skill or missing source data.',
    'Quality and alternate quality require separate applicability and numerical evidence.'],
  ...(!summary && !process.argv.includes('--families') ? { components } : {}) }, null, 2));
