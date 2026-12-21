import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { supportCompatibility } from '../renderer/src/features/poe2/skills-model.ts';
import { legalPoe2Contexts } from './poe2-phase33-legal-contexts.mjs';

const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
const gems = new Map(data.skills.gems.map(gem => [gem.id, gem]));

// Replay the actual production evaluator for generated witnesses. Each witness
// must identify a real selected definition, stat set and exact level row.
let count = 0;
const limit = Number(process.env.POE2_CONTEXT_TEST_LIMIT ?? 25);
for (const context of legalPoe2Contexts(data)) {
  const { group, build, metric } = context;
  const gem = gems.get(group.skillId);
  assert.ok(gem?.selectable);
  assert.equal(gem.kind, 'active');
  const definition = gem.skillDefinitions.find(d => d.id === group.skillDefinitionId);
  assert.ok(definition);
  const set = definition.statSets.find(s => s.id === group.statSetId);
  assert.ok(set?.levels.some(row => row.level === group.level));
  assert.equal(group.enabled, true);
  assert.equal(group.selected, true);
  const evaluation = evaluateBuild(build, data);
  assert.equal(evaluateBuildMetricEligibility(evaluation, metric).status, 'eligible');
  const value = metric === 'offence.dps' ? evaluation.result.offence?.dps : evaluation.result.offence?.averageHit;
  assert.ok(Number.isFinite(value) && value > 0, JSON.stringify({ id: gem.id, metric, value }));
  if (++count >= limit) break;
}
assert.ok(count > 0, 'No replayable legal contexts');
console.log('Replayed legal active contexts:', count);

// Optional report contract validation. Reports must contain unique canonical
// identities and exact source rows, including the active definition for links.
for (const file of process.argv.slice(2)) {
  const report = JSON.parse(readFileSync(file, 'utf8'));
  const rows = report.positiveSupportProfiles ?? report.sweep?.positiveDpsProfiles;
  assert.ok(Array.isArray(rows), 'Expected a legal coverage report');
  const support = Boolean(report.positiveSupportProfiles);
  const seen = new Set();
  for (const row of rows) {
    const gem = gems.get(row.gemId);
    assert.ok(gem?.selectable, row.gemId);
    assert.equal(gem.gemType, support ? 'support' : 'active');
    const definition = gem.skillDefinitions?.find(d => d.id === row.definitionId);
    const set = definition?.statSets?.find(s => s.id === row.statSetId);
    assert.ok(set?.levels?.some(l => l.level === row.level), row.gemId);
    assert.ok(Number.isInteger(row.quality) && row.quality >= 0 && row.quality <= (gem.maxQuality ?? 0));
    if (support) {
      assert.ok(!seen.has(row.gemId), 'Duplicate support ' + row.gemId);
      const active = gems.get(row.activeGemId);
      assert.ok(active);
      assert.equal(supportCompatibility(active, gem, data.skills.skillTypes, row.activeDefinitionId).state, 'eligible');
      assert.ok(['offence.dps', 'offence.averageHit', 'reservation.used'].includes(row.metric));
      assert.ok(Number.isFinite(row.before) && Number.isFinite(row.value));
      assert.ok(row.metric === 'reservation.used' ? row.value >= 0 : row.value > 0);
      assert.ok(Math.abs(row.value - row.before) >= 1e-8);
      seen.add(row.gemId);
    } else {
      assert.ok(Number.isFinite(row.dps) && row.dps > 0);
    }
  }
  console.log('Validated report rows:', file, rows.length);
}
