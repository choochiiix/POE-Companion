import type { Build } from '../platform.ts';
import type { Sources } from '../canvas/types.ts';
import { libraryRows } from '../canvas/library-model.ts';
import type { LibraryRow } from '../canvas/library-model.ts';
import { normalize } from '../discovery/search.ts';
import type { Note, NoteKind, LinkChoice } from './types.ts';
import { tagsOf } from './indexing.ts';

export type PickerRow = Omit<LibraryRow, 'kind'> & { kind: NoteKind; titleKey: string; idKey: string; priority?: number; origin?: string; gemOrder?: number };
export type CurrencyRecord = { id: string; name: string; description?: string; icon?: string; category?: string; targetFamilies?: string[] };
export type PickerFilter = 'all' | 'notes' | 'tags' | 'gems' | 'items' | 'passives' | 'mechanics' | 'currency' | 'builds';
export const filters: { id: PickerFilter; title: string; kinds: NoteKind[] }[] = [
  { id: 'all', title: 'All', kinds: [] },
  { id: 'notes', title: 'Notes', kinds: ['note'] },
  { id: 'tags', title: 'Tags', kinds: ['tag'] },
  { id: 'gems', title: 'Gems', kinds: ['skill', 'support'] },
  { id: 'items', title: 'Items', kinds: ['base', 'unique'] },
  { id: 'passives', title: 'Passives', kinds: ['passive'] },
  { id: 'mechanics', title: 'Mechanics', kinds: ['mechanic', 'term'] },
  { id: 'currency', title: 'Currency', kinds: ['currency'] },
  { id: 'builds', title: 'Builds', kinds: ['build'] },
];

export const kindLabel: Record<NoteKind, string> = {
  skill: 'Active skill', support: 'Support gem', unique: 'Unique item', base: 'Item base',
  passive: 'Passive', mechanic: 'Mechanic', build: 'Lab build', note: 'Note',
  currency: 'Currency', term: 'Glossary', tag: 'Tag',
};

const cache = new WeakMap<Sources, PickerRow[]>();
const notebookCache = new WeakMap<Note, { row: PickerRow; tags: string[] }>();
const clean = (line: string) => line.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, id, label) => label || id).replace(/\s+/g, ' ').trim();

function makeRow(choice: LinkChoice, summary: string, tags: string[], icon?: string, priority?: number): PickerRow {
  return { ...choice, key: choice.kind + ':' + choice.sourceId, summary: clean(summary), tags, icon, priority,
    titleKey: normalize(choice.title), idKey: normalize(choice.sourceId), index: normalize([choice.title, choice.sourceId, choice.kind, summary, ...tags].join(' ')) };
}

function fromLibrary(row: LibraryRow): PickerRow {
  return { ...row, titleKey: normalize(row.title), idKey: normalize(row.sourceId), summary: clean(row.summary) };
}

export function indexedSources(data: Sources): PickerRow[] {
  const hit = cache.get(data);
  if (hit) return hit;
  const rows = libraryRows(data, []).map(fromLibrary);
  const gems = new Map(data.skills?.gems?.map(gem => [gem.id, gem]));
  for (const row of rows) {
    if (row.kind !== 'skill' && row.kind !== 'support') continue;
    const gem = gems.get(row.sourceId);
    if (!gem) continue;
    const primary = gem.skillDefinitions?.find(definition => definition.primary);
    const ordinary = gem.selectable && row.sourceId.startsWith('Metadata/Items/Gems/');
    row.gemOrder = ordinary ? 0 : gem.selectable ? 1 : 2;
    if (row.kind === 'skill') {
      row.origin = !gem.selectable ? 'Granted skill' : primary?.manuallyCasted ? 'Active gem'
        : primary?.types?.includes('Triggered') ? 'Triggered skill' : 'Skill effect';
      if (!ordinary || !primary?.manuallyCasted) {
        const source = primary?.id?.replaceAll('_', ' ') || row.sourceId.split('/').pop();
        if (source) row.summary = source + ' · ' + row.summary;
      }
    }
  }
  for (const term of data.theory?.terms ?? []) {
    if (!term.id || !term.name || term.invisible) continue;
    rows.push(makeRow({ kind: 'term', sourceId: term.id, title: term.name }, term.definition ?? '',
      [term.category, ...(term.aliases ?? [])].filter(Boolean)));
  }
  cache.set(data, rows);
  return rows;
}

