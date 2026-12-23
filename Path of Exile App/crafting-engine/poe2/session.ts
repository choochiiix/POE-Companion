import { withGrantedSkills } from './granted-skills.ts';
import {
  actionKey, omenReason, orbName, previewWorkshop, recombine, useWorkshop, type WorkshopSelection,
} from './workshop.ts';
import {
  createItem, rollImplicits, SeededRng, previewSocket, validateItem, siblingEngine,
  type ApplyResult, type Augment, type Engine, type Item, type Rarity, type Rng,
} from './engine.ts';
import { applyRecombination, type RecombinationSelection } from './benches.ts';
import { canonicalAugment } from './augments.ts';
import { clearHinekoraLock } from './special.ts';

interface Transition {
  readonly before: Item;
  readonly after: Item;
  readonly costs: readonly string[];
  readonly amounts?: Readonly<Record<string, number>>;
  readonly secondary?: readonly Item[];
  readonly secondaryAugments?: readonly Augment[];
  readonly destroyedAugments?: readonly Augment[];
}
export type HistoryEntry = Transition & (
  | { readonly kind: 'currency'; readonly currency: string; readonly id: string;
      readonly omen?: string; readonly omens: readonly string[]; readonly selection?: WorkshopSelection;
      readonly input?: Item; readonly selected?: RecombinationSelection; readonly outcome?: 'success' | 'failure' }
  | { readonly kind: 'augment'; readonly augment: Augment; readonly index: number }
);

export interface CraftCheckpoint {
  readonly step: number;
  readonly item: Item;
  readonly activeOmen?: string;
  readonly activeOmens: readonly string[];
  readonly rng: Rng;
}

const sealed = new WeakSet<object>();
function immutable<T>(value: T): T {
  if (value && typeof value === 'object' && !sealed.has(value)) {
    sealed.add(value);
    for (const part of Object.values(value)) immutable(part);
    Object.freeze(value);
  }
  return value;
}
function cloneItem(item: Item): Item {
  const { base, ...state } = item;
  return immutable({ ...structuredClone(state), base });
}
function snapshot(step: number, item: Item, rng: Rng, omens: readonly string[]): CraftCheckpoint {
  return Object.freeze({ step, item: immutable(item), rng: rng.clone(), activeOmens: Object.freeze([...omens]),
    ...(omens.length && { activeOmen: omens.at(-1)! }) });
}

/** A session owns its snapshots and commits the working RNG only on success. */
export class CraftSession {
  private readonly startEngine: Engine;
  private entries: HistoryEntry[] = [];
  private snapshots: CraftCheckpoint[];
  private cursor = 0;

  constructor(engine: Engine, item: Item, rng: Rng) {
    const invalid = validateItem(engine, item);
    if (invalid) throw new Error(invalid);
    this.startEngine = engine;
    const stream = rng.clone();
    const current = item.implicitRolls ? item : rollImplicits(item, stream);
    this.snapshots = [snapshot(0, cloneItem({ ...current, base: engine.base }), stream, [])];
  }
  private get current(): CraftCheckpoint { return this.snapshots[this.cursor]!; }
  get engine(): Engine { return siblingEngine(this.startEngine, this.current.item.base.id)!; }
  get item(): Item { return this.current.item; }
  get step(): number { return this.cursor; }
  get activeOmens(): readonly string[] { return this.current.activeOmens; }
  get activeOmen(): string | undefined { return this.current.activeOmen; }
  get history(): readonly HistoryEntry[] { return Object.freeze(this.entries.slice(0, this.cursor)); }
  get canRedo(): boolean { return this.cursor < this.entries.length; }
  get spentById(): Readonly<Record<string, number>> {
    const tally: Record<string, number> = {};
    for (let i = 0; i < this.cursor; i++) {
      const entry = this.entries[i]!;
      for (const id of entry.costs) tally[id] = (tally[id] ?? 0) + (entry.amounts?.[id] ?? 1);
    }
    return Object.freeze(tally);
  }
  get spent(): Readonly<Partial<Record<string, number>>> {
    const tally: Record<string, number> = {};
    for (const [id, count] of Object.entries(this.spentById)) {
      const key = actionKey(id);
      tally[key] = (tally[key] ?? 0) + count;
    }
    return Object.freeze(tally);
  }

  private discardFuture() {
    this.entries.length = this.cursor;
    this.snapshots.length = this.cursor + 1;
  }
  toggleOmen(key: string) {
    const name = orbName(key);
    const removing = this.activeOmens.includes(name);
    if (!removing) {
      const reason = omenReason(name, this.activeOmens, this.item);
      if (reason) throw new Error(reason);
    }
    const armed = removing ? this.activeOmens.filter(o => o !== name) : [...this.activeOmens, name];
    this.discardFuture();
    this.snapshots[this.cursor] = snapshot(this.cursor, this.item, this.current.rng, armed);
  }

  checkpoint(step = this.step): CraftCheckpoint {
    if (!Number.isInteger(step) || step < 0 || step > this.step) throw new Error('Checkpoint step is unavailable.');
    const s = this.snapshots[step]!;
    return snapshot(s.step, cloneItem(s.item), s.rng, s.activeOmens);
  }

  fork(step = this.step): CraftSession {
    const copy = this.checkpoint(step);
    const child = new CraftSession(siblingEngine(this.engine, copy.item.base.id)!, copy.item, copy.rng);
    child.snapshots = this.snapshots.slice(0, step + 1).map((s, i) =>
      i === step ? copy : snapshot(s.step, cloneItem(s.item), s.rng, s.activeOmens));
    child.entries = this.entries.slice(0, step).map((entry, i) => immutable({
      ...entry, before: child.snapshots[i]!.item, after: child.snapshots[i + 1]!.item,
    }));
    child.cursor = step;
    return child;
  }

