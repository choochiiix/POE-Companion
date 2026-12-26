import type { Poe2ReferenceData, TreeNode } from '../theory-data.ts';
import type { CardRef, Kind } from '../canvas/types.ts';
import type { ResearchBoard } from '../interaction-map/research-model.ts';

export const transferKinds = [
  'unique',
  'base',
  'affix',
  'skill',
  'support',
  'passive',
  'class',
  'ascendancy',
  'augment',
  'term',
  'grant',
] as const;
export const transferPageSize = 200;
export const maxCanvasTransfer = 80;
export const maxResearchTransfer = 150;
type PieceKind = (typeof transferKinds)[number];
export type ResolvedPiece = { id: string; label: string; card?: CardRef; reason?: string };
export function referenceBatch(ids: string[], page: number) {
  const uniqueIds = [...new Set(ids)];
  const pages = Math.max(1, Math.ceil(uniqueIds.length / transferPageSize));
  const pageIndex = Math.min(pages - 1, Math.max(0, Math.floor(page)));
  return {
    ids: uniqueIds.slice(pageIndex * transferPageSize, (pageIndex + 1) * transferPageSize),
    total: uniqueIds.length,
    pages,
    pageIndex,
  };
}
const invalidId = (id: string) => ({
  id,
  label: id.slice(0, 160),
  reason: 'Reference is not a valid namespaced identifier.',
});
function referenceTreeNodes(data: Poe2ReferenceData): TreeNode[] {
  const value = data.tree?.nodes;
  if (Array.isArray(value)) return value.filter((row) => typeof row?.id === 'string');
  if (value && typeof value === 'object')
    return Object.entries(value).map(([id, row]) => ({ ...row, id }));
  return [];
}

function itemVariant(data: Poe2ReferenceData, kind: PieceKind, rawId: string) {
  const marker = rawId.lastIndexOf('@');
  const itemId = marker < 0 ? rawId : rawId.slice(0, marker);
  const variantId = marker < 0 ? undefined : rawId.slice(marker + 1);
  const records = kind === 'unique' ? (data.catalog?.uniques ?? []) : (data.catalog?.bases ?? []);
  const record = records.find((item) => item.id === itemId || item.id === `${kind}:${itemId}`);
  if (!record) return undefined;
  const variants = Array.isArray(record.variants)
    ? record.variants.filter(
        (value): value is Record<string, unknown> =>
          !!value && typeof value === 'object' && !Array.isArray(value),
      )
    : [];
  if (variantId === undefined) return variants.length ? undefined : { record, variantLabel: '' };
  if (variantId === 'unversioned')
    return variants.length ? undefined : { record, variantLabel: '' };
  if (record.variantId === variantId) {
    const label = typeof record.variant === 'string' ? record.variant : variantId;
    return { record, variantLabel: label.slice(0, 100) };
  }
  const variant = variants.find((value) => value.id === variantId || value.variantId === variantId);
  if (!variant) return undefined;
  const variantLabel = typeof variant.label === 'string' ? variant.label.slice(0, 100) : variantId;
  if (record.variantId && record.variantId !== variantId)
    return {
      record,
      variantLabel,
      reason: 'This historical or inactive item variant cannot be staged as the current item.',
    };
  if (!record.variantId && !/\bcurrent\b/iu.test(variantLabel))
    return {
      record,
      variantLabel,
      reason:
        'The selected item variant is not identified as current and cannot be staged as current.',
    };
  return { record, variantLabel };
}

