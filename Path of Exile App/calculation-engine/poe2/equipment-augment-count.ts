import type { Poe2Modifier } from './model.ts';

type Row = Record<string, unknown>;

function row(value: unknown): Row | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Row : undefined;
}

/**
 * Count socketed non-Idol augments in the supplied active equipment only.
 * The pinned augment catalog supplies types. Unknown IDs or types remain unresolved.
 */
export function countNonIdolEquipmentAugments(
  activeItems: readonly unknown[],
  augmentEntries: readonly unknown[] | undefined,
): { count: number; known: boolean } {
  const types = new Map<string, string>();
  const names = new Map<string, string | undefined>();
  for (const entry of augmentEntries ?? []) {
    const item = row(entry);
    if (typeof item?.id === 'string' && typeof item.type === 'string') types.set(item.id, item.type);
    if (typeof item?.name === 'string' && typeof item.type === 'string') {
      names.set(item.name, names.has(item.name) ? undefined : item.type);
    }
  }
  let count = 0;
  let known = true;
  function countType(type: string | undefined): void {
    if (type === 'Idol') return;
    if (type && ['Rune', 'Soul Core', 'Abyssal Eye', 'Congealed Mist'].includes(type)) count++;
    else known = false;
  }
  for (const item of activeItems) {
    const itemRow = row(item);
    const sockets = itemRow?.sockets;
    if (sockets === undefined) {
      // Imported PoB layouts preserve names as references without normalized sockets.
      const layout = row(itemRow?.pobReference)?.socketLayout;
      if (Array.isArray(layout)) for (const socket of layout) {
        const entry = row(socket);
        if (entry?.kind === 'S' && entry.occupant != null) {
          countType(typeof entry.occupant === 'string' ? names.get(entry.occupant) : undefined);
        }
      }
      continue;
    }
    if (!Array.isArray(sockets)) { known = false; continue; }
    for (const socket of sockets) {
      if (socket === null) continue;
      const id = row(socket)?.id;
      const type = typeof id === 'string' ? types.get(id) : undefined;
      countType(type);
    }
  }
  return { count, known };
}

/** Map the exact Idolatry resistance clause using the active non-Idol count. */
export function mapNonIdolAugmentResistance(
  text: string, id: string, count: number | null,
): Poe2Modifier[] | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key: string, display?: string) => display ?? key);
  if (plain.trim() !== '-4% to all Elemental Resistances per non-Idol Augment in your Equipment' ||
      count === null || !Number.isSafeInteger(count) || count < 0) return undefined;
  return (['fireResistance', 'coldResistance', 'lightningResistance'] as const).map(stat => ({
    id: `${id}:${stat}`, stat, kind: 'BASE', value: -4 * count, scope: 'global', resistanceGroup: 'elemental',
  }));
}
