// A local benchmark of the actual normalized index and production query adapter.
// --record updates timing evidence. Ordinary runs have no filesystem effects.
import assert from 'node:assert/strict';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { readSources, writeOrCheck } from './poe2-discovery-sources.mjs';
import { normalizeCatalog } from '../calculation-engine/poe2/discovery/catalog.ts';
import { buildIndex } from '../calculation-engine/poe2/discovery/index.ts';
import { discover, searchStates } from '../calculation-engine/poe2/discovery/search.ts';
import { prepareLookup, lookup } from '../calculation-engine/poe2/discovery/phrasing.ts';
import { cooperatively, drain } from '../calculation-engine/poe2/discovery/work.ts';
import { findIdeas } from '../calculation-engine/poe2/discovery/ideas.ts';
import {
  contextualIndex,
  emptyQuestion,
  questionContext,
} from '../renderer/src/features/poe2/discovery/explorer-model.ts';

const now = () => performance.now();
const round = (x) => Math.round(x * 10) / 10;
const memory = () => {
  global.gc?.();
  return process.memoryUsage().heapUsed;
};
const delta = (a, b) => round((b - a) / 1024 ** 2);
const stats = (points) => {
  const rows = points.slice().sort((a, b) => a - b);
  const percentile = (p) => round(rows[Math.ceil(p * rows.length) - 1]);
  return {
    runs: rows.length,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    maxMs: percentile(1),
  };
};
const read = [];
async function cold() {
  const initial = memory(),
    a = now(),
    { data, bytes } = await readSources(),
    b = now();
  const loaded = memory(),
    c = now(),
    catalog = normalizeCatalog(data),
    d = now(),
    index = buildIndex(catalog),
    e = now();
  drain(prepareLookup(index));
  const f = now(),
    built = memory();
  const counts = {
    bytes,
    records: index.entities.length,
    clauses: index.entities.reduce((n, e) => n + e.clauses.length, 0),
    rules: index.rules.length,
    effects: index.producers.size,
    prerequisites: index.consumers.size,
    sources: index.bySource.size,
    conflicts: index.conflicts.size,
    scopes: index.byScope.size,
  };
  read.push({
    readParseMs: round(b - a),
    normalizeMs: round(d - c),
    indexMs: round(e - d),
    searchTextMs: round(f - e),
    cpuAndReadMs: round(b - a + (f - c)),
    ...(global.gc
      ? {
          ...(read.length === 0 ? { sourceHeapMiB: delta(initial, loaded) } : {}),
          indexAndSearchMiB: delta(loaded, built),
        }
      : {}),
  });
  return { data, index, counts };
}
for (let i = 0; i < 2; i++) await cold();
const { data, index, counts } = await cold();
const singles = [
  [['Voltaxic Rift']],
  [['Yoke of Suffering'], 'backward', 'payoff:ailments'],
  [['Infernal Step'], 'solve'],
  [["Smith's Masterwork"], 'solve'],
  [['Cyclone'], 'trigger', 'trigger:fire'],
  [['Ice Strike']],
  [['Sand of the Dunes'], 'backward'],
  [['Pillar of the Caged God'], 'scaling'],
  [['Combat Frenzy']],
  [['Sanguine Diviner'], 'forward', 'hit:physical'],
];
const multiple = [
  [['Voltaxic Rift', 'Yoke of Suffering'], 'connect'],
  [['Infernal Step', 'Flowing Metal'], 'missing'],
  [['Ice Strike', 'Maraketh Artefacts'], 'connect'],
  [['Cyclone', 'Volcanic Eruption'], 'trigger', 'trigger:eruption'],
];
const names = [...new Set([...singles, ...multiple].flatMap(([seed]) => seed))];
const ids = new Map(
  names.map((name) => {
    const first = lookup(index, name)[0];
    assert.equal(first?.name, name);
    return [name, first.id];
  }),
);
function context([seed, mode = 'forward', goal = '']) {
  const { base, query } = questionContext(
    { ...emptyQuestion(), seeds: seed.map((n) => ids.get(n)), mode, goal },
    {},
    index,
  );
  return { idx: contextualIndex(index, data, base), query };
}
const singleTimes = [],
  multiTimes = [],
  textTimes = [],
  records = [];
