import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { loadPlayerData, playerBuilds, read } from './poe2-player-corpus.mjs';
import { evaluateBuild } from '../renderer/src/features/poe2/evaluation.ts';
import { compareItem } from '../renderer/src/features/poe2/decisions/compare.ts';
import { parseCatalog } from '../crafting-engine/poe2/engine.ts';
import { createDraft, structuredSnapshot } from '../renderer/src/features/poe2/item-editor/item-bridge.ts';

const samples = [];
function measure(name, fn, count = 40, warmup = 5, size = 1) {
  for (let i = 0; i < warmup; i++) fn(i);
  const heap = process.memoryUsage().heapUsed;
  const times = Array.from({ length: count }, (_, i) => {
    const t = performance.now();
    fn(i);
    return performance.now() - t;
  }).sort((a,b) => a-b);
  const at = p => +times[Math.ceil(count * p) - 1].toFixed(4);
  samples.push({ name, count, size, warmup, medianMs: at(.5), p95Ms: at(.95),
    heapDelta: process.memoryUsage().heapUsed - heap });
}
let data;
measure('five catalogs', () => { data = loadPlayerData(); }, 3, 0);
const monk = [...playerBuilds(data)].find(c => c.name === 'Monk/Ice Nova');
const resolved = { ...monk.start, poe2Skills: [{ ...monk.start.poe2Skills[0], skillInfusion: 'none', nearFrostbolt: false }] };
const run = (b, d=data, enemy=0) => evaluateBuild(b, d, 0, enemy);
measure('starter', () => run(monk.start));
measure('level edit', () => run(monk.levelled));
measure('skill and target edit', i => run(resolved, data, i % 2 * 25));
const gear = read('renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');
const catalog = parseCatalog(data.items);
const editor = { catalog, uniques: data.items.uniques, augments: data.augments.entries };
const ring = createDraft(editor, catalog.bases.find(row => row.name === 'Iron Ring').id, 82);
const items = [31,35].map(cold => structuredSnapshot(editor, { ...ring, modifiers: [
  { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
  { id: 'Strength7', values: { additional_strength: 28 } },
  { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': cold } },
] }).item);
const swap = (item, d = data) => compareItem(gear, item, 'ring-two', d, { penalty: -30, enemy: 0 },
  { life: 3069, fire: 75, cold: 75, lightning: 75 });
measure('two item decisions', () => items.forEach(item => swap(item)), 20, 3, 2);
measure('batch of 16 builds', () => { for (let i = 0; i < 16; i++) run(resolved, data, i); }, 12, 2, 16);
const fresh = loadPlayerData();
for (const build of [monk.start, monk.levelled, resolved]) assert.deepEqual(run(build), run(structuredClone(build), fresh));
for (const item of items) assert.deepEqual(swap(item), swap(structuredClone(item),fresh));
// Time the new work separately, with compilation and React loading outside the samples.
const { timedActionFacts } = await import('../renderer/src/features/poe2/timed-action-facts.ts');
const { evaluateTimedActionWindow } = await import('../calculation-engine/poe2/action-window.ts');
const { compareMetricEvidence } = await import('../renderer/src/features/poe2/metric-evidence.ts');
const { createRequire, registerHooks } = await import('node:module');
const { readFileSync } = await import('node:fs');
const require = createRequire(new URL('../renderer/package.json', import.meta.url));
const ts = require('typescript');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const hooks = registerHooks({ load(url, context, next) {
  if (url.endsWith('/metric-evidence.css')) return { format: 'module', source: '', shortCircuit: true };
  if (!url.endsWith('/MetricEvidence.tsx')) return next(url, context);
  const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
    fileName: 'MetricEvidence.tsx',
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX },
  });
  return { format: 'module', source: outputText, shortCircuit: true };
} });
const { MetricEvidence } = await import('../renderer/src/features/poe2/MetricEvidence.tsx');
hooks.deregister();
const offset = samples.length;
const ice = run(resolved);
const timeline = () => {
  const facts = timedActionFacts(ice);
  assert.equal(facts.status, 'ready');
  return evaluateTimedActionWindow({ ...facts, windowMs: 4000, startingMana: 14, manaPerSecond: 0,
    actor: 'player', target: 'one target', action: facts.skillName, part: '1', cause: 'cast' });
};
const before = evaluateBuild(gear, data, -30, 0);
const after = evaluateBuild(swap(items[0]).build, data, -30, 0);
const change = () => compareMetricEvidence(before, after, 'resources.life');
const trace = () => renderToStaticMarkup(createElement(MetricEvidence, { evaluation: after, metricId: 'resources.life' }));
assert.equal(timeline().paidUses, 2);
assert.equal(change().delta, 6);
assert.match(trace(), /3074/);
measure('4 s action window from evaluation', timeline);
measure('Life change evidence from evaluations', change);
measure('Life trace to React static markup', trace);
const extensions = samples.splice(offset);
console.log(JSON.stringify({ node: process.version, platform: process.platform, cpu: cpus()[0].model,
  samples, extensions, fullEquality: true, maxRSSKiB: process.resourceUsage().maxRSS }, null, 2));
