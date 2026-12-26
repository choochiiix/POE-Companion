import { buildIndex } from './index.ts';
import { discover } from './search.ts';
import { mechanismKey } from './rank.ts';
import type { Catalog, Concept, Entity, Mapper, Query, Report } from './types.ts';

export type ChangeKind = 'added' | 'changed' | 'removed';
export type ChangeMeaning = 'semantic' | 'wording-only';
export type CatalogChange = {
  kind: ChangeKind;
  meaning?: ChangeMeaning;
  id: string;
  name: string;
  before?: Entity;
  after?: Entity;
  explanation: string;
};
export type CatalogComparison = {
  status: 'compared' | 'no-earlier-snapshot' | 'incompatible-snapshots';
  summary: string;
  changes: CatalogChange[];
  semantic: CatalogChange[];
  wordingOnly: CatalogChange[];
  /** Entity IDs whose mechanics or availability changed and may invalidate proof paths. */
  affectedEntityIds: string[];
};
export type SavedConceptReplay = {
  key: string;
  query: Query;
  status:
    | 'no-earlier-snapshot'
    | 'incompatible-snapshots'
    | 'unchanged'
    | 'opened'
    | 'broken'
    | 'changed';
  summary: string;
  previous?: Report;
  current: Report;
  newlyOpened: Concept[];
  broken: Concept[];
  retained: Concept[];
  /** Same connection, different evidence. The old and new proofs also appear in broken/newlyOpened. */
  revised: { earlier: Concept; latest: Concept }[];
  newlyListed: Concept[];
  noLongerListed: Concept[];
  invalidated: string[];
};

/** Compare normalized catalogs. Missing or incompatible history is reported explicitly. */
export function compareCatalogs(
  previous: Catalog | undefined,
  current: Catalog,
): CatalogComparison {
  const scan = comparingCatalogs(previous, current);
  let step = scan.next();
  while (!step.done) step = scan.next();
  return step.value;
}

/** Cooperative form of catalog comparison. Yields after each block of 64 records. */
export function* comparingCatalogs(
  previous: Catalog | undefined,
  current: Catalog,
): Generator<void, CatalogComparison> {
  if (!previous) return empty('no-earlier-snapshot', 'No earlier snapshot is available.');
  if (!compatibleManifests(previous.manifest, current.manifest)) {
    return empty('incompatible-snapshots', 'The snapshots use incompatible source manifests.');
  }
  const before = new Map(previous.entities.map((entity) => [entity.id, entity]));
  const after = new Map(current.entities.map((entity) => [entity.id, entity]));
  const ids = [...new Set([...before.keys(), ...after.keys()])].sort();
  const changes: CatalogChange[] = [];
  for (let position = 0; position < ids.length; position++) {
    const id = ids[position]!;
    const oldEntity = before.get(id);
    const newEntity = after.get(id);
    if (!oldEntity && newEntity) {
      changes.push({
        kind: 'added',
        meaning: 'semantic',
        id,
        name: newEntity.name,
        after: newEntity,
        explanation: 'This record is new in the current snapshot.',
      });
    } else if (oldEntity && !newEntity) {
      changes.push({
        kind: 'removed',
        meaning: 'semantic',
        id,
        name: oldEntity.name,
        before: oldEntity,
        explanation: 'This record is absent from the current snapshot.',
      });
    } else if (oldEntity && oldEntity === newEntity) {
      // The exact same immutable record is common when comparing a snapshot to itself.
    } else if (oldEntity && newEntity && semantic(oldEntity) !== semantic(newEntity)) {
      changes.push({
        kind: 'changed',
        meaning: 'semantic',
        id,
        name: newEntity.name,
        before: oldEntity,
        after: newEntity,
        explanation:
          'One or more normalized mechanics, clauses, scopes or source identities changed.',
      });
    } else if (oldEntity && newEntity && presentation(oldEntity) !== presentation(newEntity)) {
      changes.push({
        kind: 'changed',
        meaning: 'wording-only',
        id,
        name: newEntity.name,
        before: oldEntity,
        after: newEntity,
        explanation:
          'Displayed wording or presentation changed while normalized mechanics stayed the same.',
      });
    }
    if ((position + 1) % 64 === 0) yield;
  }
  return finishComparison(changes);
}

