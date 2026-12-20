import { readFileSync } from 'node:fs';
import { skillMechanicProfile, reviewedSupportLine, reservationGroupsForBuild, qualityOutsideHitAndReservation } from '../renderer/src/features/poe2/calculations-adapter.ts';

const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const rows = [];
const spiritGems = new Set(catalog.gems.filter(g => g.selectable && g.gemType === 'spirit').map(g => g.id));
// The reservation resolver looks up gems by ID. Restrict the lookup table to
// the selected gem for this inventory, preserving the pinned skill type list.
for (const gem of catalog.gems.filter(g => g.selectable)) {
  const definitions = gem.skillDefinitions ?? [];
  if (!definitions.length) rows.push({ gemId: gem.id, gemType: gem.gemType, missing: ['definition'] });
  for (const definition of definitions) {
    const types = definition.types ?? [];
    const attack = types.includes('Attack');
    const spell = types.includes('Spell');
    if (!definition.statSets?.length) rows.push({ gemId: gem.id, gemType: gem.gemType, definitionId: definition.id, missing: ['stat-set'] });
    for (const set of definition.statSets ?? []) {
      if (!set.levels?.length) rows.push({ gemId: gem.id, gemType: gem.gemType, definitionId: definition.id, statSetId: set.id, missing: ['level'] });
      for (const level of set.levels ?? []) {
        const lines = [...(set.staticLines ?? []), ...(level.statLines ?? [])];
        const sourceIds = [...new Set(lines.flatMap(line => line.sourceIds ?? []))];
        const profile = gem.gemType === 'active' && attack !== spell
          ? skillMechanicProfile(definition, set, level, level.level, attack ? 'attack' : 'spell', true)
          : undefined;
        const ranges = (level.statLines ?? []).filter(line => {
          const ids = line.sourceIds ?? [];
          return ['physical','fire','cold','lightning','chaos'].some(e =>
            ids.includes('spell_minimum_base_' + e + '_damage') && ids.includes('spell_maximum_base_' + e + '_damage')) &&
            Array.isArray(line.values) && line.values.length >= 2 && line.values.slice(0, 2).every(Number.isFinite);
        });
        const missing = [];
        if (!definition.id) missing.push('definition-id');
        if (!set.id) missing.push('stat-set-id');
        if (!Number.isInteger(level.level) || level.level < 1) missing.push('level');
        if (gem.gemType === 'active') {
          if (attack === spell) missing.push('unambiguous-actor');
          if (!types.includes('Hit')) missing.push('hit-tag');
          if (spell && !(definition.castTimeMs > 0)) missing.push('cast-time');
          if (spell && !ranges.length) missing.push('level-spell-damage-range');
          if (attack && !(Number.isFinite(level.damageMultiplier) || Number.isFinite(level.damageEffectiveness)))
            missing.push('weapon-damage-multiplier');
        }
        if (gem.gemType === 'support' && !definition.supportRules) missing.push('support-rules');
        const hitClean = Boolean(profile && !profile.hitReasons.length);
        const dpsClean = Boolean(hitClean && !profile.dpsReasons.length);
        const reviewed = lines.filter(reviewedSupportLine).length;
        let reservation = null;
        if (spiritGems.has(gem.id)) {
          const [group] = reservationGroupsForBuild({ poe2Skills: [{ skillId: gem.id, skillDefinitionId: definition.id,
            statSetId: set.id, level: level.level, quality: 0, enabled: true, weaponSet: 1, supports: [] }] },
            { skills: { gems: [gem], skillTypes: catalog.skillTypes } }, 1);
          const value = group?.baseSpirit;
          if (!Number.isFinite(value)) missing.push('selected-level-spirit');
          reservation = { explicit: Number.isFinite(value), value: Number.isFinite(value) ? value : null,
            unresolved: group?.unresolved ?? (!group ? ['Group not resolved.'] : []) };
        }
        rows.push({ gemId: gem.id, gemType: gem.gemType, definitionId: definition.id, statSetId: set.id,
          level: level.level, types, missing, sourceIds,
          normalQuality: { hitAndReservationIndependent: qualityOutsideHitAndReservation(set),
            sourceIds: [...new Set((set.qualityLines ?? []).flatMap(line => line.sourceIds ?? []))] },
          active: gem.gemType === 'active' ? { profileAvailable: Boolean(profile), hitClean, dpsClean,
            hitReasons: profile?.hitReasons ?? [], dpsReasons: profile?.dpsReasons ?? [] } : null,
          support: gem.gemType === 'support' ? { lines: lines.length, reviewed,
            status: !lines.length ? 'no-lines' : reviewed === lines.length ? 'all-reviewed' : reviewed ? 'partly-reviewed' : 'none-reviewed',
            unknownSourceIds: [...new Set(lines.filter(line => !reviewedSupportLine(line)).flatMap(line => line.sourceIds ?? []))],
            linesWithoutIdentity: lines.filter(line => !line.sourceIds?.length).length } : null, reservation });
      }
    }
  }
}
const totals = {};
const unreviewedSupportIds = {};
const coverage = {};
function countCoverage(key, row) {
  const entry = coverage[key] ??= { gems: new Set(), definitions: new Set(), statSets: new Set() };
  entry.gems.add(row.gemId);
  if (row.definitionId) entry.definitions.add(JSON.stringify([row.gemId, row.definitionId]));
  if (row.statSetId) entry.statSets.add(JSON.stringify([row.gemId, row.definitionId, row.statSetId]));
}
for (const row of rows) {
  countCoverage(row.gemType + '.all', row);
  if (row.active?.hitClean && !row.missing.length) countCoverage('active.hitCleanWithSourceFields', row);
  if (row.active?.dpsClean && !row.missing.length) countCoverage('active.dpsCleanWithSourceFields', row);
  if (row.support?.status === 'all-reviewed') countCoverage('support.allReviewed', row);
  if (row.reservation?.explicit) countCoverage('spirit.explicit', row);
  const total = totals[row.gemType] ??= { rows: 0, missingSourceFields: 0 };
  total.rows++;
  if (row.missing?.length) total.missingSourceFields++;
  if (row.active) {
    const active = total.active ??= { profiles: 0, hitClean: 0, dpsClean: 0, hitCleanWithSourceFields: 0, dpsCleanWithSourceFields: 0 };
    if (row.active.profileAvailable) active.profiles++;
    if (row.active.hitClean) active.hitClean++;
    if (row.active.dpsClean) active.dpsClean++;
    if (!row.missing.length && row.active.hitClean) active.hitCleanWithSourceFields++;
    if (!row.missing.length && row.active.dpsClean) active.dpsCleanWithSourceFields++;
  }
  if (row.support) {
    const support = total.support ??= { 'no-lines': 0, 'all-reviewed': 0, 'partly-reviewed': 0, 'none-reviewed': 0, linesWithoutIdentity: 0 };
    support[row.support.status]++;
    support.linesWithoutIdentity += row.support.linesWithoutIdentity;
    for (const id of row.support.unknownSourceIds) unreviewedSupportIds[id] = (unreviewedSupportIds[id] ?? 0) + 1;
  }
  if (row.reservation) {
    const spirit = total.spirit ??= { explicit: 0, explicitZero: 0, missing: 0, unresolved: 0 };
    if (row.reservation.explicit) spirit.explicit++; else spirit.missing++;
    if (row.reservation.value === 0) spirit.explicitZero++;
    if (row.reservation.unresolved.length) spirit.unresolved++;
  }
}
const rankedSupportIds = Object.entries(unreviewedSupportIds).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const distinctCoverage = Object.fromEntries(Object.entries(coverage).map(([key, value]) =>
  [key, { gems: value.gems.size, definitions: value.definitions.size, statSets: value.statSets.size }]));
console.log(JSON.stringify({ schemaVersion: 2, totals, distinctCoverage, distinctUnreviewedSupportSourceIds: rankedSupportIds.length,
  unreviewedSupportSourceIds: process.argv.includes('--summary') ? rankedSupportIds.slice(0, 15) : rankedSupportIds,
  notes: ['Rows are selectable gem/definition/stat-set/level combinations.',
    'Active profile counts assume one weapon; timing and other profile reasons remain separate from source field completeness.',
    'Support review is source-line mechanic recognition only. Compatibility, quality and linked build legality are untested.',
    'Spirit uses the shared single-group reservation resolver at quality zero without supports. Explicit zero is distinct from missing. No build legality is implied.'],
  ...(!process.argv.includes('--summary') ? { rows } : {}) }, null, 2));
