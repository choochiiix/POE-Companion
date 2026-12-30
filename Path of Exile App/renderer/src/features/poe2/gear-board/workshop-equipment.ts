import { useMemo, useSyncExternalStore } from 'react';
import type { Item, Engine } from '../../../../../crafting-engine/poe2/engine.ts';
import { handoffReason } from '../../../../../crafting-engine/poe2/manual-item.ts';
import type { Poe2ItemRecord } from '../character-model.ts';
import { buildItemInstance } from '../item-editor/item-bridge.ts';
import type { SessionState } from '../workshop-model.ts';

export type WorkshopEquipment = Readonly<{
  id: string;
  label: string;
  baseId: string;
  item?: Poe2ItemRecord;
  reason?: string;
  step: number;
}>;

type Source = {
  id: string; label: string; step: number; revision: number; item: Item; engine: Engine;
};
let snapshot: readonly Source[] = [];
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

export function workshopTransferBlock(item: Item) {
  return handoffReason(item) ?? (item.rarity === 'unique'
    ? 'Unique outcome text cannot be transferred as an exact crafted item.'
    : !item.base.allowedSlots.length ? 'No character equipment slot for this target.' : undefined);
}

// Capture immutable items, never the mutable CraftSession. Materialize copies only while browsing.
export function publishWorkshopEquipment(sessions: readonly SessionState[], revision: number) {
  snapshot = sessions.map(({ id, label, engine, session }) => ({
    id, label, engine, item: session.item, step: session.step, revision,
  }));
  listeners.forEach(listener => listener());
}

export function workshopCopy({ id, label, engine, item, step, revision }: Source): WorkshopEquipment {
  const row = { id, label, step, baseId: item.base.id };
  const reason = workshopTransferBlock(item);
  if (reason) return { ...row, reason };
  return { ...row, item: buildItemInstance(item, engine, id, revision + 1) };
}

export function useWorkshopEquipment(): readonly WorkshopEquipment[] {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => items.map(workshopCopy), [items]);
}
