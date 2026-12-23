import type { Build } from '../platform.ts';
import type { Sources, CardRef, Kind } from './types.ts';
import { normalize } from '../discovery/search.ts';
import { mechanics } from '../mechanics-model.ts';

export type LibraryRow = CardRef & {
  key: string;
  summary: string;
  tags: string[];
  icon?: string | null;
  passiveIcon?: string;
  passiveType?: 'normal' | 'notable' | 'keystone';
  index: string;
};

export const labels: Record<Kind, string> = {
  skill:'Active skills', support:'Supports', unique:'Unique items', base:'Item bases',
  passive:'Passives', mechanic:'Mechanics', build:'Lab builds', note:'Notes',
};
export const libraryKinds = ['build','mechanic','skill','support','unique','base','passive'] as const;

type Entry = { id: string; name: string; build: Build };

function row(kind: Kind, id: string, name: string, summary: string, tags: string[], icon?: string | null, extra = ''): LibraryRow {
  return { kind, sourceId: id, title: name, key: kind + ':' + id, summary, tags, icon,
    index: normalize([name, id, kind, labels[kind], summary, tags.join(' '), extra].join(' ')) };
}

export function libraryRows(data: Sources, builds: Entry[]): LibraryRow[] {
  const rows: LibraryRow[] = [];
  for (const build of builds) {
    const details = [typeof build.build.level === 'number' ? 'Level ' + build.build.level : '', build.build.className, build.build.ascendancy]
      .filter(value => typeof value === 'string' && value).join(' · ');
    rows.push(row('build', build.id, build.name, details || 'Saved Lab build', [build.id === 'working' ? 'Working character' : 'Variant']));
  }
  for (const mechanic of mechanics) rows.push(row('mechanic', mechanic.id, mechanic.name, mechanic.summary, [mechanic.group], undefined, mechanic.aliases.join(' ')));
  for (const gem of data.skills?.gems ?? []) {
    if (!gem.id || !gem.name) continue;
    const details = (gem.skillDefinitions ?? []).flatMap(definition => [
      definition.description, ...(definition.statSets ?? []).flatMap(set => [
        ...(set.staticLines ?? []), ...(set.levels?.[0]?.statLines ?? []), ...(set.qualityLines ?? []),
      ].map(line => line.text)),
    ]).join(' ');
    rows.push(row(gem.kind === 'support' ? 'support' : 'skill', gem.id, gem.name, gem.description ?? '',
      [...(gem.tagLabels ?? []), ...(gem.selectable ? [] : ['Granted or internal'])], gem.icon, details));
  }
  for (const [kind, items] of [['unique', data.catalog?.uniques ?? []], ['base', data.catalog?.bases ?? []]] as const) {
    for (const item of items) {
      if (!item.id || !item.name) continue;
      const stats = [...(item.implicit ?? []), ...(item.explicit ?? [])].map(mod => mod.text || mod.name || '').join(' · ');
      rows.push(row(kind, item.id, item.name, [item.baseType !== item.name ? item.baseType : '', stats].filter(Boolean).join(' · '),
        [item.itemClass, ...(item.tags ?? [])].filter((tag): tag is string => Boolean(tag)), item.icon));
    }
  }
  const tree = data.tree?.nodes;
  const passives = Array.isArray(tree) ? tree : tree ? Object.entries(tree).map(([id, node]) => ({ ...node, id })) : [];
  for (const node of passives) {
    if (!node.id) continue;
    const passiveType = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
    rows.push({
      ...row('passive', node.id, node.name || node.id, (node.stats ?? []).join(' · '),
        [node.type, node.className, node.ascendancy, node.ascendancyName].filter((tag): tag is string => typeof tag === 'string' && !!tag)),
      passiveIcon: typeof node.icon === 'string' ? node.icon : undefined, passiveType,
    });
  }
  return [...new Map(rows.map(entry => [entry.key, entry])).values()];
}

export function searchLibrary(rows: LibraryRow[], query: string, filter: 'all' | Kind) {
  const normalized = normalize(query);
  const words = normalized.split(/\s+/);
  const results = rows.filter(row => (filter === 'all' || row.kind === filter) && words.every(word => row.index.includes(word)));
  if (!normalized) return results;
  return results.map(row => {
    const name = normalize(row.title);
    return { row, score: name === normalized || normalize(row.sourceId) === normalized ? 0 : name.startsWith(normalized) ? 1 : name.includes(normalized) ? 2 : 3 };
  }).sort((a, b) => a.score - b.score || a.row.title.localeCompare(b.row.title) || a.row.key.localeCompare(b.row.key)).map(result => result.row);
}