const all = [...singles, ...multiple];
for (const row of all) {
  const { idx, query } = context(row);
  const baseline = discover(idx, query);
  assert.ok(baseline.results.length, row[0].join(' + '));
  records.push({
    names: row[0],
    mode: query.mode,
    goal: query.goal,
    first: baseline.results[0].pieces,
    target: baseline.results[0].target,
    visited: baseline.visited,
    cuts: baseline.cuts,
    truncated: baseline.truncated,
    times: [],
  });
}
// Vary the evaluation order. Rebuild the build-specific route and link caches
// on each query. Neither the UI's 16-entry result cache nor a timer cutoff is used.
for (let run = 0; run < 6; run++) {
  for (let j = 0; j < all.length; j++) {
    const i = (j + 3 * run) % all.length,
      item = all[i],
      record = records[i];
    const start = now();
    const { idx, query } = context(item);
    const isMulti = item[0].length > 1;
    const result = isMulti
      ? await cooperatively(searchStates(idx, query), new AbortController().signal)
      : discover(idx, query);
    const elapsed = now() - start;
    assert.equal(result.visited, record.visited);
    assert.deepEqual(result.results[0].pieces, record.first);
    assert.equal(result.results[0].target, record.target);
    (isMulti ? multiTimes : singleTimes).push(elapsed);
    record.times.push(elapsed);
  }
  for (const word of [
    ...names,
    'chaos hits',
    'increased attack speed',
    'Electrocute buildup',
    'no such local skill',
  ]) {
    const t = now();
    lookup(index, word);
    textTimes.push(now() - t);
  }
}
const delays = [],
  cancelled = [];
for (let i = 0; i < 6; i++) {
  const { idx } = context([[]]);
  const controller = new AbortController();
  const start = now();
  let fired;
  const timer = setTimeout(() => {
    fired = now();
    controller.abort();
  }, 20);
  const report = await findIdeas(idx, { seeds: [] }, controller.signal);
  const end = now();
  clearTimeout(timer);
  assert.equal(report.cuts.cancelled, 1);
  delays.push(end - start - 20);
  cancelled.push(end - fired);
}
const scan = context([[]]);
const start = now();
const ideas = await findIdeas(scan.idx, { seeds: [] }, new AbortController().signal);
assert.ok(ideas.results.length >= 4);
assert.ok(ideas.results.every((c) => c.steps.length >= 2 && !c.conflicts.length));
const report = {
  generatedBy: 'scripts/poe2-discovery-performance.mjs',
  measuredOn: new Date().toISOString().slice(0, 10),
  machine: {
    node: process.version,
    os: os.type(),
    release: os.release(),
    arch: os.arch(),
    cpu: os.cpus()[0]?.model.trim(),
    logicalCPUs: os.cpus().length,
    ramGiB: round(os.totalmem() / 1024 ** 3),
    explicitGC: Boolean(global.gc),
  },
  revision: index.revision,
  counts,
  methodology:
    'Three fresh reads, JSON parses and builds in one process. Disk cache is not flushed. Heap values are approximate V8 deltas after explicit GC. Warm trials rebuild context, including exact link and route checks. Single seeds measure engine CPU plus context. Multi seeds include cooperative scheduling up to a complete first report. Cancellation includes delay in dispatching a 20 ms timer. See the isolated browser record for first paint and button-to-feedback timings.',
  cold: read,
  lookup: stats(textTimes),
  single: stats(singleTimes),
  multi: stats(multiTimes),
  cancel: stats(delays),
  afterAbort: stats(cancelled),
  ideas: {
    elapsedMs: round(now() - start),
    visited: ideas.visited,
    families: [...new Set(ideas.results.map((c) => c.family))],
    results: ideas.results.length,
    cutoffs: ideas.cuts,
  },
  queries: records.map(({ times, ...row }) => ({ ...row, ...stats(times) })),
};
report.targets = {
  singleP95Under250ms: report.single.p95Ms < 250,
  multiAllUnder1s: report.multi.maxMs < 1000,
  cancelAllUnder200ms: report.cancel.maxMs < 200,
};
console.log(JSON.stringify(report, null, 2));
if (process.argv.includes('--record'))
  await writeOrCheck('docs/theorycrafting-performance.json', report);
