import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex } from '../poe2/discovery/index.ts';
import {
  compareCatalogs,
  compareReplay,
  comparingCatalogs,
  replaySavedConcepts,
} from '../poe2/discovery/changes.ts';
import { findIdeaPool, findIdeas } from '../poe2/discovery/ideas.ts';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { discover } from '../poe2/discovery/search.ts';
import { parseQuestion } from '../poe2/discovery/phrasing.ts';
import type {
  Catalog,
  Entity,
  Family,
  Mapper,
  Query,
  Report,
  Sources,
} from '../poe2/discovery/types.ts';

const clause = (text: string, id = 'line'): Entity['clauses'][number] => ({
  id,
  text,
  refs: [id],
  stats: {},
  statIds: [],
});
const entity = (
  id: string,
  name: string,
  text: string,
  kind: Entity['kind'] = 'unique',
): Entity => ({
  id,
  rawId: id,
  kind,
  name,
  artifact: 'fixture',
  revision: 'fixture-1',
  clauses: [clause(text)],
  selectable: true,
});
const catalog = (entities: Entity[], revision: string): Catalog => ({
  entities,
  revision,
  issues: [],
  manifest: { fixture: 'fixture-1' },
});

test('catalog comparison ignores revisions and punctuation while detecting mechanic and grant changes', () => {
  const old = catalog(
    [
      entity('unique:one', 'One', 'Hits deal Fire damage.'),
      { ...entity('unique:two', 'Two', 'Grants 10% increased damage.'), grants: ['Fire Spell'] },
      entity('unique:revision-only', 'Revision Only', 'Same rule.'),
    ],
    'old',
  );
  const current = catalog(
    [
      { ...entity('unique:one', 'One', 'Hits deal Fire damage!'), revision: 'new-revision' },
      {
        ...entity('unique:two', 'Two', 'Grants 10% increased damage.'),
        revision: 'new-revision',
        grants: [],
      },
      {
        ...entity('unique:revision-only', 'Revision Only', 'Same rule.'),
        revision: 'new-revision',
      },
      entity('unique:new', 'New', 'Creates a new effect.'),
    ],
    'new',
  );
  const result = compareCatalogs(old, current);
  assert.equal(result.status, 'compared');
  assert.deepEqual(
    result.wordingOnly.map((change) => change.id),
    ['unique:one'],
  );
  assert.deepEqual(
    result.semantic.map((change) => change.id),
    ['unique:new', 'unique:two'],
  );
  assert.ok(!result.changes.some((change) => change.id === 'unique:revision-only'));
  assert.deepEqual(result.affectedEntityIds, ['unique:new', 'unique:two']);
  assert.equal(compareCatalogs(undefined, current).summary, 'No earlier snapshot is available.');
});

test('catalog comparison rejects incompatible game patches and conflicting source families', () => {
  const current = catalog([], 'new');
  const old = {
    ...catalog([], 'old'),
    manifest: { items: 'patch=0.3;revision=a', skills: 'patch=0.3;revision=x' },
  };
  assert.equal(
    compareCatalogs(old, {
      ...current,
      manifest: { items: 'patch=0.4;revision=b', skills: 'patch=0.4;revision=y' },
    }).status,
    'incompatible-snapshots',
  );
  assert.equal(
    compareCatalogs(old, { ...current, manifest: { items: 'patch=0.3;revision=b' } }).status,
    'incompatible-snapshots',
  );
  assert.equal(
    compareCatalogs(old, {
      ...current,
      manifest: { items: 'patch=0.3;revision=b', skills: 'patch=0.3;revision=y' },
    }).status,
    'compared',
  );
});

