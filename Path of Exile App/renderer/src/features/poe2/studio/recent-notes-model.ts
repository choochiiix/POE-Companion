import type { Note } from '../notes/types.ts';
import { agendaNote } from '../notes/agenda-model.ts';
import { usedLinks } from '../notes/indexing.ts';
import { inlineTokens, parseNote, type Inline, type Block } from '../notes/reader-model.ts';

function inlinePlain(tokens: Inline[]): string {
  return tokens.map(token => {
    if ('children' in token) return inlinePlain(token.children);
    if (token.kind === 'tag') return '#' + token.text;
    return token.text;
  }).join('');
}

function excerpt(blocks: Block[]): string {
  for (const block of blocks) {
    if (block.kind === 'paragraph') return block.text;
    if (block.kind === 'list') {
      for (const item of block.items) {
        if (item.text.trim()) return item.text;
        const nested = excerpt(item.children);
        if (nested) return nested;
      }
    }
    if (block.kind === 'quote') {
      const quote = excerpt(block.children);
      if (quote) return quote;
    }
  }
  return blocks.find(block => block.kind === 'heading')?.text ?? '';
}

export function noteCard(note: Note) {
  const agenda = agendaNote(note);
  return {
    note, links: usedLinks(note), tags: agenda.tags, done: agenda.done, total: agenda.tasks.length,
    excerpt: inlinePlain(inlineTokens(excerpt(parseNote(note.body)))).replace(/\s+/g, ' ').trim(),
  };
}

export function recentForBuild(notes: Note[], buildId: string, limit = 3) {
  const own = notes.filter(note => note.buildId === buildId);
  const linked = notes.filter(note => note.buildId !== buildId &&
    note.links.some(link => link.kind === 'build' && link.sourceId === buildId) &&
    usedLinks(note).some(link => link.kind === 'build' && link.sourceId === buildId));
  const relevant = [...own, ...linked];
  const sorted = (relevant.length ? relevant : [...notes]).sort((a,b) => b.updated - a.updated || b.created - a.created || a.title.localeCompare(b.title));
  return { relevant: relevant.length, entries: sorted.slice(0, limit).map(noteCard) };
}
