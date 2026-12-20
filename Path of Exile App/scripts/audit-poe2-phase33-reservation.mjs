import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const persistentTypes = new Set(['Persistent', 'HasReservation', 'OngoingSkill']);
const rows = [];
for (const gem of data.gems.filter(g => g.selectable && g.kind !== 'support')) {
  for (const definition of gem.skillDefinitions ?? []) {
    for (const set of definition.statSets ?? []) {
      const levels = (set.levels ?? []).filter(level => Number.isFinite(level.reservations?.spirit));
      const persistent = gem.gemType === 'spirit' || (definition.types ?? []).some(type => persistentTypes.has(type));
      if (!persistent && !levels.length) continue;
      rows.push({ gemId: gem.id, name: gem.name, gemType: gem.gemType, definitionId: definition.id,
        primary: definition.primary, statSetId: set.id, persistent, levels: levels.map(level => ({
          level: level.level, spirit: level.reservations.spirit })),
        qualityLines: (set.qualityLines ?? []).map(line => line.text),
        missing: levels.length ? [] : ['No explicit Spirit reservation in this stat set'] });
    }
  }
}
const supports = data.gems.filter(g => g.selectable && g.kind === 'support').flatMap(gem =>
  (gem.skillDefinitions ?? []).filter(definition => definition.supportRules).map(definition => ({
    gemId: gem.id, name: gem.name, definitionId: definition.id,
    costMultiplier: definition.supportRules.costMultiplier ?? null,
    spiritLines: (definition.statSets ?? []).flatMap(set => [
      ...(set.staticLines ?? []).map(line => ({ statSetId: set.id, level: null, text: line.text })),
      ...(set.levels ?? []).flatMap(level => (level.statLines ?? []).map(line => ({
        statSetId: set.id, level: level.level, text: line.text }))),
    ]).filter(line => /spirit|reservation/i.test(line.text)),
  })).filter(row => row.spiritLines.length));
console.log(JSON.stringify({ schemaVersion: 1, sourceCommit: data.sourceCommit,
  counts: { gems: new Set(rows.map(row => row.gemId)).size, statSets: rows.length,
    statSetsWithSpirit: rows.filter(row => row.levels.length).length, supportsWithSpiritText: supports.length },
  ...(process.argv.includes('--summary') ? {} : { rows, supports }),
  limitations: ['Inventory of source data only. Gem classification alone does not establish an applicable reservation.',
    'Support cost multipliers require independent applicability and rounding verification.'] }, null, 2));
