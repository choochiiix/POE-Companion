import type { ItemRecord, ModRecord } from '../items-types.ts';
import type { AffixEntry } from './affix-model.ts';

export type Target = { id: string; family: string; side: 'prefix' | 'suffix' };
export type Capacity = { prefix: number; suffix: number };
export type TargetRow = {
  target: Target;
  entry?: AffixEntry;
  mod?: ModRecord;
  blockers: string[];
};

export const PLAN_KEY = 'poe-companion.affix-targets.v1';
export const MAX_TARGETS = 12;
export const targetKey = (target: Target) => JSON.stringify([target.side, target.family, target.id]);
export function toTarget(entry: AffixEntry): Target {
  return { id: entry.link.id, family: entry.link.family, side: entry.link.affixType };
}
export function validateTargets(value: unknown): Target[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const { id, family, side } = raw as Record<string, unknown>;
    return typeof id === 'string' && id.length > 0 && id.length <= 256 &&
      typeof family === 'string' && family.length <= 256 && (side === 'prefix' || side === 'suffix')
      ? [{ id, family, side } as Target] : [];
  }).filter((target, index, rows) => rows.findIndex(row => targetKey(row) === targetKey(target)) === index).slice(0, MAX_TARGETS);
}

export function evaluateTargets(targets: Target[], base: ItemRecord | undefined, mods: Map<string, ModRecord>, level: number, capacity?: Capacity) {
  const counts = {
    prefix: targets.filter(target => target.side === 'prefix').length,
    suffix: targets.filter(target => target.side === 'suffix').length,
  };
  const rows = targets.map((target): TargetRow => {
    const link = base?.modPoolLinks?.find(link => targetKey(toTarget({ link })) === targetKey(target));
    const mod = mods.get(target.id);
    const blockers: string[] = [];
    if (!link) blockers.push('Exact modifier is unlinked on this base');
    if (!mod) blockers.push('Source modifier definition unavailable');
    if (link && (link.requiredItemLevel === null || !Number.isFinite(link.requiredItemLevel))) blockers.push('Required item level unknown');
    if (link && link.requiredItemLevel !== null && Number.isFinite(link.requiredItemLevel) && link.requiredItemLevel > level) blockers.push('Requires item level ' + link.requiredItemLevel);
    if (capacity && counts[target.side] > capacity[target.side]) blockers.push(target.side + ' limit ' + capacity[target.side] + ' exceeded (' + counts[target.side] + ' selected)');
    return { target, entry: link ? { link, mod } : undefined, mod, blockers };
  });

  for (let left = 0; left < rows.length; left++) {
    for (let right = left + 1; right < rows.length; right++) {
      const a = rows[left], b = rows[right];
      const groupsA = new Set([a.target.family || a.mod?.family, ...(a.mod?.groups ?? [])].filter(Boolean));
      const conflict = [b.target.family || b.mod?.family, ...(b.mod?.groups ?? [])].filter(Boolean).find(group => groupsA.has(group));
      if (conflict) {
        a.blockers.push('Conflicts with ' + (b.mod?.name || b.target.id) + ' · ' + conflict);
        b.blockers.push('Conflicts with ' + (a.mod?.name || a.target.id) + ' · ' + conflict);
      }
      if (!conflict && a.target.id === b.target.id) {
        a.blockers.push('Duplicate modifier identity');
        b.blockers.push('Duplicate modifier identity');
      }
    }
  }
  const thresholds = rows.flatMap(row => row.entry?.link.requiredItemLevel == null || !Number.isFinite(row.entry.link.requiredItemLevel) ? [] : [row.entry.link.requiredItemLevel]);
  const minimumLevel = thresholds.length ? Math.max(...thresholds) : null;
  return { rows, counts, minimumLevel, canCheckCapacity: !!capacity,
    blockers: rows.filter(row => row.blockers.length).length };
}

export function shoppingChecklist(base: ItemRecord | undefined, level: number, capacity: Capacity | undefined, plan: ReturnType<typeof evaluateTargets>) {
  const text = [
    'PoE2 affix shopping checklist — ' + (base?.name ?? 'Base unavailable'),
    'Target item level: ' + level,
    'Known minimum item level: ' + (plan.minimumLevel ?? 'Unknown'),
    'Prefixes: ' + plan.counts.prefix + '/' + (capacity?.prefix ?? '?') + ' · Suffixes: ' + plan.counts.suffix + '/' + (capacity?.suffix ?? '?'),
    '',
  ];
  for (const { target, entry, mod, blockers } of plan.rows) {
    text.push('[ ] ' + target.side.toUpperCase() + ' — ' + (mod?.text || mod?.name || target.id));
    text.push('    Family: ' + target.family + ' · Minimum ilvl: ' + (entry?.link.requiredItemLevel ?? 'Unknown'));
    if (blockers.length) text.push('    Blockers: ' + blockers.join('; '));
  }
  text.push('', 'Checks use exact linked affixes, source groups and ordinary Rare capacity. Review conditional crafting rules and actual rolls.');
  return text.join('\n');
}
