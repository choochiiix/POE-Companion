import assert from 'node:assert/strict';
import test from 'node:test';
import type { Catalog, Clause, Entity, RuleSpec, Query, Mapper } from '../poe2/discovery/types.ts';
import { buildIndex } from '../poe2/discovery/index.ts';
import { replay } from '../poe2/discovery/replay.ts';
import { discover, searchStates } from '../poe2/discovery/search.ts';
import { cooperatively } from '../poe2/discovery/work.ts';
import { contributionOf, damageRules } from '../poe2/discovery/damage.ts';

const line = (text: string, id: string): Clause => ({
  text,
  id,
  refs: [id],
  stats: {},
  statIds: [],
});
function piece(id: string, fields: Partial<Entity> = {}): Entity {
  return {
    id,
    rawId: id,
    kind: 'passive',
    name: 'Example ' + id,
    artifact: 'fixture',
    revision: 'one',
    clauses: [line('Fixture ' + id, id + '-clause')],
    ...fields,
  };
}
function catalog(entities: Entity[]): Catalog {
  return { entities, revision: 'fixture', issues: [], manifest: { source: 'test' } };
}
const rule = (gives: string, needs: string[] = [], more: Partial<RuleSpec> = {}): RuleSpec => ({
  gives,
  needs,
  summary: gives,
  family: 'grant',
  effect: 'enables',
  ...more,
});
function indexOf(
  shape: Record<string, RuleSpec[]>,
  overrides: Record<string, Partial<Entity>> = {},
) {
  const mapper: Mapper = (e, emit) => shape[e.id]!.forEach((r) => emit(e.clauses[0]!, r));
  return buildIndex(catalog(Object.keys(shape).map((id) => piece(id, overrides[id]))), [mapper]);
}

test('name-independent ALL and ANY search agrees with exhaustive minimal sets, backtracks and preserves proof direction', () => {
  const shapes = {
    start: [rule('hit')],
    'false-shortcut': [rule('state', ['hit'], { priority: 9 })],
    setup: [rule('key', ['hit'])],
    through: [rule('state', ['key'], { any: ['left', 'right'] })],
    a: [rule('left', ['hit'])],
    b: [rule('right', ['hit'])],
    reward: [rule('goal', ['state', 'hit'], { effect: 'rewards', family: 'payoff' })],
  };
  const overrides = { start: { choice: 'fork' }, 'false-shortcut': { choice: 'fork' } };
  const idx = indexOf(shapes, overrides);
  const q: Query = {
    mode: 'connect',
    goal: 'goal',
    seeds: ['start', 'reward'],
    maxPieces: 3,
    beam: 100,
    budget: 5000,
  };
  const free = Object.keys(shapes).filter((id) => !q.seeds.includes(id));
  const exhaustive: string[][] = [];
  for (let mask = 0; mask < 2 ** free.length; mask++) {
    const ids = free.filter((_, i) => (mask & (1 << i)) !== 0);
    if (ids.length > 3) continue;
    const full = replay(idx, [...q.seeds, ...ids], q);
    if (!full.conflicts.length && full.facts.has('goal')) exhaustive.push(ids.sort());
  }
  const report = discover(idx, q);
  const actual = report.results.filter((c) => c.facts.includes('goal'));
  assert.deepEqual(exhaustive, [
    ['a', 'setup', 'through'],
    ['b', 'setup', 'through'],
  ]);
  assert.deepEqual(
    actual.map((c) => c.pieces.filter((id) => !q.seeds.includes(id))).sort(),
    exhaustive,
  );
  assert.ok(report.rejected.some((c) => c.conflicts.some((x) => x.includes('mutually exclusive'))));
  for (const c of actual) {
    const ids = new Set<string>();
    for (const s of c.steps) {
      assert.ok(s.parents.every((p) => ids.has(p)));
      ids.add(s.rule.id);
    }
    assert.equal(c.steps.at(-1)?.rule.gives, 'goal');
    assert.equal(
      c.rank,
      Object.values(c.score).reduce((n, v) => n + v, 0),
    );
  }
  const shuffled = indexOf(Object.fromEntries(Object.entries(shapes).reverse()), overrides);
  assert.deepEqual(discover(shuffled, { ...q, seeds: [...q.seeds].reverse() }), report);
  assert.equal(
    discover(idx, { ...q, maxPieces: 2 }).results.filter((c) => c.facts.includes('goal')).length,
    0,
  );
  assert.equal(
    discover(idx, { ...q, exclude: ['setup'] }).results.filter((c) => c.facts.includes('goal'))
      .length,
    0,
  );
});