test('instillation order and socket-target evidence are semantic, while source refs are provenance', () => {
  const passive = entity('passive:instilled', 'Instilled Passive', 'Adds armour.');
  const instilled = {
    ...passive,
    instillation: {
      id: 'recipe-1',
      emotions: ['Fear', 'Sorrow', 'Guilt'],
      currencyIds: ['liquid1', 'liquid2', 'liquid3'],
      clauses: ['line'],
      refs: ['tree-old'],
    },
  };
  const changedRefs = {
    ...instilled,
    instillation: { ...instilled.instillation!, refs: ['tree-new'] },
  };
  assert.equal(
    compareCatalogs(catalog([instilled], 'a'), catalog([changedRefs], 'b')).changes.length,
    0,
  );
  const reorderedRecipe = {
    ...instilled,
    instillation: {
      ...instilled.instillation!,
      emotions: ['Sorrow', 'Fear', 'Guilt'],
      currencyIds: ['liquid2', 'liquid1', 'liquid3'],
    },
  };
  assert.deepEqual(
    compareCatalogs(catalog([instilled], 'a'), catalog([reorderedRecipe], 'b')).affectedEntityIds,
    [instilled.id],
  );

  const gloves = {
    ...entity('augment:rune-warping', 'Rune Warping', 'Creates a Jewel Socket.', 'augment'),
    slot: 'Gloves',
    clauses: [{ ...clause('Creates a Jewel Socket.'), definition: 'effect:Gloves' }],
  };
  const helmet = {
    ...gloves,
    slot: 'Helmet',
    clauses: [{ ...clause('Creates a Jewel Socket.'), definition: 'effect:Helmet' }],
  };
  assert.deepEqual(
    compareCatalogs(catalog([gloves], 'a'), catalog([helmet], 'b')).affectedEntityIds,
    [gloves.id],
  );
});

test('cooperative catalog comparison yields every 64 records and matches the synchronous report', () => {
  const records = Array.from({ length: 130 }, (_, position) =>
    entity(`passive:${String(position).padStart(3, '0')}`, `Passive ${position}`, 'Same.'),
  );
  const previous = catalog(records, 'one');
  const current = catalog(records, 'two');
  const iterator = comparingCatalogs(previous, current);
  let yields = 0;
  let result: IteratorResult<void, ReturnType<typeof compareCatalogs>>;
  do {
    result = iterator.next();
    if (!result.done) yields++;
  } while (!result.done);
  assert.equal(yields, 2);
  assert.deepEqual(result.value, compareCatalogs(previous, current));
  assert.equal(result.value.changes.length, 0);
});

test('replay keys normalize socket host ordering without changing socket positions or facts', () => {
  const current = catalog([], 'same');
  const index = buildIndex(current);
  const report: Report = {
    results: [],
    rejected: [],
    visited: 0,
    cuts: {},
    truncated: false,
    issues: [],
  };
  const query: Query = {
    seeds: ['unique:a'],
    set: 0,
    socketHosts: [
      {
        host: 'host-b',
        slot: 'gloves',
        set: 0,
        capacity: 2,
        occupants: [{ id: 'augment:b', position: 1, targets: ['Gloves', 'Helmet'] }],
      },
      { host: 'host-a', slot: 'helmet', set: 0, capacity: 1, occupants: [] },
    ],
  };
  const reordered: Query = {
    ...query,
    socketHosts: [
      {
        ...query.socketHosts![0]!,
        occupants: [{ ...query.socketHosts![0]!.occupants[0]!, targets: ['Helmet', 'Gloves'] }],
      },
      query.socketHosts![1]!,
    ],
  };
  const comparison = compareCatalogs(current, current);
  const first = compareReplay(query, comparison, discover(index, query), report);
  const second = compareReplay(reordered, comparison, discover(index, reordered), report);
  assert.equal(first.key, second.key);
  assert.deepEqual(
    query.socketHosts?.[0]?.occupants[0]?.targets,
    ['Gloves', 'Helmet'],
    'keying must not mutate saved socket evidence',
  );
});

test('saved query replay explains a connection newly opened by a catalog mechanic', () => {
  const starter = {
    ...entity('unique:starter', 'Starter', 'No hit source yet.'),
    grants: [] as string[],
  };
  const reward = entity('passive:reward', 'Reward', 'Rewards a Fire hit.', 'passive');
  const old = catalog([starter, reward], 'old');
  const current = catalog([{ ...starter, grants: ['Fire Hit'] }, reward], 'new');
  const mapper: Mapper = (record, emit) => {
    if (record.id === starter.id && record.grants?.includes('Fire Hit')) {
      emit(record.clauses[0]!, {
        family: 'delivery',
        effect: 'enables',
        gives: 'hit:fire',
        summary: 'Fire hit access.',
      });
    }
    if (record.id === reward.id) {
      emit(record.clauses[0]!, {
        family: 'payoff',
        effect: 'rewards',
        gives: 'payoff:fire',
        needs: ['hit:fire'],
        summary: 'Fire payoff.',
      });
    }
  };
  const query: Query = { seeds: [starter.id], goal: 'payoff:fire', mode: 'forward' };
  const before = JSON.stringify([old, current]);
  const [result] = replaySavedConcepts(old, current, [query], [mapper]);
  assert.ok(result);
  assert.equal(result.status, 'opened');
  assert.equal(result.previous?.results.length, 0);
  assert.equal(result.newlyOpened.length, 1);
  assert.ok(compareCatalogs(old, current).affectedEntityIds.includes(starter.id));
  assert.deepEqual(result.broken, []);
  assert.equal(
    JSON.stringify([old, current]),
    before,
    'replay must leave snapshot records untouched',
  );
});

