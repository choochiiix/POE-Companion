import { inputs, unique } from './index.ts';
import { factLabel, titleCase } from './labels.ts';
import type { Concept, Index, Query, Rule, Step } from './types.ts';
import type { Replay } from './replay.ts';

function mechanism(rule: Rule) {
  return [
    rule.family,
    rule.effect,
    rule.gives,
    rule.scope?.stage,
    rule.scope?.damage,
    rule.scope?.supported ? 'linked' : 'global',
    ...inputs(rule),
  ].join('/');
}
/** The shape of the causal argument, independent of names, tiers and source order. */
export function mechanismKey(concept: Concept) {
  return (
    concept.target +
    '#' +
    unique(concept.steps.map((s) => mechanism(s.rule)))
      .sort()
      .join('|')
  );
}
function headline(index: Index, root: Rule, steps: Step[]) {
  const name = index.byId.get(root.entity)?.name ?? root.entity;
  if (root.count && root.gives.startsWith('payoff:')) {
    const bridges = steps.filter(
      (s) => s.rule.effect === 'contributes' && s.rule.gives.startsWith('can:'),
    );
    const damage = unique(bridges.map((s) => s.rule.scope?.damage ?? '').filter(Boolean));
    const states = unique(bridges.map((s) => titleCase(s.rule.gives.slice(4))));
    if (states.length > 1 && damage.length === 1)
      return (
        name +
        ' · Use ' +
        titleCase(damage[0]!) +
        ' hits for ' +
        new Intl.ListFormat('en').format(states)
      );
    if (states.length > 1) return name + ' · Combine ' + new Intl.ListFormat('en').format(states);
  }
  if (root.effect === 'mitigates') return name + ' · ' + factLabel(root.gives);
  if (root.effect === 'triggers') return factLabel(root.gives) + ' · ' + name;
  return root.summary.split(/\.\s/)[0]!.replace(/\.$/, '');
}

