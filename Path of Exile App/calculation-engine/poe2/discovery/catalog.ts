import type { Catalog, Clause, Entity, Kind, Sources } from './types.ts';

import { equipmentGrants } from './grants.ts';
import { attachInstillationEvidence } from './instillation.ts';
import { socketTargetClass } from '../../../crafting-engine/poe2/augments.ts';
import type { BaseRecord } from '../../../crafting-engine/poe2/engine.ts';
import { handClass } from './weapons.ts';
import { drain } from './work.ts';

type Row = Record<string, unknown>;
const object = (v: unknown): Row =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {};
const isRecord = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const clean = (s: unknown): string => (typeof s === 'string' ? s.trim() : '');
/** An archived unique may repeat its native implicit lines immediately after a count.
 * Consolidate only an exact, ordered match and keep both source identities. */
export function itemClauses<T extends { text?: unknown; id?: unknown }>(
  listed: T[],
  implicit: T[],
) {
  const count = Number(/^Implicits:\s*(\d+)$/i.exec(clean(listed[0]?.text))?.[1]);
  if (
    !count ||
    count !== implicit.length ||
    count >= listed.length ||
    !implicit.every((row, i) => clean(row.text) && clean(row.text) === clean(listed[i + 1]?.text))
  )
    return [...listed, ...implicit];
  return [
    listed[0]!,
    ...listed.slice(count + 1),
    ...implicit.map((row, i) => ({
      ...row,
      sourceIds: [clean(row.id), clean(listed[i + 1]?.id)].filter(Boolean),
    })),
  ];
}
// Retain references to the existing rows rather than copying the whole base pool.
function poolLinks(value: unknown, issues: string[], base: string): Entity['modPoolLinks'] {
  if (value == null) return undefined;
  if (
    Array.isArray(value) &&
    value.every((raw) => {
      const link = object(raw);
      return (
        clean(link.id) &&
        typeof link.family === 'string' &&
        typeof link.affixType === 'string' &&
        (link.requiredItemLevel === null || Number.isInteger(link.requiredItemLevel))
      );
    })
  )
    return value as Entity['modPoolLinks'];
  issues.push(base + ' contains malformed modifier pool links.');
  return undefined;
}
function weights(value: unknown, issues: string[], id: string): Entity['spawnWeights'] {
  if (value == null) return undefined;
  if (
    Array.isArray(value) &&
    value.every((raw) => clean(object(raw).tag) && Number.isFinite(object(raw).weight))
  )
    return value as Entity['spawnWeights'];
  issues.push(id + ' has malformed spawn weights.');
  return undefined;
}
const deMark = (s: string): string =>
  s
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .trim();
const normalize = (s: string): string =>
  deMark(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const strings = (v: unknown): string[] =>
  arr(v)
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim())
    .filter(Boolean);
const nums = (v: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(object(v)).filter(([, n]) => typeof n === 'number' && Number.isFinite(n)) as [
      string,
      number,
    ][],
  );
const statsRecord = (v: unknown): Record<string, number> => {
  if (!Array.isArray(v)) return nums(v);
  const out: Record<string, number> = {};
  for (const item of v) {
    const row = object(item),
      id = clean(row.id);
    const value =
      typeof row.value === 'number' ? row.value : typeof row.min === 'number' ? row.min : undefined;
    if (id && value !== undefined) out[id] = value;
  }
  return out;
};
const structuredRanges = (v: unknown): [number, number][] =>
  Array.isArray(v)
    ? v.flatMap((item) => {
        const row = object(item);
        return typeof row.min === 'number' && typeof row.max === 'number'
          ? [[row.min, row.max] as [number, number]]
          : [];
      })
    : [];
function clause(
  id: string,
  text: string,
  refs: string[],
  stats: Record<string, number> = {},
  extra: Partial<Clause> = {},
): Clause {
  const textRanges = [...text.matchAll(/\(([-+\d,.]+)\s*[-–]\s*([-+\d,.]+)\)/g)].map(
    (m) =>
      [Number((m[1] ?? '0').replaceAll(',', '')), Number((m[2] ?? '0').replaceAll(',', ''))] as [
        number,
        number,
      ],
  );
  const ranges = extra.ranges?.length ? extra.ranges : textRanges;
  return {
    id,
    text: deMark(text),
    original: text,
    refs,
    stats,
    statIds: Object.keys(stats),
    ...(ranges.length ? { ranges } : {}),
    ...extra,
  };
}
/** Only explicit development markers justify suppression. Missing artwork or
 * unverified acquisition on its own is never proof a record is unused. */
export function developmentReference(name: string) {
  return /^(?:Playtest|DNT[- ]UNUSED|UNUSED)\b/i.test(name);
}
function entity(
  kind: Kind,
  rawId: string,
  name: string,
  artifact: string,
  revision: string,
  fields: Partial<Entity>,
  clauses: Clause[],
  suffix = '',
): Entity {
  const result: Entity = {
    id: `${kind}:${rawId}${suffix}`,
    rawId,
    kind,
    name: name || rawId,
    artifact,
    revision,
    clauses,
    ...fields,
  };
  if (['base', 'skill', 'support'].includes(kind) && developmentReference(name)) {
    result.selectable = false;
    result.issues = [
      ...(fields.issues ?? []),
      'The source name marks a playtest or unused record. Kept for inspection only.',
    ];
  }
  return result;
}

