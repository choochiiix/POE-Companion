import type { LootRule } from './model.ts';

export type Rarity = 'Normal' | 'Magic' | 'Rare' | 'Unique';
export type Remainder = 'unknown' | 'show' | 'hide';
export type DropSample = { id: string; base: string; areaLevel: number; itemLevel: number; rarity: Rarity };
export type Trace = { rule: LootRule; status: 'disabled' | 'different-base' | 'below-level' | 'winner' | 'unreached' };

export function evaluateDrop(rules: LootRule[], sample: DropSample, remainder: Remainder = 'unknown') {
  let winner: LootRule | undefined;
  const trace: Trace[] = rules.map(rule => {
    if (winner) return { rule, status: 'unreached' };
    if (!rule.enabled) return { rule, status: 'disabled' };
    if (!rule.bases.includes(sample.base)) return { rule, status: 'different-base' };
    if (sample.itemLevel < rule.minLevel) return { rule, status: 'below-level' };
    winner = rule;
    return { rule, status: 'winner' };
  });
  return {
    winner,
    trace,
    visibility: winner || remainder === 'show' ? 'visible' as const :
      remainder === 'hide' ? 'hidden' as const : 'unknown' as const,
  };
}

type Diagnostic = {
  winningBases: string[];
  fullyShadowedBases: string[];
  overlappingBases: string[];
  missingBases: string[];
  sameStyleRedundant: boolean;
  fullyShadowed: boolean;
};

/**
 * For each exact base, match eligibility changes only at an enabled threshold.
 * At every threshold, compare the winning border with the next eligible rule.
 */
export function diagnoseRules(rules: LootRule[], available: Set<string>) {
  const sequences = new Map<string, LootRule[]>();
  const summaries = new Map<string, Diagnostic>();
  const changes = new Set<string>();
  const wins = new Map<string, Set<string>>();
  const overlaps = new Map<string, Set<string>>();
  for (const rule of rules) {
    summaries.set(rule.id, {
      winningBases: [], fullyShadowedBases: [], overlappingBases: [],
      missingBases: rule.bases.filter(base => !available.has(base)),
      sameStyleRedundant: false, fullyShadowed: false,
    });
    wins.set(rule.id, new Set());
    overlaps.set(rule.id, new Set());
    if (!rule.enabled) continue;
    for (const base of rule.bases.filter(name => available.has(name))) {
      const sequence = sequences.get(base) ?? [];
      sequence.push(rule);
      sequences.set(base, sequence);
    }
  }
  for (const [base, sequence] of sequences) {
    const levels = [...new Set(sequence.map(rule => rule.minLevel))].sort((a, b) => a - b);
    for (const level of levels) {
      const eligible = sequence.filter(rule => level >= rule.minLevel);
      const [winner, backup, ...remaining] = eligible;
      if (!winner) continue;
      wins.get(winner.id)?.add(base);
      if (!backup || backup.border !== winner.border) changes.add(winner.id);
      if (backup) overlaps.get(backup.id)?.add(base);
      for (const rule of remaining) overlaps.get(rule.id)?.add(base);
    }
  }
  for (const rule of rules) {
    const summary = summaries.get(rule.id)!;
    if (!rule.enabled) continue;
    const winning = wins.get(rule.id)!;
    summary.winningBases = [...winning];
    summary.overlappingBases = [...overlaps.get(rule.id)!];
    summary.fullyShadowedBases = rule.bases.filter(base => available.has(base) && !winning.has(base));
    if (!rule.bases.length || summary.missingBases.length) continue;
    summary.fullyShadowed = !winning.size;
    summary.sameStyleRedundant = winning.size > 0 && !changes.has(rule.id);
  }
  return summaries;
}
