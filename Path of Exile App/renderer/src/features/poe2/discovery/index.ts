import { fetchJson } from '@/adapters/api';
import type { ItemCatalogData, ItemRecord } from '../items-types';
import type { SkillsSnapshot } from '../skills-types';
import { mechanics } from '../mechanics-model';
import type { Poe2ReferenceData, TheoryIndex } from '../theory-data';
import { normalize } from './search';

type Row = { id: string; name: string; stats?: string[]; description?: string; definition?: string; icon?: string | null };
export type Hit = {
  equipment?: ItemRecord;
  id: string;
  name: string;
  kind: string;
  key: string;
  info: string;
  index: string;
  route?: string;
  icon?: string | null;
  gemKind?: 'skill' | 'support';
  glossary?: {
    category: string;
    lead?: string;
    facts?: [string, string][];
    example?: string;
  };
};

export function entry(kind: string, row: Row, route?: string, info = row.description ?? row.definition ?? row.stats?.join(' · ') ?? ''): Hit {
  return {
    kind, id: row.id, name: row.name || row.id, route, info, icon: row.icon,
    key: kind + ':' + row.id,
    index: normalize([row.name, row.id, kind, info].join(' ')),
  };
}

export const categories = ['Gems', 'Items', 'Passives', 'Currency', 'Mechanics'] as const;
export type CatalogCategory = (typeof categories)[number];

export function categoryForKind(kind: string): CatalogCategory | undefined {
  switch (kind) {
    case 'Gem': return 'Gems';
    case 'Base': case 'Unique': case 'Modifier': return 'Items';
    case 'Passive': return 'Passives';
    case 'Currency': return 'Currency';
    case 'Mechanic': case 'Glossary': case 'Augment': return 'Mechanics';
  }
}

const cache = new Map<CatalogCategory, Promise<Hit[]>>();
export function catalogSlice(category: CatalogCategory) {
  const existing = cache.get(category);
  if (existing) return existing;
  const load = loadSlice(category).catch(error => {
    cache.delete(category);
    throw error;
  });
  cache.set(category, load);
  return load;
}

async function loadSlice(category: CatalogCategory): Promise<Hit[]> {
  switch (category) {
    case 'Gems': {
      const { gems } = await fetchJson<SkillsSnapshot>('/poe2/skills/data.json');
      return gems.map(gem => ({
        ...entry('Gem', gem, 'skills', [...(gem.tagLabels || []), gem.description].join(' · ')),
        gemKind: gem.kind === 'support' ? 'support' : 'skill',
      }));
    }
    case 'Items': {
      const items = await fetchJson<ItemCatalogData>('/poe2/items/items.json');
      return [
        ...items.bases.map(base => ({
          ...entry('Base', base, 'items', base.itemClass + ' · ' + base.implicit.map(mod => mod.text).join(', ')), equipment: base,
        })),
        ...items.uniques.map(item => ({
          ...entry('Unique', item, 'items', item.baseType + ' · ' + item.explicit.map(mod => mod.text).join(', ')), equipment: item,
        })),
        ...items.mods.map(mod => entry('Modifier', { id: mod.id, name: mod.text || mod.name || mod.id }, undefined,
          [mod.family, mod.affixType, 'Level ' + (mod.requiredLevel ?? 'unknown'), ...mod.stats.map(stat => stat.id)].join(' · '))),
      ];
    }
    case 'Passives': {
      const tree = await fetchJson<{ nodes: Record<string, Row> }>('/poe2/tree/tree.json');
      return Object.values(tree.nodes).map(node => entry('Passive', node, 'tree'));
    }
    case 'Currency': {
      const { currencies } = await fetchJson<{ currencies: Row[] }>('/poe2/currency/catalog.json');
      return currencies.map(currency => entry('Currency', currency, 'crafting'));
    }
    case 'Mechanics': {
      const results = await Promise.all([
        fetchJson<TheoryIndex>('/poe2/theory/index.json'),
        fetchJson<{ entries: Row[] }>('/poe2/augments/index.json'),
        fetchJson<NonNullable<Poe2ReferenceData['catalog']>>('/poe2/items/items.json').catch(() => undefined),
        import('../compendium/library-model'),
        import('../compendium/mechanics'),
      ]);
      const { dictionaryEntries, plain } = results[3];
      const { guides } = results[4];
      return [
        ...mechanics.map(mechanic => entry('Mechanic', mechanic, undefined, mechanic.summary)),
        ...dictionaryEntries({ theory: results[0], catalog: results[2], issues: [] })
          .filter(term => !term.internal).map((term): Hit => {
            const guide = term.kind === 'keyword' ? guides[term.id.slice('keyword:'.length)] : undefined;
            return {
              ...entry('Glossary', term, 'compendium', plain(term.definition)),
              glossary: {
                category: term.category,
                lead: guide && plain(guide.lead),
                facts: guide?.facts?.map(([label, value]) => [plain(label), plain(value)]),
                example: guide?.example && plain(guide.example),
              },
            };
          }),
        ...results[1].entries.map(augment => entry('Augment', augment)),
      ];
    }
  }
}

export async function catalog() {
  return (await Promise.all(categories.map(catalogSlice))).flat();
}

export async function basesFor(id: string) {
  const items = await fetchJson<ItemCatalogData>('/poe2/items/items.json');
  return items.bases.filter(base => base.modPool.includes(id));
}