test('a threshold, distinct types and assumptions remain separate from achieved facts', () => {
  const idx = indexOf({
    a: [
      rule('state:shock', [], { scope: { owner: 'player', target: 'enemy', window: 'overlap' } }),
    ],
    b: [rule('state:shock')],
    c: [rule('state:ignite', ['test:ignite'])],
    z: [
      rule('goal', [], {
        count: { facts: ['state:shock', 'state:shock', 'state:ignite'], min: 2 },
        threshold: { key: 'attribute:intelligence', min: 20 },
        scope: { owner: 'player', window: 'overlap' },
      }),
    ],
  });
  const q: Query = { seeds: ['a', 'b', 'c', 'z'], mode: 'missing', goal: 'goal', maxPieces: 0 };
  const below = replay(idx, q.seeds, {
    ...q,
    values: { 'attribute:intelligence': 19 },
    facts: ['test:ignite'],
  });
  assert.ok(!below.facts.has('goal'));
  assert.ok(
    [...below.steps.values()].some((s) => s.missing.includes('attribute:intelligence ≥ 20')),
  );
  q.values = { 'attribute:intelligence': 20 };
  const duplicate = replay(idx, ['a', 'b', 'z'], q);
  assert.ok(!duplicate.facts.has('goal'));
  const assumed = replay(idx, q.seeds, { ...q, assume: ['test:ignite'] });
  assert.ok(!assumed.facts.has('state:ignite') && !assumed.facts.has('goal'));
  assert.ok(
    [...assumed.steps.values()].some((s) => s.rule.gives === 'goal' && s.state === 'assumed'),
  );
  const established = replay(idx, q.seeds, { ...q, facts: ['test:ignite'] });
  assert.ok(established.facts.has('goal'));
  const conflict = discover(idx, { ...q, forbid: ['state:ignite'] });
  assert.equal(conflict.results.length, 0);
  assert.ok(conflict.rejected.some((c) => c.conflicts.some((v) => /too few/i.test(v))));
});

test('same name never transfers a hit between incompatible actors, hands, targets or events', () => {
  for (const scope of [
    { actor: 'minion' },
    { actor: 'proxy' },
    { target: 'self' },
    { hand: 'off' },
    { set: 2 },
    { encounter: 'clear' },
  ]) {
    const idx = indexOf(
      {
        first: [rule('hit:fire', [], { scope })],
        second: [
          rule('goal', ['hit:fire'], {
            scope: { actor: 'player', target: 'enemy', hand: 'main', set: 1, encounter: 'boss' },
          }),
        ],
      },
      { first: { name: 'Voltaxic Rift' }, second: { name: 'Yoke of Suffering' } },
    );
    assert.ok(
      !replay(idx, ['first', 'second'], { seeds: ['first'], set: 1, encounter: 'boss' }).facts.has(
        'goal',
      ),
      JSON.stringify(scope),
    );
  }
  for (const scope of [{ owner: 'ally' }, { target: 'another enemy' }, { window: 'expired' }]) {
    const idx = indexOf({
      first: [rule('state:chill', [], { scope })],
      second: [
        rule('goal', [], {
          count: { facts: ['state:chill'], min: 1 },
          scope: { owner: 'player', window: 'overlap' },
        }),
      ],
    });
    assert.ok(!replay(idx, ['first', 'second'], { seeds: [] }).facts.has('goal'));
  }
});

test('a conditional prohibition invalidates earlier facts, including downstream effects', () => {
  const idx = indexOf({
    a: [rule('event')],
    b: [rule('output', ['event'])],
    c: [rule('later', ['output'])],
    w: [rule('block', ['switch'], { effect: 'prevents', forbids: ['event'] })],
    x: [rule('other', [], { forbids: ['switch'] })],
    y: [rule('switch')],
  });
  const seeds = ['a', 'b', 'c', 'w', 'x'];
  assert.ok(replay(idx, seeds, { seeds }).facts.has('later'));
  const on = replay(idx, [...seeds, 'y'], { seeds });
  for (const k of ['event', 'output', 'later', 'other']) assert.ok(!on.facts.has(k), k);
  assert.ok(on.blocked.has('event'));
  const any = indexOf({ a: [rule('one', [], { any: ['event:x', 'event:y'] })] });
  const reject = discover(any, { seeds: ['a'], goal: 'one', forbid: ['event:x', 'event:y'] });
  assert.equal(reject.results.length, 0);
  assert.equal(reject.rejected.length, 1);
});

