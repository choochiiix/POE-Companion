import type { Index, Concept, Query, Report } from './types.ts';
import { searchStates } from './search.ts';
import { compareId } from './index.ts';
import { cooperatively } from './work.ts';
import { mechanismKey } from './rank.ts';

/** Run bounded, deterministic single-seed searches across the indexed catalog. */
export async function findIdeas(
  index: Index,
  query: Query,
  signal: AbortSignal,
  onProgress?: (count: number) => void,
): Promise<Report> {
  const pool = await findIdeaPool(index, query, signal, onProgress);
  return { ...pool, results: pool.results.slice(0, ideaLimit(query)) };
}

function ideaLimit(query: Query) {
  return Math.max(1, Math.min(query.limit ?? 12, 50));
}

// Keep the full, deduplicated ranking from the bounded scan for interactive paging.
export async function findIdeaPool(
  index: Index,
  query: Query,
  signal: AbortSignal,
  onProgress?: (count: number) => void,
): Promise<Report> {
  const limit = ideaLimit(query);
  const candidates = index.entities
    .filter(
      (e) =>
        e.selectable !== false &&
        e.kind !== 'term' &&
        !query.exclude?.includes(e.id) &&
        !query.disabled?.includes(e.id) &&
        index.byEntity.has(e.id),
    )
    .map((entity) => ({ entity, priority: starterPriority(index, entity.id) }));
  candidates.sort((a, b) => b.priority - a.priority || compareId(a.entity, b.entity));
  const starters = diversifyStarters(
    index,
    candidates.map((c) => c.entity),
  );
  const concepts = new Map<string, Concept>();
  const standalone = new Map<string, Concept>();
  const rejected: Concept[] = [];
  const issues: string[] = [];
  const cuts: Record<string, number> = {};
  let visited = 0;
  let truncated = false;

  // Let the UI paint the pending status and handle an immediate cancellation.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  for (const entity of starters) {
    if (signal.aborted) {
      truncated = true;
      cuts.cancelled = 1;
      break;
    }
    const rules = index.byEntity.get(entity.id) ?? [];
    const mode = rules.some((r) => r.family === 'drawback')
      ? 'solve'
      : rules.some((r) => r.effect === 'triggers')
        ? 'trigger'
        : rules.some((r) => r.threshold?.key.startsWith('attribute:'))
          ? 'scaling'
          : 'forward';
    let report: Report;
    try {
      report = await cooperatively(
        searchStates(index, {
          ...query,
          seeds: [entity.id],
          mode: query.goal ? 'backward' : mode,
          intent: query.intent ?? 'Discover',
          maxPieces: Math.min(query.maxPieces ?? 4, 4),
          beam: Math.min(query.beam ?? 7, 7),
          budget: Math.min(query.budget ?? 118, 118),
          limit: Math.min(limit, 6),
        }),
        signal,
      );
    } catch (error) {
      if (!signal.aborted) throw error;
      truncated = true;
      cuts.cancelled = 1;
      break;
    }
    visited += report.visited;
    for (const [key, value] of Object.entries(report.cuts)) cuts[key] = (cuts[key] ?? 0) + value;
    issues.push(...report.issues);
    if (rejected.length < limit * 4) rejected.push(...report.rejected.slice(0, 3));
    for (const concept of report.results) {
      if (!interesting(index, concept, query)) continue;
      const signature = mechanismKey(concept);
      const count = new Set(concept.steps.map((s) => s.rule.entity)).size;
      const bucket = count > 1 ? concepts : standalone;
      const prior = bucket.get(signature);
      if (!prior || compareIdea(concept, prior) < 0) bucket.set(signature, concept);
    }
    onProgress?.(visited);
    if (
      concepts.size >= limit * 5 &&
      new Set([...concepts.values()].map((c) => c.family)).size >= 5
    ) {
      truncated = true;
      cuts.resultCap = (cuts.resultCap ?? 0) + 1;
      break;
    }
    // Yield after every seed so callers can cancel even when individual searches are cheap.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  const results = diversify([...(concepts.size ? concepts : standalone).values()]);
  if (candidates.length > starters.length) cuts.starters = candidates.length - starters.length;
  if (Object.keys(cuts).length) truncated = true;
  return {
    results,
    rejected: dedupeConcepts(rejected).slice(0, limit * 3),
    visited,
    cuts,
    truncated,
    issues: [...new Set(issues)],
  };
}

