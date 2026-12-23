import type { Note } from './types.ts';

const editPauseMs = 1200;
const maxPerNote = 18;
const maxTrackedNotes = 40;
const maxRevisions = 160;
const maxCharacters = 4_000_000;

export type NoteRevision = {
  id: number;
  capturedAt: number;
  note: Note;
};
type Captured = NoteRevision & { weight: number };
type Tracked = { current: Captured; revisions: Captured[]; lastChange: number; touched: number };

function copy(note: Note): Note {
  return { ...note, links: note.links.map(link => ({ ...link })) };
}

function same(first: Note, second: Note) {
  return first.title === second.title && first.body === second.body && first.starred === second.starred
    && first.buildId === second.buildId && JSON.stringify(first.links) === JSON.stringify(second.links);
}

export function createNoteHistory() {
  const tracked = new Map<string, Tracked>();
  let sequence = 0;

  function capture(note: Note, capturedAt: number): Captured {
    const snapshot = copy(note);
    return { id: ++sequence, note: snapshot, capturedAt, weight: JSON.stringify(snapshot).length };
  }

  function append(state: Tracked) {
    if (state.revisions[0] && same(state.revisions[0].note, state.current.note)) return;
    state.revisions.unshift(state.current);
    if (state.revisions.length > maxPerNote) state.revisions.length = maxPerNote;
  }

  function trim() {
    const states = [...tracked.entries()].sort((a, b) => a[1].touched - b[1].touched);
    while (states.length > maxTrackedNotes) {
      const entry = states.shift()!;
      tracked.delete(entry[0]);
    }
    const weight = () => states.reduce((total, [, state]) =>
      total + state.current.weight + state.revisions.reduce((sum, revision) => sum + revision.weight, 0), 0);
    let count = states.reduce((total, [, state]) => total + state.revisions.length, 0);
    let characters = weight();
    while (count > maxRevisions || characters > maxCharacters) {
      let oldest: Tracked | undefined;
      let time = Infinity;
      for (const [, state] of states) {
        const revision = state.revisions.at(-1);
        if (revision && revision.capturedAt < time) { oldest = state; time = revision.capturedAt; }
      }
      if (oldest) {
        const removed = oldest.revisions.pop()!;
        characters -= removed.weight;
        count--;
      } else if (states.length > 1) {
        const [id, state] = states.shift()!;
        tracked.delete(id);
        characters -= state.current.weight;
      } else break;
    }
  }

  /** Consecutive edits within an editing burst retain its starting revision;
   * the next edit after a pause preserves the previous completed burst. */
  function observe(note: Note, now = Date.now()) {
    const state = tracked.get(note.id);
    if (!state) {
      tracked.set(note.id, { current: capture(note, now), revisions: [], lastChange: -Infinity, touched: now });
      trim();
      return;
    }
    state.touched = now;
    if (same(state.current.note, note)) return;
    if (now - state.lastChange >= editPauseMs) append(state);
    state.current = capture(note, now);
    state.lastChange = now;
    trim();
  }

  function checkpoint(note: Note, now = Date.now()) {
    observe(note, now);
    const state = tracked.get(note.id);
    if (!state) return;
    append(state);
    state.lastChange = now;
    trim();
  }

  function revisions(note: Note): NoteRevision[] {
    return (tracked.get(note.id)?.revisions ?? []).filter(row => !same(row.note, note))
      .map(row => ({ id: row.id, capturedAt: row.capturedAt, note: copy(row.note) }));
  }

  return { observe, checkpoint, revisions };
}

export const noteHistory = createNoteHistory();

export function relativeRevisionAge(capturedAt: number, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - capturedAt) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + ' min ago';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' hr ago';
  const days = Math.floor(hours / 24);
  return days + ' day' + (days === 1 ? '' : 's') + ' ago';
}

export type DiffLine = { kind: 'same' | 'removed' | 'added'; text: string };
export type NoteDiff = { lines: DiffLine[]; removed: number; added: number; bounded: boolean };

/** Line-aligned LCS with a hard matrix limit. Long changed regions fall back to
 * exact prefix/suffix plus removed and added middle blocks. */
export function diffNoteBody(before: string, after: string): NoteDiff {
  const a = before ? before.split(/\r?\n/) : [];
  const b = after ? after.split(/\r?\n/) : [];
  let start = 0, aEnd = a.length, bEnd = b.length;
  while (start < aEnd && start < bEnd && a[start] === b[start]) start++;
  while (aEnd > start && bEnd > start && a[aEnd - 1] === b[bEnd - 1]) { aEnd--; bEnd--; }
  const lines: DiffLine[] = a.slice(0, start).map(text => ({ kind: 'same', text }));
  const old = a.slice(start, aEnd), next = b.slice(start, bEnd);
  const columns = next.length + 1;
  const bounded = (old.length + 1) * columns > 250_000;
  if (bounded) {
    for (const text of old) lines.push({ kind: 'removed', text });
    for (const text of next) lines.push({ kind: 'added', text });
  } else {
    const matrix = new Uint32Array((old.length + 1) * columns);
    for (let i = old.length - 1; i >= 0; i--) for (let j = next.length - 1; j >= 0; j--) {
      matrix[i * columns + j] = old[i] === next[j]
        ? matrix[(i + 1) * columns + j + 1]! + 1
        : Math.max(matrix[(i + 1) * columns + j]!, matrix[i * columns + j + 1]!);
    }
    let i = 0, j = 0;
    while (i < old.length || j < next.length) {
      if (i < old.length && j < next.length && old[i] === next[j]) {
        lines.push({ kind: 'same', text: old[i++]! }); j++;
      } else if (i < old.length && (j === next.length || matrix[(i + 1) * columns + j]! >= matrix[i * columns + j + 1]!)) {
        lines.push({ kind: 'removed', text: old[i++]! });
      } else {
        lines.push({ kind: 'added', text: next[j++]! });
      }
    }
  }
  for (const text of a.slice(aEnd)) lines.push({ kind: 'same', text });
  return { lines, bounded, removed: lines.filter(line => line.kind === 'removed').length,
    added: lines.filter(line => line.kind === 'added').length };
}

export type DisplayDiffLine = DiffLine | { kind: 'omitted'; count: number };

/** Keep two context lines on either side of a change and collapse other lines. */
export function compactDiff(diff: NoteDiff): DisplayDiffLine[] {
  const visible = new Set<number>();
  diff.lines.forEach((line, index) => {
    if (line.kind === 'same') return;
    for (let i = Math.max(0, index - 2); i <= Math.min(diff.lines.length - 1, index + 2); i++) visible.add(i);
  });
  const result: DisplayDiffLine[] = [];
  let omitted = 0;
  diff.lines.forEach((line, index) => {
    if (!visible.has(index)) { omitted++; return; }
    if (omitted) { result.push({ kind: 'omitted', count: omitted }); omitted = 0; }
    result.push(line);
  });
  if (omitted) result.push({ kind: 'omitted', count: omitted });
  return result;
}
