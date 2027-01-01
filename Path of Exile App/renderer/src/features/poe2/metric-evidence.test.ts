import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';
import { compareMetricEvidence, explainMetric, metricBlockers } from './metric-evidence.ts';
import { newCharacter, startOptions } from './studio/model.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const load = (name: string) => read('../../../public/poe2/' + name + '.json');
const data = { characters: load('character/classes'), tree: load('tree/tree'), items: load('items/items'),
  skills: load('skills/data'), augments: load('augments/index') };
const gear = read('./intelligence/doctor-supported-fixture.json');
const monk = data.characters.classes.find((c: { name: string }) => c.name === 'Monk');
const options = startOptions(monk, data.skills.gems, data.items);
const nova = newCharacter(monk, '', 1, options, options.skills.find(g => g.name === 'Ice Nova')!.id);

test('zero remains comparable while missing or nonfinite measurements withhold changes', () => {
  const before = evaluateBuild(gear, data, 0, 0);
  const after = structuredClone(before);
  Object.assign(before.result.resources.life, { value: 0 });
  Object.assign(after.result.resources.life, { value: 0 });
  assert.equal(compareMetricEvidence(before, after, 'resources.life').delta, 0);
  for (const value of [NaN, Infinity, null]) {
    Object.assign(after.result.resources.life, { value });
    const change = compareMetricEvidence(before, after, 'resources.life');
    assert.equal(change.delta, null);
    assert.ok(change.reason);
  }
});

test('blockers have stable identities and routes even when all English reasons change', () => {
  const e = evaluateBuild(nova, data, 0, 0);
  const id = 'offence.averageHit';
  const before = metricBlockers(e, id);
  assert.deepEqual(before.map(b => b.id), ['skill.infusion', 'skill.nova-origin']);
  const translated = structuredClone(e);
  Object.assign(translated.result.validity[id]!, { reasons: ['Andere Sprache'] });
  assert.deepEqual(metricBlockers(translated, id), before);
  assert.ok(before.every(b => b.destination === 'skills' && b.source === 'studio-1'));
  assert.deepEqual(metricBlockers(e, 'resources.life'), []);
});

test('the evidence view preserves both source instances, stages, rounding and the gate', () => {
  const e = evaluateBuild(gear, data, -30, 0);
  const copy = structuredClone(e);
  const cold = explainMetric(e, 'resistances.cold');
  assert.equal(cold.raw, 75);
  assert.equal(cold.maximum, 75);
  assert.equal(cold.sources.filter(s => s.value === 35).length, 3);
  assert.equal(new Set(cold.sources.map(s => s.id)).size, 3);
  const life = explainMetric(e, 'resources.life');
  assert.equal(life.raw, 3068);
  assert.deepEqual(life.eligibility, evaluateBuildMetricEligibility(e, 'resources.life'));
  assert.equal(life.stages.at(-1)?.value, 3068);
  assert.deepEqual(e, copy);
  const changed = structuredClone(gear);
  changed.equipment['ring-two'].explicit[2].text = '+39% to Cold Resistance';
  const next = evaluateBuild(changed, data, -30, 0);
  const diff = compareMetricEvidence(e, next, 'resistances.cold');
  assert.equal(diff.delta, 0);
  assert.equal(diff.uncappedDelta, 4);
  assert.equal(diff.removed.length, 1);
  assert.equal(diff.added.length, 1);
  assert.equal(compareMetricEvidence(e, evaluateBuild(gear, data, -25, 0), 'resistances.cold').delta, null);
  assert.equal(compareMetricEvidence(e, evaluateBuild(gear, data, -25, 0), 'resources.life').delta, 0);
});