test('saved query replay explains a removed event source as a broken path', () => {
  const starter = entity('unique:starter', 'Starter', 'A Fire hit is enabled.');
  const reward = entity('passive:reward', 'Reward', 'Rewards a Fire hit.', 'passive');
  const old = catalog([starter, reward], 'old');
  const current = catalog([{ ...starter, clauses: [clause('No event source.')] }, reward], 'new');
  const mapper: Mapper = (record, emit) => {
    if (record.id === starter.id && record.clauses[0]?.text.includes('enabled')) {
      emit(record.clauses[0]!, {
        family: 'delivery',
        effect: 'enables',
        gives: 'hit:fire',
        summary: 'Fire hit access.',
      });
    }
    if (record.id === reward.id) {
      emit(record.clauses[0]!, {
        family: 'payoff',
        effect: 'rewards',
        gives: 'payoff:fire',
        needs: ['hit:fire'],
        summary: 'Fire payoff.',
      });
    }
  };
  const query: Query = { seeds: [starter.id], goal: 'payoff:fire' };
  const [result] = replaySavedConcepts(old, current, [query], [mapper]);
  assert.ok(result);
  assert.equal(result.status, 'broken');
  assert.equal(result.broken.length, 1);
  assert.match(result.summary, /no longer have a current proof/);
});

test('saved query replay reports a removed catalog node as a broken connection', () => {
  const starter = entity('unique:starter', 'Starter', 'A Fire hit is enabled.');
  const reward = entity('passive:reward', 'Reward', 'Rewards a Fire hit.', 'passive');
  const old = catalog([starter, reward], 'old');
  const current = catalog([reward], 'new');
  const mapper: Mapper = (record, emit) => {
    if (record.id === starter.id)
      emit(record.clauses[0]!, {
        family: 'delivery',
        effect: 'enables',
        gives: 'hit:fire',
        summary: 'Fire hit access.',
      });
    if (record.id === reward.id)
      emit(record.clauses[0]!, {
        family: 'payoff',
        effect: 'rewards',
        gives: 'payoff:fire',
        needs: ['hit:fire'],
        summary: 'Fire payoff.',
      });
  };
  const [result] = replaySavedConcepts(
    old,
    current,
    [{ seeds: [starter.id], goal: 'payoff:fire' }],
    [mapper],
  );
  assert.equal(result?.status, 'broken');
  assert.equal(result?.broken.length, 1);
  assert.ok(compareCatalogs(old, current).affectedEntityIds.includes(starter.id));
});

test('bounded results that replace a removed source do not create new mechanics', () => {
  const first = entity('unique:first', 'First', 'Fire access.');
  const second = entity('unique:second', 'Second', 'Cold access.');
  const rule: Mapper = (e, emit) =>
    emit(e.clauses[0]!, {
      family: 'delivery',
      effect: 'enables',
      gives: 'hit:' + e.name,
      summary: e.name,
    });
  const a = catalog([first, second], 'one'),
    b = catalog([second], 'two');
  const query: Query = { seeds: [] };
  function single(which: Entity, source: Catalog): Report {
    const report = discover(buildIndex(source, [rule]), { seeds: [which.id] });
    assert.equal(report.results.length, 1);
    return { ...report, truncated: true };
  }
  const old = single(first, a),
    now = single(second, b);
  const changed = compareReplay(query, compareCatalogs(a, b), now, old);
  assert.equal(changed.broken.length, 1);
  assert.equal(changed.status, 'broken');
  assert.deepEqual(changed.newlyListed, now.results);
  assert.equal(changed.newlyOpened.length, 0);
  assert.match(changed.summary, /moved in or out/);
  const reverse = compareReplay(query, compareCatalogs(b, a), old, now);
  assert.equal(reverse.newlyOpened.length, 1);
  assert.equal(reverse.broken.length, 0);
  assert.deepEqual(reverse.noLongerListed, now.results);
});

