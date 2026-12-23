import {
  modifierLevel, rollModifier, validRoll, validateItem,
  type ApplyResult, type Engine, type Item, type ModRecord, type Rng, type RolledModifier,
} from './engine.ts';

export const vaalSiphoner = 'Metadata/Items/Currency/CurrencyIncursionVaalIncubator';
export const finishSiphon = 'siphon:complete';
export const siphonNote = 'Completion assumes the required kills were met. Kill count and monster level are unknown. The modifier and integer rolls are sampled uniformly. Game odds are unknown.';

type Roll = Pick<RolledModifier, 'id' | 'values'>;
interface SiphonResult {
  readonly index: number;
  readonly original: Roll;
  readonly before: readonly Roll[];
  readonly effective: readonly Roll[];
}
export interface SiphonState {
  readonly sourceId: typeof vaalSiphoner;
  readonly stage: 'incubating' | 'complete';
  readonly result?: SiphonResult;
}

// The same raw mod can have different item-level links and tier neighbours
// on different bases. Only accept unambiguous, positive numeric families.
const byEngine = new WeakMap<Engine, Map<string, ModRecord>>();
function predecessor(engine: Engine, id: string): ModRecord | undefined {
  let lower = byEngine.get(engine);
  if (!lower) {
    lower = new Map();
    byEngine.set(engine, lower);
    const groups = new Map<string, ModRecord[]>();
    for (const mod of engine.mods) {
      if (mod.domain !== 'item' || !mod.family || !mod.sourceRecord.type) continue;
      const key = JSON.stringify([mod.family, mod.affixType, mod.sourceRecord.type]);
      const rows = groups.get(key) ?? [];
      rows.push(mod);
      groups.set(key, rows);
    }
    for (const rows of groups.values()) {
      rows.sort((a,b) => modifierLevel(engine, a) - modifierLevel(engine, b));
      const first = rows[0]!;
      if (!first.stats.length || rows.some((mod, i) => mod.stats.length !== first.stats.length ||
          (i > 0 && modifierLevel(engine, rows[i-1]!) >= modifierLevel(engine, mod)) ||
          mod.groups.join('/') !== first.groups.join('/') ||
          mod.stats.some((s, j) => s.id !== first.stats[j]!.id ||
            s.min === null || s.max === null || s.min < 0 || s.max < s.min ||
            (i > 0 && s.max < rows[i-1]!.stats[j]!.max!))))
        continue;
      // The lowest tier stays in place if it is chosen.
      rows.forEach((mod, i) => lower!.set(mod.id, rows[i - 1] ?? mod));
    }
  }
  return lower.get(id);
}

function eligibleInput(engine: Engine, item: Item): string | null {
  if (item.rarity !== 'rare' || !['Ring','Amulet'].includes(item.base.itemClass))
    return 'Vaal Siphoner requires a Rare Ring or Amulet.';
  if (!item.special?.corrupted) return 'Vaal Siphoner requires Corrupted Rare jewellery.';
  if (item.special.destroyed || item.special.mirrored || item.special.putrefied ||
      item.special.sanctified || item.special.hinekoraLock || item.pending || item.forgemark)
    return 'Finish the current craft or use an unlocked corrupted item.';
  if (item.quality || item.infusion || item.fracturedId || item.craftedId ||
      item.modifiers.some(row => row.origin && !['natural','corrupted'].includes(row.origin)))
    return 'Siphoning interactions with quality, fractured or special-source modifiers are unverified.';
  if (!item.modifiers.length || item.modifiers.some(row => !predecessor(engine, row.id)))
    return 'Siphoning needs explicit numeric modifiers with verified tier neighbours on this base.';
  return null;
}

export function canSiphon(engine: Engine, item: Item, finish = false): string | null {
  const problem = eligibleInput(engine, item);
  if (problem) return problem;
  if (finish) return item.siphon?.stage === 'incubating' ? null : 'No Vaal Siphoner is awaiting kills.';
  if (item.siphon?.stage === 'incubating')
    return 'A Vaal Siphoner is already attached. Complete it first. Resetting kill progress is not simulated.';
  return null;
}

/** Effective integer rolls may exceed the source tier, unlike the base item rolls. */
export function siphonedValues(item: Item, index: number) {
  return item.siphon?.result?.effective[index]?.values;
}
const upper = (max: number) => Math.floor(max * 110 / 100);

