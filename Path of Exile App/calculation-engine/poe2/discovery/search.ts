import { compareId, inputs, unique } from './index.ts';
import { explain, mechanismKey } from './rank.ts';
import { bindEvent, inScope, replay, trace, type Replay } from './replay.ts';
import { drain } from './work.ts';
import { factLabel } from './labels.ts';
import type { Concept, Index, Query, Report, Rule, Step } from './types.ts';

const bounded = (value: number | undefined, fallback: number, max: number) =>
  Number.isSafeInteger(value) ? Math.max(0, Math.min(value!, max)) : fallback;
const best = (a: Concept, b: Concept) =>
  b.rank - a.rank || a.pieces.length - b.pieces.length || compareId(a, b);
const ordered = (rows: Rule[]) =>
  [...rows].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || compareId(a, b));

function frontier(state: Replay, q: Query) {
  if (q.mode !== 'solve' && q.mode !== 'missing') return state.rules;
  const source = state.rules.filter((r) => q.seeds.includes(r.entity) && r.family === 'drawback');
  if (!source.length) return state.rules;
  const solutions = objectives(state, { ...q, mode: 'solve' })
    .flatMap((r) => trace(state, r))
    .filter((s) => s.rule.family !== 'delivery' || s.rule.gives.startsWith('equipment:'));
  return unique([...source, ...solutions.map((s) => s.rule)]);
}

function links(index: Index, state: Replay, q: Query, cap: number) {
  const selected = new Set(state.pieces.map((e) => e.id));
  const candidates = new Map<string, { value: number; matches: Set<string> }>();
  function suggest(r: Rule, key: string, weight: number) {
    const id = r.entity,
      e = index.byId.get(id);
    if (
      !e ||
      selected.has(id) ||
      q.exclude?.includes(id) ||
      q.disabled?.includes(id) ||
      e.selectable === false ||
      state.blocked.has(r.gives) ||
      r.effect === 'prevents'
    )
      return;
    // Avoid manufacturing a tier on unrelated gear. An exact affix can still
    // lead a query, or join an explicitly pinned base in its source pool.
    if (
      e.kind === 'affix' &&
      !state.pieces.some(
        (base) =>
          base.kind === 'base' &&
          q.seeds.includes(base.id) &&
          base.modPoolLinks?.some((link) => link.id === e.rawId),
      )
    )
      return;
    if (q.payload && r.gives.startsWith('payload:fire') && id !== q.payload) return;
    if (e.kind === 'skill' && !inScope(r, q, index)) return;
    const cur = candidates.get(id) ?? { value: -100, matches: new Set<string>() };
    cur.matches.add(key);
    cur.value = Math.max(
      cur.value,
      weight +
        (r.priority ?? 2) +
        (q.active?.includes(id) ? 12 : 0) +
        (e.kind === 'base' || e.kind === 'affix' ? -5 : 0) +
        (e.kind === 'base' && (e.baseStats?.armour ?? 0) > 0 ? 2 : 0) +
        (e.kind === 'augment' ? -6 : 0) +
        (e.tags?.includes('not for sale') ? -10 : 0) +
        (q.goal && r.gives === q.goal ? 32 : 0) +
        (q.mode === 'trigger' && r.family === 'trigger' ? 10 : 0) +
        (q.mode === 'solve' &&
        (r.effect === 'mitigates' ||
          (r.family === 'recovery' && r.gives.startsWith('recovery:life:')))
          ? 10
          : 0),
    );
    candidates.set(id, cur);
  }
  function producers(f: string, weight: number) {
    if (state.blocked.has(f) || state.facts.has(f) || state.assumed.has(f)) return;
    const rows = index.producers.get(f) ?? [];
    for (const r of rows) suggest(r, f, weight - Math.floor(Math.log2(rows.length + 1)));
  }
  if (q.goal) producers(q.goal, 18);
  const needed = new Set<string>(),
    outgoing = new Set<string>();
  for (const r of frontier(state, q)) {
    if (!state.steps.has(r.id)) continue;
    if (r.effect === 'prevents') continue;
    const missing = state.need.get(r.id) ?? [];
    for (const k of missing) for (const f of k.split(' | ')) needed.add(f);
    if (r.count) for (const k of r.count.facts) if (!state.offers.has(k)) needed.add(k);
    if (
      r.threshold &&
      (!r.threshold.key.startsWith('attribute:') || q.seeds.some((id) => id.startsWith('base:')))
    )
      needed.add(r.threshold.key);
    if (!state.consumed.has(r.gives) || r.effect === 'adds') outgoing.add(r.gives);
  }
  for (const key of [...needed].sort(
    (a, b) => (index.producers.get(a)?.length ?? 0) - (index.producers.get(b)?.length ?? 0),
  ))
    producers(
      key,
      Math.max(23, 35 - Math.ceil(Math.log2(1 + (index.producers.get(key)?.length ?? 0)))),
    );
  for (const k of q.facts ?? []) outgoing.add(k);
  if (q.mode === 'scaling')
    for (const r of state.rules) {
      for (const k of inputs(r)) if (k.startsWith('attribute:')) outgoing.add(k);
    }
  for (const key of outgoing) {
    const rows = index.consumers.get(key) ?? [];
    const weight = (state.facts.has(key) ? 19 : 13) - Math.floor(Math.log2(rows.length + 1));
    for (const r of rows) {
      if (r.effect === 'requires' && r.gives.startsWith('state:')) continue;
      suggest(r, key, weight + (r.count ? 5 : 0));
    }
  }
  // Keep rare shapes before generic alternatives, e.g. many base weapon tiers.
  const rows = [...candidates].map(([id, c]) => ({
    id,
    score: c.value + Math.min(3, c.matches.size - 1) * 4,
  }));
  rows.sort((a, b) => b.score - a.score || compareId(a, b));
  const shapes = new Map<string, number>(),
    primary: string[] = [],
    rest: string[] = [];
  for (const row of rows) {
    const shape = unique((index.byEntity.get(row.id) ?? []).map((r) => r.gives))
      .sort()
      .join('|');
    const n = shapes.get(shape) ?? 0;
    (n < 2 ? primary : rest).push(row.id);
    shapes.set(shape, n + 1);
    if (primary.length >= cap) break;
  }
  return { ids: [...primary, ...rest].slice(0, cap), skipped: Math.max(0, rows.length - cap) };
}

