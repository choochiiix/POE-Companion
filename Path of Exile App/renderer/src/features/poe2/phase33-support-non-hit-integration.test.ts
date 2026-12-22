import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read('../../../../renderer/public/poe2/' + path)]));
const sources = (name: string) => read('../../../../calculation-engine/poe2/validation/reference-driven/' + name).fixtures;

test('Ancestral Boost retains damage penalty for the selected single-target strike', () => {
  const build = structuredClone(sources('phase33-armour-breaker-inputs.json')[0].companionBuild);
  const group = build.poe2Skills.find((row: { selected: boolean }) => row.selected);
  const before = evaluateBuild(build, data);
  const support = data.skills.gems.find((gem: { name: string }) => gem.name === "Ahuana's Aid");
  const set = support.skillDefinitions.find((definition: { supportRules: unknown }) => definition.supportRules).statSets[0];
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: set.levels[0].level, quality: 0, enabled: true, statSetId: set.id } };
  const after = evaluateBuild(build, data);
  assert.equal(evaluateBuildMetricEligibility(after, 'offence.averageHit').status, 'eligible');
  assert.ok(before.result.offence && after.result.offence);
  // Physical endpoints 3 and 5 scale to 1.5 and 2.5, then round to 2 and 3.
  assert.equal(after.result.offence.rawAverageHit, 2.5);
  assert.ok(Math.abs(after.result.offence.averageHit - 2.5 * 1.0185 * 0.37) < 1e-8);
});

test('ancestral boost remains unresolved for unreviewed delivery', () => {
  const build = structuredClone(sources('phase33-diverse-offence-inputs.json')
    .find((row: { id: string }) => row.id === 'phase33-diverse-cyclone').companionBuild);
  const group = build.poe2Skills.find((row: { selected: boolean }) => row.selected);
  const support = data.skills.gems.find((gem: { name: string }) => gem.name === "Ahuana's Aid");
  const set = support.skillDefinitions.find((definition: { supportRules: unknown }) => definition.supportRules).statSets[0];
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: set.levels[0].level, quality: 0, enabled: true, statSetId: set.id } };
  const result = evaluateBuild(build, data);
  assert.ok(result.result.diagnostics.some(row => row.effect.includes('Supported Strikes are Ancestrally Boosted')));
  assert.notEqual(evaluateBuildMetricEligibility(result, 'offence.averageHit').status, 'eligible');
});

