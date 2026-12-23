import type { ItemFilters, ItemRecord, ModRecord } from '../items-types.ts';
import { initialItemFilters, selectedVariant } from '../items-model.ts';

export type Requirement = 'level' | 'strength' | 'dexterity' | 'intelligence';
export type ScoutFilters = {
  modifiers: string;
  source: 'item' | 'pool';
  affix: 'all' | 'prefix' | 'suffix';
  maxItemLevel: string;
  limits: Record<Requirement, string>;
};
export const initialScoutFilters: ScoutFilters = {
  modifiers: '', source: 'item', affix: 'all', maxItemLevel: '',
  limits: { level: '', strength: '', dexterity: '', intelligence: '' },
};
export const requirements: Requirement[] = ['level', 'strength', 'dexterity', 'intelligence'];
export type Candidate = { id: string; variantId: string };
export type SavedSearch = { label: string; library: ItemFilters; scout: ScoutFilters };
export type ScoutSave = { candidates: Candidate[]; searches: SavedSearch[] };

const text = (value: unknown) => typeof value === 'string' ? value : '';
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const numeric = (value: unknown) => typeof value === 'string' && /^\d+$/.test(value) ? value : '';

export function validateScoutSave(value: unknown): ScoutSave {
  const saved = record(value);
  const candidates = (Array.isArray(saved.candidates) ? saved.candidates : []).map(raw => {
    const entry = record(raw);
    return { id: text(entry.id), variantId: text(entry.variantId) };
  }).filter(entry => entry.id);
  return {
    candidates: candidates.filter((entry, index) => candidates.findIndex(other => candidateKey(other) === candidateKey(entry)) === index).slice(0, 8),
    searches: (Array.isArray(saved.searches) ? saved.searches : []).slice(0, 24).flatMap(raw => {
      const entry = record(raw);
      const label = text(entry.label).trim().slice(0, 60);
      if (!label) return [];
      const library = record(entry.library);
      const scout = record(entry.scout);
      const limits = record(scout.limits);
      const attribute = text(library.attribute);
      return [{
        label,
        library: {
          ...initialItemFilters,
          mode: library.mode === 'base' ? 'base' : 'unique',
          search: text(library.search),
          category: text(library.category),
          itemClass: text(library.itemClass),
          rarity: text(library.rarity),
          tag: text(library.tag),
          attribute: attribute === 'strength' || attribute === 'dexterity' || attribute === 'intelligence' ? attribute : '',
          maxLevel: numeric(library.maxLevel),
        },
        scout: {
          modifiers: text(scout.modifiers),
          source: scout.source === 'pool' ? 'pool' : 'item',
          affix: scout.affix === 'prefix' || scout.affix === 'suffix' ? scout.affix : 'all',
          maxItemLevel: numeric(scout.maxItemLevel),
          limits: { level: numeric(limits.level), strength: numeric(limits.strength), dexterity: numeric(limits.dexterity), intelligence: numeric(limits.intelligence) },
        },
      } satisfies SavedSearch];
    }),
  };
}

export function candidateKey(candidate: Candidate) {
  return JSON.stringify([candidate.id, candidate.variantId]);
}

function within(value: number | null, maximum: string) {
  return maximum === '' || (value !== null && value <= Number(maximum));
}

export function matchesScoutLines(lines: ItemRecord['modifiers'], terms: string[]) {
  return terms.every(term => lines.some(line =>
    [line.text, line.id, ...(line.tags ?? [])].join(' ').toLowerCase().includes(term)));
}

export function scoutItems(items: ItemRecord[], filters: ScoutFilters, mods: Map<string, ModRecord>) {
  const terms = filters.modifiers.toLowerCase().split(',').map(term => term.trim()).filter(Boolean);
  return items.filter(item => {
    if (requirements.some(key => !within(item.requirements[key], filters.limits[key]))) return false;
    if (filters.source === 'pool') {
      const links = (item.modPoolLinks ?? []).filter(link =>
        (filters.affix === 'all' || link.affixType === filters.affix) && within(link.requiredItemLevel, filters.maxItemLevel));
      if (!links.length) return false;
      return terms.every(term => links.some(link => {
        const mod = mods.get(link.id);
        return [link.family, link.id, mod?.name, mod?.text, ...(mod?.tags ?? [])].filter(Boolean).join(' ').toLowerCase().includes(term);
      }));
    }
    if (!terms.length) return true;
    // Keep all requested effects within the same source variant.
    const variants = item.variants.length ? item.variants : [item];
    return variants.some(variant => {
      const lines = [...variant.implicit, ...variant.explicit];
      return matchesScoutLines(lines, terms);
    });
  });
}

export function candidateLines(item: ItemRecord, candidate: Candidate) {
  const variant = selectedVariant(item, candidate.variantId);
  return { implicit: variant?.implicit ?? item.implicit, explicit: variant?.explicit ?? item.explicit };
}
