import { evaluateHistoricalSpellBuild } from './phase33-historical-spell-context.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => readFileSync(new URL(path, ref));
const json = path => JSON.parse(read(path));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const inputs = json('phase33-mixed-v4-inputs.json');
const capture = json('phase33-mixed-v4-candidate.json');
assert.equal(inputs.seed, '0x33c0ffee');
assert.equal(hash(read('phase33-mixed-v4-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
const ids = Array.from({ length: 30 }, (_, i) => 'phase33-mixed-v4-' + String(i).padStart(2, '0'));
assert.deepEqual(inputs.fixtures.map(x => x.id), ids);
assert.deepEqual(capture.fixtures.map(x => x.id), ids);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([k, path]) =>
  [k, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
let matches = 0, mismatches = 0, unsupported = 0;
const classes = new Set(), levels = new Set(), skills = new Set(), supports = new Set(), spirits = new Set();
for (const input of inputs.fixtures) {
  const captured = capture.fixtures.find(x => x.id === input.id);
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256, input.id);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256, input.id);
  assert.deepEqual(input.context, captured.context);
  assert.equal(captured.reference.context.class, input.context.className, input.id);
  assert.equal(captured.reference.context.level, input.context.level, input.id);
  assert.equal(captured.reference.trace.selectedGroupGemIds[0].split('/').at(-1).toLowerCase(),
    input.context.selectedSkillGroup.split('/').at(-1).toLowerCase(), input.id);
  classes.add(input.context.className);
  levels.add(input.context.level);
  skills.add(input.context.selectedSkillGroup);
  supports.add(input.context.selectedSupportIds.join(',') || 'none');
  spirits.add(input.companionBuild.poe2Skills.slice(1).map(g => g.skillId).join(',') || 'none');
  const evaluation = evaluateHistoricalSpellBuild(input, data);
  assert.equal(evaluation.legality.reservation, 'verified', input.id);
  const persistentOffence = input.companionBuild.poe2Skills.slice(1).some(g =>
    g.enabled && /\/(SkillGemArchmage|SkillGemHeraldOfThunder|SkillGemHeraldOfIce|SkillGemWitheringPresence)$/.test(g.skillId));
  for (const metric of ['offence.dps', 'offence.averageHit', 'reservation.remaining']) {
    const expected = persistentOffence && metric !== 'reservation.remaining' ? 'unknown' : 'eligible';
    const eligibility = evaluateBuildMetricEligibility(evaluation, metric);
    assert.equal(eligibility.status, expected, `${input.id} ${metric}`);
    if (expected === 'unknown') assert.ok(eligibility.reasons.some(reason => reason.includes('Persistent skill')), input.id);
    assert.equal(evaluateBuildMetricEligibility(evaluation, metric, false).status, 'unknown', `${input.id} ${metric} context mismatch`);
  }
  const r = evaluation.result;
  const m = captured.reference.metrics;
  const o = r.offence;
  const pairs = [
    ['strength', r.attributes.strength.value, m.Str], ['dexterity', r.attributes.dexterity.value, m.Dex],
    ['intelligence', r.attributes.intelligence.value, m.Int], ['life', r.resources.life.value, m.Life],
    ['mana', r.resources.mana.value, m.Mana], ['Spirit capacity', r.reservation.capacity.value, m.Spirit],
    ['Spirit remaining', r.reservation.remaining.value, m.SpiritUnreserved],
    ['critical chance', o?.criticalChance, m.CritChance], ['critical multiplier', o?.criticalMultiplier, m.CritMultiplier],
    ['average damage', o?.averageHit, m.AverageDamage], ['activation rate', o?.rate, m.Speed], ['DPS', o?.dps, m.TotalDPS],
  ];
  let first;
  for (const [metric, actual, expected] of pairs) {
    if (!Number.isFinite(actual) || !Number.isFinite(expected)) {
      unsupported++;
      console.log('UNSUPPORTED', input.id, metric, { actual, expected });
    } else if (Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9)) {
      matches++;
    } else {
      mismatches++;
      first ??= metric;
      console.log('MISMATCH', input.id, metric, { actual, expected });
    }
  }
  if (first) console.log('First divergence', input.id, first);
  console.log(input.id, 'DPS eligibility', evaluateBuildMetricEligibility(evaluation, 'offence.dps').status);
}
assert.equal(classes.size, 10);
assert.deepEqual([...classes].sort(), data.characters.classes.map(x => x.name).sort());
assert.deepEqual([...levels].sort((a, b) => a - b), [37, 50, 80, 99]);
assert.deepEqual([...skills].sort(), ['Metadata/Items/Gems/SkillGemPowerSiphon', 'Metadata/Items/Gems/SkillGemSkewer']);
assert.deepEqual([...supports].sort(), ['none', 'Metadata/Items/Gem/SupportGemDeliberation',
  'Metadata/Items/Gems/SupportGemHeavySwing'].sort());
assert.deepEqual([...spirits].sort(), ['none', 'Metadata/Items/Gem/SkillGemArchmage',
  'Metadata/Items/Gems/SkillGemHeraldOfIce,Metadata/Items/Gems/SkillGemHeraldOfThunder',
  'Metadata/Items/Gems/SkillGemHeraldOfIce', 'Metadata/Items/Gems/SkillGemHeraldOfThunder',
  'Metadata/Items/Gem/SkillGemWitheringPresence'].sort());
assert.deepEqual({ matches, mismatches, unsupported }, { matches: 360, mismatches: 0, unsupported: 0 });
console.log('Seed', inputs.seed, { classes: [...classes], levels: [...levels], skills: [...skills],
  supports: [...supports], spiritConfigurations: [...spirits] });
console.log({ matches, mismatches, unsupported });
console.log('Exploratory mixed-build comparison. Numeric agreement alone does not establish whole-skill eligibility.');