  private commit(entry: HistoryEntry, rng: Rng, consumed: readonly string[] = []) {
    const remaining = this.activeOmens.filter(o => !consumed.includes(o));
    this.discardFuture();
    this.entries.push(immutable(entry));
    this.cursor++;
    this.snapshots.push(snapshot(this.cursor, entry.after, rng, remaining));
  }

  /** Only an explicitly locked item can inspect its next seeded result. */
  forecast(currency: string, selection?: WorkshopSelection): ApplyResult {
    if (!this.item.special?.hinekoraLock)
      return { ok: false, reason: 'Apply Hinekora’s Lock to inspect the next currency result.' };
    return useWorkshop(this.engine, this.item, currency, this.current.rng.clone(),
      this.activeOmens, selection, this.step + 1);
  }

  apply(currency: string, selection?: WorkshopSelection): ApplyResult {
    const { id, omens, costs, amounts } = previewWorkshop(this.engine, this.item, currency, this.activeOmens, selection);
    const stream = this.current.rng.clone();
    const result = useWorkshop(this.engine, this.item, currency, stream, this.activeOmens, selection, this.step + 1);
    if (result.ok) {
      this.commit({
        kind: 'currency', id, currency: actionKey(id), costs, ...(amounts && { amounts }), omens, ...(omens[0] && { omen: omens[0] }),
        ...(selection !== undefined && { selection: structuredClone(selection) }),
        ...(result.outcome && { outcome: result.outcome }),
        ...(result.secondary && { secondary: result.secondary }),
        ...(result.secondaryAugments && { secondaryAugments: result.secondaryAugments }),
        before: this.item, after: result.item,
      }, stream, omens);
    }
    return result;
  }

  socket(augment: Augment | string, index: number): Item {
    const id = typeof augment === 'string' ? augment : augment.id;
    const input = canonicalAugment(id);
    if (!input) throw new Error('Unknown augment identity.');
    const before = this.item;
    const result = previewSocket(this.engine, before, id, index);
    if (!result.ok) throw new Error(result.reason);
    const after = clearHinekoraLock(result.item);
    const augmentUsed = after.sockets[index]?.id === id ? after.sockets[index]! :
      { id, name: input.name, icon: input.icon, effects: input.targets.flatMap(t => t.effects) };
    this.commit({ kind: 'augment', augment: augmentUsed, index, costs: [id], before, after,
      ...(result.secondaryAugments && { secondaryAugments: result.secondaryAugments }),
      ...(result.destroyedAugments && { destroyedAugments: result.destroyedAugments }) }, this.current.rng);
    return after;
  }

  /** The second input is an explicit copy, never a pointer to another session or saved item. */
  recombine(other: Item, selected: RecombinationSelection): ApplyResult {
    if (!other || !selected || !Array.isArray(selected.primary) || !Array.isArray(selected.secondary))
      return { ok: false, reason: 'Two items and their selected modifiers are required.' };
    const invalid = validateItem(this.engine, other);
    if (invalid) return { ok: false, reason: invalid };
    const input = cloneItem({ ...other, base: this.engine.base });
    const stream = this.current.rng.clone();
    const result = applyRecombination(this.engine, this.item, this.engine, input, selected, stream);
    if (!result.ok) return result;
    const next = result.item ? { ...result.item, modifiers: result.item.modifiers.map((row, index) => ({
      ...row, instanceId: 'recombined-' + (this.step + 1) + '-' + index,
    })) } : { ...this.item, special: { destroyed: true } };
    const after = clearHinekoraLock(next);
    const problem = validateItem(this.engine, after);
    if (problem) return { ok: false, reason: problem, code: 'invalid-outcome' };
    this.commit({ kind: 'currency', id: recombine, currency: recombine, omens: [], input,
      selected: structuredClone(selected), outcome: result.outcome, costs: [], before: this.item, after }, stream);
    return { ok: true, item: after };
  }

  undo(): boolean {
    if (!this.cursor) return false;
    this.cursor--;
    return true;
  }
  redo(): boolean {
    if (!this.canRedo) return false;
    this.cursor++;
    return true;
  }
}

/** New Magic and Rare sessions start with real seeded modifiers, outside the paid recipe steps. */
export class WorkshopStartError extends Error {}

export function startWorkshop(engine: Engine, itemLevel: number, seed: number, rarity: Rarity = 'normal'): CraftSession {
  const rng = new SeededRng(seed);
  // Keep pre-Workshop currency rolls reproducible on legacy recipe seeds.
  const beltStream = engine.base.itemClass === 'Belt' ? new SeededRng((seed ^ 0x176f20e3) >>> 0) : undefined;
  const initial = withGrantedSkills(rollImplicits(createItem(engine.base, itemLevel), rng, beltStream),
    new SeededRng((seed ^ 0x2f8724af) >>> 0));
  if (rarity === 'normal') return new CraftSession(engine, initial, rng);
  if (rarity !== 'magic' && rarity !== 'rare') throw new Error('Choose Normal, Magic or Rare.');
  const result = useWorkshop(engine, initial, rarity === 'rare' ? 'alchemy' : 'transmutation', rng, [], undefined, 0);
  if (!result.ok) throw new WorkshopStartError(result.reason);
  return new CraftSession(engine, result.item, rng);
}
