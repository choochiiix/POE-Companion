import { augmentCategoryMatches, canonicalAugmentLimitConflict } from '../../../../crafting-engine/poe2/augments.ts';

type Target = { category: string; effects: string[]; bonded: string[] };
export type AugmentRecord = {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  level?: number;
  coreTier?: number;
  limit?: string;
  targets: Target[];
};

export function augmentTarget(row: AugmentRecord, itemClass: string, tags: readonly string[]) {
  const applicable = row.targets.filter(({category}) => augmentCategoryMatches(category, itemClass, tags));
  if (applicable.length === 0) return undefined;
  return {
    category: applicable.map(({category}) => category).join(' + '),
    effects: applicable.flatMap(({effects}) => effects),
    bonded: applicable.flatMap(({bonded}) => bonded),
  };
}

export function conflictsWithLimit(row: AugmentRecord, other: { id: string; limit?: string }) {
  return canonicalAugmentLimitConflict(row.id, [other.id]);
}
