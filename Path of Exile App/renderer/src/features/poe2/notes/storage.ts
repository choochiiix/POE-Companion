import { noteKinds, maxNotes, maxTitle, maxBody, maxLinks, maxAlias, type Note, type NoteKind, type NoteLink, type Notebook } from './types.ts';

export const NOTES_STORAGE_KEY = 'poe-companion.poe2.notes.v1';
const format = 'poe-companion-poe2-notebook';
const maxIdentifier = 420;
const maxLinkTitle = 420;
// Bound imported text using the declared record limits, allowing for JSON
// escaping, field names and formatting without silently truncating a note.
const maxNotebookCharacters = maxNotes * ((maxBody + maxTitle + maxIdentifier * 2) * 6 +
  maxLinks * ((maxIdentifier + maxLinkTitle + maxAlias) * 6 + 256) + 2048);

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
type Mode = 'uninitialized' | 'durable' | 'denied' | 'invalid' | 'conflict';
export type ReadNotesResult = Notebook & { warning?: string; fresh?: boolean };

function plainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function keysAllowed(value: Record<string, unknown>, keys: readonly string[]) {
  return Reflect.ownKeys(value).every(key => {
    if (typeof key !== 'string' || !keys.includes(key)) return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return !!descriptor?.enumerable && 'value' in descriptor;
  });
}

function validText(value: unknown, maximum: number, empty = false, multiline = false): value is string {
  if (typeof value !== 'string' || value.length > maximum || (!empty && !value.trim())) return false;
  const invalidControls = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u
    : /[\u0000-\u001f\u007f-\u009f]/u;
  // Unicode mode matches lone surrogates here, not valid paired characters.
  return !invalidControls.test(value) && !/[\ud800-\udfff]/u.test(value);
}

function validKind(value: unknown): value is NoteKind {
  return noteKinds.some(kind => kind === value);
}

function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validateLink(raw: unknown): NoteLink {
  if (!plainRecord(raw) || !keysAllowed(raw, ['kind', 'sourceId', 'title', 'alias']) ||
      !validKind(raw.kind) || !validText(raw.sourceId, maxIdentifier) ||
      !validText(raw.title, maxLinkTitle) || !validText(raw.alias, maxAlias) || /[\[\]]/.test(raw.alias)) {
    throw Error('Invalid note link. Check its kind, source identity, title and readable alias.');
  }
  return { kind: raw.kind, sourceId: raw.sourceId, title: raw.title, alias: raw.alias };
}

export function validateNote(raw: unknown): Note {
  if (!plainRecord(raw) || !keysAllowed(raw, ['id', 'title', 'body', 'links', 'created', 'updated', 'starred', 'buildId']) ||
      !validText(raw.id, maxIdentifier) || !validText(raw.title, maxTitle, true) ||
      !validText(raw.body, maxBody, true, true) ||
      !Array.isArray(raw.links) || raw.links.length > maxLinks ||
      !timestamp(raw.created) || !timestamp(raw.updated) || raw.updated < raw.created ||
      typeof raw.starred !== 'boolean' || (raw.buildId !== undefined && !validText(raw.buildId, maxIdentifier))) {
    throw Error('Invalid note. Check its identity, title, text, link limit and timestamps.');
  }
  const links = Array.from(raw.links, validateLink);
  // Aliases deliberately retain case and whitespace. They need not be used
  // in the note body yet, and linked records may disappear from the catalog.
  if (new Set(links.map(link => link.alias)).size !== links.length) throw Error('Duplicate note link alias.');
  return {
    id: raw.id, title: raw.title, body: raw.body, links, created: raw.created, updated: raw.updated,
    starred: raw.starred, ...(raw.buildId !== undefined && { buildId: raw.buildId }),
  };
}