export function indexedBuilds(builds: { id: string; name: string; build: Build }[]) {
  return libraryRows({ issues: [] }, builds).filter(row => row.kind === 'build').map(fromLibrary);
}

export function indexedCurrencies(currencies: CurrencyRecord[]) {
  return currencies.filter(row => typeof row.id === 'string' && typeof row.name === 'string' && row.id && row.name)
    .map(row => makeRow({ kind: 'currency', sourceId: row.id, title: row.name }, row.description ?? '',
      [row.category ?? 'Currency', ...(row.targetFamilies ?? [])], row.icon));
}

export function indexedNotebook(notes: Note[]) {
  const rows: PickerRow[] = [];
  const tags = new Map<string, number>();
  for (const note of [...notes].sort((a, b) => Number(b.starred) - Number(a.starred) || b.updated - a.updated)) {
    let indexed = notebookCache.get(note);
    if (!indexed) {
      const noteTags = tagsOf(note);
      const snippet = note.body.split('\n').find(line => line.trim())?.slice(0, 170) || 'Open linked note';
      indexed = { tags: noteTags, row: makeRow({ kind: 'note', sourceId: note.id, title: note.title || 'Untitled note' },
        snippet, noteTags.map(tag => '#' + tag), undefined, note.starred ? 0 : 1) };
      indexed.row.index += ' ' + normalize(note.body);
      notebookCache.set(note, indexed);
    }
    rows.push(indexed.row);
    for (const tag of new Set(indexed.tags)) tags.set(tag, (tags.get(tag) ?? 0) + 1);
      }
  for (const [tag, count] of tags) rows.push(makeRow({ kind: 'tag', sourceId: tag, title: '#' + tag },
    count + ' note' + (count === 1 ? '' : 's') + ' using this tag', [], undefined, 2));
  return rows;
}

const categoryPriority: NoteKind[] = ['note', 'tag', 'build', 'mechanic', 'term', 'skill', 'support', 'currency', 'unique', 'base', 'passive'];
export const validTag = (tag: string) => /^[\p{L}\p{N}_-]{1,80}$/u.test(tag);

export function findPickerRows(rows: PickerRow[], raw: string, filter: PickerFilter, tagsOnly: boolean) {
  const query = normalize(raw), words = query.split(/\s+/);
  const kinds = tagsOnly ? ['tag'] : filters.find(value => value.id === filter)?.kinds ?? [];
  const ranked = rows.filter(row => (!kinds.length || kinds.includes(row.kind)) && words.every(word => row.index.includes(word)))
    .map(row => ({
      row, score: !query ? 0 : row.titleKey === query || row.idKey === query ? 0 :
        row.titleKey.startsWith(query) ? 1 : row.titleKey.includes(query) ? 2 : words.every(word => row.titleKey.includes(word)) ? 3 : 4,
    }))
    .sort((a, b) => a.score - b.score || (!query ? (a.row.priority ?? 3) - (b.row.priority ?? 3) : 0) ||
      (!query ? categoryPriority.indexOf(a.row.kind) - categoryPriority.indexOf(b.row.kind) : 0) ||
      a.row.title.localeCompare(b.row.title) || (a.row.gemOrder ?? 0) - (b.row.gemOrder ?? 0) ||
      a.row.key.localeCompare(b.row.key));
  const result: PickerRow[] = [];
  const counts = new Map<NoteKind, number>();
  const rawTag = raw.trim();
  if (tagsOnly && validTag(rawTag) && !rows.some(row => row.kind === 'tag' && row.sourceId === rawTag)) {
    result.push(makeRow({ kind: 'tag', sourceId: rawTag, title: '#' + rawTag }, 'Create new personal tag', [], undefined, 0));
  }
  for (const { row } of ranked) {
    const count = counts.get(row.kind) ?? 0;
    if (filter === 'all' && !tagsOnly && count >= 6) continue;
    result.push(row);
    counts.set(row.kind, count + 1);
    if (result.length >= 18) break;
  }
  return { rows: result, matched: ranked.length };
}