test('missing earlier snapshot returns current proof with a simple no-history state', () => {
  const current = catalog([entity('unique:one', 'One', 'One.')], 'current');
  const mapper: Mapper = (record, emit) =>
    emit(record.clauses[0]!, {
      family: 'trigger',
      effect: 'triggers',
      gives: 'trigger:one',
      summary: 'Trigger one.',
    });
  const [result] = replaySavedConcepts(undefined, current, [{ seeds: ['unique:one'] }], [mapper]);
  assert.equal(result?.status, 'no-earlier-snapshot');
  assert.match(result?.summary ?? '', /No earlier snapshot/);
  assert.ok(result?.current.results.length);
});

test('incompatible snapshot replay keeps current results but does not compare connections', () => {
  const old = { ...catalog([], 'old'), manifest: { items: 'patch=0.3' } };
  const current = { ...catalog([], 'new'), manifest: { items: 'patch=0.4' } };
  const mapper: Mapper = (record, emit) =>
    emit(record.clauses[0]!, {
      family: 'trigger',
      effect: 'triggers',
      gives: 'trigger:one',
      summary: 'Trigger one.',
    });
  const [result] = replaySavedConcepts(old, current, [{ seeds: [] }], [mapper]);
  assert.equal(result?.status, 'incompatible-snapshots');
  assert.match(result?.summary ?? '', /incompatible/);
});

test('proactive scan yields, returns a proof, and observes cancellation between starting records', async () => {
  const sources = [
    entity('unique:one', 'One', 'Adds Fire damage.'),
    entity('unique:two', 'Two', 'Contributes to Freeze buildup.'),
    entity('unique:three', 'Three', 'Triggers a spell.'),
  ];
  const familyById = new Map<string, Family>([
    ['unique:one', 'scaling'],
    ['unique:two', 'ailment'],
    ['unique:three', 'trigger'],
  ] as const);
  const mapper: Mapper = (record, emit) => {
    const family = familyById.get(record.id);
    if (!family) return;
    emit(record.clauses[0]!, {
      family,
      effect: family === 'trigger' ? 'triggers' : family === 'ailment' ? 'contributes' : 'scales',
      gives: `fact:${record.id}`,
      ...(family === 'trigger' ? {} : { needs: [`input:${record.id}`] }),
      summary: record.name,
    });
  };
  const index = buildIndex(catalog(sources, 'one'), [mapper]);
  const controller = new AbortController();
  let progressCalls = 0;
  const report = await findIdeas(index, { seeds: [], limit: 6 }, controller.signal, (visited) => {
    progressCalls++;
    assert.ok(visited > 0);
    if (progressCalls === 1) controller.abort();
  });
  assert.equal(progressCalls, 1);
  assert.equal(report.truncated, true);
  assert.equal(report.cuts.cancelled, 1);
  assert.ok(report.results.length > 0, 'the first completed search should remain usable');
  assert.ok(report.results.some((concept) => concept.family === 'scaling'));
});

test('proactive scan diversifies concepts across represented mechanic families', async () => {
  const sources = [
    entity('unique:a', 'A', 'One.'),
    entity('unique:b', 'B', 'Two.'),
    entity('unique:c', 'C', 'Three.'),
  ];
  const families = new Map<string, Family>([
    ['unique:a', 'scaling'],
    ['unique:b', 'ailment'],
    ['unique:c', 'trigger'],
  ]);
  const mapper: Mapper = (record, emit) => {
    const family = families.get(record.id);
    if (family)
      emit(record.clauses[0]!, {
        family,
        effect: family === 'trigger' ? 'triggers' : family === 'ailment' ? 'contributes' : 'scales',
        gives: `fact:${record.id}`,
        ...(family === 'trigger' ? {} : { needs: [`input:${record.id}`] }),
        summary: record.name,
      });
  };
  const index = buildIndex(catalog(sources, 'one'), [mapper]);
  const report = await findIdeas(index, { seeds: [], limit: 6 }, new AbortController().signal);
  assert.ok(new Set(report.results.map((concept) => concept.family)).size >= 2);
});