function finishComparison(changes: CatalogChange[]): CatalogComparison {
  const semanticChanges = changes.filter((change) => change.meaning === 'semantic');
  const wordingOnly = changes.filter((change) => change.meaning === 'wording-only');
  return {
    status: 'compared',
    summary: `${semanticChanges.length} semantic changes and ${wordingOnly.length} wording-only changes across ${changes.length} records.`,
    changes,
    semantic: semanticChanges,
    wordingOnly,
    affectedEntityIds: semanticChanges.map((change) => change.id),
  };
}

/** Replay saved queries against both catalog snapshots without changing either input. */
export function replaySavedConcepts(
  previous: Catalog | undefined,
  current: Catalog,
  savedQueries: readonly Query[],
  mappers?: Mapper[],
): SavedConceptReplay[] {
  const comparison = compareCatalogs(previous, current);
  const currentIndex = buildIndex(current, mappers);
  const previousIndex =
    previous && comparison.status === 'compared' ? buildIndex(previous, mappers) : undefined;
  return savedQueries.map((query) =>
    compareReplay(
      query,
      comparison,
      discover(currentIndex, query),
      previousIndex ? discover(previousIndex, query) : undefined,
    ),
  );
}

/** Classify two completed search reports for an unchanged saved query. */
export function compareReplay(
  query: Query,
  comparison: CatalogComparison,
  currentReport: Report,
  previousReport?: Report,
): SavedConceptReplay {
  const key = queryKey(query);
  if (!previousReport || comparison.status !== 'compared') {
    const incompatible = comparison.status === 'incompatible-snapshots';
    return {
      key,
      query,
      status: incompatible ? 'incompatible-snapshots' : 'no-earlier-snapshot',
      summary: incompatible
        ? 'An earlier snapshot exists, but its game patch or source families are incompatible. Current results are shown.'
        : 'No earlier snapshot is available for comparison. Current results are shown.',
      current: currentReport,
      newlyOpened: [],
      broken: [],
      retained: [],
      revised: [],
      newlyListed: [],
      noLongerListed: [],
      invalidated: [],
    };
  }
  const before = conceptsByMechanism(previousReport.results);
  const after = conceptsByMechanism(currentReport.results);
  const affected = new Set(comparison.affectedEntityIds);
  const evidenceIds = (c: Concept) => [
    ...c.pieces,
    ...c.steps.flatMap((s) => [s.rule.entity, ...(s.rule.clauseOwner ? [s.rule.clauseOwner] : [])]),
  ];
  const changed = (c: Concept) => evidenceIds(c).some((id) => affected.has(id));
  // Both reports are bounded. A new entrant whose own records have not
  // changed is evidence of movement in the result set, not a new mechanic.
  const entered = [...after].filter(([proof]) => !before.has(proof)).map(([, concept]) => concept);
  const left = [...before].filter(([proof]) => !after.has(proof)).map(([, concept]) => concept);
  const newlyOpened = entered.filter(changed);
  const broken = left.filter(changed);
  const newlyListed = entered.filter((c) => !changed(c));
  const noLongerListed = left.filter((c) => !changed(c));
  const retained = [...after].filter(([proof]) => before.has(proof)).map(([, concept]) => concept);
  const invalidated = [
    ...new Set(previousReport.results.flatMap(evidenceIds).filter((id) => affected.has(id))),
  ].sort();
  const shape = (c: Concept) => stable([mechanismKey(c), [...c.pieces].sort()]);
  const unmatched = [...broken];
  const revised: SavedConceptReplay['revised'] = [];
  for (const latest of newlyOpened) {
    const index = unmatched.findIndex((earlier) => shape(earlier) === shape(latest));
    if (index >= 0) revised.push({ earlier: unmatched.splice(index, 1)[0]!, latest });
  }
  const status: SavedConceptReplay['status'] =
    (newlyOpened.length && broken.length) || (retained.length && invalidated.length)
      ? 'changed'
      : newlyOpened.length
        ? 'opened'
        : broken.length
          ? 'broken'
          : 'unchanged';
  const opened = newlyOpened.length - revised.length;
  const lost = broken.length - revised.length;
  const summary = [
    opened
      ? `${opened} new ${opened === 1 ? 'connection uses' : 'connections use'} changed sources.`
      : '',
    lost
      ? `${lost} earlier ${lost === 1 ? 'path' : 'paths'} with changed evidence. These results no longer have a current proof.`
      : '',
    revised.length
      ? `Evidence changed for ${revised.length} matching ${revised.length === 1 ? 'connection' : 'connections'}.`
      : '',
    !opened && !lost && !revised.length
      ? 'No new or lost connections traced to changed sources.'
      : '',
    newlyListed.length || noLongerListed.length
      ? 'Other results moved in or out of the list without changes to their sources.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const names = new Map(comparison.semantic.map((row) => [row.id, row.name]));
  const changes = invalidated.map((id) => names.get(id) ?? id);
  return {
    key,
    query,
    status,
    summary: changes.length
      ? summary + ' Rechecked evidence for ' + changes.join(', ') + '.'
      : summary,
    invalidated,
    previous: previousReport,
    current: currentReport,
    newlyOpened,
    broken,
    retained,
    revised,
    newlyListed,
    noLongerListed,
  };
}

function conceptsByMechanism(concepts: Concept[]): Map<string, Concept> {
  const result = new Map<string, Concept>();
  for (const concept of concepts) {
    const key = stable([
      mechanismKey(concept),
      [...concept.pieces].sort(),
      [...concept.facts].sort(),
      [...concept.missing].sort(),
      concept.steps.map(({ rule, state, missing }) => [
        rule.entity,
        rule.clauseOwner,
        rule.scope,
        rule.threshold,
        rule.count,
        rule.forbids,
        rule.mapping,
        rule.conversion,
        rule.origin,
        rule.levels?.map(clauseMechanics),
        clauseMechanics(rule.clause),
        state,
        [...missing].sort(),
      ]),
    ]);
    if (!result.has(key)) result.set(key, concept);
  }
  return result;
}

function clauseMechanics(clause: Entity['clauses'][number]): unknown {
  return {
    text: normalizeText(clause.text),
    stats: clause.stats,
    statIds: [...clause.statIds].sort(),
    ranges: clause.ranges,
    definition: clause.definition,
    part: clause.part,
    level: clause.level,
    quality: clause.quality,
    noise: clause.noise,
    cooldownMs: clause.cooldownMs,
    storedUses: clause.storedUses,
    grantedGem: clause.grantedGem,
    grantMapping: clause.grantMapping,
  };
}

function queryKey(query: Query): string {
  const unordered = new Set([
    'seeds',
    'exclude',
    'assume',
    'facts',
    'forbid',
    'active',
    'locked',
    'openSlots',
    'disabled',
  ]);
  const normalized = Object.fromEntries(
    Object.entries(query).map(([key, value]) => {
      if (unordered.has(key) && Array.isArray(value)) return [key, [...value].sort()];
      if (key === 'socketHosts' && Array.isArray(value))
        return [
          key,
          (value as NonNullable<Query['socketHosts']>)
            .map((host) => ({
              ...host,
              occupants: [...host.occupants]
                .map((place) => ({ ...place, targets: [...place.targets].sort() }))
                .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)),
            }))
            .sort(
              (a, b) =>
                a.set - b.set || a.host.localeCompare(b.host) || a.slot.localeCompare(b.slot),
            ),
        ];
      if (key === 'observations' && Array.isArray(value))
        return [key, [...value].sort((a, b) => stable(a).localeCompare(stable(b)))];
      return [key, value];
    }),
  );
  return stable(normalized);
}

