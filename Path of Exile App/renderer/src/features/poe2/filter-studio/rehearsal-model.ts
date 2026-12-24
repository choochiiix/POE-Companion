import type { LootBase, LootRule } from './model.ts';
import { evaluateDrop, type DropSample } from './playground-model.ts';

function rank(value: string, seed: number) {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619) >>> 0;
  return hash;
}

export function rehearsalSample(bases: LootBase[], left: LootRule[], right: LootRule[], seed: number, level: number, boundary: boolean) {
  const groups = [...left, ...right].filter(rule => rule.enabled);
  const thresholds = new Map<string, Set<number>>();
  for (const rule of groups) for (const name of rule.bases) {
    const levels = thresholds.get(name) ?? new Set<number>();
    levels.add(rule.minLevel);
    thresholds.set(name, levels);
  }
  const ordered = [...bases].sort((a, b) => rank(a.name, seed) - rank(b.name, seed) || a.name.localeCompare(b.name));
  const relevant = ordered.filter(base => thresholds.has(base.name)).slice(0, 12);
  const ordinary = ordered.filter(base => !thresholds.has(base.name)).slice(0, Math.max(4, 16 - relevant.length));
  const fallback = ordered.filter(base => !relevant.includes(base) && !ordinary.includes(base)).slice(0, Math.max(0, 16 - relevant.length - ordinary.length));
  const selected = [...relevant, ...ordinary, ...fallback];
  const result: DropSample[] = [];
  for (const base of selected) {
    const rules = thresholds.get(base.name);
    const levels = rules ? [...rules].sort((a,b) => Math.abs(a - level) - Math.abs(b - level) || a - b) : [];
    const closest = levels[0];
    const itemLevels = boundary && closest !== undefined ? (closest > 1 ? [closest - 1, closest] : [closest]) : [level];
    for (const itemLevel of itemLevels) result.push({ id: base.name + '|' + itemLevel, base: base.name, areaLevel: level, itemLevel, rarity: 'Normal' });
  }
  return result;
}

export function compareRehearsal(samples: DropSample[], left: LootRule[], right: LootRule[]) {
  return samples.map(sample => {
    const a = evaluateDrop(left, sample), b = evaluateDrop(right, sample);
    const overlap = [left, right].some(rules => rules.filter(rule => rule.enabled && rule.minLevel <= sample.itemLevel && rule.bases.includes(sample.base)).length > 1);
    const change = !a.winner && b.winner ? 'added' : a.winner && !b.winner ? 'removed' :
      a.winner && b.winner && a.winner.border !== b.winner.border ? 'restyled' : 'same';
    return { sample, a, b, overlap, change };
  });
}
