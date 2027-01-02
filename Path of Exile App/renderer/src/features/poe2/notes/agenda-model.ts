import type { Note } from './types.ts';
import { parseNote, toggleTask, type Block } from './reader-model.ts';
import { tagsOf } from './indexing.ts';

export type AgendaTask = { marker: number; text: string; done: boolean; heading?: string; depth: number };
export type AgendaNote = { note: Note; tags: string[]; tasks: AgendaTask[]; done: number };

export type TaskScope = 'open' | 'done' | 'all';

export function inTaskScope(task: AgendaTask, scope: TaskScope) {
  return scope === 'all' || task.done === (scope === 'done');
}

export function taskCountLabel(count: number, scope: TaskScope) {
  const label = scope === 'open' ? 'open' : scope === 'done' ? 'completed' : count === 1 ? 'task' : 'tasks';
  return count + ' ' + label;
}

export function agendaTasks(body: string): AgendaTask[] {
  return tasksInBlocks(parseNote(body));
}

export function tasksInBlocks(parsed: Block[]): AgendaTask[] {
  const tasks: AgendaTask[] = [];
  function walk(blocks: Block[], inherited: string | undefined, depth: number) {
    let heading = inherited;
    for (const block of blocks) {
      if (block.kind === 'heading') heading = block.text;
      else if (block.kind === 'quote') walk(block.children, heading, depth);
      else if (block.kind === 'list') {
        for (const item of block.items) {
          if (item.checked !== undefined && item.marker !== undefined) {
            tasks.push({ marker: item.marker, text: item.text, done: item.checked, heading, depth });
          }
          walk(item.children, heading, depth + 1);
        }
      }
    }
  }
  walk(parsed, undefined, 0);
  return tasks.sort((a, b) => a.marker - b.marker);
}

export function agendaNote(note: Note): AgendaNote {
  const tasks = agendaTasks(note.body);
  return { note, tags: tagsOf(note), tasks, done: tasks.filter(task => task.done).length };
}

export function changeAgendaTask(note: Note, task: AgendaTask, now = Date.now()): Note {
  const marker = note.body[task.marker];
  // Refuse an offset that no longer describes the same checkbox state.
  if (marker === undefined || (marker.toLowerCase() === 'x') !== task.done ||
      (marker !== ' ' && marker.toLowerCase() !== 'x')) return note;
  const body = toggleTask(note.body, task.marker);
  return body === note.body ? note : { ...note, body, updated: now };
}

export function agendaMatches(row: AgendaNote, task: AgendaTask, query: string, tag: string, build: string, buildName?: string) {
  if (tag && !row.tags.includes(tag)) return false;
  if (build === '__unlinked' ? !!row.note.buildId : build && row.note.buildId !== build) return false;
  const search = [row.note.title, task.text, task.heading, row.tags.join(' '), row.note.buildId, buildName].filter(Boolean).join(' ').toLocaleLowerCase();
  return query.trim().split(/\s+/).filter(Boolean).every(word => word.startsWith('#') ?
    row.tags.some(value => value.toLocaleLowerCase() === word.slice(1).toLocaleLowerCase()) :
    search.includes(word.toLocaleLowerCase()));
}