function empty(status: CatalogComparison['status'], summary: string): CatalogComparison {
  return { status, summary, changes: [], semantic: [], wordingOnly: [], affectedEntityIds: [] };
}

function compatibleManifests(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  if (!keys.length || keys.length !== Object.keys(b).length || !keys.every((key) => key in b))
    return false;
  for (const key of keys) {
    const leftPatch = manifestValue(a[key] ?? '', 'patch');
    const rightPatch = manifestValue(b[key] ?? '', 'patch');
    if (leftPatch !== rightPatch) return false;
    const leftSource = manifestValue(a[key] ?? '', 'source');
    if (leftSource !== manifestValue(b[key] ?? '', 'source')) return false;
  }
  return true;
}

function manifestValue(value: string, name: string): string | undefined {
  return value.match(new RegExp(`(?:^|;)\\s*${name}=([^;]+)`, 'i'))?.[1]?.trim();
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${key}:${stable(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function semantic(entity: Entity): string {
  const sorted = (values: string[] | undefined) => (values ? [...values].sort() : undefined);
  const sortedByStable = <T>(values: T[] | undefined) =>
    values ? [...values].sort((a, b) => stable(a).localeCompare(stable(b))) : undefined;
  return stable({
    kind: entity.kind,
    variant: entity.variant,
    family: entity.family,
    slot: entity.slot,
    socketClass: entity.socketClass,
    weapon: entity.weapon,
    weapons: sorted(entity.weapons),
    types: sorted(entity.types),
    tags: sorted(entity.tags),
    manual: entity.manual,
    selectable: entity.selectable,
    level: entity.level,
    dropLevel: entity.dropLevel,
    availability: entity.availability,
    affixType: entity.affixType,
    sourceTags: sorted(entity.sourceTags),
    spawnWeights: sortedByStable(entity.spawnWeights),
    modPoolLinks: sortedByStable(entity.modPoolLinks),
    requirements: entity.requirements,
    ascendancy: entity.ascendancy,
    className: entity.className,
    choice: entity.choice,
    grants: sorted(entity.grants),
    primaryDefinition: entity.primaryDefinition,
    acquisition: entity.acquisition,
    support: entity.support
      ? {
          allowed: sorted(entity.support.allowed),
          excluded: sorted(entity.support.excluded),
          added: sorted(entity.support.added),
          multiplier: entity.support.multiplier,
        }
      : undefined,
    definitions: sortedByStable(
      entity.definitions?.map((definition) => ({
        ...definition,
        types: sorted(definition.types),
        weapons: sorted(definition.weapons),
        levels: sortedByStable(definition.levels),
      })),
    ),
    links: sorted(entity.links),
    free: entity.free,
    rarity: entity.rarity,
    instillation: entity.instillation
      ? {
          id: entity.instillation.id,
          // Emotion order and matching currency order define the recipe.
          emotions: entity.instillation.emotions,
          currencyIds: entity.instillation.currencyIds,
          clauses: sorted(entity.instillation.clauses),
        }
      : undefined,
    baseStats: entity.baseStats,
    allowedSlots: sorted(entity.allowedSlots),
    incompatible: sorted(entity.incompatible),
    clauses: entity.clauses
      .map(({ original: _original, id: _id, refs: _refs, text, ...clause }) => ({
        ...normalizeRecordArrays(clause),
        // Preserve text-only mechanics while ignoring punctuation and spacing edits.
        text: normalizeText(text),
      }))
      .sort((a, b) => stable(a).localeCompare(stable(b))),
  });
}

function presentation(entity: Entity): string {
  return stable({
    name: entity.name,
    icon: entity.icon,
    clauses: entity.clauses.map((clause) => ({ text: clause.text, original: clause.original })),
  });
}

function normalizeRecordArrays(entity: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(entity).map(([key, value]) => [
      key,
      Array.isArray(value) && key !== 'ranges'
        ? value.map((item) => item).sort((a, b) => stable(a).localeCompare(stable(b)))
        : value,
    ]),
  );
}

function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase()
    .normalize('NFKC')
    .replace(/(?<=\d)[.,](?=\d)/g, '\u001f')
    .replace(/[^\p{L}\p{N}%+\-\u001f]+/gu, ' ')
    .replaceAll('\u001f', '.')
    .trim();
}
