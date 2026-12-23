import type { ItemModPoolLink, ItemRecord, ModRecord } from '../items-types.ts';

export type AffixEntry = { link: ItemModPoolLink; mod?: ModRecord };
export type AffixFamily = { key: string; name: string; affix: ItemModPoolLink['affixType']; entries: AffixEntry[] };
export type Availability = 'both' | 'only-a' | 'only-b' | 'neither' | 'unknown';
export type AffixView = 'all' | 'available-a' | 'available-b' | 'changes';

export function affixFamilies(base: ItemRecord | undefined, index: Map<string, ModRecord>): AffixFamily[] {
  const families = new Map<string, AffixFamily>();
  for (const link of base?.modPoolLinks ?? []) {
    const name = link.family || index.get(link.id)?.family || link.id;
    const key = JSON.stringify([link.affixType, name]);
    const family = families.get(key) ?? { key, name, affix: link.affixType, entries: [] };
    if (!family.entries.some(entry => entry.link.id === link.id && entry.link.requiredItemLevel === link.requiredItemLevel)) {
      family.entries.push({ link, mod: index.get(link.id) });
    }
    families.set(key, family);
  }
  return [...families.values()].map(family => ({
    ...family,
    entries: family.entries.sort((a, b) =>
      (a.link.requiredItemLevel ?? Infinity) - (b.link.requiredItemLevel ?? Infinity) ||
      (a.mod?.name ?? a.link.id).localeCompare(b.mod?.name ?? b.link.id)),
  })).sort((a, b) => a.affix.localeCompare(b.affix) || a.name.localeCompare(b.name));
}

export function affixAvailability(link: ItemModPoolLink, a: number, b: number): Availability {
  if (link.requiredItemLevel === null || !Number.isFinite(link.requiredItemLevel)) return 'unknown';
  const atA = a >= link.requiredItemLevel;
  const atB = b >= link.requiredItemLevel;
  return atA && atB ? 'both' : atA ? 'only-a' : atB ? 'only-b' : 'neither';
}

export function affixMatches(entry: AffixEntry, query: string) {
  const { link, mod } = entry;
  const searchable = [
    link.id, link.family, mod?.name, mod?.text, mod?.family, ...(mod?.groups ?? []),
    ...(mod?.tags ?? []), ...(mod?.stats.map(stat => stat.id) ?? []),
  ].filter(Boolean).join(' ').toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(term => searchable.includes(term));
}

export function visibleAffixFamilies(families: AffixFamily[], query: string, affix: 'all' | 'prefix' | 'suffix', view: AffixView, levelA: number, levelB: number) {
  return families.flatMap(family => {
    if (affix !== 'all' && family.affix !== affix) return [];
    const entries = family.entries.filter(entry => {
      if (!affixMatches(entry, query)) return false;
      const availability = affixAvailability(entry.link, levelA, levelB);
      return view === 'all' ||
        (view === 'available-a' && (availability === 'both' || availability === 'only-a')) ||
        (view === 'available-b' && (availability === 'both' || availability === 'only-b')) ||
        (view === 'changes' && (availability === 'only-a' || availability === 'only-b'));
    });
    return entries.length ? [{ ...family, entries }] : [];
  });
}

export function affixBreakpoints(families: AffixFamily[]) {
  const counts = new Map<number, number>();
  for (const family of families) for (const { link } of family.entries) {
    if (link.requiredItemLevel === null || !Number.isFinite(link.requiredItemLevel)) continue;
    counts.set(link.requiredItemLevel, (counts.get(link.requiredItemLevel) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a - b).map(([level, count]) => ({ level, count }));
}

export function highestLevelEntries(family: AffixFamily, level: number) {
  const eligible = family.entries.filter(({ link }) => affixAvailability(link, level, level) === 'both');
  if (!eligible.length) return [];
  const threshold = Math.max(...eligible.map(entry => entry.link.requiredItemLevel!));
  return eligible.filter(entry => entry.link.requiredItemLevel === threshold);
}
