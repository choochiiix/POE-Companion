import { readNotes, saveNotes, validateNotebook, type ReadNotesResult } from './storage.ts';
import type { Notebook } from './types.ts';

type State = ReadNotesResult & { writing?: boolean };
const listeners = new Set<() => void>();
let current: State | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

export function subscribeNotebook(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify(next: State) {
  current = next;
  for (const listener of listeners) listener();
}
export function readLiveNotebook(): State {
  return current ??= readNotes();
}
/** Every editor uses this instance, including capture dialogs outside the Notes page. */
export function writeLiveNotebook(next: Notebook): string | undefined {
  const before = readLiveNotebook();
  try { validateNotebook(next.notes, next.activeId); }
  catch (error) { return String(error); }
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  const warning = saveNotes(next.notes, next.activeId);
  notify({ notes: next.notes, activeId: next.activeId, warning: warning || (before.warning && readNotes().warning) });
  return warning;
}
export function flushNotebook() {
  if (current?.writing) writeLiveNotebook(current);
}
/** Reflect typing immediately. Coalesce durable writes and flush before leaving. */
export function editLiveNotebook(next: Notebook) {
  const existing = readLiveNotebook();
  if (timer !== undefined) clearTimeout(timer);
  notify({ notes: next.notes, activeId: next.activeId, writing: true, warning: existing.warning });
  timer = setTimeout(flushNotebook, 240);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushNotebook);
  window.addEventListener('beforeunload', flushNotebook);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNotebook();
  });
}
