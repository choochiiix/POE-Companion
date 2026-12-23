import type { Note, NoteLink } from './types.ts';
import { referenceSpans } from './indexing.ts';
import { cardHeight, cardWidth, maxCards, maxEdges, type BoardNode, type BoardEdge, type Diagram, type Kind, type Sources } from '../canvas/types.ts';
import { mechanics } from '../mechanics-model.ts';

type Options = { connectSameLine: boolean; includeExcerpt: boolean };
export type NoteMap = {
  diagram: Diagram;
  title: string;
  references: number;
  tags: number;
  missing: number;
  omittedCards: number;
  omittedConnections: number;
};

const keyFor = (link: NoteLink) => JSON.stringify([link.kind, link.sourceId]);
function clipped(text: string, limit: number) {
  return text.slice(0, limit).replace(/[\ud800-\udbff]$/, '');
}
function stableHash(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

function nativeKind(link: NoteLink): Kind {
  if (link.kind === 'term') return 'mechanic';
  if (link.kind === 'currency' || link.kind === 'tag') return 'note';
  return link.kind;
}

/** Missing catalog records are flagged but preserved by exact source ID. Note,
 * build, currency and tag links are local reference identities outside Sources. */
function missingSource(link: NoteLink, data: Sources): boolean {
  if (link.kind === 'skill' || link.kind === 'support') return !!data.skills?.gems &&
    !data.skills.gems.some(gem => gem.id === link.sourceId && gem.kind === (link.kind === 'support' ? 'support' : 'active'));
  if (link.kind === 'unique' || link.kind === 'base') {
    const rows = link.kind === 'unique' ? data.catalog?.uniques : data.catalog?.bases;
    return !!rows && !rows.some(item => item.id === link.sourceId);
  }
  if (link.kind === 'passive') {
    const nodes = data.tree?.nodes;
    return !!nodes && !(Array.isArray(nodes) ? nodes.some(node => node.id === link.sourceId) : !!nodes[link.sourceId]);
  }
  if (link.kind === 'term') return !!data.theory?.terms && !data.theory.terms.some(term => term.id === link.sourceId);
  if (link.kind === 'mechanic') return !mechanics.some(mechanic => mechanic.id === link.sourceId) &&
    !!data.theory?.terms && !data.theory.terms.some(term => term.id === link.sourceId);
  return false;
}

function cardTitle(link: NoteLink) {
  return clipped(link.kind === 'tag' ? '#' + link.sourceId : (link.alias || link.title || link.kind), 200);
}
function cardNote(link: NoteLink, missing: boolean) {
  if (missing) return 'Referenced source missing from the current catalog.';
  if (link.kind === 'tag') return 'Notebook tag';
  if (link.kind === 'currency') return 'Currency reference';
  if (link.kind === 'note') return 'Linked notebook page';
  return undefined;
}

/** Build a deterministic document-reference diagram. Same-line edges describe
 * textual co-occurrence only, never a game mechanic or a build recommendation. */
export function mapNote(note: Note, data: Sources, options: Options): NoteMap {
  const spans = referenceSpans(note);
  const byKey = new Map<string, NoteLink>();
  const lineGroups = new Map<number, string[]>();
  const starts = [0, ...[...note.body.matchAll(/\r\n|\r|\n/g)].map(match => match.index + match[0].length)];
  let line = 0;
  for (const span of spans) {
    while (line + 1 < starts.length && starts[line + 1] <= span.start) line++;
    const key = keyFor(span.link);
    if (!byKey.has(key)) byKey.set(key, span.link);
    const group = lineGroups.get(line) ?? [];
    if (!group.includes(key)) group.push(key);
    lineGroups.set(line, group);
  }
  const all = [...byKey.entries()];
  const included = all.slice(0, maxCards - 1);
  const ids = new Map<string, string>();
  const existing = new Set<string>(['note-hub']);
  const missing = included.filter(([, link]) => missingSource(link, data)).length;
  const tags = included.filter(([, link]) => link.kind === 'tag').length;
  const references = included.length - tags;
  const omittedCards = all.length - included.length;
  const columns = Math.min(6, Math.max(1, Math.ceil(Math.sqrt(included.length))));
  const columnStep = cardWidth + 76;
  const rowStep = cardHeight + 56;
  const hubText = [references + ' reference' + (references === 1 ? '' : 's') + ' · ' + tags + ' tag' + (tags === 1 ? '' : 's'),
    omittedCards ? omittedCards + ' additional sources exceed the board limit.' : '',
    options.includeExcerpt ? clipped(note.body, 320) : '',
  ].filter(Boolean).join('\n');
  const hub: BoardNode = { id: 'note-hub', kind: 'note', sourceId: note.id, title: clipped(note.title.trim() || 'Untitled note', 200),
    note: hubText, x: (columns - 1) * columnStep / 2, y: 0 };
  const nodes: BoardNode[] = [hub];
  const edges: BoardEdge[] = [];
  for (const [index, [key, link]] of included.entries()) {
    const stem = 'ref-' + link.kind + '-' + stableHash(key);
    let id = stem;
    for (let suffix = 2; existing.has(id); suffix++) id = stem + '-' + suffix;
    existing.add(id); ids.set(key, id);
    const row = Math.floor(index / columns), col = index % columns;
    const rowLength = Math.min(columns, included.length - row * columns);
    const caption = cardNote(link, missingSource(link, data));
    nodes.push({
      id, kind: nativeKind(link), sourceId: link.sourceId, title: cardTitle(link),
      ...(caption && { note: caption }),
      x: col * columnStep + (columns - rowLength) * columnStep / 2,
      y: cardHeight + 112 + row * rowStep,
    });
    edges.push({ from: hub.id, to: id, label: link.kind === 'tag' ? 'Tag' : 'Reference' });
  }
  let omittedConnections = 0;
  if (options.connectSameLine) {
    const seen = new Set<string>();
    for (const group of lineGroups.values()) {
      const mapped = group.flatMap(key => ids.has(key) ? [ids.get(key)!] : []);
      for (let i = 0; i < mapped.length; i++) {
        for (let j = i + 1; j < mapped.length; j++) {
          const [from, to] = [mapped[i], mapped[j]].sort();
          const key = JSON.stringify([from, to]);
          if (seen.has(key)) continue;
          seen.add(key);
          if (edges.length >= maxEdges) omittedConnections++;
          else edges.push({ from, to, label: 'Same line' });
        }
      }
    }
  }
  return {
    diagram: { nodes, edges },
    title: clipped('Note map · ' + (note.title.trim() || 'Untitled note'), 200),
    references, tags, missing, omittedCards, omittedConnections,
  };
}
