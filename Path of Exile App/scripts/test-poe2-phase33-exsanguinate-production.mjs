import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const data = Object.fromEntries([['characters','character/classes.json'], ['tree','tree/tree.json'],
  ['items','items/items.json'], ['skills','skills/data.json']].map(([key,path]) => [key,read('../renderer/public/poe2/'+path)]));
const inputs = read('../calculation-engine/poe2/validation/reference-driven/phase33-exsanguinate-isolated-inputs.json');
const status = (build, context, source = data) =>
  evaluateBuildMetricEligibility(evaluateBuild(build, source, 0, 0, undefined, context), 'offence.dps').status;
test('isolated Exsanguinate is eligible at both quality boundaries only with explicit topology', () => {
  for (const input of inputs.fixtures) {
    assert.equal(status(input.companionBuild, { noOtherTargets: true }), 'eligible');
    assert.notEqual(status(input.companionBuild, { noOtherTargets: false }), 'eligible');
    assert.notEqual(status(input.companionBuild, {}), 'eligible');
  }
});
test('unreviewed Exsanguinate quality effects cannot authorize DPS', () => {
  const build = inputs.fixtures.find(f => f.context.selectedQuality === 20).companionBuild;
  const gem = structuredClone(data.skills.gems.find(g => g.name === 'Exsanguinate' && g.selectable));
  gem.skillDefinitions[0].statSets[0].qualityLines.push({
    text: '100% more Damage', sourceIds: ['unknown_exsanguinate_quality_damage'], valuesById: { unknown_exsanguinate_quality_damage: 100 },
  });
  const source = { ...data, skills: { ...data.skills, gems: data.skills.gems.map(g => g.id === gem.id ? gem : g) } };
  assert.notEqual(status(build, { noOtherTargets: true }, source), 'eligible');
});
