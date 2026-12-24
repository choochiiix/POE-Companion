import { openTool } from '../tools';
import type { LinkChoice } from './types';

let incoming: { choice: LinkChoice; text?: string } | undefined;

/** Open Notes with a one-time source reference for explicit insertion. */
export function sendToNotes(choice: LinkChoice, text?: string) {
  incoming = { choice: { ...choice }, ...(text !== undefined ? { text } : {}) };
  openTool('notes');
}

export function takeNoteRef(): { choice: LinkChoice; text?: string } | undefined {
  const reference = incoming;
  incoming = undefined;
  return reference;
}

if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  if (location.hash !== '#notes') incoming = undefined;
});
