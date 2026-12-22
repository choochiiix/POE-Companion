import { readFileSync } from 'node:fs';
import { reservationGroupsForBuild } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { resolvePoe2ReservationCosts } from '../calculation-engine/poe2/spirit-reservation.ts';

const skills = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
const rows = [];
for (const gem of skills.gems.filter(g => g.selectable)) {
  for (const definition of gem.skillDefinitions.filter(d => d.types.includes('MultipleReservation'))) {
    for (const set of definition.statSets) for (const level of set.levels) {
      const lines = [...(set.staticLines ?? []), ...(level.statLines ?? [])];
      const freeId = 'first_X_minions_have_0_base_spirit_reservation';
      const freeLines = lines.filter(line => line.sourceIds?.includes(freeId));
      const free = freeLines.reduce((sum, line) => sum + (line.valuesById?.[freeId] ?? NaN), 0);
      const sourceCost = level.reservations?.spirit;
      const captured = gem.id === 'Metadata/Items/Gems/SkillGemSummonSpectre';
      for (const count of [0, 1, 2, 3, 5, undefined]) {
        const [group] = reservationGroupsForBuild({ poe2Skills: [{
          groupId: 'minion-audit', skillId: gem.id, skillDefinitionId: definition.id,
          statSetId: set.id, level: level.level, quality: 0, enabled: true,
          weaponSet: 1, supports: [], activeMinionCount: count,
        }] }, { skills }, 1);
        const result = group && resolvePoe2ReservationCosts(group);
        const expected = captured || count === undefined ? null
          : Math.max(0, sourceCost - 0) * Math.max(0, count - free);
        rows.push({ gemId: gem.id, definitionId: definition.id, statSetId: set.id,
          level: level.level, count: count ?? null, sourceCost: sourceCost ?? null,
          free, expected, actual: result?.cost ?? null,
          verified: (expected === null || Number.isFinite(expected)) && result?.cost === expected });
      }
    }
  }
}
console.log(JSON.stringify({ rows: process.argv.includes('--summary') ? undefined : rows,
  cases: rows.length, mismatches: rows.filter(row => !row.verified),
  scope: 'Source-backed flat per-minion costs at quality zero, no supports; captured spectres remain unresolved.' }));
