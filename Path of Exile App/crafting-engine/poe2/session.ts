import { matchesOmen, omenTargets, useWorkshop } from './workshop.ts';
import { rollImplicits, socketAugment } from './engine.ts';
import type { ApplyResult, Augment, Engine, Item, Rng } from './engine.ts';

export type HistoryEntry =
  | { readonly kind: 'currency'; readonly currency: string; readonly omen?: string; readonly before: Item; readonly after: Item }
  | { readonly kind: 'augment'; readonly augment: Augment; readonly index: number; readonly before: Item; readonly after: Item };

/** Keeps an independent in-memory item history and restores RNG state on undo. */
export class CraftSession {
  activeOmen: string | undefined;
  toggleOmen(name: string) {
    if (!omenTargets.has(name)) throw new Error('Unsupported Omen.');
    this.activeOmen = this.activeOmen === name ? undefined : name;
  }

  private readonly engine: Engine;
  private currentItem: Item;
  private rng: Rng;
  private entries: HistoryEntry[] = [];
  private rngSnapshots: Rng[] = [];

  constructor(engine: Engine, item: Item, rng: Rng) {
    this.engine = engine;
    this.rng = rng.clone();
    this.currentItem = item.implicitRolls ? item : rollImplicits(item, this.rng);
  }

  get item(): Item {
    return this.currentItem;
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
      this.rngSnapshots.push(rngBefore);
      this.currentItem = result.item;
    } else {
      this.rng = rngBefore;
    }
    return result;
  }

  socket(augment: Augment, index: number): Item {
    const before = this.currentItem;
    const after = socketAugment(before, augment, index);
    this.entries.push(Object.freeze({ kind: 'augment', augment, index, before, after }));
    this.rngSnapshots.push(this.rng.clone());
    this.currentItem = after;
    return after;
  }

  undo(): boolean {
    const entry = this.entries.pop();
    const rngBefore = this.rngSnapshots.pop();
    if (!entry || !rngBefore) return false;
    if (entry.kind === 'currency' && entry.omen) this.activeOmen = entry.omen;
    this.currentItem = entry.before;
    this.rng = rngBefore;
    return true;
  }
}
