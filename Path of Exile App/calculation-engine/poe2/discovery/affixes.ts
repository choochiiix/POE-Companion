import type { Entity, Mapper } from './types.ts';

/** Only an explicit, unambiguous host can bind a hypothetical roll. */
export function affixHost(pieces: readonly Entity[], seeds: readonly string[]) {
  const bases = pieces.filter((e) => e.kind === 'base' && seeds.includes(e.id));
  return bases.length === 1 ? bases[0] : undefined;
}

export function explicitAffixHost(pieces: readonly Entity[], seeds: readonly string[]) {
  return pieces.some((e) => e.kind === 'affix' && ['prefix', 'suffix'].includes(e.affixType ?? ''))
    ? affixHost(pieces, seeds)
    : undefined;
}

export type AffixPoolLink = NonNullable<Entity['modPoolLinks']>[number];
export type AffixEligibilityStatus =
  | 'eligible'
  | 'item-level-unverified'
  | 'item-level-too-low'
  | 'invalid-item-level'
  | 'not-in-base-pool'
  | 'source-weight-conflict'
  | 'source-weight-unverified'
  | 'unknown-base'
  | 'unknown-affix';

export type AffixPoolIndex = {
  basesById: Map<string, Entity>;
  affixesById: Map<string, Entity>;
  linksByBaseId: Map<string, Map<string, AffixPoolLink>>;
  issues: string[];
};

export type AffixEligibility = {
  status: AffixEligibilityStatus;
  baseId: string;
  affixId: string;
  requiredItemLevel?: number;
  suppliedItemLevel?: number;
  family?: string;
  affixType?: string;
  matchingWeightTags: string[];
  defaultWeight: number;
  reason: string;
};

/**
 * Index pinned per-base modifier pool links by reference. This stores one Map
 * entry per existing source link and does not copy 278k link records or weight arrays.
 */
export function buildAffixPoolIndex(entities: Entity[]): AffixPoolIndex {
  const basesById = new Map<string, Entity>();
  const affixesById = new Map<string, Entity>();
  const linksByBaseId = new Map<string, Map<string, AffixPoolLink>>();
  const issues: string[] = [];
  for (const entity of entities) {
    if (entity.kind === 'base') {
      basesById.set(entity.rawId, entity);
      if (!entity.modPoolLinks?.length) continue;
      const links = new Map<string, AffixPoolLink>();
      for (const link of entity.modPoolLinks) {
        if (!link.id) {
          issues.push(`${entity.id}: modifier pool link has no ID`);
          continue;
        }
        if (links.has(link.id)) {
          issues.push(`${entity.id}: duplicate modifier pool link ${link.id}`);
          continue;
        }
        links.set(link.id, link);
      }
      linksByBaseId.set(entity.rawId, links);
    } else if (entity.kind === 'affix') {
      affixesById.set(entity.rawId, entity);
    }
  }
  return { basesById, affixesById, linksByBaseId, issues };
}

/**
 * Checks a concrete base and affix against its pinned modPoolLinks entry and
 * matching source spawn weights. A missing item level remains explicitly unverified.
 */