export function useSiphoner(engine: Engine, item: Item, rng: Rng, finish = false): ApplyResult {
  const reason = validateItem(engine, item) ?? canSiphon(engine, item, finish);
  if (reason) return { ok: false, reason };
  if (!finish) {
    return { ok: true, item: { ...item, siphon: {
      ...item.siphon, sourceId: vaalSiphoner, stage: 'incubating',
    } } };
  }
  const index = Math.floor(rng.next() * item.modifiers.length);
  const selected = item.modifiers[index]!;
  const next = predecessor(engine, selected.id)!;
  const modifiers = [...item.modifiers];
  const original = { id: selected.id, values: selected.values };
  const before = modifiers.map((m, i) => ({ id: m.id, values: siphonedValues(item, i) ?? m.values }));
  if (next.id !== selected.id) modifiers[index] = { ...selected, ...rollModifier(next, rng) };
  const effective = modifiers.map((row, i) => {
    if (i === index) return row.id === selected.id ? before[i]! : { id: row.id, values: row.values };
    const values = Object.fromEntries(engine.byId.get(row.id)!.stats.map(stat => {
      const min = before[i]!.values[stat.id]!;
      return [stat.id, min + Math.floor(rng.next() * (upper(stat.max!) - min + 1))];
    }));
    return { id: row.id, values };
  });
  const output: Item = { ...item, modifiers, siphon: {
    sourceId: vaalSiphoner, stage: 'complete', result: { index, original, before, effective },
  } };
  const problem = validateItem(engine, output);
  return problem ? { ok: false, reason: problem } : { ok: true, item: output };
}

function bounded(mod: ModRecord, row: Roll, floor: Roll): boolean {
  if (!row || row.id !== mod.id || !row.values || typeof row.values !== 'object' ||
      Array.isArray(row.values) || Object.keys(row.values).length !== mod.stats.length ||
      Object.keys(row).some(k => k !== 'id' && k !== 'values')) return false;
  return mod.stats.every(s => {
    const value = row.values[s.id];
    return value !== undefined && Number.isSafeInteger(value) &&
      value >= floor.values[s.id]! && value <= upper(s.max!);
  });
}

/** Reject invented progress, rerolled lowest tiers, changed stat IDs and over-cap values. */
export function validateSiphon(engine: Engine, item: Item): string | null {
  const state = item.siphon;
  if (state === undefined) return null;
  const invalid = 'Invalid Vaal Siphoner source, stage, tier or improved roll.';
  if (!state || state.sourceId !== vaalSiphoner ||
      !['complete','incubating'].includes(state.stage) ||
      Object.keys(state).some(k => !['sourceId','stage','result'].includes(k)) ||
      eligibleInput(engine, item)) return invalid;
  const result = state.result;
  if (!result) return result === undefined && state.stage === 'incubating' ? null : invalid;
  const { before, index, original, effective } = result;
  if (!Array.isArray(before) || !Array.isArray(effective) || before.length !== item.modifiers.length ||
      effective.length !== before.length || !Number.isSafeInteger(index) || !item.modifiers[index] ||
      !original || Object.keys(original).some(k => !['id','values'].includes(k)) ||
      Object.keys(result).some(k => !['before','index','original','effective'].includes(k))) return invalid;
  const initial = engine.byId.get(original.id);
  if (!initial || !validRoll(initial, original) || modifierLevel(engine, initial) > item.itemLevel ||
      predecessor(engine, original.id)?.id !== item.modifiers[index]!.id) return invalid;
  for (const [i,row] of item.modifiers.entries()) {
    const old = i === index ? original : row;
    const mod = engine.byId.get(row.id)!;
    if (!bounded(i === index ? initial : mod, before[i]!, old) ||
        !bounded(mod, effective[i]!, row)) return invalid;
    if (i === index) {
      const same = row.id === original.id;
      if (mod.stats.some(s => (same && original.values[s.id] !== row.values[s.id]) ||
          effective[i]!.values[s.id] !== (same ? before[i]!.values[s.id] : row.values[s.id]))) return invalid;
    } else if (!bounded(mod, effective[i]!, before[i]!)) return invalid;
  }
  return null;
}