export function explain(index: Index, q: Query, state: Replay, root: Rule, steps: Step[]): Concept {
  const members = unique(steps.map((s) => s.rule.entity));
  const pieces = state.pieces.map((e) => e.id);
  const proposed = pieces.filter(
    (id) => !q.active?.includes(id) && !q.seeds.includes(id) && !q.locked?.includes(id),
  );
  const raw = unique(steps.flatMap((s) => s.missing));
  const missing = raw.filter((key) => !raw.some((other) => other.startsWith(key + ' ≥ ')));
  const conflicts = [...state.conflicts];
  for (const s of steps) {
    for (const k of s.missing) {
      const options = k.split(' | ');
      if (options.every((f) => state.blocked.has(f)))
        conflicts.push(...options.map((f) => state.blocked.get(f)!));
    }
    if (
      s.rule.count &&
      unique(s.rule.count.facts).filter((f) => !state.blocked.has(f)).length < s.rule.count.min
    )
      conflicts.push('Too few different permitted states for this payoff.');
  }
  if (root.gives && state.blocked.has(root.gives)) conflicts.push(state.blocked.get(root.gives)!);
  const sourceGaps = steps.flatMap((s) => s.rule.gaps ?? []);
  const gaps = unique([...sourceGaps, ...state.gaps]);
  const unfulfilled = missing.filter((key) =>
    key.split(' | ').some((k) => index.producers.has(k) && !k.startsWith('weapon:')),
  );
  const cycles = steps.some((s) => state.cycle.has(s.rule.id));
  if (
    steps.some(
      (step) =>
        step.rule.gives === 'hit:sand-disk-of-the-dunes' ||
        step.rule.gives === 'event:sand-disk-created',
    )
  )
    gaps.push('This disk cannot Stun. The next activation needs a Heavy Stun from another source.');
  if (
    steps.some((step) => step.rule.gives === 'trigger:eruption') &&
    missing.includes('state:ignite')
  )
    gaps.push(
      'Igniting with this hit is too late for this trigger. Establish Ignite before the Strike.',
    );
  if (steps.some((step) => step.rule.gives === 'resource:sacrificial-flame:stack'))
    gaps.push(
      'Repeated use changes the stack count. Fire resistance, hit classification, recovery and timing determine the remaining risk.',
    );
  if (q.encounter === 'boss' && steps.some((s) => s.rule.family === 'ailment'))
    gaps.push(
      'Boss thresholds and overlap must be checked on this target. A mapping hit does not prove boss uptime.',
    );
  if (q.intent === 'Budget')
    gaps.push('Price unknown · no dated, compatible local quote is attached.');
  if (q.intent === 'Optimize')
    gaps.push(
      'General optimization is gated by skill, support and Spirit coverage. Only eligible isolated comparisons are available.',
    );
  if (cycles)
    gaps.push(
      'The chain returns to a prior event. A fresh starting event and resource balance are required.',
    );
  if (
    steps.some((step) => step.rule.family === 'drawback' && step.rule.gives.startsWith('self:')) &&
    root.family === 'recovery'
  )
    gaps.push('Recovery replenishes the lost pool. You still need to survive the damage.');
  const proofIds = new Set(steps.map((s) => s.rule.id));
  const consequences = [...state.steps.values()].filter(
    (s) =>
      !proofIds.has(s.rule.id) &&
      members.includes(s.rule.entity) &&
      s.parents.length > 0 &&
      s.parents.every((id) => proofIds.has(id)) &&
      s.missing.length === 0 &&
      (s.rule.scope?.stage === 'after-trigger' ||
        s.rule.scope?.stage === 'triggered-payload' ||
        s.rule.effect === 'repeats' ||
        s.rule.effect === 'scales' ||
        s.rule.gives === 'hit:triggered'),
  );
  const costs = unique([
    ...state.costs,
    ...consequences.flatMap((s) => s.rule.costs ?? []),
    ...steps.flatMap((s) => s.rule.costs ?? []),
  ]);
  const bridges = steps.filter(
    (s) => s.rule.effect === 'contributes' && s.rule.gives.startsWith('can:'),
  );
  const distinct = new Set(bridges.map((s) => s.rule.gives)).size;
  const oneType = distinct > 1 && new Set(bridges.map((s) => s.rule.scope?.damage)).size === 1;
  const payload = steps.find((step) => step.rule.gives === 'payload:fire');
  const counted = root.count && !missing.some((k) => k.startsWith('distinct:'));
  const nodes = steps.filter((s) => s.rule.family !== 'delivery' && s.rule.effect !== 'requires');
  const introduced = unique(nodes.map((s) => s.rule.entity)).length;
  const hub = index.producers.get(root.gives)?.length ?? 0;
  const assumptions = unique(
    steps.flatMap((s) => inputs(s.rule)).filter((f) => state.assumed.has(f) && !state.facts.has(f)),
  );
  // A route that actually requires multiple properties of the chosen skill is
  // more informative than a route that works with every attack or spell.
  const deliveryChecks =
    q.mode === 'forward' && !q.goal && q.skill && introduced > 0
      ? unique(
          steps
            .filter(
              (s) =>
                s.rule.entity === q.skill &&
                s.rule.family === 'delivery' &&
                ['hit:attack', 'hit:melee', 'hit:strike', 'used:self', 'hit:spell'].includes(
                  s.rule.gives,
                ),
            )
            .map((s) => s.rule.gives),
        ).length
      : 0;
  for (const fact of assumptions) gaps.push('Assumed for this question · ' + factLabel(fact) + '.');
  const coverage = unique(q.seeds.filter((id) => members.includes(id))).length;
  const score: Record<string, number> = {
    Question:
      (q.goal === root.gives ? 55 : 0) +
      (q.mode === 'trigger' && root.effect === 'triggers' ? 28 : 0) +
      ((q.mode === 'solve' || q.intent === 'Solve') &&
      (['mitigates', 'prevents', 'overrides'].includes(root.effect) || root.family === 'recovery')
        ? 32
        : 0),
    'Pinned sources': coverage * (q.mode === 'missing' ? 18 : 7),
    'Outside the proof': q.mode === 'missing' ? -(q.seeds.length - coverage) * 8 : 0,
    Evidence:
      Math.min(
        4,
        steps.filter((s) => s.rule.mapping === 'structured' && s.rule.effect !== 'enables').length,
      ) * 2,
    'Class commitment': -(q.ascendancy
      ? 0
      : state.pieces.filter((e) => e.ascendancy && !q.seeds.includes(e.id)).length * 3),
    'Missing sources':
      -Math.min(4, unfulfilled.length) *
      (q.mode === 'missing' || q.intent === 'Complete' ? 16 : 12),
    'Independent starting event': cycles
      ? -18
      : root.effect === 'triggers' &&
          steps.some(
            (s) =>
              s.rule.id !== root.id &&
              (s.rule.gives.startsWith('event:') ||
                (s.rule.gives.startsWith('hit:') &&
                  s.rule.scope?.event === 'hit' &&
                  s.rule.family === 'delivery')),
          )
        ? 10
        : 0,
    'Trigger payload': payload ? (payload.rule.priority ?? 2) : 0,
    Specificity: Math.max(-8, 7 - Math.floor(Math.log2(1 + hub)) * 2),
    'New interactions':
      Math.min(2, Math.max(0, introduced - 1)) * 6 + Math.min(10, root.priority ?? 3),
    Unlocks:
      (oneType ? 15 : 0) +
      (counted ? 16 : 0) +
      (root.effect === 'triggers' ? 10 : 0) +
      Math.min(3, distinct) * 3,
    'Verified steps':
      Math.min(
        4,
        steps.filter((s) => s.state === 'established' && s.rule.family !== 'delivery').length,
      ) * 2,
    Assumptions: -assumptions.length * 2,
    'Unmet conditions': -missing.reduce(
      (n, k) =>
        n +
        (k.startsWith('test:')
          ? 1
          : k.startsWith('distinct:')
            ? 16
            : q.intent === 'Complete'
              ? 10
              : 5),
      0,
    ),
    Changes:
      -proposed.length *
      (q.intent === 'Budget'
        ? 16
        : q.intent === 'Complete' || q.mode === 'connect' || q.mode === 'missing'
          ? 10
          : q.intent === 'Experiment'
            ? 3
            : 7),
    'Unneeded permissions':
      -steps.filter(
        (s) =>
          s.rule.effect === 'contributes' &&
          !q.seeds.includes(s.rule.entity) &&
          state.offers.get(s.rule.gives)?.some((r) => q.seeds.includes(r.entity)),
      ).length * 9,
    'Base protection': steps.some(
      (s) =>
        s.rule.gives === 'equipment:body-armour:normal' &&
        (index.byId.get(s.rule.entity)?.baseStats?.armour ?? 0) > 0,
    )
      ? 3
      : 0,
    'Conditional gates': -steps.filter((s) => s.rule.mapping === 'partial').length * 2,
    'Setup burden':
      -state.pieces.filter((e) => e.kind === 'augment' || e.kind === 'affix').length * 5,
    'Branch coverage':
      q.mode === 'scaling'
        ? Math.min(
            5,
            unique(steps.map((s) => (s.rule.threshold ? s.rule.gives : '')).filter(Boolean)).length,
          ) * 6
        : 0,
    'Selected delivery': q.skill && steps.some((s) => s.rule.entity === q.skill) ? 4 : 0,
    'Specific skill requirements': Math.min(2, Math.max(0, deliveryChecks - 1)) * 12,
    'Direct bridge':
      (root.effect === 'triggers' || root.effect === 'mitigates') &&
      steps.some((s) => s.rule.effect === 'inflicts')
        ? 8
        : 0,
    'Opportunity cost': q.intent === 'Budget' ? -costs.length * 2 : 0,
    'Point and socket budget':
      q.intent === 'Budget'
        ? -state.pieces.filter(
            (e) =>
              proposed.includes(e.id) &&
              ((e.kind === 'passive' && !e.free) || e.kind === 'support'),
          ).length * 3
        : 0,
    Novelty:
      q.intent === 'Experiment' ? Math.min(12, proposed.length * 3 + Math.max(0, 5 - hub)) : 0,
    'Weapon preference':
      q.preferWeapon && state.pieces.some((e) => e.weapon && e.kind === 'unique') ? 5 : 0,
  };
  const id = JSON.stringify([root.id, pieces]);
  return {
    id,
    headline: headline(index, root, steps),
    pieces,
    steps,
    consequences,
    facts: [...state.facts].sort(),
    missing,
    conflicts: unique(conflicts),
    costs,
    gaps,
    ...(state.gaps.length ? { setupGaps: unique(state.gaps) } : {}),
    score,
    rank: Object.values(score).reduce((a, b) => a + b, 0),
    family: root.family,
    target: root.gives,
    alternatives: [],
    redundant: pieces.filter((id) => !members.includes(id) && !q.locked?.includes(id)),
  };
}
