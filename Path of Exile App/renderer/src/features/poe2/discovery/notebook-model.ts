import { normalize } from './search.ts';
import type { Note, NoteLink } from '../notes/types.ts';
import { agendaNote, type AgendaTask } from '../notes/agenda-model.ts';
import { usedLinks } from '../notes/indexing.ts';
import { inlineTokens, type Inline } from '../notes/reader-model.ts';
import type { Hit } from './index.ts';

export type NotebookQuery = { scope?: 'Notes' | 'Tasks'; words: string[]; tags: string[]; text: string };
export function parseNotebookQuery(raw: string): NotebookQuery {
  const prefix = /^\s*(note|task)\s*:\s*/i.exec(raw);
  const text = prefix ? raw.slice(prefix[0].length) : raw;
  const terms = text.trim().split(/\s+/).filter(Boolean);
  const tags = terms.filter(term => /^#[\p{L}\p{N}_-]+$/u.test(term)).map(term => normalize(term.slice(1)));
  const words = terms.filter(term => !/^#[\p{L}\p{N}_-]+$/u.test(term)).map(normalize);
  return { scope: prefix ? prefix[1].toLowerCase() === 'task' ? 'Tasks' : 'Notes' : undefined, words, tags, text: words.join(' ') };
}

function plainInline(tokens: Inline[]): string {
  return tokens.map(token => token.kind === 'strong' || token.kind === 'em' || token.kind === 'strike' ?
    plainInline(token.children) : token.kind === 'tag' ? '#' + token.text : token.text).join('');
}

export type NotebookIndex = {
  note: Note; tags: string[]; links: NoteLink[]; tasks: AgendaTask[];
  title: string; body: string; source: string; context: string; buildName?: string;
};
export function indexNotebook(notes: Note[], buildNames: ReadonlyMap<string,string>, cache: Map<string, NotebookIndex> = new Map()) {
  return notes.map(note => {
    const prior = cache.get(note.id);
    const buildName = note.buildId ? buildNames.get(note.buildId) : undefined;
    if (prior?.note === note && prior.buildName === buildName) return prior;
    // Reuse parsed offsets and link identities when edits affect note metadata alone.
    const sameBody = prior && prior.note.body === note.body;
    const agenda = sameBody ? { tasks: prior.tasks, tags: prior.tags } : agendaNote(note);
    const links = sameBody && prior.note.links === note.links ? prior.links : usedLinks(note);
    const indexed: NotebookIndex = {
      note, tags: agenda.tags, links, tasks: agenda.tasks, title: normalize(note.title),
      body: sameBody ? prior.body : normalize(note.body),
      source: normalize(links.map(link => [link.title,link.alias,link.sourceId,link.kind].join(' ')).join(' ')),
      context: normalize([note.id, note.title, note.buildId, buildName, agenda.tags.join(' ')].filter(Boolean).join(' ')),
      buildName,
    };
    cache.set(note.id, indexed);
    return indexed;
  });
}

export type NotebookHit = Hit & {
  note: Note; tags: string[]; links: NoteLink[]; tasks: AgendaTask[]; task?: AgendaTask;
  snippet: string; rank: number; buildName?: string;
};

function snippet(row: NotebookIndex, query: NotebookQuery) {
  const lines = row.note.body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const match = lines.find(line => query.words.some(word => normalize(line).includes(word))) ?? lines.find(line => !/^#{1,6}\s/.test(line)) ?? lines[0];
  return match ? plainInline(inlineTokens(match.replace(/^#{1,6}\s+|^[-*+]\s+\[[ xX]\]\s*/g, ''))).slice(0, 380) : '';
}

function noteHit(row: NotebookIndex, query: NotebookQuery, rank: number): NotebookHit {
  const preview = snippet(row, query);
  return {
    id: row.note.id, key: 'Note:' + row.note.id, kind: 'Note', name: row.note.title,
    info: preview || 'Personal note', index: row.context, note: row.note, tags: row.tags, links: row.links,
    tasks: row.tasks, snippet: preview, rank, buildName: row.buildName,
  };
}

function taskHit(row: NotebookIndex, task: AgendaTask, rank: number): NotebookHit {
  const name = plainInline(inlineTokens(task.text)).trim() || 'Untitled task';
  return {
    id: row.note.id + ':' + task.marker, key: 'Task:' + row.note.id + ':' + task.marker,
    kind: 'Task', name: name.slice(0, 160), info: row.note.title + ' · ' + (task.done ? 'Completed' : 'Open task'),
    index: normalize([name, row.context, task.heading].join(' ')), note: row.note, tags: row.tags,
    links: row.links, tasks: row.tasks, task, snippet: name, rank, buildName: row.buildName,
  };
}

export function searchNotebook(index: NotebookIndex[], query: NotebookQuery, tasksOnly = false, scoped = false) {
  const notes: Array<{ row: NotebookIndex; rank: number }> = [];
  const tasks: Array<{ row: NotebookIndex; task: AgendaTask; rank: number }> = [];
  for (const row of index) {
    if (!query.tags.every(tag => row.tags.some(value => normalize(value) === tag))) continue;
    const all = [row.context, row.body, row.source].join(' ');
    if (!tasksOnly && query.words.every(word => all.includes(word))) {
      const rank = !query.text ? 4 : row.title === query.text || normalize(row.note.id) === query.text ? 0
        : row.title.startsWith(query.text) ? 1 : row.title.includes(query.text) ? 2
          : row.source.includes(query.text) ? 3 : 5;
      notes.push({ row, rank });
    }
    for (const task of row.tasks) {
      const title = normalize(task.text);
      const context = [title, normalize(task.heading ?? ''), row.context].join(' ');
      if (!query.words.every(word => context.includes(word))) continue;
      const rank = !query.text ? (task.done ? 5 : 3) :
        title === query.text ? 0 : title.startsWith(query.text) ? 1 : title.includes(query.text) ? 2 : 4;
      tasks.push({ row, task, rank });
    }
  }
  function sorter(left: { row: NotebookIndex; task?: AgendaTask; rank: number }, right: { row: NotebookIndex; task?: AgendaTask; rank: number }) {
    return left.rank - right.rank ||
      Number(left.task?.done === true) - Number(right.task?.done === true) ||
      right.row.note.updated - left.row.note.updated || left.row.note.id.localeCompare(right.row.note.id);
  }
  notes.sort(sorter);
  tasks.sort(sorter);
  return {
    notes: notes.slice(0, scoped ? 40 : 8).map(({ row, rank }) => noteHit(row, query, rank)),
    tasks: tasks.slice(0, scoped ? 60 : 10).map(({ row, task, rank }) => taskHit(row, task, rank)),
  };
}

export function recentNotebookHits(index: NotebookIndex[], limit = 3) {
  return [...index].sort((a,b) => b.note.updated - a.note.updated).slice(0, limit)
    .map(row => noteHit(row, { words: [], tags: [], text: '' }, 4));
}
