import { referenceSpans, triggerAt } from './indexing.ts';
import { maxBody, type Note, type NoteLink } from './types.ts';

export type InkSelection = { start: number; end: number; backward?: boolean };
export type InkContent = Pick<Note, 'body' | 'links'>;
export type InkRevision = InkContent & { selection: InkSelection };
export type InkPart = { key: string; start: number; end: number; text: string; link?: NoteLink };
export type InkPicker = { start: number; end: number; query: string; tagsOnly: boolean };

export function inkParts(note: Note): InkPart[] {
  const parts: InkPart[] = [];
  let cursor = 0;
  let index = 0;
  for (const span of referenceSpans(note)) {
    if (span.start < cursor || span.end <= span.start || span.end > note.body.length) continue;
    const text = note.body.slice(cursor, span.start);
    parts.push({ key: 'text-' + index, start: cursor, end: span.start, text });
    if (/[\r\n]$/.test(text)) parts.push({ key: 'line-anchor-' + index, start: span.start, end: span.start, text: '' });
    parts.push({ key: 'ref-' + index + '-' + span.link.kind + ':' + span.link.sourceId, start: span.start, end: span.end,
      text: note.body.slice(span.start, span.end), link: span.link });
    cursor = span.end;
    index++;
  }
  const tail = note.body.slice(cursor);
  parts.push({ key: 'text-' + index, start: cursor, end: note.body.length, text: tail });
  // Chromium can normalize a caret at a trailing newline back to the previous
  // line's final text offset. A zero-length rendered anchor gives the new line
  // a real editable caret location without adding a character to the note.
  if (/[\r\n]$/.test(tail)) parts.push({ key: 'line-anchor-' + index, start: note.body.length, end: note.body.length, text: '' });
  return parts;
}

export function clampSelection(selection: InkSelection, length: number): InkSelection {
  const start = Math.max(0, Math.min(length, selection.start));
  const end = Math.max(start, Math.min(length, selection.end));
  return { start, end, backward: selection.backward };
}
export function validBody(body: string) {
  if (body.length > maxBody) return 'This note has reached its ' + maxBody.toLocaleString() + '-character limit.';
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]|[\ud800-\udfff]/u.test(body)) return 'Text contains an unsupported control character or invalid Unicode sequence.';
  return undefined;
}

export function insertText(body: string, selection: InkSelection, text: string) {
  const range = clampSelection(selection, body.length);
  const next = body.slice(0, range.start) + text + body.slice(range.end);
  const caret = range.start + text.length;
  return { body: next, selection: { start: caret, end: caret } };
}

function previousCharacter(body: string, caret: number) {
  const trailing = body.charCodeAt(caret - 1);
  if (trailing >= 0xdc00 && trailing <= 0xdfff && caret > 1) return caret - 2;
  if (body.slice(caret - 2, caret) === '\r\n') return caret - 2;
  return Math.max(0, caret - 1);
}
function nextCharacter(body: string, caret: number) {
  const leading = body.charCodeAt(caret);
  if (leading >= 0xd800 && leading <= 0xdbff) return Math.min(body.length, caret + 2);
  if (body.slice(caret, caret + 2) === '\r\n') return caret + 2;
  return Math.min(body.length, caret + 1);
}

/** Expand partial reference selections to preserve or remove each complete token. */
export function atomicRange(note: Note, selection: InkSelection): InkSelection {
  const range = clampSelection(selection, note.body.length);
  for (const span of referenceSpans(note)) {
    if (range.start > span.start && range.start < span.end) range.start = span.start;
    if (range.end > span.start && range.end < span.end) range.end = span.end;
  }
  return range;
}

export function deleteRange(note: Note, selection: InkSelection, inputType: string): InkSelection {
  const range = atomicRange(note, selection);
  if (range.start !== range.end) return range;
  const caret = range.start;
  const backward = inputType.endsWith('Backward');
  const forward = inputType.endsWith('Forward');
  if (!backward && !forward) return range;
  const adjacent = referenceSpans(note).find(span => backward ? span.end === caret : span.start === caret);
  if (adjacent) return { start: adjacent.start, end: adjacent.end };
  if (inputType.includes('Word')) {
    if (backward) {
      const match = /(?:\s+[^\s]+|[^\s]+|\s+)$/.exec(note.body.slice(0, caret));
      return atomicRange(note, { start: caret - (match?.[0].length ?? 0), end: caret });
    }
    const match = /^(?:\s+[^\s]+|[^\s]+|\s+)/.exec(note.body.slice(caret));
    return atomicRange(note, { start: caret, end: caret + (match?.[0].length ?? 0) });
  }
  if (inputType.includes('Line')) return atomicRange(note, backward
    ? { start: (caret === 0 ? 0 : note.body.lastIndexOf('\n', caret - 1) + 1), end: caret }
    : { start: caret, end: note.body.indexOf('\n', caret) < 0 ? note.body.length : note.body.indexOf('\n', caret) });
  return { start: backward ? previousCharacter(note.body, caret) : caret, end: forward ? nextCharacter(note.body, caret) : caret };
}

export function pickerAt(body: string, selection: InkSelection): InkPicker | undefined {
  if (selection.start !== selection.end) return undefined;
  const trigger = triggerAt(body, selection.end);
  return trigger ? { ...trigger, end: selection.end } : undefined;
}

export function lineMarker(body: string, selection: InkSelection, marker: '## ' | '- [ ] ') {
  const start = selection.start === 0 ? 0 : body.lastIndexOf('\n', selection.start - 1) + 1;
  const line = body.slice(start, body.indexOf('\n', start) < 0 ? body.length : body.indexOf('\n', start));
  const existing = marker === '## ' ? /^#{1,6} /.exec(line)?.[0] : /^- \[[ xX]\] /.exec(line)?.[0];
  const replacement = existing === marker ? '' : marker;
  const removed = existing?.length ?? 0;
  const next = body.slice(0, start) + replacement + body.slice(start + removed);
  const delta = replacement.length - removed;
  return { body: next, selection: clampSelection({ start: Math.max(start + replacement.length, selection.start + delta),
    end: Math.max(start + replacement.length, selection.end + delta) }, next.length) };
}

export function sameContent(a: InkContent, b: InkContent) {
  return a.body === b.body && JSON.stringify(a.links) === JSON.stringify(b.links);
}
