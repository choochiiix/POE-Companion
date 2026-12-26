import {
  canonicalAugment,
  canonicalSocketCap,
  matchesSocketTarget,
  minimumSockets,
  validateCanonicalAugmentTarget,
} from '../../../../../crafting-engine/poe2/augments.ts';
import { getAugmentSpecialRule } from '../../../../../crafting-engine/poe2/augment-special.ts';
import type {
  Augment,
  BaseRecord,
  Item,
  Rarity,
} from '../../../../../crafting-engine/poe2/engine.ts';
import type {
  Entity,
  Index,
  SocketHost,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { isRecord, type Poe2ItemRecord } from '../character-model.ts';
import type { Poe2ReferenceData } from '../theory-data.ts';

/** Read only a retained item's exact sockets. Recheck the item and the other
 * socket occupants with the Workshop rules. A matching name is insufficient. */
export function readSocketHost(
  record: Entity,
  raw: Poe2ItemRecord,
  slot: string,
  set: number,
  index: Index,
  data: Poe2ReferenceData | undefined,
  warnings: string[],
): SocketHost | undefined {
  const sockets = raw.sockets;
  if (!Array.isArray(sockets) || (!sockets.length && !raw.socketTopology)) return;
  function unavailable(reason: string) {
    warnings.push(record.name + ' · socket effects unavailable. ' + reason);
    return undefined;
  }
  const catalog = data?.catalog;
  const unique =
    record.kind === 'unique' ? catalog?.uniques?.find((row) => row.id === record.rawId) : undefined;
  const baseId = record.kind === 'base' ? record.rawId : unique?.baseId;
  const matched = catalog?.bases?.find((row) => row.id === baseId);
  if (
    !matched ||
    !Array.isArray(matched.implicit) ||
    !Array.isArray(matched.tags) ||
    !Array.isArray(matched.allowedSlots) ||
    !matched.allowedSlots.includes(slot) ||
    !matched.itemClass ||
    !matched.category ||
    (raw.itemClass && raw.itemClass !== matched.itemClass) ||
    (raw.baseId && raw.baseId !== baseId)
  )
    return unavailable('The exact base or slot could not be checked.');
  const base = matched as unknown as BaseRecord;
  const rarity = String(raw.rarity ?? record.rarity ?? '').toLowerCase();
  if (!['normal', 'magic', 'rare', 'unique'].includes(rarity) || (rarity === 'unique') !== !!unique)
    return unavailable('The saved rarity does not match the catalog record.');
  const host: SocketHost = { host: record.id, slot, set, capacity: sockets.length, occupants: [] };
  if (raw.socketTopology) {
    const change = raw.socketTopology;
    if (
      slot === 'gloves' &&
      base.itemClass === 'Gloves' &&
      isRecord(change) &&
      !sockets.length &&
      change.augmentSockets === 0 &&
      change.jewelSockets === 1 &&
      typeof change.changedBy === 'string' &&
      getAugmentSpecialRule(change.changedBy)?.kind === 'jewel-socket-creation' &&
      index.byId.has('augment:' + change.changedBy)
    )
      return { ...host, transformedBy: 'augment:' + change.changedBy };
    return unavailable('The socket transformation is incomplete or incompatible.');
  }
  if (
    sockets.length > 6 ||
    sockets.some((row) => row !== null && (!isRecord(row) || typeof row.id !== 'string'))
  )
    return unavailable('Unknown socket occupant or socket count.');
  const item: Item = {
    base,
    rarity: rarity as Rarity,
    itemLevel: Number(raw.itemLevel) || 0,
    modifiers: [],
    sockets: sockets as (Augment | null)[],
    ...(unique
      ? {
          special: {
            uniqueId: unique.id,
            uniqueModifiers: record.clauses.filter((c) => !c.noise).map((c) => c.text),
          },
        }
      : {}),
  };
  if (sockets.length < minimumSockets(item) || sockets.length > canonicalSocketCap(item))
    return unavailable('Socket count outside the verified range for this item.');
  const placed: SocketHost['occupants'] = [];
  for (const [position, row] of item.sockets.entries()) {
    if (!row) continue;
    const rule = canonicalAugment(row.id);
    const source = index.byId.get('augment:' + row.id);
    if (
      !rule ||
      source?.kind !== 'augment' ||
      source.slot !== rule.type ||
      source.selectable === false
    )
      return unavailable('An occupant has no matching current socketable.');
    const check = validateCanonicalAugmentTarget(
      { ...item, sockets: item.sockets.map((other, i) => (i === position ? null : other)) },
      position,
      row.id,
    );
    if (!check.ok) return unavailable(check.reason);
    if (
      row.effects !== undefined &&
      (!Array.isArray(row.effects) ||
        row.effects.length !== check.augment.effects.length ||
        row.effects.some((line, i) => line !== check.augment.effects[i]))
    )
      return unavailable('Saved effects differ from the checked target.');
    const targets = rule.targets
      .filter((t) => matchesSocketTarget(t.category, base))
      .map((t) => t.category);
    placed.push({ id: source.id, position, targets });
  }
  return { ...host, occupants: placed };
}