function objectives(state: Replay, q: Query) {
  return state.rules.filter((r) => {
    if (q.goal) return r.gives === q.goal;
    if (q.mode === 'trigger')
      return r.effect === 'triggers' || (r.family === 'trigger' && r.effect === 'generates');
    if (q.mode === 'solve')
      return ['mitigates', 'prevents', 'overrides'].includes(r.effect) || r.family === 'recovery';
    if ((q.mode === 'backward' || q.mode === 'missing') && q.seeds.length)
      return (
        q.seeds.includes(r.entity) &&
        !['prevents'].includes(r.effect) &&
        !['hit:triggered', 'used:self', 'used:attack'].includes(r.gives)
      );
    return !['prevents', 'requires'].includes(r.effect);
  });
}

function candidates(index: Index, q: Query, state: Replay) {
  const results: Concept[] = [];
  const targets = objectives(state, q);
  const seedSet = new Set(q.seeds);
  const additions = state.pieces.filter((e) => !seedSet.has(e.id) && !q.locked?.includes(e.id));
  for (const root of targets) {
    if (!q.goal && root.gives === 'hit:triggered') continue;
    if (state.consumed.has(root.gives) && !state.facts.has(root.gives)) continue;
    const steps = trace(state, root);
    if (!steps.length) continue;
    const used = new Set(steps.map((s) => s.rule.entity));
    if (q.singleType && root.count) {
      const types = new Set(
        steps.filter((s) => s.rule.gives.startsWith('can:')).map((s) => s.rule.scope?.damage),
      );
      if (
        types.size !== 1 ||
        types.has(undefined) ||
        steps.some((s) => s.rule.effect === 'inflicts' && s.rule.gives.startsWith('state:'))
      )
        continue;
    }
    if (q.seeds.length && !q.seeds.some((id) => used.has(id))) continue;
    if ((q.mode === 'solve' || (q.mode === 'missing' && q.seeds.length > 1)) && !q.goal) {
      const downsides = state.rules.filter((r) => seedSet.has(r.entity) && r.family === 'drawback');
      if (downsides.length && !downsides.some((r) => steps.some((s) => s.rule.id === r.id)))
        continue;
      if (
        steps.some((s) => s.rule.gives === 'self:fire') &&
        root.family === 'recovery' &&
        !root.gives.startsWith('recovery:life:')
      )
        continue;
    }
    if (q.clause && !steps.some((s) => s.rule.clause.id === q.clause)) continue;
    if (q.mode === 'connect' && q.seeds.some((id) => !used.has(id))) continue;
    if (
      !q.goal &&
      root.effect === 'enables' &&
      root.family === 'delivery' &&
      steps.length === 1 &&
      targets.some((r) => r.family !== 'delivery')
    )
      continue;
    if (q.mode !== 'scaling' && additions.some((e) => !used.has(e.id))) continue;
    if (
      !q.goal &&
      steps.length === 1 &&
      state.pieces.length > 1 &&
      q.mode !== 'missing' &&
      q.mode !== 'scaling'
    )
      continue;
    if (q.mode === 'scaling') {
      const key = root.threshold?.key ?? inputs(root).find((f) => f.startsWith('attribute:'));
      if (!key) continue;
      const branches = state.rules.filter(
        (other) =>
          other.gives !== root.gives &&
          (other.threshold?.key === key || inputs(other).includes(key)) &&
          !(
            other.threshold &&
            q.values?.[key] !== undefined &&
            q.values[key]! < other.threshold.min
          ),
      );
      if (!branches.length) continue;
      if (root.threshold && q.values?.[key] !== undefined && q.values[key]! < root.threshold.min)
        continue;
      const joint = unique([...steps, ...branches.flatMap((r) => trace(state, r))]);
      if (additions.some((e) => !joint.some((s) => s.rule.entity === e.id))) continue;
      if (
        new Set(
          joint
            .filter((s) => s.rule.threshold?.key === key || inputs(s.rule).includes(key))
            .map((s) => s.rule.gives),
        ).size < 2
      )
        continue;
      const c = explain(index, q, state, root, joint);
      c.target = 'shared:' + key;
      c.headline =
        factLabel(key) +
        ' scales ' +
        unique([root, ...branches].map((r) => factLabel(r.gives))).join(' and ');
      results.push(c);
      continue;
    }
    const c = explain(index, q, state, root, steps);
    if (c.redundant?.length && q.mode !== 'missing' && q.seeds.length > 1 && !c.conflicts.length)
      continue;
    results.push(c);
  }
  return results;
}

