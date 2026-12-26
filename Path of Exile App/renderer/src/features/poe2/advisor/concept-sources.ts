import { EQUIPMENT_SLOTS, getEquippedItem, itemStableId } from '../character-model.ts';
import type { SkillStatLine } from '../skills-types.ts';
import type { ItemRecord, Poe2ReferenceData, SkillRecord, TreeNode } from '../theory-data.ts';
import type { Build } from '../platform.ts';

export type ConceptEvidence = {
  id: string;
  name: string;
  lines: string[];
  kind: 'item' | 'skill' | 'passive';
  item?: ItemRecord;
  warning?: string;
};
export const clean = (line: string) =>
  line
    .replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

function nodeRecords(data: Poe2ReferenceData): TreeNode[] {
  const source = data.tree?.nodes;
  if (Array.isArray(source)) return source.filter((row) => typeof row?.id === 'string');
  if (source && typeof source === 'object')
    return Object.entries(source).map(([id, row]) => ({ ...row, id }));
  return [];
}

export function sourceLines(item: ItemRecord): string[] {
  const mods = [...(item.implicit ?? []), ...(item.explicit ?? [])];
  const lines = mods.map((row) => clean(String(row.text ?? row.name ?? ''))).filter(Boolean);
  // The pinned Yoke clause is split across two adjacent explicit records.
  const joined: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (
      /^Enemies take .* increased Damage for each Elemental Ailment type among$/i.test(line) &&
      /^your Ailments on them$/i.test(lines[index + 1] ?? '')
    ) {
      joined.push(line + ' ' + lines[index + 1]);
      index += 1;
    } else if (!/^Implicits:\s*\d+$/i.test(line)) joined.push(line);
  }
  return [...new Set(joined)];
}

function hasCatalogVariants(item: ItemRecord) {
  return (
    !!item.variantId || !!item.variant || (Array.isArray(item.variants) && item.variants.length > 0)
  );
}

function exactCatalogVariant(item: ItemRecord, variant: string | undefined) {
  const variants = Array.isArray(item.variants)
    ? item.variants.filter(
        (value): value is Record<string, unknown> =>
          !!value && typeof value === 'object' && !Array.isArray(value),
      )
    : [];
  if (variant === undefined) return !hasCatalogVariants(item);
  if (item.variantId) return item.variantId === variant;
  if (variant === 'unversioned') return variants.length === 0 && !item.variant;
  const selected = variants.find((value) => String(value.id ?? value.variantId ?? '') === variant);
  // Some pinned snapshots expose only a Current-labeled variant. Its identity
  // is usable for the current concept but cannot stand in for a historical one.
  return !!selected && typeof selected.label === 'string' && /\bcurrent\b/i.test(selected.label);
}

/** Do not walk arbitrary item payloads for IDs. Only equipped slots in this set count.
 * A saved item with a different variant must never inherit the current clauses. */
export function equippedPieces(build: Build, catalog: ItemRecord[] = []): ConceptEvidence[] {
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  return EQUIPMENT_SLOTS.flatMap(({ key }): ConceptEvidence[] => {
    const item = getEquippedItem(build, key, set);
    if (!item) return [];
    const id = itemStableId(item);
    const savedVariantId = typeof item.variantId === 'string' ? item.variantId : undefined;
    const savedVariant = typeof item.variant === 'string' ? item.variant : undefined;
    const source = catalog.find((row) => row.id === id);
    const stored = Array.isArray(item.explicit) || Array.isArray(item.implicit);
    const compatible =
      source &&
      exactCatalogVariant(source, savedVariantId) &&
      (!savedVariant || source.variant === savedVariant);
    const original = stored ? (item as unknown as ItemRecord) : compatible ? source : undefined;
    const ambiguous = !!source && hasCatalogVariants(source) && !savedVariantId;
    if (!original)
      return [
        {
          id,
          name: String(item.name ?? id),
          lines: [],
          kind: 'item' as const,
          item: item as unknown as ItemRecord,
          warning: source
            ? (item.name ?? id) +
              ' has a versioned catalog record but no saved variant identity. Current catalog clauses were omitted.'
            : (item.name ?? id) + ' has no exact catalog source. Catalog clauses were omitted.',
        },
      ];
    const current = {
      ...original,
      id,
      name: String(item.name ?? source?.name ?? id),
    } as ItemRecord;
    return [
      {
        id,
        name: current.name,
        lines: sourceLines(current),
        kind: 'item' as const,
        item: current,
        ...(ambiguous
          ? {
              warning:
                current.name +
                ' has no saved variant identity. Only stored explicit and implicit clauses are used.',
            }
          : {}),
      },
    ];
  });
}