test('cycles need an independent starting event and bounded traversal distinguishes limits from conflicts', async () => {
  const idx = indexOf({
    a: [rule('gain', ['hit'])],
    b: [rule('hit', ['gain'], { effect: 'triggers' })],
  });
  const q: Query = { seeds: ['a', 'b'], goal: 'hit', mode: 'missing', maxPieces: 0 };
  const cycle = replay(idx, q.seeds, q);
  assert.equal(cycle.facts.size, 0);
  assert.ok(cycle.cycle.size);
  assert.ok(discover(idx, q).results.every((c) => c.gaps.some((x) => /starting event/.test(x))));
  assert.ok(replay(idx, q.seeds, { ...q, facts: ['hit'] }).facts.has('gain'));
  const stopped = discover(idx, { seeds: ['b'], budget: 0 });
  assert.equal(stopped.truncated, true);
  assert.equal(stopped.visited, 0);
  assert.ok(stopped.cuts['state limit']);
  assert.equal(stopped.rejected.length, 0);
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(cooperatively(searchStates(idx, q), abort.signal), /cancelled/);
  assert.deepEqual(
    await cooperatively(searchStates(idx, q), new AbortController().signal),
    discover(idx, q),
  );
});

test('intrinsic conversion precedes global conversion. Gain sees the pre-conversion component at its own stage', () => {
  const idx = indexOf({
    weapon: [rule('hit:physical', [], { effect: 'adds' })],
    split: [
      rule('hit:lightning', ['hit:physical'], {
        effect: 'converts',
        scope: { stage: 'intrinsic' },
        conversion: 100,
      }),
    ],
    convert: [
      rule('hit:chaos', ['hit:lightning'], {
        effect: 'converts',
        scope: { stage: 'global' },
        conversion: 100,
      }),
    ],
    gain: [rule('hit:fire', ['hit:lightning'], { effect: 'gains', scope: { stage: 'global' } })],
    late: [rule('hit:cold', ['hit:chaos'], { effect: 'gains', scope: { stage: 'global' } })],
    old: [rule('can:shock', ['hit:lightning'], { effect: 'contributes' })],
    wrong: [rule('out', ['hit:physical'])],
  });
  const seeds = idx.entities.map((e) => e.id);
  const end = replay(idx, seeds, { seeds });
  assert.deepEqual([...end.facts].sort(), ['hit:chaos', 'hit:fire']);
  assert.ok(end.invalid.size >= 2);
  const original = replay(
    idx,
    seeds.filter((id) => id !== 'convert'),
    { seeds },
  );
  assert.ok(
    original.facts.has('can:shock') &&
      original.facts.has('hit:lightning') &&
      original.facts.has('hit:fire'),
  );
});

test('an exact permission remains independent of bonus damage, unrelated wording and malformed values', () => {
  const text =
    'Chaos Damage from Hits with Supported Skills also Contributes to Flammability and Ignite Magnitudes';
  const ids = ['base_chaos_damage_can_ignite'];
  assert.deepEqual(contributionOf(text, true, ids, { [ids[0]!]: 1 }), {
    input: 'chaos',
    state: 'ignite',
    stat: ids[0],
  });
  assert.equal(contributionOf(text, false, ids, { [ids[0]!]: 1 }), undefined);
  assert.equal(contributionOf(text + ' if stationary', true), undefined);
  assert.equal(contributionOf(text, true, ids, { [ids[0]!]: 0 }), undefined);
  const renamed = piece('renamed', {
    kind: 'support',
    name: 'Other',
    clauses: [
      line(text, 'a'),
      line('Supported Skills Gain 40% of Fire Damage as Extra Chaos Damage', 'b'),
    ],
  });
  const impostor = piece('impostor', {
    kind: 'support',
    name: "Xoph's Pyre",
    clauses: [line(text + ' while on full life', 'c')],
  });
  const bad = piece('bad', {
    kind: 'unique',
    clauses: [
      line('101% of Lightning Damage Converted to Chaos Damage', 'd'),
      line('Adds (14-2) to 20 Fire Damage to Attacks', 'e'),
    ],
  });
  const idx = buildIndex(catalog([renamed, impostor, bad]), [damageRules]);
  assert.equal(idx.byEntity.has('impostor'), false);
  assert.equal(idx.byEntity.has('bad'), false);
  const r = replay(idx, ['renamed'], { seeds: ['renamed'], facts: ['hit:chaos'] });
  assert.ok(r.facts.has('can:ignite'));
  assert.ok(!r.facts.has('state:ignite'));
  assert.equal(r.facts.has('hit:fire'), false);
});

