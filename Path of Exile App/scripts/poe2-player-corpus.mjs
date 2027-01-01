import { deepStrictEqual } from 'node:assert';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { mergePoe2Build, poe2Patch, poe2SnapshotVersion, validateBuild } from '../renderer/src/features/poe2/platform.ts';
import { newCharacter, startOptions } from '../renderer/src/features/poe2/studio/model.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';

export const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
export function loadPlayerData() {
  const catalog = path => read('renderer/public/poe2/' + path + '.json');
  return { patch: poe2Patch, snapshotId: poe2SnapshotVersion, tree: catalog('tree/tree'),
    characters: catalog('character/classes'), items: catalog('items/items'),
    skills: catalog('skills/data'), augments: catalog('augments/index') };
}
export const roundTrip = build => validateBuild(JSON.parse(JSON.stringify(build)));
export const metrics = ['resources.life', 'resistances.cold', 'reservation.remaining', 'offence.averageHit', 'offence.dps'];

export function* playerBuilds(data) {
  for (const source of data.characters.classes) {
    const options = startOptions(source, data.skills.gems, data.items);
    for (const skill of options.skills) {
      const start = roundTrip(newCharacter(source, '', 1, options, skill.id));
      const levelled = roundTrip(mergePoe2Build(start, { level: 2 }));
      const manual = roundTrip({ ...start, level: 2, tree: { ...start.tree, passivePointBudget: 1,
        pointBudgetProvenance: 'manual' } });
      const direct = roundTrip(newCharacter(source, '', 2, options, skill.id));
      yield { name: source.name + '/' + skill.name, skillId: skill.id, start, levelled, manual, direct };
    }
  }
}

export function playerReport(data, filter) {
  const cases = {};
  const counts = {};
  for (const { name, skillId, ...builds } of playerBuilds(data)) {
    if (filter && filter !== name) continue;
    const record = cases[name] = { skillId };
    for (const [stage, build] of Object.entries(builds)) {
      const evaluation = evaluateBuild(build, data, 0, 0);
      const { result, legality } = evaluation;
      const values = [result.resources.life.value, result.resistances.cold.effective,
        result.reservation.remaining.value, result.offence?.averageHit ?? null, result.offence?.dps ?? null];
      counts[stage] ??= metrics.map(() => ({ eligible: 0, unknown: 0, rejected: 0 }));
      record[stage] = { level: build.level, legality, metrics: metrics.map((id, index) => {
        const { status, reasons, runtimeStatus } = evaluateBuildMetricEligibility(evaluation, id);
        counts[stage][index][status]++;
        return [values[index], status, runtimeStatus, reasons];
      }) };
    }
  }
  if (!Object.keys(cases).length) throw Error('Unknown starter ' + filter);
  return { patch: data.patch, snapshotId: data.snapshotId, metrics, fields: ['value', 'status', 'runtimeStatus', 'reasons'], counts, cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = playerReport(loadPlayerData(), process.argv.find(arg => arg.startsWith('--case='))?.slice(7));
  if (process.argv.includes('--check')) {
    const saved = read('calculation-engine/poe2/validation/player-results-2026-12-30.json');
    deepStrictEqual(report, saved);
    console.log('Matched all saved starter identities, values, legality, runtime status and reasons.');
  } else if (process.argv.includes('--compact')) {
    const { cases, ...meta } = report;
    console.log(JSON.stringify(meta, null, 2).slice(0, -2) + ',\n  "cases": {\n' +
      Object.entries(cases).map(([name, row]) => '    ' + JSON.stringify(name) + ': ' +
        JSON.stringify(row)).join(',\n') + '\n  }\n}');
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
}