function obstructed(index: Index, q: Query, state: Replay, reason: string): Concept {
  const root = objectives(state, q)[0] ?? state.rules[0];
  const c: Concept = root
    ? explain(index, q, state, root, trace(state, root))
    : {
        id: JSON.stringify(state.pieces.map((e) => e.id)),
        pieces: state.pieces.map((e) => e.id),
        steps: [],
        facts: [],
        missing: [],
        conflicts: [],
        costs: [],
        gaps: [],
        score: {},
        rank: 0,
        family: 'control',
        target: q.goal ?? '',
        headline: 'No verified route',
        alternatives: [],
      };
  return {
    ...c,
    headline: state.pieces.map((e) => e.name).join(' · '),
    conflicts: unique([...state.conflicts, reason]),
  };
}

function remove(index: Index, q: Query, report: Report): Report {
  const initial = unique([
    ...q.seeds,
    ...(q.locked ?? []),
    ...(q.skill ? [q.skill] : []),
    ...(q.payload ? [q.payload] : []),
  ]);
  const before = replay(index, initial, q);
  const gone = index.byId.get(q.remove ?? '');
  const next: Query = {
    ...q,
    facts: (q.facts ?? []).filter(
      (f) =>
        f !== q.remove &&
        f !== 'passive:' + gone?.rawId &&
        !(gone?.allowedSlots?.includes('body-armour') && f.startsWith('equipment:body-armour')),
    ),
    active: (q.active ?? []).filter((id) => id !== q.remove),
    locked: (q.locked ?? []).filter((id) => id !== q.remove),
  };
  if (q.remove === q.skill) {
    delete next.skill;
    delete next.part;
    delete next.definition;
    delete next.skillLevel;
  }
  if (q.remove === q.payload) delete next.payload;
  const after = replay(
    index,
    initial.filter((id) => id !== q.remove),
    next,
  );
  const lost = [...before.facts].filter((f) => !after.facts.has(f));
  const beforePotential = unique(
    [...before.steps.values()]
      .filter(
        (step) => step.state !== 'established' && !step.missing.some((f) => before.blocked.has(f)),
      )
      .map((step) => step.rule.gives),
  );
  const afterPotential = new Set(
    [...after.steps.values()]
      .filter((step) => !step.missing.some((f) => after.blocked.has(f)))
      .map((step) => step.rule.gives),
  );
  const lostPossible = beforePotential.filter((f) => !afterPotential.has(f) && !lost.includes(f));
  const surviving = [...before.facts].filter(
    (f) =>
      after.facts.has(f) &&
      before.offers
        .get(f)
        ?.some((r) => r.entity === q.remove && before.steps.get(r.id)?.state === 'established'),
  );
  const root = objectives(after, q)[0] ?? after.rules[0] ?? before.rules[0];
  if (!gone || !root || !initial.includes(gone.id)) {
    report.issues.push('Select a piece with a mapped effect to remove.');
    return report;
  }
  const steps = unique(after.rules.flatMap((r) => trace(after, r)));
  const result = explain(index, q, after, root, steps);
  result.headline =
    'Without ' +
    gone.name +
    ' · ' +
    (lost.length ? lost.map(factLabel).join(', ') + ' lost' : 'No established effect lost');
  result.lost = lost;
  result.surviving = surviving;
  result.lostPossible = lostPossible;
  result.newLimits = after.gaps.filter((gap) => !before.gaps.includes(gap));
  if (lostPossible.length)
    result.gaps.push('Conditional paths removed · ' + lostPossible.map(factLabel).join(', ') + '.');
  const previousNeeds = new Set([...before.need.values()].flat());
  const addedNeeds = unique([...after.need.values()].flat()).filter((f) => !previousNeeds.has(f));
  result.newMissing = addedNeeds;
  if (addedNeeds.length)
    result.gaps.push('New gaps · ' + addedNeeds.map(factLabel).join(', ') + '.');
  result.gaps.push(
    ...surviving.map(
      (f) =>
        factLabel(f) +
        ' still supplied by ' +
        (after.offers.get(f) ?? []).map((r) => index.byId.get(r.entity)?.name).join(', ') +
        '.',
    ),
  );
  report.visited = 2;
  (result.conflicts.length ? report.rejected : report.results).push(result);
  return report;
}