/** Validate the complete notebook and retain only the defined JSON fields. */
export function validateNotebook(notes: unknown, activeId: unknown): Notebook {
  if (!Array.isArray(notes) || notes.length > maxNotes ||
      !validText(activeId, maxIdentifier, !notes.length)) throw Error('Invalid notebook or note limit exceeded.');
  const checked = Array.from(notes, validateNote);
  const ids = new Set(checked.map(note => note.id));
  if (ids.size !== checked.length) throw Error('Duplicate note identity.');
  if (checked.length ? !ids.has(activeId) : activeId !== '') throw Error('The active note does not exist in this notebook.');
  return { notes: checked, activeId };
}

export function parseNotebook(raw: string): Notebook {
  if (typeof raw !== 'string' || raw.length > maxNotebookCharacters) throw Error('Notebook data exceeds the declared size limits.');
  const value = JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw Error('Unsafe notebook property.');
    return value;
  }) as unknown;
  if (!plainRecord(value) || !keysAllowed(value, ['format', 'version', 'notes', 'activeId']) ||
      value.format !== format || value.version !== 1) throw Error('Expected a version 1 PoE2 notebook.');
  return validateNotebook(value.notes, value.activeId);
}

export function serializeNotebook(notes: Note[], activeId: string): string {
  return JSON.stringify({ format, version: 1, ...validateNotebook(notes, activeId) });
}

let mode: Mode = 'uninitialized';
let memory: Notebook = { notes: [], activeId: '' };
let known: string | null = null;
let port: StoragePort | undefined;
let warning: string | undefined;
let fresh = false;

function setWarning(next: Exclude<Mode, 'uninitialized' | 'durable'>, reason: string) {
  mode = next;
  warning = reason;
  fresh = false;
  if (next === 'denied') port = undefined;
}

function storage(): StoragePort {
  const value = typeof window === 'undefined' ? globalThis.localStorage : window.localStorage;
  if (!value) throw Error('Notebook storage unavailable.');
  return value;
}

function initialize() {
  if (mode !== 'uninitialized') return;
  try {
    port = storage();
    known = port.getItem(NOTES_STORAGE_KEY);
  } catch {
    setWarning('denied', 'Notebook storage unavailable. Changes are kept for this session; export notes before reloading.');
    return;
  }
  try {
    if (known !== null) memory = parseNotebook(known);
    mode = 'durable';
    fresh = known === null;
  } catch (error) {
    setWarning('invalid', 'Saved notebook data is invalid and has been preserved. Local changes are session-only; export notes before reloading. ' +
      (error instanceof Error ? error.message : String(error)));
  }
}

function checkExternalChange() {
  if (mode !== 'durable' || !port) return;
  try {
    if (port.getItem(NOTES_STORAGE_KEY) !== known)
      setWarning('conflict', 'Notebook storage changed elsewhere. Your local copy remains for this session; export it before reloading.');
  } catch {
    setWarning('denied', 'Notebook storage unavailable. Changes are kept for this session; export notes before reloading.');
  }
}

export function readNotes(): ReadNotesResult {
  initialize();
  checkExternalChange();
  return {
    ...validateNotebook(memory.notes, memory.activeId),
    ...(warning && { warning }), ...(fresh && { fresh: true }),
  };
}

export function saveNotes(notes: Note[], activeId: string): string | undefined {
  let checked: Notebook, serialized: string;
  try {
    checked = validateNotebook(notes, activeId);
    serialized = JSON.stringify({ format, version: 1, ...checked });
  } catch (error) {
    return error instanceof Error ? error.message : 'Notebook could not be saved.';
  }
  initialize();
  checkExternalChange();
  // The local valid copy is retained even when durable storage is denied,
  // invalid or changed concurrently. Never replace original invalid bytes.
  memory = checked;
  fresh = false;
  if (mode !== 'durable' || !port) return warning;
  try {
    port.setItem(NOTES_STORAGE_KEY, serialized);
    known = serialized;
    return undefined;
  } catch {
    setWarning('denied', 'Notebook storage unavailable or full. Changes are kept for this session; export notes before reloading.');
    return warning;
  }
}
