import { isRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';

export function sameRecord(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((value, i) => sameRecord(value, b[i]));
  if (!isRecord(a) || !isRecord(b) || Array.isArray(a) || Array.isArray(b)) return false;
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(key => Object.hasOwn(b, key) && sameRecord(a[key], b[key]));
}

/** Compare edits with the original parsed document, never with imported player totals. */
export function reimportPlan(original: Build, local: Build, incoming: Build, accept: ReadonlySet<string> = new Set()) {
  const kept: string[] = [], conflicts: string[] = [];
  const merge = (before: Build, current: Build, next: Build, path = ''): Build => {
    const result = { ...next };
    for (const key of new Set([...Object.keys(before), ...Object.keys(current)])) {
      if (['__proto__', 'constructor', 'prototype', 'pobSource'].includes(key)) continue;
      const label = path ? path + ' / ' + key : key;
      const a = before[key], b = current[key], c = next[key];
      if (sameRecord(a, b) || sameRecord(b, c)) continue;
      if ((!path && (key === 'equipment' || key === 'weaponSets')) || path === 'weaponSets') {
        const record = (value: unknown) => isRecord(value) ? value : {};
        result[key] = merge(record(a), record(b), record(c), label);
        continue;
      }
      if (accept.has(label)) continue;
      if (!sameRecord(a, c)) conflicts.push(label);
      kept.push(label);
      if (Object.hasOwn(current, key)) result[key] = b;
      else delete result[key];
    }
    return result;
  };
  const build = merge(original, local, incoming);
  return { build, kept, conflicts,
    selectIncoming: (paths: readonly string[]): Build =>
      reimportPlan(original, local, incoming, new Set(paths)).build,
  };
}

export function changedComparisonFields(original: Build, current: Build) {
  return ['className', 'ascendancy', 'level', 'equipment', 'weaponSets', 'weaponSet', 'tree',
    'poe2Skills', 'importedEncounter', 'calculation'].filter(key => !sameRecord(original[key], current[key]));
}