export function conceptPieces(
  build: Build,
  data: Poe2ReferenceData,
  pieces: string[] = [],
): ConceptEvidence[] {
  const items = data.catalog?.uniques ?? [];
  const result = equippedPieces(build, items);
  const isEquipped = (id: string) => {
    const marker = id.lastIndexOf('@');
    const itemId = marker < 0 ? id : id.slice(0, marker);
    const variant = marker < 0 ? undefined : id.slice(marker + 1);
    return result.some((row) => row.id === itemId && (!variant || row.item?.variantId === variant));
  };
  const selected = new Set(pieces.filter((id) => !isEquipped(id)));
  if (selected.size) {
    const allItems = [...items, ...(data.catalog?.bases ?? [])];
    for (const rawId of [...selected]) {
      const marker = rawId.lastIndexOf('@');
      const itemId = marker < 0 ? rawId : rawId.slice(0, marker);
      const variant = marker < 0 ? undefined : rawId.slice(marker + 1);
      const item = allItems.find((row) => row.id === itemId);
      if (!item) continue;
      const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
      const exact =
        variant === undefined
          ? !hasVariants && !item.variantId
          : item.variantId === variant ||
            (variant === 'unversioned' && !hasVariants && !item.variantId);
      if (!exact) continue;
      selected.delete(rawId);
      result.push({
        id: rawId,
        name: item.name + (variant && variant !== 'unversioned' ? ' · ' + variant : ''),
        kind: 'item',
        item,
        lines: sourceLines(item),
      });
    }
    for (const skill of data.skills?.gems ?? [])
      if (selected.delete(skill.id))
        result.push({
          id: skill.id,
          name: skill.name,
          kind: 'skill',
          lines: skill.kind === 'support' ? supportSourceLines(skill) : [],
        });
    if (selected.size) {
      const nodes = nodeRecords(data);
      for (const rawId of [...selected]) {
        const marker = rawId.lastIndexOf('@');
        const nodeId = marker < 0 ? rawId : rawId.slice(0, marker);
        const effectId = marker < 0 ? undefined : rawId.slice(marker + 1);
        const node = nodes.find((row) => row.id === nodeId);
        if (!node) continue;
        let lines: string[] | undefined;
        if (effectId) {
          const variants = Array.isArray(node.variantEffects)
            ? node.variantEffects.filter(
                (row): row is Record<string, unknown> =>
                  !!row && typeof row === 'object' && !Array.isArray(row),
              )
            : [];
          const effect = variants.find((row) => String(row.effectId) === effectId);
          if (effect && Array.isArray(effect.stats))
            lines = effect.stats
              .filter((line): line is string => typeof line === 'string')
              .map(clean);
        } else if (!Array.isArray(node.variantEffects) || node.variantEffects.length === 0)
          lines = (node.stats ?? []).map(clean);
        if (!lines) continue;
        selected.delete(rawId);
        result.push({ id: rawId, name: node.name ?? nodeId, kind: 'passive', lines });
      }
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
}

export function unresolvedPieceIds(data: Poe2ReferenceData, pieces: string[]) {
  const known = new Set(conceptPieces({}, data, pieces).map((piece) => piece.id));
  return [...new Set(pieces.filter((id) => !known.has(id)))].sort();
}

export function supportRows(
  support: SkillRecord,
  level = 1,
  statSetId?: string,
  quality = 0,
): SkillStatLine[] {
  const grants = support.skillDefinitions.filter((row) => row.supportRules);
  if (grants.length !== 1) return [];
  const grant = grants[0]!;
  const set = statSetId
    ? grant.statSets.find((row) => row.id === statSetId)
    : grant.statSets.length === 1
      ? grant.statSets[0]
      : undefined;
  const levelRow = set?.levels.find((row) => row.level === level);
  if (!set || !levelRow) return [];
  return [
    ...(set.staticLines ?? []),
    ...levelRow.statLines,
    ...(quality > 0 ? set.qualityLines : []),
  ];
}

export function supportSourceLines(
  support: SkillRecord,
  level = 1,
  statSetId?: string,
  quality = 0,
) {
  return supportRows(support, level, statSetId, quality).map((row) => clean(row.text));
}
