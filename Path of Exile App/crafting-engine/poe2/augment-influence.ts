import { AUGMENT_INFLUENCE_RULES } from './augment-influence-rules.ts';

export interface AugmentInfluenceMod {
  readonly id: string;
  readonly groups: readonly string[];
  readonly side: 'prefix' | 'suffix';
  /** RePoE mods.json.required_level, kept distinct from item level. */
  readonly requiredLevel: number;
  /** Verified by the PoE2DB Rune modifier tables and pinned mods_by_base numeric cross-check. */
  readonly minimumItemLevel: number;
  readonly weight: number;
  readonly text: string;
}

export interface AugmentInfluencePool {
  readonly baseId: string;
  readonly baseClass: string;
  readonly influenceTags: readonly string[];
  readonly mods: readonly AugmentInfluenceMod[];
  readonly byGroup: Readonly<Record<string, readonly AugmentInfluenceMod[]>>;
}

export type AugmentInfluenceResult =
  | { readonly ok: true; readonly pool: AugmentInfluencePool }
  | { readonly ok: false; readonly reason: string };

/**
 * Resolve modifiers added by one or more socketed warping influence Runes.
 * Exact base IDs and raw ordered spawn weights are required. Candidate
 * minimumItemLevel is the pinned mod level, checked against live modifier tables.
 */
export function augmentInfluencePool(
  baseId: string,
  itemClass: string,
  baseTags: readonly string[],
  augmentIds: readonly string[],
): AugmentInfluenceResult {
  const rules = augmentIds.map(id => AUGMENT_INFLUENCE_RULES.find(rule => rule.id === id));
  if (rules.some(rule => !rule)) return { ok: false, reason: 'Unknown warping influence augment ID.' };
  const selected = rules.filter((rule): rule is NonNullable<typeof rule> => !!rule);
  if (selected.length === 0) return { ok: false, reason: 'No warping influence augment is selected.' };
  if (new Set(selected.map(rule => rule.tag)).size !== selected.length)
    return { ok: false, reason: 'Duplicate warping influence tags are not supported.' };
  for (const rule of selected) {
    if (!(rule.classes as readonly string[]).includes(itemClass)) return { ok: false, reason: `${rule.name} does not target ${itemClass}.` };
  }
  const tags = new Set(baseTags);
  for (const rule of selected) tags.add(rule.tag);
  const allCandidates = selected.flatMap(rule => rule.candidates.filter(candidate => candidate.weight > 0));
  const byId = new Map(allCandidates.map(candidate => [candidate.id, candidate]));
  const mods = [...byId.values()].flatMap(candidate => {
    const first = candidate.spawnWeights.find(row => tags.has(row.tag));
    if (!first || first.weight <= 0) return [];
    return [{ id: candidate.id, groups: candidate.groups, side: candidate.side as 'prefix' | 'suffix',
      requiredLevel: candidate.requiredLevel, minimumItemLevel: candidate.requiredLevel,
      weight: first.weight, text: candidate.text } satisfies AugmentInfluenceMod];
  });
  const byGroup = Object.fromEntries([...new Set(mods.flatMap(mod => mod.groups))].sort().map(group =>
    [group, mods.filter(mod => (mod.groups as readonly string[]).includes(group))]));
  return { ok: true, pool: Object.freeze({ baseId, baseClass: itemClass,
    influenceTags: Object.freeze(selected.map(rule => rule.tag)), mods: Object.freeze(mods), byGroup: Object.freeze(byGroup) }) };
}

/** All six canonical identity to injected-tag mappings, for integration and audits. */
export const augmentInfluenceFamilies = AUGMENT_INFLUENCE_RULES.map(({ id, name, tag, target, classes, positiveCount }) =>
  Object.freeze({ id, name, tag, target, classes, positiveCount }));