/** Resolve exact canonical IDs. Variant-bearing item references must match a local variant record. */
export function resolveConceptPiece(id: string, data: Poe2ReferenceData): ResolvedPiece {
  const split = id.indexOf(':');
  if (split < 1 || split > 24 || id.length > 420) return invalidId(id);
  const kind = id.slice(0, split) as PieceKind;
  const rawId = id.slice(split + 1);
  if (!transferKinds.includes(kind) || !rawId || /[\u0000-\u001f]/u.test(rawId))
    return { ...invalidId(id), reason: 'Reference kind or identity is invalid.' };
  const skills = data.skills?.gems ?? [];
  const nodes = referenceTreeNodes(data);
  const terms = data.theory?.terms ?? [];
  let label = rawId;
  let cardKind: Kind | undefined;
  let sourceId = rawId;
  if (kind === 'skill' || kind === 'support') {
    const record = skills.find((row) => row.id === rawId);
    if (record) {
      label = record.name;
      cardKind = kind === 'support' || record.kind === 'support' ? 'support' : 'skill';
    }
  } else if (kind === 'grant') {
    const record = skills.find((row) => row.grantIds.includes(rawId));
    if (record) {
      label = record.name;
      sourceId = record.id;
      cardKind = record.kind === 'support' ? 'support' : 'skill';
    }
  } else if (kind === 'unique' || kind === 'base') {
    const resolved = itemVariant(data, kind, rawId);
    if (resolved) {
      label = resolved.record.name + (resolved.variantLabel ? ` · ${resolved.variantLabel}` : '');
      if (resolved.reason) return { id, label, reason: resolved.reason };
      sourceId = resolved.record.id;
      cardKind = kind;
    }
  } else if (kind === 'affix' || kind === 'augment') {
    return {
      id,
      label,
      reason: 'This source family is not represented by the current Canvas card contract.',
    };
  } else if (kind === 'passive' || kind === 'class' || kind === 'ascendancy') {
    const marker = rawId.lastIndexOf('@');
    const nodeId = marker < 0 ? rawId : rawId.slice(0, marker);
    const effectId = marker < 0 ? undefined : rawId.slice(marker + 1);
    const record = nodes.find((row) => row.id === nodeId);
    if (record && effectId) {
      const effects = Array.isArray(record.variantEffects)
        ? record.variantEffects.filter(
            (value): value is Record<string, unknown> =>
              !!value && typeof value === 'object' && !Array.isArray(value),
          )
        : [];
      const effect = effects.find((value) => String(value.effectId) === effectId);
      if (effect) {
        const stats = Array.isArray(effect.stats)
          ? effect.stats.filter((value): value is string => typeof value === 'string')
          : [];
        label = `${record.name ?? nodeId}${stats[0] ? ` · ${stats[0]}` : ` · effect ${effectId}`}`;
        sourceId = nodeId;
        cardKind = 'passive';
      }
    } else if (record && !effectId) {
      const hasVariants = Array.isArray(record.variantEffects) && record.variantEffects.length > 0;
      if (!hasVariants) {
        label = record.name ?? rawId;
        sourceId = nodeId;
        cardKind = 'passive';
      }
    }
  } else if (kind === 'term') {
    const record = terms.find((row) => row.id === rawId);
    if (record) {
      label = record.name;
      cardKind = 'mechanic';
    }
  }
  if (!cardKind)
    return {
      id,
      label,
      reason:
        'Reference is unavailable in the current local catalog or its exact variant cannot be resolved.',
    };
  return {
    id,
    label,
    card: { kind: cardKind, sourceId, title: label.slice(0, 200), note: `Theory reference: ${id}` },
  };
}

export function idsFromCanvasBoard(board: {
  nodes: Array<{ kind: string; sourceId: string; note?: string }>;
}): string[] {
  return [
    ...new Set(
      board.nodes.flatMap((node) => {
        const preserved = node.note?.match(/(?:^|\n)Theory reference: ([^\n]+)/u)?.[1];
        if (preserved) return [preserved];
        const kind = (
          {
            skill: 'skill',
            support: 'support',
            unique: 'unique',
            base: 'base',
            passive: 'passive',
            mechanic: 'term',
          } as Record<string, string>
        )[node.kind];
        return kind && node.sourceId ? [`${kind}:${node.sourceId}`] : [];
      }),
    ),
  ];
}

export function idsFromResearchBoard(board: ResearchBoard): string[] {
  return [
    ...new Set(
      board.pins.flatMap((pin) => {
        const targetKind = (
          {
            support: 'support',
            item: 'unique',
            passive: 'passive',
            ascendancy: 'ascendancy',
          } as const
        )[pin.branch];
        return [`skill:${pin.skillId}`, ...(targetKind ? [`${targetKind}:${pin.targetId}`] : [])];
      }),
    ),
  ];
}