/** Bidirectional, bounded expansion over piece sets. Only a forward replay can
 * supply proof steps. Reverse lookups never reverse a causal relationship. */
export function discover(index: Index, query: Query): Report {
  return drain(searchStates(index, query));
}
export function* searchStates(index: Index, query: Query): Generator<void, Report> {
  const bound = bindEvent(query);
  const q: Query = {
    intent: 'Discover',
    mode: 'forward',
    ...bound.query,
    seeds: unique(query.seeds).sort(),
  };
  const report: Report = {
    results: [],
    rejected: [],
    visited: 0,
    cuts: {},
    truncated: false,
    issues: [],
  };
  if (bound.ignored)
    report.issues.push(
      'Unrelated observations were excluded. Conditions must hold for the same actor, target and event window.',
    );
  const start = unique([
    ...q.seeds,
    ...(q.locked ?? []),
    ...(q.skill ? [q.skill] : []),
    ...(q.payload ? [q.payload] : []),
  ]).sort();
  const absent = start.filter((id) => !index.byId.has(id));
  if (absent.length) {
    report.issues.push('Unavailable source · ' + absent.join(', '));
    return report;
  }
  if (q.mode === 'remove') return remove(index, q, report);
  if (q.clause && !start.some((id) => index.byId.get(id)?.clauses.some((c) => c.id === q.clause))) {
    report.issues.push(
      'That modifier is unavailable on the pinned sources. Choose another clause.',
    );
    return report;
  }
  if (
    q.seeds.some(
      (id) =>
        index.byId.get(id)?.kind === 'unique' &&
        !index.byId.get(id)!.clauses.some((c) => !c.noise && !c.id.endsWith(':identity')),
    )
  )
    report.issues.push(
      'One of the pinned items has no delivered modifiers or skill grant. Inspect its source. A weapon label cannot establish a granted skill.',
    );
  const budget = bounded(q.budget, 460, 5000),
    maxPieces = bounded(q.maxPieces, 3, 7);
  const beam = bounded(q.beam, 16, 200),
    limit = bounded(q.limit, 12, 80);
  const cut = (key: string, n = 1) => {
    if (n > 0) report.cuts[key] = (report.cuts[key] ?? 0) + n;
  };
  const visited = new Set<string>(),
    valid: Concept[] = [],
    bad = new Map<string, Concept>();
  const reject = (c: Concept) => {
    const key = c.conflicts.join('|');
    if (!bad.has(key) && bad.size < 32) bad.set(key, c);
    cut('conflicts');
  };
  const rootStates =
    start.length || q.facts?.length
      ? [start]
      : q.goal
        ? ordered(index.producers.get(q.goal) ?? [])
            .filter(
              (r) =>
                !q.exclude?.includes(r.entity) && index.byId.get(r.entity)?.selectable !== false,
            )
            .map((r) => [r.entity])
        : [];
  let layer = rootStates;
  const initialDepth = !start.length && !q.facts?.length && q.goal ? 1 : 0;
  if (initialDepth > maxPieces) cut('depth');
  for (let depth = initialDepth; depth <= maxPieces && layer.length; depth++) {
    const retained: {
      state: Replay;
      value: number;
      proofRank: number;
      id: string;
      shape: string;
    }[] = [];
    for (const ids of layer) {
      const id = JSON.stringify(ids);
      if (visited.has(id)) {
        cut('equivalent');
        continue;
      }
      if (report.visited >= budget) {
        cut('state limit');
        break;
      }
      visited.add(id);
      report.visited++;
      if (report.visited % 16 === 0) yield;
      const state = replay(index, ids, q);
      if (state.conflicts.length) {
        reject(obstructed(index, q, state, state.conflicts[0]!));
        continue;
      }
      if (q.goal && state.blocked.has(q.goal)) {
        reject(obstructed(index, q, state, state.blocked.get(q.goal)!));
        continue;
      }
      const found = candidates(index, q, state).sort(best);
      for (const c of found) {
        if (c.conflicts.length) reject(c);
        else valid.push(c);
      }
      if (!found.length && depth === initialDepth) {
        for (const r of state.rules)
          if (state.invalid.has(r.id) && (q.goal === r.gives || q.clause === r.clause.id))
            reject(obstructed(index, q, state, state.invalid.get(r.id)!));
        if (!state.rules.length)
          report.issues.push(
            'No reviewed rules on these records. Inspect the original clauses or choose another source.',
          );
        for (const k of state.blocked.keys())
          if (state.rules.some((r) => r.gives === k || r.needs?.includes(k)))
            reject(obstructed(index, q, state, state.blocked.get(k)!));
      }
      if (depth === maxPieces) {
        if (
          state.rules.some((rule) =>
            (state.need.get(rule.id) ?? []).some((f) => index.producers.has(f)),
          )
        )
          cut('depth');
        continue;
      }
      const focus = frontier(state, q);
      const relevant = focus.filter(
        (r) =>
          r.gives === q.goal ||
          q.seeds.includes(r.entity) ||
          q.mode === 'solve' ||
          q.mode === 'missing',
      );
      // An attack's use and hit can share one weapon prerequisite.
      // Count that source requirement once, independent of clause count.
      const covered = new Set(
        relevant.flatMap((r) =>
          inputs(r)
            .filter((k) => state.offers.has(k))
            .map((k) => r.entity + '|' + k),
        ),
      ).size;
      const potential = unique(state.rules.map((r) => r.gives)).length;
      const open = new Set(
        focus
          .flatMap((r) => state.need.get(r.id) ?? [])
          .filter((k) => !state.blocked.has(k) && index.producers.has(k)),
      );
      const selective = [...open].filter((k) => index.producers.get(k)!.length <= 3).length;
      // A solved common modifier should not consume every expansion slot while
      // a more distinctive answer needs one or two extra pieces to be useful.
      const progress = Math.min(2, open.size) * 9 + Math.min(2, selective) * 12;
      // Two independent answers to the same drawback can cover more inputs
      // in aggregate than one answer with its real prerequisite. Prefer the
      // branch with a single connected proof, including conditional proofs.
      // Keep disconnected intermediates available when the beam has room.
      const completeTrace = found.find((c) => !c.conflicts.length);
      const connected = !completeTrace
        ? 0
        : q.mode === 'solve'
          ? 16
          : q.mode === 'forward' && !q.goal
            ? 18 + (completeTrace.score['Trigger payload'] ?? 0)
            : 0;
      const shape = unique(focus.map((r) => r.gives))
        .sort()
        .join('|');
      retained.push({
        state,
        id,
        shape,
        proofRank: completeTrace?.rank ?? -Infinity,
        value:
          connected +
          progress +
          covered * 10 +
          Math.min(potential, 10) +
          Math.min(20, Math.max(0, found[0]?.rank ?? 0)),
      });
    }
    if (report.visited >= budget) {
      if (retained.length) cut('state limit');
      break;
    }
    // Preserve the best evidenced candidate when different sources share
    // a frontier shape. Lexical source order only breaks an actual tie.
    retained.sort((a, b) => b.value - a.value || b.proofRank - a.proofRank || compareId(a, b));
    cut('beam', retained.length - beam);
    const seenShapes = new Set<string>();
    const diverse = retained.filter((r) => !seenShapes.has(r.shape) && seenShapes.add(r.shape));
    const diverseSet = new Set(diverse);
    const proposed = [...diverse, ...retained.filter((r) => !diverseSet.has(r))]
      .slice(0, beam)
      .map(({ state }) => {
        const children = links(index, state, q, Math.max(8, Math.min(beam, 24)));
        cut('breadth', children.skipped);
        return children.ids.map((id) => [...state.pieces.map((e) => e.id), id].sort());
      });
    // Round robin prevents a single high-degree branch from owning the frontier.
    layer = [];
    for (let i = 0; i < Math.max(0, ...proposed.map((x) => x.length)); i++)
      for (const rows of proposed) if (rows[i]) layer.push(rows[i]!);
  }
  const mechanisms = new Map<string, Concept>(),
    shapes = new Map<string, number>(),
    deferred: Concept[] = [];
  // A capability on a pinned record (e.g. a skill is a Strike) is a useful
  // source fact. If it also leads to a connection, show that connection first.
  const isConnection = (c: Concept) =>
    c.steps.some((s) => s.rule.family !== 'delivery') &&
    c.steps.some((s) => !q.seeds.includes(s.rule.entity));
  const preferConnections =
    q.mode === 'forward' && !q.goal && !q.clause && valid.some(isConnection);
  const standalone: Concept[] = [];
  for (const c of valid.sort(best)) {
    const key = mechanismKey(c),
      same = mechanisms.get(key);
    if (same) {
      const different = c.pieces.filter((id) => !same.pieces.includes(id));
      if (
        same.alternatives.length < 6 &&
        different.length === 1 &&
        same.pieces.filter((id) => !c.pieces.includes(id)).length === 1 &&
        !same.alternatives.includes(different[0]!)
      )
        same.alternatives.push(different[0]!);
      cut('equivalent mechanism');
      continue;
    }
    mechanisms.set(key, c);
    if (preferConnections && !isConnection(c)) {
      standalone.push(c);
      continue;
    }
    const genericDelivery =
      q.skill &&
      preferConnections &&
      c.steps.every((s) => s.rule.entity !== q.skill || s.rule.family === 'delivery');
    const shape = genericDelivery
      ? c.target
      : c.target +
        '|' +
        c.steps
          .filter((s) => s.rule.effect === 'contributes' || s.rule.effect === 'triggers')
          .map((s) => s.rule.gives + (s.rule.scope?.supported ? '/link' : ''))
          .sort()
          .join(',');
    const count = shapes.get(shape) ?? 0;
    shapes.set(shape, count + 1);
    (count ? deferred : report.results).push(c);
  }
  report.results.push(...deferred, ...standalone);
  cut('results', report.results.length - limit);
  report.results = report.results.slice(0, limit);
  report.rejected = [...bad.values()].slice(0, limit);
  report.truncated = ['beam', 'breadth', 'results', 'state limit', 'depth'].some(
    (k) => report.cuts[k],
  );
  if (!report.results.length && (!report.rejected.length || report.visited > 1)) {
    if (q.mode === 'connect')
      report.issues.push(
        'No supported route joins every pin within the selected piece budget. Try Missing pieces or increase the budget.',
      );
    if (!report.issues.length)
      report.issues.push(
        'No matching proof in the indexed rules. Relax a filter or inspect the source gaps.',
      );
  }
  return report;
}
