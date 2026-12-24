import { tagsOf, usedLinks } from './indexing.ts';
import type { Note, NoteKind, NoteLink } from './types.ts';

export type ReferenceNode = { key: string; link: NoteLink; shared: number };
export type SharedNode = { note: Note; referenceKeys: string[]; incoming: boolean };
export type ConstellationGraph = { references: ReferenceNode[]; shared: SharedNode[] };

export const constellationKey = (link: Pick<NoteLink, 'kind' | 'sourceId'>) => JSON.stringify([link.kind, link.sourceId]);

function referencesOf(note: Note) {
  const links = new Map<string, NoteLink>();
  // Count actual inline aliases rather than every unused link stored in the editor.
  for (const link of usedLinks(note)) {
    const key = constellationKey(link);
    if (!links.has(key)) links.set(key, link);
  }
  // Tags can be typed directly without a stored NoteLink. Give them the same
  // identity as tag references selected through the picker.
  for (const tag of tagsOf(note)) {
    const link: NoteLink = { kind: 'tag', sourceId: tag, title: '#' + tag, alias: tag };
    const key = constellationKey(link);
    if (!links.has(key)) links.set(key, link);
  }
  return links;
}

export function buildConstellation(note: Note, notes: readonly Note[]): ConstellationGraph {
  const direct = referencesOf(note);
  const counts = new Map([...direct.keys()].map(key => [key, 0]));
  const focus = constellationKey({ kind: 'note', sourceId: note.id });
  const shared: SharedNode[] = [];
  for (const other of notes) {
    if (other.id === note.id) continue;
    const sources = referencesOf(other);
    const referenceKeys = [...sources.keys()].filter(key => direct.has(key));
    const incoming = sources.has(focus);
    if (!referenceKeys.length && !incoming) continue;
    referenceKeys.forEach(key => counts.set(key, (counts.get(key) ?? 0) + 1));
    shared.push({ note: other, referenceKeys, incoming });
  }
  const references = [...direct].map(([key, link]) => ({ key, link, shared: counts.get(key) ?? 0 }));
  references.sort((a, b) => b.shared - a.shared || a.link.title.localeCompare(b.link.title) || a.key.localeCompare(b.key));
  shared.sort((a, b) => b.referenceKeys.length - a.referenceKeys.length || Number(b.incoming) - Number(a.incoming) ||
    Number(b.note.starred) - Number(a.note.starred) || b.note.updated - a.note.updated || a.note.id.localeCompare(b.note.id));
  return { references, shared };
}

export function filterConstellation(graph: ConstellationGraph, kinds: readonly NoteKind[], query: string) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return graph.references.filter(row => {
    const search = [row.link.title, row.link.alias, row.link.sourceId, row.link.kind].join(' ').toLocaleLowerCase();
    return (!kinds.length || kinds.includes(row.link.kind)) && words.every(word => search.includes(word));
  });
}

export function sharedWithReferences(graph: ConstellationGraph, references: readonly ReferenceNode[], includeIncoming: boolean) {
  const keys = new Set(references.map(row => row.key));
  return graph.shared.flatMap(row => {
    const visibleKeys = row.referenceKeys.filter(key => keys.has(key));
    const incoming = includeIncoming && row.incoming;
    return visibleKeys.length || incoming ? [{ ...row, referenceKeys: visibleKeys, incoming }] : [];
  }).sort((a, b) => b.referenceKeys.length - a.referenceKeys.length || Number(b.incoming) - Number(a.incoming) ||
    Number(b.note.starred) - Number(a.note.starred) || b.note.updated - a.note.updated || a.note.id.localeCompare(b.note.id));
}