export function checkAffixEligibility(
  index: AffixPoolIndex,
  baseId: string,
  affixId: string,
  itemLevel?: number,
): AffixEligibility {
  const base = index.basesById.get(baseId);
  if (!base)
    return {
      status: 'unknown-base',
      baseId,
      affixId,
      matchingWeightTags: [],
      defaultWeight: 0,
      reason: 'The supplied base ID is absent from the pinned base catalog.',
    };
  const affix = index.affixesById.get(affixId);
  if (!affix)
    return {
      status: 'unknown-affix',
      baseId,
      affixId,
      matchingWeightTags: [],
      defaultWeight: 0,
      reason: 'The supplied modifier ID is absent from the pinned modifier catalog.',
    };
  const link = index.linksByBaseId.get(baseId)?.get(affixId);
  if (!link)
    return {
      status: 'not-in-base-pool',
      baseId,
      affixId,
      matchingWeightTags: [],
      defaultWeight: 0,
      reason: 'This exact modifier ID has no link in the selected base’s pinned modPoolLinks.',
    };
  if (itemLevel !== undefined && (!Number.isSafeInteger(itemLevel) || itemLevel < 0)) {
    return {
      status: 'invalid-item-level',
      baseId,
      affixId,
      matchingWeightTags: [],
      defaultWeight: 0,
      suppliedItemLevel: itemLevel,
      reason: 'The supplied item level must be a non-negative safe integer.',
    };
  }

  const sourceTags = base.sourceTags ?? base.tags;
  const tags = new Set(sourceTags ?? []);
  const weights = affix.spawnWeights ?? [];
  const matchingWeightTags = weights
    .filter((weight) => weight.weight > 0 && tags.has(weight.tag))
    .map((weight) => weight.tag)
    .sort();
  const defaultWeight = weights.find((weight) => weight.tag === 'default')?.weight ?? 0;
  const sourceFields = {
    ...(typeof link.requiredItemLevel === 'number'
      ? { requiredItemLevel: link.requiredItemLevel }
      : {}),
    ...(typeof itemLevel === 'number' ? { suppliedItemLevel: itemLevel } : {}),
    ...(link.family ? { family: link.family } : {}),
    ...(link.affixType ? { affixType: link.affixType } : {}),
    matchingWeightTags,
    defaultWeight,
  };
  if (!matchingWeightTags.length && defaultWeight <= 0 && !base.sourceTags) {
    return {
      status: 'source-weight-unverified',
      baseId,
      affixId,
      ...sourceFields,
      reason:
        'The base pool link exists, but raw source tags were not retained to verify the modifier spawn weights.',
    };
  }
  if (!matchingWeightTags.length && defaultWeight <= 0) {
    return {
      status: 'source-weight-conflict',
      baseId,
      affixId,
      ...sourceFields,
      reason:
        'The base pool link exists, but no positive source spawn weight matches the base tags or default pool.',
    };
  }
  if (typeof link.requiredItemLevel === 'number') {
    if (itemLevel === undefined) {
      return {
        status: 'item-level-unverified',
        baseId,
        affixId,
        ...sourceFields,
        reason: `The exact base pool link requires item level ${link.requiredItemLevel}; no proposed item level was supplied.`,
      };
    }
    if (itemLevel < link.requiredItemLevel) {
      return {
        status: 'item-level-too-low',
        baseId,
        affixId,
        ...sourceFields,
        reason: `The exact base pool link requires item level ${link.requiredItemLevel}; supplied item level is ${itemLevel}.`,
      };
    }
  }
  return {
    status: 'eligible',
    baseId,
    affixId,
    ...sourceFields,
    reason:
      'The exact modifier link, a positive source spawn weight, and the supplied item-level constraint all agree.',
  };
}

export function affixCompatibilityFact(affixId: string): string {
  return `affix:compatible-item:${affixId}`;
}

const attributes = new Map([
  ['additional_strength', 'strength'],
  ['additional_dexterity', 'dexterity'],
  ['additional_intelligence', 'intelligence'],
]);

/** Maps exact attribute-stat affixes to possible attribute contributions without selecting a roll. */
export const attributeAffixRules: Mapper = (entity, emit) => {
  if (entity.kind !== 'affix') return;
  for (const clause of entity.clauses) {
    if (clause.noise || clause.quality) continue;
    const match = /^\+\((\d+)-(\d+)\) to (Strength|Dexterity|Intelligence)$/i.exec(clause.text);
    if (!match) continue;
    const attribute = match[3]!.toLowerCase();
    const statId = `additional_${attribute}`;
    const minimum = Number(match[1]);
    const maximum = Number(match[2]);
    const structuredRange =
      clause.ranges?.length === 1 &&
      clause.ranges[0]?.[0] === minimum &&
      clause.ranges[0]?.[1] === maximum;
    if (
      clause.statIds.length !== 1 ||
      clause.statIds[0] !== statId ||
      clause.stats[statId] !== minimum ||
      !structuredRange
    )
      continue;
    emit(clause, {
      family: 'scaling',
      effect: 'adds',
      gives: `attribute:${attribute}`,
      needs: [affixCompatibilityFact(entity.rawId)],
      scope: { actor: 'player', stage: 'potential-affix' },
      summary: `${entity.name} can add ${minimum}–${maximum} ${match[3]} if rolled on a compatible eligible base.`,
      gaps: [
        `This is a candidate modifier, not an existing affix roll. The source range is ${minimum}–${maximum}; the exact selected value is unknown.`,
      ],
      mapping: 'structured',
      reason: `The complete modifier clause agrees with pinned stat ID ${statId} and its structured range.`,
      priority: 5,
    });
  }
};