test('proactive scans follow a drawback to an answer and skip harm without a payoff', async () => {
  const attack = entity('unique:attack', 'Beginning', 'Use an attack');
  const harm = entity('unique:harm', 'Burden', 'Take Fire damage on attack use');
  const response = entity('unique:answer', 'Relief', 'Offset incoming Fire damage');
  const mapper: Mapper = (record, emit) => {
    const line = record.clauses[0]!;
    if (record.id === attack.id)
      emit(line, { family: 'delivery', effect: 'adds', gives: 'used:attack', summary: line.text });
    if (record.id === harm.id)
      emit(line, {
        family: 'drawback',
        effect: 'inflicts',
        needs: ['used:attack'],
        gives: 'self:fire',
        summary: line.text,
      });
    if (record.id === response.id)
      emit(line, {
        family: 'defence',
        effect: 'mitigates',
        needs: ['self:fire'],
        gives: 'mitigation:fire:resistance',
        summary: line.text,
      });
  };
  const index = buildIndex(catalog([attack, harm, response], 'fixture'), [mapper]);
  const base = { seeds: [] };
  const scan = await findIdeas(index, base, new AbortController().signal);
  assert.ok(
    scan.results.some(
      (c) => c.target === 'mitigation:fire:resistance' && c.pieces.includes(harm.id),
    ),
  );
  const without = await findIdeas(
    index,
    { ...base, exclude: [response.id] },
    new AbortController().signal,
  );
  assert.ok(!without.results.some((c) => c.family === 'drawback'));
  const direct = discover(index, { seeds: [attack.id, harm.id], goal: 'self:fire' });
  assert.ok(
    direct.results.some((c) => c.target === 'self:fire'),
    'the underlying drawback is still searchable',
  );
});

test('proactive scan runs against pinned catalog records and returns only indexed proofs', async () => {
  const read = (file: string) =>
    JSON.parse(
      readFileSync(new URL(`../../renderer/public/poe2/${file}`, import.meta.url), 'utf8'),
    );
  const sources: Sources = {
    catalog: read('items/items.json'),
    skills: read('skills/data.json'),
    tree: read('tree/tree.json'),
    theory: read('theory/index.json'),
    augments: read('augments/index.json'),
    character: read('character/classes.json'),
  };
  const normalized = normalizeCatalog(sources);
  const index = buildIndex(normalized);
  const initial = await findIdeas(index, { seeds: [] }, new AbortController().signal);
  const pool = await findIdeaPool(index, { seeds: [] }, new AbortController().signal);
  assert.ok(pool.results.length > initial.results.length);
  assert.deepEqual(pool.results.slice(0, initial.results.length), initial.results);
  assert.equal(
    new Set(pool.results.map((row) => JSON.stringify([...row.pieces].sort()))).size,
    pool.results.length,
  );
  assert.ok(initial.results.length >= 8);
  assert.ok(initial.results.every((row) => row.family !== 'drawback'));
  assert.equal(
    new Set(initial.results.map((row) => [...row.pieces].sort().join('|'))).size,
    initial.results.length,
  );
  assert.ok(
    initial.results.some(
      (row) => row.family === 'recovery' && row.steps.some((s) => s.rule.family === 'drawback'),
    ),
  );
  const report = await findIdeas(
    index,
    { seeds: [], limit: 16, budget: 35 },
    new AbortController().signal,
  );
  assert.ok(report.results.length > 0);
  assert.ok(
    report.results.every(
      (concept) =>
        concept.steps.length > 1 ||
        concept.steps.some((step) =>
          [
            'converts',
            'gains',
            'enables',
            'triggers',
            'grants',
            'prevents',
            'mitigates',
            'rewards',
          ].includes(step.rule.effect),
        ),
    ),
  );
  assert.ok(
    report.results.every((concept) =>
      concept.steps.every((step) => index.byId.has(step.rule.entity)),
    ),
  );
  assert.ok(
    report.results.some((concept) =>
      concept.steps.some(
        (step) =>
          step.rule.entity === 'unique:unique:270@variant-2' ||
          step.rule.entity === 'unique:unique:763@variant-2',
      ),
    ),
    'pinned Yoke or Voltaxic mechanics should remain discoverable',
  );
  assert.ok(
    report.results.some(
      (concept) =>
        concept.family === 'scaling' &&
        concept.pieces.some((id) => index.byId.get(id)?.name === 'Infusion of Power') &&
        concept.pieces.some((id) => index.byId.get(id)?.name === 'Charge Regulation'),
    ),
    'charge scaling should surface as an independent non-benchmark family',
  );
  assert.ok(
    report.results.some(
      (concept) =>
        concept.family === 'conversion' &&
        concept.pieces.some((id) => index.byId.get(id)?.name === "Valako's Vice"),
    ),
    'an unrelated conversion route should surface through the shared mechanic index',
  );
});

