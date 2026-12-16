import { matchesOmen, omenTargets, useWorkshop } from './workshop.ts';
import { rollImplicits, socketAugment } from './engine.ts';
import type { ApplyResult, Augment, Engine, Item, Rng } from './engine.ts';

export type HistoryEntry =
  | { readonly kind: 'currency'; readonly currency: string; readonly omen?: string; readonly before: Item; readonly after: Item }
  | { readonly kind: 'augment'; readonly augment: Augment; readonly index: number; readonly before: Item; readonly after: Item };

export interface CraftCheckpoint {
  readonly step: number;
  readonly item: Item;
  readonly activeOmen?: string;
  readonly rng: Rng;
}

function cloneItem(item: Item): Item {
  return {
    ...item,
    modifiers: item.modifiers.map(row => ({ ...row, values: { ...row.values } })),
    sockets: item.sockets.map(socket => socket ? { ...socket, effects: [...socket.effects] } : null),
    ...(item.implicitRolls ? { implicitRolls: item.implicitRolls.map(row => ({ ...row, values: { ...row.values } })) } : {}),
  };
}

function cloneHistoryEntry(entry: HistoryEntry): HistoryEntry {
  return entry.kind === 'currency'
    ? Object.freeze({ ...entry, before: cloneItem(entry.before), after: cloneItem(entry.after) })
    : Object.freeze({ ...entry, augment: { ...entry.augment, effects: [...entry.augment.effects] }, before: cloneItem(entry.before), after: cloneItem(entry.after) });
}

/** Keeps an independent in-memory item history and restores RNG state on undo. */
export class CraftSession {
  activeOmen: string | undefined;
  toggleOmen(name: string) {
    if (!omenTargets.has(name)) throw new Error('Unsupported Omen.');
    this.activeOmen = this.activeOmen === name ? undefined : name;
    this.omenSnapshots[this.omenSnapshots.length - 1] = this.activeOmen;
  }

  private readonly engine: Engine;
  private currentItem: Item;
  private rng: Rng;
  private entries: HistoryEntry[] = [];
  private rngSnapshots: Rng[] = [];
  private undoRngSnapshots: Rng[] = [];
  private omenSnapshots: Array<string | undefined> = [];
  private itemSnapshots: Item[] = [];

  constructor(engine: Engine, item: Item, rng: Rng) {
    this.engine = engine;
    this.rng = rng.clone();
    this.currentItem = item.implicitRolls ? item : rollImplicits(item, this.rng);
    this.itemSnapshots.push(this.currentItem);
    this.rngSnapshots.push(this.rng.clone());
    this.omenSnapshots.push(undefined);
  }

  get item(): Item {
    return this.currentItem;
  }

  get step(): number { return this.entries.length; }

  checkpoint(step = this.step): CraftCheckpoint {
    if (!Number.isInteger(step) || step < 0 || step > this.step) throw new Error('Checkpoint step is unavailable.');
    const item = this.itemSnapshots[step];
    const rng = this.rngSnapshots[step];
    if (!item || !rng) throw new Error('Checkpoint state is unavailable.');
    const activeOmen = this.omenSnapshots[step];
    return Object.freeze({ step, item: cloneItem(item), ...(activeOmen ? { activeOmen } : {}), rng: rng.clone() });
  }

  fork(step = this.step): CraftSession {
    const checkpoint = this.checkpoint(step);
    const child = new CraftSession(this.engine, checkpoint.item, checkpoint.rng);
    child.currentItem = checkpoint.item;
    child.rng = checkpoint.rng.clone();
    child.activeOmen = checkpoint.activeOmen;
    child.entries = this.entries.slice(0, step).map(cloneHistoryEntry);
    child.itemSnapshots = this.itemSnapshots.slice(0, step + 1).map(item => cloneItem(item!));
    child.rngSnapshots = this.rngSnapshots.slice(0, step + 1).map(rng => rng.clone());
    child.undoRngSnapshots = this.undoRngSnapshots.slice(0, step).map(rng => rng.clone());
    child.omenSnapshots = this.omenSnapshots.slice(0, step + 1);
    return child;
  }

  get history(): readonly HistoryEntry[] {
    return Object.freeze([...this.entries]);
  }

  get spent(): Readonly<Partial<Record<string, number>>> {
    const tally: Partial<Record<string, number>> = {};
    for (const entry of this.entries) {
      if (entry.kind === 'currency' && entry.omen) tally[entry.omen] = (tally[entry.omen] ?? 0) + 1;
      if (entry.kind === 'currency') tally[entry.currency] = (tally[entry.currency] ?? 0) + 1;
    }
    return Object.freeze(tally);
  }

  apply(currency: string): ApplyResult {
    const rngBefore = this.rng.clone();
    let result: ApplyResult;
    try {
      result = useWorkshop(this.engine, this.currentItem, currency, this.rng, this.activeOmen);
    } catch (error) {
      this.rng = rngBefore;
      throw error;
    }
    const previousCraft = result.ok ? result.item.craftedId : undefined;
    if (result.ok && previousCraft && !result.item.modifiers.some(row => row.id === previousCraft)) {
      const { craftedId, ...remaining } = result.item;
      result = { ok: true, item: remaining };
    }
    if (result.ok) {
      const omen = this.activeOmen && matchesOmen(currency, this.activeOmen) ? this.activeOmen : undefined;
      if (omen) this.activeOmen = undefined;
      this.entries.push(Object.freeze({ kind: 'currency', currency, ...(omen ? { omen } : {}), before: this.currentItem, after: result.item }));
      this.currentItem = result.item;
      this.undoRngSnapshots.push(rngBefore);
      this.itemSnapshots.push(this.currentItem);
      this.rngSnapshots.push(this.rng.clone());
      this.omenSnapshots.push(this.activeOmen);
    } else {
      this.rng = rngBefore;
    }
    return result;
  }

  socket(augment: Augment, index: number): Item {
    const before = this.currentItem;
    const after = socketAugment(before, augment, index);
    this.entries.push(Object.freeze({ kind: 'augment', augment, index, before, after }));
    this.currentItem = after;
    this.undoRngSnapshots.push(this.rng.clone());
    this.itemSnapshots.push(this.currentItem);
    this.rngSnapshots.push(this.rng.clone());
    this.omenSnapshots.push(this.activeOmen);
    return after;
  }

  undo(): boolean {
    const entry = this.entries.pop();
    if (!entry) return false;
    this.itemSnapshots.pop();
    this.rngSnapshots.pop();
    this.omenSnapshots.pop();
    const undoRng = this.undoRngSnapshots.pop();
    const previousItem = this.itemSnapshots[this.itemSnapshots.length - 1];
    const previousRng = this.rngSnapshots[this.rngSnapshots.length - 1];
    if (!previousItem || !previousRng) throw new Error('Craft history checkpoint is unavailable.');
    this.currentItem = previousItem;
    this.rng = undoRng?.clone() ?? previousRng.clone();
    this.activeOmen = this.omenSnapshots[this.omenSnapshots.length - 1];
    return true;
  }
}