test('removal reports lost effects, surviving sources and newly unsatisfied dependencies', () => {
  const idx = indexOf({
    a: [rule('supply'), rule('rare')],
    b: [rule('supply')],
    c: [rule('gain', ['supply', 'rare'])],
  });
  const report = discover(idx, { mode: 'remove', seeds: ['a', 'b', 'c'], remove: 'a' });
  assert.deepEqual(report.results[0]?.surviving, ['supply']);
  assert.deepEqual(report.results[0]?.lost?.sort(), ['gain', 'rare']);
  assert.deepEqual(report.results[0]?.newMissing, ['rare']);
});

test('removing an unmet requirement cannot reduce a candidate score, and budget favours owned sources', () => {
  const idx = indexOf({
    a: [rule('fuel', ['condition:power'])],
    b: [rule('reward', ['fuel'], { effect: 'rewards' })],
  });
  const q: Query = { seeds: ['a'], goal: 'reward', intent: 'Budget' };
  const base = discover(idx, q).results[0]!;
  const ready = discover(idx, { ...q, facts: ['condition:power'] }).results[0]!;
  const owned = discover(idx, { ...q, facts: ['condition:power'], active: ['b'] }).results[0]!;
  assert.ok(ready.rank > base.rank && owned.rank > ready.rank);
  assert.ok(owned.gaps.some((s) => s.includes('Price unknown')));
  const zero = discover(idx, { seeds: [], goal: 'reward', maxPieces: 0 });
  assert.equal(zero.results.length, 0);
  assert.ok(zero.truncated);
});

test('a Strike uses the prior state on its own target, never a different enemy or expired window', () => {
  const index = indexOf({
    aura: [
      rule('state:ignite', ['target:in-presence'], {
        scope: { actor: 'player', target: 'enemy', event: 'presence' },
      }),
    ],
    erupt: [
      rule('trigger:eruption', ['state:ignite', 'hit:strike'], {
        effect: 'triggers',
        scope: { actor: 'player', target: 'enemy', window: 'before-hit' },
      }),
    ],
  });
  const group = {
    actorId: 'player',
    targetId: 'boss',
    eventId: 'strike-2',
    windowId: 'this-use',
    set: 1,
  };
  const q: Query = {
    event: group,
    seeds: ['aura', 'erupt'],
    goal: 'trigger:eruption',
    facts: ['hit:strike'],
    maxPieces: 0,
  };
  const good = { ...group, fact: 'target:in-presence' };
  const valid = { ...q, observations: [good] };
  assert.ok(replay(index, q.seeds, valid).facts.has('trigger:eruption'));
  for (const other of [
    { actorId: 'ally' },
    { targetId: 'adjacent' },
    { eventId: 'strike-1' },
    { set: 2 },
    { windowId: 'expired' },
  ]) {
    const miss = { ...q, observations: [{ ...good, ...other }] };
    const result = replay(index, q.seeds, miss);
    assert.ok(!result.facts.has('trigger:eruption'));
    assert.match(result.gaps.join(' '), /unrelated/);
    assert.ok(!discover(index, miss).results.some((c) => c.facts.includes('trigger:eruption')));
  }
  const charge = indexOf({
    gain: [rule('charge:endurance:available', ['event:heavy-stun', 'enemy:rare-or-unique'])],
  });
  assert.ok(
    !replay(charge, ['gain'], {
      seeds: ['gain'],
      observations: [
        { fact: 'event:heavy-stun', targetId: 'normal' },
        { fact: 'enemy:rare-or-unique', targetId: 'rare' },
      ],
    }).facts.has('charge:endurance:available'),
  );
});
