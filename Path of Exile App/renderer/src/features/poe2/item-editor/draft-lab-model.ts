import type { ModRecord } from '../../../../../crafting-engine/poe2/engine.ts';
import { minimumRoll, type ExactDraft } from './item-bridge.ts';

export type Roll = ExactDraft['modifiers'][number];
export type RollPreset = 'minimum' | 'midpoint' | 'maximum';

export function presetRoll(line: Pick<ModRecord, 'id' | 'stats'>, mode: RollPreset): Roll {
  const roll = minimumRoll(line);
  for (const stat of line.stats) {
    const min = Math.min(stat.min!, stat.max!);
    const max = Math.max(stat.min!, stat.max!);
    roll.values[stat.id] = mode === 'minimum' ? min : mode === 'maximum' ? max : Math.floor(min + (max - min) / 2);
  }
  return roll;
}

export type DraftLine = { id: string; family?: string; side: string; text: string; values: Record<string, number> };
export type DraftDiff = { status: 'Added' | 'Removed' | 'Roll change' | 'Tier change'; before?: DraftLine; after?: DraftLine };

function sameValues(a: Record<string, number>, b: Record<string, number>) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(key => a[key] === b[key]);
}

/** Match exact modifier identities first, then source families for tier changes. */
export function draftDiff(before: DraftLine[], after: DraftLine[]): DraftDiff[] {
  const remaining = [...after];
  const result: DraftDiff[] = [];
  const unmatched: DraftLine[] = [];
  for (const old of before) {
    const exact = remaining.findIndex(line => line.id === old.id && line.side === old.side);
    if (exact < 0) { unmatched.push(old); continue; }
    const [next] = remaining.splice(exact, 1);
    if (!sameValues(old.values, next.values)) result.push({ status: 'Roll change', before: old, after: next });
  }
  for (const old of unmatched) {
    const family = old.family ? remaining.findIndex(line => line.family === old.family && line.side === old.side) : -1;
    if (family < 0) result.push({ status: 'Removed', before: old });
    else {
      const [next] = remaining.splice(family, 1);
      result.push({ status: 'Tier change', before: old, after: next });
    }
  }
  for (const next of remaining) result.push({ status: 'Added', after: next });
  return result;
}

export type DraftHistory = { undo: ExactDraft[]; redo: ExactDraft[] };
export const emptyHistory: DraftHistory = { undo: [], redo: [] };
const LIMIT = 40;
export function recordDraft(history: DraftHistory, previous: ExactDraft): DraftHistory {
  return { undo: [...history.undo.slice(-(LIMIT - 1)), previous], redo: [] };
}
export function stepDraft(history: DraftHistory, current: ExactDraft, direction: 'undo' | 'redo') {
  const source = history[direction];
  const next = source.at(-1);
  if (!next) return undefined;
  const opposite = direction === 'undo' ? 'redo' : 'undo';
  return {
    next,
    history: { ...history, [direction]: source.slice(0, -1), [opposite]: [...history[opposite].slice(-(LIMIT - 1)), current] },
  };
}