function interesting(index: Index, concept: Concept, query: Query): boolean {
  if (concept.gaps.some((gap) => /cycle|loop|returns to a prior event/i.test(gap))) return false;
  if (concept.conflicts.length || !concept.steps.length) return false;
  const end = concept.steps[concept.steps.length - 1]!.rule;
  if (query.goal !== end.gives) {
    // A downside can start a good idea. Inflicting it on the player is not a payoff.
    if (end.family === 'drawback') return false;
    // Leave ordinary, unconditional regeneration nodes in targeted recovery
    // searches. A proactive suggestion needs a mechanic beyond a generic stat.
    const source = index.byId.get(end.entity);
    if (
      end.family === 'recovery' &&
      end.scope?.event === 'ongoing' &&
      source?.kind === 'passive' &&
      !source.tags?.length &&
      !end.threshold &&
      !end.count &&
      !end.any?.length &&
      (end.needs?.length ?? 0) <= 1
    )
      return false;
  }
  if (
    (end.family === 'delivery' && end.effect !== 'repeats') ||
    end.effect === 'requires' ||
    end.gives.endsWith(':spent-recently') ||
    end.gives.startsWith('passive:') ||
    end.gives.startsWith('weapon:')
  )
    return false;
  if (end.count && concept.missing.some((k) => k.startsWith('distinct:'))) return false;
  if (end.family === 'resource' && !end.gives.startsWith('charge:payoff:')) return false;
  if (concept.missing.some((key) => key.startsWith('access:'))) return false;
  if (concept.steps.length > 1) return true;
  const rule = concept.steps[0]?.rule;
  if (!rule) return false;
  if (rule.family === 'delivery' && rule.effect === 'adds') return false;
  if (rule.count || rule.threshold || rule.needs?.length || rule.any?.length) return true;
  return [
    'converts',
    'gains',
    'enables',
    'triggers',
    'grants',
    'prevents',
    'mitigates',
    'rewards',
  ].includes(rule.effect);
}

function starterPriority(index: Index, id: string): number {
  const rules = index.byEntity.get(id) ?? [];
  const special = new Set(
    rules
      .filter((r) => r.family !== 'delivery' && !r.origin && r.effect !== 'requires')
      .map((r) => r.gives),
  );
  const links = new Set(rules.filter((r) => r.needs?.length || r.any?.length).map((r) => r.gives));
  const key = rules.some(
    (r) =>
      r.count ||
      r.effect === 'triggers' ||
      (r.effect === 'contributes' && !r.origin) ||
      r.family === 'drawback',
  );
  return (
    Math.min(6, special.size) * 8 +
    Math.min(4, links.size) * 4 +
    (key && rules.some((r) => (r.priority ?? 0) > 3) ? 20 : 0)
  );
}

function diversifyStarters(index: Index, entities: Index['entities']): Index['entities'] {
  // Round-robin actual mechanisms. Many levels or base tiers do not buy extra turns.
  const families = new Map<string, Index['entities']>();
  const shapes = new Map<string, number>();
  for (const e of entities) {
    const mapped = index.byEntity.get(e.id) ?? [];
    const rules = mapped.filter(
      (r) => r.family !== 'delivery' && !r.origin && r.effect !== 'requires',
    );
    if (!rules.length) continue;
    const shape = [...new Set(rules.map((r) => r.gives + '|' + (r.scope?.damage ?? '')))]
      .sort()
      .join('/');
    const n = shapes.get(shape) ?? 0;
    if (n >= 2) continue;
    shapes.set(shape, n + 1);
    const family = (
      rules.find((r) => r.count || r.family === 'drawback' || r.effect === 'triggers') ?? rules[0]!
    ).family;
    const bucket = families.get(family) ?? [];
    if (bucket.length < 12) bucket.push(e);
    families.set(family, bucket);
  }
  const result: Index['entities'] = [];
  for (let i = 0; i < 12; i++)
    for (const group of families.values()) {
      const e = group[i];
      if (e) result.push(e);
      if (result.length === 96) return result;
    }
  return result;
}

function dedupeConcepts(concepts: Concept[]): Concept[] {
  const seen = new Set<string>();
  return concepts.filter((concept) => {
    const signature = mechanismKey(concept);
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

function compareIdea(a: Concept, b: Concept) {
  return b.rank - a.rank || compareId(a, b);
}

function diversify(concepts: Concept[]): Concept[] {
  const output: Concept[] = [];
  const combinations = new Set<string>();
  // A conversion and its resulting hit may share the exact same loadout.
  // Show the strongest proof once and leave the other steps in its inspector.
  const remaining = concepts.sort(compareIdea).filter((concept) => {
    const pieces = JSON.stringify([...concept.pieces].sort());
    if (combinations.has(pieces)) return false;
    combinations.add(pieces);
    return true;
  });
  const familyCounts = new Map<string, number>();
  const outcomes = new Set<string>();
  while (remaining.length) {
    let index = remaining.findIndex((row) => !familyCounts.has(row.family));
    if (index < 0)
      index = remaining.findIndex(
        (row) => !outcomes.has(row.target) && (familyCounts.get(row.family) ?? 0) < 2,
      );
    if (index < 0) index = remaining.findIndex((row) => !outcomes.has(row.target));
    if (index < 0) index = remaining.findIndex((row) => (familyCounts.get(row.family) ?? 0) < 2);
    const concept = remaining.splice(index < 0 ? 0 : index, 1)[0];
    if (!concept) break;
    output.push(concept);
    outcomes.add(concept.target);
    familyCounts.set(concept.family, (familyCounts.get(concept.family) ?? 0) + 1);
  }
  return output;
}
