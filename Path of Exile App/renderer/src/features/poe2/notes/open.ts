import { openTool } from '../tools';

let incomingId: string | undefined;

/** Jump to the exact saved note on the next Notes workspace activation. */
export function openNote(id: string) {
  if (typeof id !== 'string' || !id.trim() || id.length > 420) return;
  incomingId = id;
  openTool('notes');
}

export function takeNoteId(): string | undefined {
  const id = incomingId;
  incomingId = undefined;
  return id;
}

if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  if (location.hash !== '#notes') incomingId = undefined;
});