/** Converts current pinned renderer snapshots into bounded, provenance-bearing mechanics records. */
export function normalizeCatalog(sources: Sources): Catalog {
  return drain(normalization(sources));
}
export function* normalization(sources: Sources): Generator<void, Catalog> {
  let processed = 0;
  const entities: Entity[] = [],
    issues: string[] = [];
  const malformed = new Map<string, { count: number; examples: string[]; reported?: boolean }>();
  const malformedSource = (family: string, example: string) => {
    const current = malformed.get(family) ?? { count: 0, examples: [] };
    current.count++;
    if (current.examples.length < 4) current.examples.push(example);
    malformed.set(family, current);
  };
  const flushMalformed = () => {
    for (const [family, details] of malformed) {
      if (details.reported) continue;
      issues.push(
        `Malformed ${family} source collection payload (${details.count} issue${details.count === 1 ? '' : 's'}). Examples: ${details.examples.join(' · ')}`,
      );
      details.reported = true;
    }
  };
  const sourceObject = (family: string, value: unknown): Row => {
    if (value !== undefined && !isRecord(value))
      malformedSource(family, 'payload must be an object record.');
    return object(value);
  };
  const validateCollection = (
    family: string,
    data: Row,
    key: string,
    shape: 'array' | 'array-of-ids' | 'array-or-record',
    requiredForSnapshot = false,
  ) => {
    const present = Object.hasOwn(data, key);
    if (!present) {
      const versioned = [
        'source',
        'gamePatch',
        'patch',
        'targetPatch',
        'sourceVersion',
        'dataVersion',
        'sourceRevision',
        'sourceCommit',
        'version',
        'snapshotVersion',
      ].some((field) => {
        if (field === 'source') return Object.keys(object(data[field])).length > 0;
        return clean(data[field]) !== '';
      });
      if (requiredForSnapshot && versioned)
        malformedSource(family, `required collection ${key} is missing from versioned snapshot.`);
      return;
    }
    const value = data[key];
    const validArray = Array.isArray(value);
    const validRecord = shape === 'array-or-record' && isRecord(value);
    if (!validArray && !validRecord) {
      const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
      malformedSource(
        family,
        `${key} must be ${shape === 'array-or-record' ? 'an array or object map' : 'an array'}; found ${actual}.`,
      );
      return;
    }
    const rows = validArray ? (value as unknown[]) : Object.values(value as Row);
    rows.forEach((row, index) => {
      if (shape === 'array-of-ids') {
        if (typeof row !== 'string' || !row.trim())
          malformedSource(family, `${key}[${index}] must be a non-empty source ID string.`);
        return;
      }
      if (!isRecord(row)) {
        malformedSource(family, `${key}[${index}] must be an object record.`);
        return;
      }
      const nestedArrays =
        family === 'items' && key === 'bases'
          ? ['implicit', 'allowedSlots', 'tags', 'modPoolLinks']
          : family === 'items' && key === 'uniques'
            ? ['implicit', 'explicit', 'variants', 'skillsGranted', 'allowedSlots', 'tags']
            : family === 'items' && key === 'mods'
              ? ['stats', 'spawnWeights', 'tags', 'groups']
              : family === 'skills' && key === 'gems'
                ? [
                    'skillDefinitions',
                    'grantIds',
                    'grants',
                    'allowedSlots',
                    'incompatibleSupportIds',
                  ]
                : family === 'tree' && key === 'nodes'
                  ? ['stats', 'description', 'links', 'tags', 'variantEffects']
                  : family === 'theory' && key === 'terms'
                    ? ['aliases', 'sourceRefs']
                    : family === 'augments' && key === 'entries'
                      ? ['targets']
                      : family === 'character' && key === 'classes'
                        ? ['ascendancies']
                        : [];
      const nestedRecords =
        family === 'items' && (key === 'bases' || key === 'uniques')
          ? ['implicit', 'explicit', 'variants', 'modPoolLinks']
          : family === 'items' && key === 'mods'
            ? ['stats', 'spawnWeights']
            : family === 'skills' && key === 'gems'
              ? ['skillDefinitions']
              : family === 'tree' && key === 'nodes'
                ? ['variantEffects']
                : family === 'theory' && key === 'terms'
                  ? ['sourceRefs']
                  : family === 'augments' && key === 'entries'
                    ? ['targets']
                    : family === 'character' && key === 'classes'
                      ? ['ascendancies']
                      : [];
      const nestedValue = (
        owner: Row,
        ownerPath: string,
        nested: string,
      ): unknown[] | undefined => {
        if (!Object.hasOwn(owner, nested)) return;
        const value = owner[nested];
        if (!Array.isArray(value)) {
          malformedSource(family, `${ownerPath}.${nested} must be an array.`);
          return;
        }
        return value;
      };
      for (const nested of nestedArrays) {
        const entries = nestedValue(row, `${key}[${index}]`, nested);
        if (nestedRecords.includes(nested))
          entries?.forEach((entry, nestedIndex) => {
            if (!isRecord(entry))
              malformedSource(
                family,
                `${key}[${index}].${nested}[${nestedIndex}] must be an object record.`,
              );
          });
      }
      const recordEntries = (owner: Row, ownerPath: string, nested: string): unknown[] => {
        const entries = nestedValue(owner, ownerPath, nested) ?? [];
        entries.forEach((entry, nestedIndex) => {
          if (!isRecord(entry))
            malformedSource(
              family,
              `${ownerPath}.${nested}[${nestedIndex}] must be an object record.`,
            );
        });
        return entries;
      };
      if (family === 'skills' && key === 'gems') {
        for (const [definitionIndex, definition] of recordEntries(
          row,
          `${key}[${index}]`,
          'skillDefinitions',
        ).entries())
          if (isRecord(definition)) {
            const sets = recordEntries(
              definition,
              `${key}[${index}].skillDefinitions[${definitionIndex}]`,
              'statSets',
            );
            for (const [setIndex, set] of sets.entries())
              if (isRecord(set)) {
                for (const nested of ['staticLines', 'qualityLines', 'alternateQualityLines'])
                  recordEntries(
                    set,
                    `${key}[${index}].skillDefinitions[${definitionIndex}].statSets[${setIndex}]`,
                    nested,
                  );
                for (const [levelIndex, level] of recordEntries(
                  set,
                  `${key}[${index}].skillDefinitions[${definitionIndex}].statSets[${setIndex}]`,
                  'levels',
                ).entries())
                  if (isRecord(level))
                    recordEntries(
                      level,
                      `${key}[${index}].skillDefinitions[${definitionIndex}].statSets[${setIndex}].levels[${levelIndex}]`,
                      'statLines',
                    );
              }
          }
      }
      if (family === 'augments' && key === 'entries') {
        for (const [targetIndex, target] of recordEntries(
          row,
          `${key}[${index}]`,
          'targets',
        ).entries())
          if (isRecord(target))
            for (const nested of ['effects', 'bonded'])
              nestedValue(target, `${key}[${index}].targets[${targetIndex}]`, nested);
      }
      if (family === 'tree' && key === 'nodes' && isRecord(row.skill)) {
        for (const [tabIndex, tab] of recordEntries(
          row.skill as Row,
          `${key}[${index}].skill`,
          'gemTabs',
        ).entries())
          if (isRecord(tab))
            for (const [pageIndex, page] of recordEntries(
              tab,
              `${key}[${index}].skill.gemTabs[${tabIndex}]`,
              'pages',
            ).entries())
              if (isRecord(page))
                nestedValue(
                  page,
                  `${key}[${index}].skill.gemTabs[${tabIndex}].pages[${pageIndex}]`,
                  'stats',
                );
      }
      if (family === 'character' && key === 'classes') {
        for (const [ascIndex, asc] of recordEntries(
          row,
          `${key}[${index}]`,
          'ascendancies',
        ).entries())
          if (isRecord(asc))
            nestedValue(asc, `${key}[${index}].ascendancies[${ascIndex}]`, 'classes');
      }
      if (family === 'items' && key === 'uniques') {
        for (const [variantIndex, variant] of recordEntries(
          row,
          `${key}[${index}]`,
          'variants',
        ).entries())
          if (isRecord(variant))
            for (const nested of ['implicit', 'explicit'])
              recordEntries(variant, `${key}[${index}].variants[${variantIndex}]`, nested);
      }
    });
  };
  const input = sourceObject('items', sources.catalog);
  const hasWrappedItems = Object.hasOwn(input, 'items');
  if (hasWrappedItems && !isRecord(input.items))
    malformedSource('items', 'catalog.items must be an object record.');
  const items = hasWrappedItems && isRecord(input.items) ? input.items : input;
  const skills = sourceObject('skills', sources.skills),
    theory = sourceObject('theory', sources.theory),
    tree = sourceObject('tree', sources.tree),
    augments = sourceObject('augments', sources.augments),
    character = sourceObject('character', sources.character);
  validateCollection('items', items, 'bases', 'array', true);
  validateCollection('items', items, 'uniques', 'array', true);
  validateCollection('items', items, 'mods', 'array', true);
  validateCollection('skills', skills, 'gems', 'array', true);
  validateCollection('tree', tree, 'nodes', 'array-or-record', true);
  validateCollection('tree', tree, 'jewelSlots', 'array-of-ids', true);
  validateCollection('theory', theory, 'terms', 'array', true);
  validateCollection('augments', augments, 'entries', 'array', true);
  validateCollection('character', character, 'classes', 'array', true);
  const manifests: Record<string, string> = {};
  const patches = new Map<string, string[]>();
  for (const [key, data] of Object.entries({ items, skills, theory, tree, augments, character })) {
    const source = object(data.source),
      report = object(data.report);
    const patch = clean(data.gamePatch ?? data.patch ?? data.targetPatch);
    if (patch) patches.set(patch, [...(patches.get(patch) ?? []), key]);
    manifests[key] = [
      `source=${clean(source.id ?? source.dataset ?? source.repository) || 'unknown'}`,
      `patch=${clean(data.gamePatch ?? data.patch ?? data.targetPatch) || 'unknown'}`,
      `dataset=${clean(data.sourceVersion ?? data.dataVersion ?? source.version ?? report.version ?? data.version) || 'unknown'}`,
      `snapshot=${clean(data.snapshotVersion) || 'unknown'}`,
      `revision=${clean(source.revision ?? data.sourceRevision ?? data.sourceCommit ?? report.revision) || 'unknown'}`,
      `commit=${clean(data.sourceCommit ?? data.sourceRevision) || 'unknown'}`,
      `uniqueDetails=${clean(source.uniqueDetailsId) || 'none'}@${clean(source.uniqueDetailsVersion) || 'unknown'}:${clean(source.uniqueDetailsRevision) || 'unknown'}`,
      `retrieved=${clean(data.retrievedAt ?? data.retrievedOn) || 'unknown'}`,
      `sha256=${clean(data.sourceSha256) || 'not supplied'}`,
    ].join(';');
    if (!Object.keys(data).length) issues.push(`Missing source family: ${key}`);
  }
  if (patches.size > 1) {
    issues.push(
      'Incompatible game patches · ' +
        [...patches].map(([name, keys]) => name + ' (' + keys.join(', ') + ')').join(' / ') +
        '. No cross-snapshot rules were loaded.',
    );
    flushMalformed();
    return { entities: [], issues, manifest: manifests, revision: 'incompatible' };
  }
  const manifest = (key: string): string => manifests[key] ?? 'unknown';
  const grantIndex = equipmentGrants(arr(skills.gems).map(object));
  const baseRowsById = new Map(
    arr(items.bases)
      .map(object)
      .filter((row) => clean(row.id))
      .map((row) => [clean(row.id), row]),
  );
  const verifiedSocketClass = (row: Row | undefined, owner: string): string | undefined => {
    if (!row) return;
    const id = clean(row.id),
      itemClass = clean(row.itemClass);
    if (!id || !itemClass || !Object.hasOwn(row, 'implicit')) return;
    if (!Array.isArray(row.implicit)) {
      malformedSource(
        'items',
        `${owner} implicit must be an array before socket target class verification.`,
      );
      return;
    }
    const implicit: BaseRecord['implicit'][number][] = [];
    for (let i = 0; i < row.implicit.length; i++) {
      const line = row.implicit[i];
      if (!isRecord(line) || !clean(line.id)) {
        malformedSource(
          'items',
          `${owner} implicit[${i}] must be an object with a source ID before socket target class verification.`,
        );
        return;
      }
      implicit.push({ id: clean(line.id) } as BaseRecord['implicit'][number]);
    }
    const sourceBase = { id, itemClass, implicit } as unknown as BaseRecord;
    const target = socketTargetClass(sourceBase);
    return target !== itemClass ? target : undefined;
  };
  const addItem = (row: Row, kind: 'unique' | 'base' | 'affix') => {
    const rawId = clean(row.id);
    if (!rawId) {
      issues.push(`${kind}: missing id`);
      return;
    }
    const variants: (Row | undefined)[] =
      kind === 'unique' && arr(row.variants).length ? arr(row.variants).map(object) : [undefined];
    for (const variant of variants) {
      const isCurrent = kind !== 'unique' || !variant || clean(variant.id) === clean(row.variantId);
      // poe2-items emits variants with an empty implicit list. It adds the pinned
      // base implicits to the current row only. Never backport these to legacy.
      const implicit = arr(variant?.implicit).length
        ? arr(variant?.implicit)
        : isCurrent
          ? arr(row.implicit)
          : [];
      const rawLines =
        kind === 'unique'
          ? itemClauses(
              (variant ? arr(variant.explicit) : arr(row.explicit)).map(object),
              implicit.map(object),
            )
          : kind === 'affix'
            ? [row]
            : [...arr(row.implicit)];
      const prepared: Row[] = [];
      for (let i = 0; i < rawLines.length; i++) {
        const first = object(rawLines[i]),
          next = object(rawLines[i + 1]),
          text = clean(first.text),
          nextText = clean(next.text);
        // PoB splits Yoke's single payoff at a deterministic grammatical boundary. Keep both IDs.
        if (
          kind === 'unique' &&
          /^Enemies take \([\d-]+\)% increased Damage for each Elemental Ailment type among$/.test(
            text,
          ) &&
          /^your Ailments on them$/.test(nextText)
        ) {
          prepared.push({
            ...first,
            text: `${text} ${nextText}`,
            original: `${text} | ${nextText}`,
            sourceIds: [clean(first.id), clean(next.id)],
            stats: [...arr(first.stats), ...arr(next.stats)],
          });
          i++;
          continue;
        }
        prepared.push(first);
      }
      const cs: Clause[] = prepared
        .map((x, i) =>
          clause(
            clean(x.id) || `${rawId}:${i}`,
            clean(x.text),
            strings(x.sourceIds).length ? strings(x.sourceIds) : [clean(x.id) || `${rawId}:${i}`],
            statsRecord(x.stats),
            {
              ...(structuredRanges(x.stats).length ? { ranges: structuredRanges(x.stats) } : {}),
              ...(clean(x.source) ? { definition: clean(x.source) } : {}),
              ...(clean(x.original) ? { original: clean(x.original) } : {}),
              ...(/^Implicits:\s*\d+$/i.test(clean(x.text)) ? { noise: true } : {}),
            },
          ),
        )
        .filter((x) => x.text);
      const itemSlot = clean(row.itemClass || row.category);
      const tags = [...strings(row.tags), ...(itemSlot ? [itemSlot] : [])]
        .map(normalize)
        .filter(Boolean);
      for (const c of cs)
        if (c.text === clean(row.baseType) || /^[A-Za-z0-9]+Implicit[A-Za-z0-9]+$/.test(c.text))
          c.noise = true;
      const grant = grantIndex.bind(rawId, cs, strings(row.skillsGranted), isCurrent);
      const level = [row.requiredLevel, object(row.requirements).level, row.level].find(
        (v): v is number => typeof v === 'number' && Number.isFinite(v),
      );
      const weapon =
        kind !== 'affix' &&
        !/^Heist/i.test(itemSlot) &&
        (strings(row.allowedSlots).includes('main-hand') ||
          /^(?:(?:One|Two) Hand )?(?:Mace|Sword|Axe|Bow|Warstaff|Wand|Staff|Spear|Sceptre|Flail|Crossbow|Quarterstaff|Talisman)$/i.test(
            itemSlot,
          ));
      const socketBase =
        kind === 'base' ? row : kind === 'unique' ? baseRowsById.get(clean(row.baseId)) : undefined;
      const socketClass =
        kind === 'base' || kind === 'unique'
          ? verifiedSocketClass(socketBase, kind === 'base' ? rawId : clean(row.baseId) || rawId)
          : undefined;
      if (kind === 'base' && arr(row.modPoolLinks).length) {
        const id = rawId + ':modifier-pool';
        cs.push(
          clause(id, 'Modifier pool for ' + clean(row.name) + '.', [rawId + '#modPoolLinks']),
        );
      }
      if (kind === 'base' && itemSlot === 'Body Armour' && row.rarity === 'Normal')
        cs.push(clause(rawId + ':armour', 'Equipment definition: Normal Body Armour.', [rawId]));
      if (
        !weapon &&
        strings(row.allowedSlots).includes('off-hand') &&
        ['Targe', 'Buckler', 'TowerShield', 'CrestShield'].includes(itemSlot)
      )
        cs.push(
          clause(rawId + ':off-hand', 'Equipment definition: off-hand ' + itemSlot + '.', [rawId]),
        );
      if (weapon)
        cs.push(
          clause(
            `${rawId}:${variant?.id ?? 'base'}:identity`,
            `Equipment definition: weapon slot ${itemSlot}.`,
            [clean(row.baseId) || rawId],
          ),
        );
      entities.push(
        entity(
          kind,
          rawId,
          clean(row.name),
          kind === 'affix' ? 'items/items.json#mods' : 'items/items.json',
          manifest('items'),
          {
            ...(variant ? { variant: clean(variant.label) } : {}),
            family: kind === 'unique' ? rawId : clean(row.family),
            types: strings([row.itemClass, row.category, row.baseType]),
            tags,
            ...(itemSlot ? { slot: itemSlot } : {}),
            ...(kind === 'base'
              ? {
                  sourceTags: strings(row.tags),
                  modPoolLinks: poolLinks(row.modPoolLinks, issues, rawId) ?? [],
                }
              : {}),
            ...(socketClass ? { socketClass } : {}),
            ...(kind === 'affix'
              ? {
                  affixType: clean(row.affixType),
                  spawnWeights: weights(row.spawnWeights, issues, rawId) ?? [],
                }
              : {}),
            ...(weapon ? { weapon: handClass(itemSlot, tags) } : {}),
            ...(clean(row.rarity) ? { rarity: clean(row.rarity) } : {}),
            ...(level !== undefined ? { level } : {}),
            ...(kind === 'base' &&
            typeof row.dropLevel === 'number' &&
            Number.isFinite(row.dropLevel)
              ? { dropLevel: row.dropLevel }
              : {}),
            ...(kind === 'base' && clean(row.availability)
              ? { availability: clean(row.availability) }
              : {}),
            requirements: nums(row.requirements),
            baseStats: nums(row.baseStats),
            allowedSlots: strings(row.allowedSlots),
            grants: grant.grants,
            ...(grant.issues.length ? { issues: grant.issues } : {}),
            ...(clean(row.icon) ? { icon: clean(row.icon) } : {}),
            selectable: isCurrent,
          },
          cs,
          kind === 'unique' ? `@${clean(variant?.id) || 'unversioned'}` : '',
        ),
      );
    }
  };
  for (const row of arr(items.uniques)) {
    if (++processed % 128 === 0) yield;
    addItem(object(row), 'unique');
  }
  for (const row of arr(items.bases)) {
    if (++processed % 128 === 0) yield;
    addItem(object(row), 'base');
  }
  for (const row of arr(items.mods)) {
    if (++processed % 128 === 0) yield;
    addItem(object(row), 'affix');
  }
  for (const gemValue of arr(skills.gems)) {
    if (++processed % 16 === 0) yield;
    const gem = object(gemValue),
      rawId = clean(gem.id);
    if (!rawId) {
      issues.push('skill: missing id');
      continue;
    }
    const kind: Kind = gem.gemType === 'support' ? 'support' : 'skill',
      cs: Clause[] = [];
    const defs = arr(gem.skillDefinitions);
    const definitions: NonNullable<Entity['definitions']> = [];
    for (const definitionValue of defs) {
      const definition = object(definitionValue),
        defId = clean(definition.id) || rawId;
      const details: NonNullable<Entity['definitions']>[number] = {
        id: defId,
        types: strings(definition.types),
        weapons: strings(definition.weaponRestrictions),
        levels: [],
        ...(typeof definition.manuallyCasted === 'boolean'
          ? { manual: definition.manuallyCasted }
          : {}),
      };
      definitions.push(details);
      if (clean(definition.description))
        cs.push(
          clause(
            `${rawId}:${defId}:description`,
            clean(definition.description),
            [defId],
            {},
            { definition: defId },
          ),
        );
      for (const setValue of arr(definition.statSets)) {
        const set = object(setValue),
          part = clean(set.id);
        for (const key of ['qualityLines', 'alternateQualityLines']) {
          for (const entry of arr(set[key])) {
            const line = object(entry);
            if (clean(line.text))
              cs.push(
                clause(
                  `${rawId}:${defId}:${part}:${key}:${cs.length}`,
                  clean(line.text),
                  strings(line.sourceIds).length ? strings(line.sourceIds) : [defId],
                  statsRecord(line.valuesById),
                  { definition: defId, part, quality: key },
                ),
              );
          }
        }
        for (const line of arr(set.staticLines)) {
          const l = object(line);
          const t = clean(l.text);
          if (t)
            cs.push(
              clause(
                `${rawId}:${defId}:${part}:static:${cs.length}`,
                t,
                strings(l.sourceIds).length ? strings(l.sourceIds) : [defId],
                statsRecord(l.valuesById),
                { definition: defId, part },
              ),
            );
        }
        for (const levelValue of arr(set.levels)) {
          const level = object(levelValue);
          const timing = {
            ...(typeof level.cooldownMs === 'number' &&
            Number.isFinite(level.cooldownMs) &&
            level.cooldownMs >= 0
              ? { cooldownMs: level.cooldownMs }
              : {}),
            ...(typeof level.storedUses === 'number' &&
            Number.isInteger(level.storedUses) &&
            level.storedUses > 0
              ? { storedUses: level.storedUses }
              : {}),
          };
          const spirit = object(level.reservations).spirit,
            mana = object(level.costs).Mana;
          if (typeof level.level === 'number' && Number.isInteger(level.level))
            details.levels.push({
              part,
              level: level.level,
              ...timing,
              ...(typeof spirit === 'number' && Number.isFinite(spirit) && spirit >= 0
                ? { spirit }
                : {}),
              ...(typeof mana === 'number' && Number.isFinite(mana) && mana >= 0 ? { mana } : {}),
              ...(typeof level.requiredLevel === 'number' && Number.isFinite(level.requiredLevel)
                ? { requiredLevel: level.requiredLevel }
                : {}),
            });
          for (const line of arr(level.statLines)) {
            const l = object(line);
            const t = clean(l.text);
            if (t)
              cs.push(
                clause(
                  `${rawId}:${defId}:${part}:level${level.level}:${cs.length}`,
                  t,
                  strings(l.sourceIds).length ? strings(l.sourceIds) : [defId],
                  statsRecord(l.valuesById),
                  {
                    definition: defId,
                    part,
                    ...timing,
                    ...(typeof level.level === 'number' ? { level: level.level } : {}),
                  },
                ),
              );
          }
        }
      }
      // Delivery is a separately labeled identity fact. It records only source-defined delivery metadata.
      const delivery = [
        ...strings(definition.types),
        ...strings(definition.weaponRestrictions).map((x) => `weapon restriction ${x}`),
        ...(typeof definition.manuallyCasted === 'boolean'
          ? [definition.manuallyCasted ? 'manually cast' : 'not manually cast']
          : []),
      ];
      if (typeof definition.castTimeMs === 'number')
        delivery.push(`base cast time ${definition.castTimeMs} ms`);
      if (delivery.length)
        cs.push(
          clause(
            `${rawId}:${defId}:identity`,
            `Delivery definition: ${delivery.join(', ')}.`,
            [defId],
            {},
            { definition: defId },
          ),
        );
    }
    if (defs.length < arr(gem.grantIds ?? gem.grants).length)
      issues.push(`${rawId}: grant IDs have no delivered skill definition`);
    const primary =
      defs.map(object).find((definition) => definition.primary === true) ?? object(defs[0]);
    const support = object(defs.map(object).find((def) => !!def.supportRules)?.supportRules);
    const requiredLevels = arr(primary.statSets).flatMap((setValue) =>
      arr(object(setValue).levels)
        .map((levelValue) => object(levelValue).requiredLevel)
        .filter((value): value is number => typeof value === 'number'),
    );
    entities.push(
      entity(
        kind,
        rawId,
        clean(gem.name),
        'skills/data.json',
        manifest('skills'),
        {
          definitions,
          ...(kind === 'skill' && typeof gem.craftingLevel === 'number'
            ? {
                acquisition:
                  gem.craftingLevel > 0
                    ? 'craftable'
                    : grantIndex.equipment.has(rawId)
                      ? 'equipment'
                      : 'unverified',
              }
            : {}),
          ...(Object.keys(support).length
            ? {
                support: {
                  allowed: strings(support.allowedTypes),
                  excluded: strings(support.excludedTypes),
                  added: strings(support.addedTypes),
                  ...(typeof support.costMultiplier === 'number'
                    ? { multiplier: support.costMultiplier }
                    : {}),
                },
              }
            : {}),
          types: strings(primary.types),
          tags: [...strings(gem.tags), ...strings(gem.tagLabels)].map(normalize).filter(Boolean),
          selectable: gem.selectable === true,
          ...(clean(primary.id) ? { primaryDefinition: clean(primary.id) } : {}),
          ...(typeof primary.manuallyCasted === 'boolean'
            ? { manual: primary.manuallyCasted }
            : {}),
          weapons: strings(primary.weaponRestrictions).length
            ? strings(primary.weaponRestrictions)
            : clean(object(gem.card).weapons).split(/,\s*/).filter(Boolean),
          allowedSlots: strings(gem.allowedSlots),
          incompatible: strings(gem.incompatibleSupportIds),
          grants: strings(gem.grantIds ?? gem.grants),
          ...(requiredLevels.length ? { level: Math.min(...requiredLevels) } : {}),
          ...(clean(gem.icon) ? { icon: clean(gem.icon) } : {}),
        },
        cs,
      ),
    );
  }
  const treeNodes = Array.isArray(tree.nodes) ? tree.nodes : Object.values(object(tree.nodes));
  const treeJewelSlotIds = new Set(strings(tree.jewelSlots));
  for (const rowValue of treeNodes) {
    if (++processed % 128 === 0) yield;
    const row = object(rowValue),
      rawId = clean(row.id);
    if (!rawId) {
      issues.push('passive: missing id');
      continue;
    }
    const name = clean(row.name) || rawId,
      texts = [...strings(row.stats), ...strings(row.description)];
    const cs = texts.map((t, i) => clause(`${rawId}:${i}`, t, [rawId]));
    if (
      row.isJewelSocket === true &&
      row.type === 'jewelSocket' &&
      (name === '[Jewel] Socket' || name === 'Jewel Socket') &&
      strings(row.stats).length === 0 &&
      !clean(row.ascendancyName)
    ) {
      const sourceId = clean(row.sourceId);
      if (treeJewelSlotIds.has(rawId) && sourceId)
        cs.push(
          clause(
            `${rawId}:jewel-socket`,
            'Passive definition: Jewel Socket.',
            [sourceId, rawId],
            {},
            { definition: 'identity:jewel-socket' },
          ),
        );
    }
    const grants: string[] = [];
    const skill = object(row.skill);
    const typeLine = clean(skill.typeLine);
    for (const tabValue of arr(skill.gemTabs))
      for (const pageValue of arr(object(tabValue).pages))
        for (const stat of strings(object(pageValue).stats)) {
          cs.push(
            clause(
              `${rawId}:granted:${typeLine}:${cs.length}`,
              stat,
              [`${rawId}:granted:${typeLine}`],
              {},
              { definition: `granted:${typeLine}` },
            ),
          );
          if (typeLine && !grants.includes(typeLine)) grants.push(typeLine);
        }
    const variants = arr(row.variantEffects)
      .map((effectValue) => {
        const effect = object(effectValue),
          effectId = String(effect.effectId ?? effect.id ?? 'unknown');
        const effectClauses = strings(effect.stats).map((text, i) =>
          clause(
            `${rawId}:variant:${effectId}:${i}`,
            text,
            [`${rawId}:variant:${effectId}`],
            {},
            { definition: `variant:${effectId}` },
          ),
        );
        if (!effectClauses.length && clean(effect.text))
          effectClauses.push(
            clause(
              `${rawId}:variant:${effectId}:0`,
              clean(effect.text),
              [`${rawId}:variant:${effectId}`],
              {},
              { definition: `variant:${effectId}` },
            ),
          );
        return { effectId, clauses: effectClauses, name: clean(effect.skillName) };
      })
      .filter((effect) => effect.clauses.length);
    const tags = [
      ...strings(row.tags),
      ...(row.isMastery ? ['mastery'] : []),
      ...(row.isNotable ? ['notable'] : []),
      ...(row.isKeystone ? ['keystone'] : []),
      ...(row.isMultipleChoiceOption ? ['choice option'] : []),
      ...(row.isFree && /^Weapon Mastery:/i.test(name) ? ['weapon mastery'] : []),
    ].map(normalize);
    const common: Partial<Entity> = {
      types: strings(row.type),
      tags,
      links: strings(row.links),
      free: row.isFree === true,
      selectable: true,
      ...(clean(row.className) ? { className: clean(row.className) } : {}),
      ...(clean(row.ascendancyName) ? { ascendancy: clean(row.ascendancyName) } : {}),
      ...(clean(row.multipleChoiceParent) ? { choice: clean(row.multipleChoiceParent) } : {}),
      ...(grants.length ? { grants } : {}),
      ...(clean(row.icon) ? { icon: clean(row.icon) } : {}),
    };
    entities.push(
      entity(
        'passive',
        rawId,
        name,
        'tree/tree.json',
        manifest('tree'),
        { ...common, family: rawId },
        cs,
      ),
    );
    for (const effect of variants) {
      const label =
        effect.name ||
        effect.clauses
          .map((c) => c.text)
          .join(' · ')
          .slice(0, 120) ||
        effect.effectId;
      entities.push(
        entity(
          'passive',
          rawId,
          name,
          'tree/tree.json',
          manifest('tree'),
          {
            ...common,
            family: rawId,
            variant: label,
            choice: clean(row.multipleChoiceParent) || rawId,
          },
          effect.clauses,
          `@${effect.effectId}`,
        ),
      );
    }
  }
  for (const augValue of arr(augments.entries)) {
    const row = object(augValue),
      rawId = clean(row.id);
    if (!rawId) {
      issues.push('augment: missing id');
      continue;
    }
    const cs: Clause[] = [];
    for (const targetValue of arr(row.targets)) {
      const target = object(targetValue),
        slot = clean(target.category);
      for (const [label, value] of [
        ['effect', target.effects],
        ['bonded', target.bonded],
      ] as const)
        for (const line of strings(value))
          cs.push(
            clause(
              `${rawId}:${slot}:${label}:${cs.length}`,
              line,
              [rawId],
              {},
              { definition: `${label}:${slot}` },
            ),
          );
    }
    entities.push(
      entity(
        'augment',
        rawId,
        clean(row.name),
        'augments/index.json',
        manifest('augments'),
        {
          ...(clean(row.icon) ? { icon: clean(row.icon) } : {}),
          ...(clean(row.type) ? { slot: clean(row.type) } : {}),
          ...(typeof row.level === 'number' ? { level: row.level } : {}),
          tags: arr(row.targets)
            .map((x) => normalize(clean(object(x).category)))
            .filter(Boolean),
        },
        cs,
      ),
    );
  }
  for (const clsValue of arr(character.classes)) {
    const row = object(clsValue),
      name = clean(row.name);
    if (!name) continue;
    entities.push(
      entity(
        'class',
        name,
        name,
        'character/classes.json',
        manifest('character'),
        { className: name, tags: ['class'], grants: strings(row.ascendancies) },
        [],
      ),
    );
    for (const ascValue of arr(row.ascendancies)) {
      const asc = object(ascValue),
        ascName = clean(asc.name);
      if (ascName)
        entities.push(
          entity(
            'ascendancy',
            `${name}:${ascName}`,
            ascName,
            'character/classes.json',
            manifest('character'),
            { className: name, ascendancy: ascName, tags: ['ascendancy'] },
            [],
          ),
        );
    }
  }
  for (const termValue of arr(theory.terms)) {
    const row = object(termValue),
      rawId = clean(row.id);
    if (!rawId) {
      issues.push('term: missing id');
      continue;
    }
    const kind: Kind = 'term';
    entities.push(
      entity(
        kind,
        rawId,
        clean(row.name),
        'theory/index.json',
        manifest('theory'),
        { types: [clean(row.category)].filter(Boolean), tags: strings(row.aliases).map(normalize) },
        clean(row.definition)
          ? [
              clause(
                `${rawId}:definition`,
                clean(row.definition),
                arr(row.sourceRefs)
                  .map((r) => clean(object(r).recordId))
                  .filter(Boolean),
              ),
            ]
          : [],
      ),
    );
  }
  yield;
  attachInstillationEvidence(treeNodes.map(object), entities, issues);
  yield;
  flushMalformed();
  entities.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const revision = yield* catalogRevision(entities, manifests);
  return { entities, revision, issues, manifest: manifests };
}

export function* catalogRevision(
  entities: readonly Entity[],
  manifests: Catalog['manifest'],
): Generator<void, string> {
  // Stream the canonical JSON in record-sized chunks. Two 32-bit words keep
  // the FNV-1a revision stable without a large allocation on every character.
  let hi = 0xcbf29ce4,
    lo = 0x84222325;
  function append(value: string) {
    for (let i = 0; i < value.length; i++) {
      const x = (lo ^ value.charCodeAt(i)) >>> 0;
      const product = x * 435;
      hi = (Math.imul(hi, 435) + (x << 8) + Math.floor(product / 4294967296)) >>> 0;
      lo = product >>> 0;
    }
  }
  append('{"manifests":' + JSON.stringify(manifests) + ',"entities":[');
  for (let i = 0; i < entities.length; i++) {
    if (i % 48 === 0) yield;
    append((i ? ',' : '') + JSON.stringify(entities[i]));
  }
  append(']}');
  return 'fnv1a64-' + hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}