test('replay invalidates changed thresholds, part access, socket rules and source owners, but retains harmless punctuation', () => {
  const source = entity('unique:starter', 'Source', 'Threshold reached.');
  const alternate = entity('unique:other', 'Alternate', 'Threshold reached.');
  const make = (min: number, who = source) => ({ ...who, requirements: { strength: min } });
  const rule: Mapper = (e, emit) =>
    emit(e.clauses[0]!, {
      family: 'scaling',
      effect: 'scales',
      gives: 'goal',
      summary: e.name,
      threshold: { key: 'attribute:strength', min: e.requirements!.strength! },
    });
  const initial = catalog([make(10)], 'old');
  const query: Query = { seeds: [], goal: 'goal', values: { 'attribute:strength': 12 } };
  const one = (e: Entity) => replaySavedConcepts(initial, catalog([e], 'new'), [query], [rule])[0]!;
  const impossible = one(make(20));
  assert.equal(impossible.status, 'broken');
  assert.ok(
    impossible.current.rejected.some((c) => c.conflicts.some((msg) => msg.includes('strength'))),
  );
  const threshold = one(make(11));
  assert.equal(threshold.status, 'changed');
  assert.deepEqual(threshold.invalidated, [source.id]);
  assert.equal(threshold.newlyOpened.length, 1);
  assert.equal(threshold.revised.length, 1);
  assert.match(threshold.summary, /Evidence changed for 1 matching connection/);
  assert.doesNotMatch(threshold.summary, /no longer have|new connection/);
  assert.equal(threshold.broken.length, 1);
  const owner = one(make(10, alternate));
  assert.equal(owner.status, 'changed');
  assert.equal(owner.retained.length, 0);
  const same = one({ ...make(10), clauses: [clause('Threshold reached!')] });
  assert.equal(same.status, 'unchanged');
  for (const change of [
    { definitions: [{ id: 'one', types: [], weapons: ['Bow'], levels: [] }] },
    { support: { multiplier: 125 } },
    { links: ['71'] },
  ]) {
    assert.equal(one({ ...make(10), ...change }).status, 'changed');
  }
  const before = { ...initial, manifest: { skills: 'source=pack;patch=one' } };
  const next = { ...initial, manifest: { skills: 'source=other;patch=one' } };
  assert.equal(compareCatalogs(before, next).status, 'incompatible-snapshots');
});

test('question phrasing recognizes singular Fire spell triggers and separates ailment state from contribution', () => {
  const index = buildIndex(catalog([], 'phrasing'), []);
  const fire = parseQuestion(
    'Melee hits triggering a Fire spell without manually casting it',
    index,
  );
  assert.equal(fire.query.goal, 'trigger:fire');
  assert.equal(fire.query.mode, 'trigger');
  assert.deepEqual(fire.query.seeds, []);
  assert.ok(!fire.unresolved.includes('manually'));

  assert.equal(parseQuestion('I want to inflict Ignite', index).query.goal, 'state:ignite');
  assert.equal(
    parseQuestion('Allow hits to contribute to Ignite chance', index).query.goal,
    'can:ignite',
  );
  assert.equal(parseQuestion('Build up Freeze', index).query.goal, 'can:freeze');
  assert.equal(parseQuestion('Inflict Freeze on a target', index).query.goal, 'state:freeze');

  const unsupported = parseQuestion('Inflict Ignite with moon shards', index);
  assert.equal(unsupported.query.goal, 'state:ignite');
  assert.ok(unsupported.unresolved.includes('moon'));
  assert.ok(unsupported.unresolved.includes('shards'));
});
