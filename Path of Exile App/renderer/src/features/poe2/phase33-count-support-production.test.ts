import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = {
  characters: read('../../../public/poe2/character/classes.json'),
  tree: read('../../../public/poe2/tree/tree.json'),
  items: read('../../../public/poe2/items/items.json'),
  skills: read('../../../public/poe2/skills/data.json'),
};
const fixture = read('../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json');

test('count support scenarios use explicit state and preserve skill identity', () => {
  for (const [name, off, on] of [
    ["Arakaali's Lust", { enemyPoisonStacks: 0 }, { enemyPoisonStacks: 3 }],
    ['Dauntless', { stationaryMs: 1500 }, { stationaryMs: 2500 }],
  ] as const) {
    const build = structuredClone(fixture.fixtures[0].companionBuild);
    const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
    const support = data.skills.gems.find((entry: { name: string }) => entry.name === name);
    group.supports = [support.id];
    group.supportMetadata = { [support.id]: { level: 1, quality: 0, enabled: true } };
    const evaluate = (supportCombat = {}) => evaluateBuild(build, data, 0, 0, undefined, { supportCombat });
    const a = evaluate(off), b = evaluate(on), unknown = evaluate();
    assert.equal(evaluateBuildMetricEligibility(b, 'offence.averageHit').status, 'eligible', name + JSON.stringify(b.result.diagnostics));
    assert.ok((b.result.offence?.averageHit ?? 0) > (a.result.offence?.averageHit ?? 0), name);
    assert.notEqual(evaluateBuildMetricEligibility(unknown, 'offence.averageHit').status, 'eligible', name);
  }
});
