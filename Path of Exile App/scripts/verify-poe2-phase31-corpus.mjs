import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePoe2, isPoe2MetricInputComplete } from '../calculation-engine/poe2/index.ts';
import { poe2CampaignRewardIds } from '../calculation-engine/poe2/model.ts';

const corpus = JSON.parse(readFileSync(new URL('../calculation-engine/poe2/validation/phase31-controlled-corpus.json', import.meta.url), 'utf8'));
if (corpus.schemaVersion !== 1 || !Array.isArray(corpus.cases) || corpus.cases.length === 0) {
  throw new Error('Controlled PoE2 corpus schema is invalid.');
}
const { absolute, relative } = corpus.tolerance ?? {};
if (![absolute, relative].every(value => Number.isFinite(value) && value >= 0)) {
  throw new Error('Controlled PoE2 corpus tolerance is invalid.');
}
const metricDefinitions = Object.entries(corpus.metricDefinitions ?? {});
if (metricDefinitions.length === 0 || metricDefinitions.some(([, definition]) =>
  typeof definition?.unit !== 'string' || typeof definition?.semantics !== 'string')) {
  throw new Error('Controlled PoE2 corpus metric definitions are invalid.');
}

function matchesMetricDefinition(path) {
  return metricDefinitions.some(([pattern]) => {
    const segments = pattern.split('.');
    if (!segments.every(segment => segment === '*' || /^[A-Za-z][A-Za-z0-9]*$/.test(segment))) return false;
    const expression = new RegExp(`^${segments.map(segment => segment === '*' ? '[^.]+' : segment).join('\\.')}$`);
    return expression.test(path);
  });
}

function expand(input) {
  if (!input.campaignRewards) {
    return { ...input, campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) };
  }
  return { ...input, campaignRewards: Object.fromEntries([
    ...poe2CampaignRewardIds.map(id => [id, 'absent']),
    ...Object.entries(input.campaignRewards),
  ]) };
}

function valueAt(root, path) {
  return path.split('.').reduce((value, key) => value?.[key], root);
}

for (const scenario of corpus.cases) {
  if (typeof scenario.id !== 'string' || typeof scenario.domain !== 'string' ||
      typeof scenario.evidence !== 'string' || !scenario.evidence.trim() ||
      !Array.isArray(scenario.source) || scenario.source.length === 0 ||
      !scenario.input || typeof scenario.input !== 'object' ||
      !scenario.expected || typeof scenario.expected !== 'object' ||
      Object.keys(scenario.expected).length === 0) {
    throw new Error(`Controlled PoE2 scenario metadata is incomplete: ${scenario.id ?? '(unknown)'}`);
  }
  const input = expand(scenario.input);
  const before = JSON.stringify(input);
  const first = calculatePoe2(input);
  const second = calculatePoe2(input);
  assert.deepEqual(first, second, `${scenario.id}: deterministic output`);
  assert.equal(JSON.stringify(input), before, `${scenario.id}: no input mutation`);
  for (const [path, expected] of Object.entries(scenario.expected)) {
    assert.equal(matchesMetricDefinition(path), true, `${scenario.id} ${path}: metric definition`);
    const actual = valueAt(first, path);
    if (typeof expected === 'number') {
      assert.equal(typeof actual, 'number', `${scenario.id} ${path}: numeric value`);
      assert.ok(Math.abs(actual - expected) <= absolute + relative * Math.abs(expected),
        `${scenario.id} ${path}: expected ${expected}, got ${actual}`);
    } else {
      assert.deepEqual(actual, expected, `${scenario.id} ${path}`);
    }
  }
  for (const metric of scenario.authoritative ?? []) {
    assert.equal(isPoe2MetricInputComplete(first, metric), true, `${scenario.id} ${metric}: runtime inputs complete`);
  }
  console.log(`PASS ${scenario.id} · ${Object.keys(scenario.expected).length} values · ${scenario.domain}`);
}
console.log(`${corpus.cases.length} controlled cases passed (analytical expectations; not external captures; absolute tolerance ${absolute}, relative tolerance ${relative}).`);
