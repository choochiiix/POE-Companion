import { kinds, maxBoards, maxCards, maxEdges, type Board, type BoardEdge, type BoardNode, type Kind } from './types.ts';

export const CANVAS_STORAGE_KEY = 'poe-companion.poe2.canvas.v1';
const shelfFormat = 'poe-companion-poe2-canvas';
const boardFormat = 'poe-companion-poe2-canvas-board';
const maxBoardBytes = 2 * 1024 * 1024;
const maxShelfBytes = maxBoards * maxBoardBytes;
const maxIdentifier = 420;
const maxTitle = 200;
const maxBuildTitle = 420;
const maxNote = 1000;
const maxLabel = 120;
const maxPosition = 100000;

type Shelf = { boards: Board[]; activeId: string };
export type ReadBoardsResult = Shelf & { warning?: string; fresh?: boolean };
type Mode = 'uninitialized' | 'durable' | 'denied' | 'invalid' | 'conflict';
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;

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
  // In Unicode mode this range catches lone surrogates, while valid paired
  // characters such as emoji remain a single code point outside the range.
  return !invalidControls.test(value) && !/[\ud800-\udfff]/u.test(value);
}

function position(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= maxPosition;
}

function validKind(value: unknown): value is Kind {
  return kinds.some(kind => kind === value);
}

function validateNode(raw: unknown): BoardNode {
  if (!plainRecord(raw) || !keysAllowed(raw, ['id', 'kind', 'sourceId', 'title', 'note', 'x', 'y']) ||
      !validText(raw.id, maxIdentifier) || !validKind(raw.kind) ||
      !validText(raw.sourceId, maxIdentifier, raw.kind === 'note') ||
      !validText(raw.title, raw.kind === 'build' ? maxBuildTitle : maxTitle) ||
      (raw.note !== undefined && !validText(raw.note, maxNote, true, true)) ||
      !position(raw.x) || !position(raw.y)) {
    throw Error('Invalid canvas card. Check source, kind, title, note, identity and position.');
  }
  return {
    id: raw.id, kind: raw.kind, sourceId: raw.sourceId, title: raw.title, x: raw.x, y: raw.y,
    ...(raw.note !== undefined && { note: raw.note }),
  };
}

function validateEdge(raw: unknown, ids: Set<string>): BoardEdge {
  if (!plainRecord(raw) || !keysAllowed(raw, ['from', 'to', 'label']) ||
      !validText(raw.from, maxIdentifier) || !validText(raw.to, maxIdentifier) ||
      raw.from === raw.to || !ids.has(raw.from) || !ids.has(raw.to) ||
      (raw.label !== undefined && !validText(raw.label, maxLabel, true))) {
    throw Error('Invalid canvas connection. Connections must link distinct cards that exist on the board.');
  }
  return { from: raw.from, to: raw.to, ...(raw.label !== undefined && { label: raw.label }) };
}

/** Rebuild and validate the complete board without retaining arbitrary source data. */
export function validateBoard(raw: unknown): Board {
  if (!plainRecord(raw) || !keysAllowed(raw, ['id', 'title', 'nodes', 'edges']) ||
      !validText(raw.id, maxIdentifier) || !validText(raw.title, maxTitle) ||
      !Array.isArray(raw.nodes) || raw.nodes.length > maxCards ||
      !Array.isArray(raw.edges) || raw.edges.length > maxEdges) {
    throw Error('Invalid canvas board. Check its identity, title and card/connection limits.');
  }
  const nodes = Array.from(raw.nodes, validateNode);
  const ids = new Set(nodes.map(node => node.id));
  if (ids.size !== nodes.length) throw Error('Duplicate canvas card identity.');
  const edges = Array.from(raw.edges, edge => validateEdge(edge, ids));
  const pairs = edges.map(edge => JSON.stringify([edge.from, edge.to]));
  if (new Set(pairs).size !== pairs.length) throw Error('Duplicate canvas connection.');
  return { id: raw.id, title: raw.title, nodes, edges };
}

export function validateBoards(boards: unknown, activeId: unknown): Shelf {
  if (!Array.isArray(boards) || !boards.length || boards.length > maxBoards ||
      !validText(activeId, maxIdentifier)) throw Error('A canvas shelf must have 1–16 boards and a valid active board.');
  const checked = Array.from(boards, validateBoard);
  const ids = new Set(checked.map(board => board.id));
  if (ids.size !== checked.length) throw Error('Duplicate canvas board identity.');
  if (!ids.has(activeId)) throw Error('Active canvas board does not exist.');
  return { boards: checked, activeId };
}

function parseJson(raw: string, maximum: number): unknown {
  if (typeof raw !== 'string' || raw.length > maximum || new TextEncoder().encode(raw).byteLength > maximum)
    throw Error('Canvas data exceeds the file size limit.');
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw Error('Unsafe canvas property.');
    return value;
  });
}

export function parseBoard(raw: string): Board {
  const value = parseJson(raw, maxBoardBytes);
  if (!plainRecord(value) || !keysAllowed(value, ['format', 'version', 'board']) ||
      value.format !== boardFormat || value.version !== 1) throw Error('Expected a version 1 PoE2 canvas board.');
  return validateBoard(value.board);
}

export function serializeBoard(board: Board): string {
  const raw = JSON.stringify({ format: boardFormat, version: 1, board: validateBoard(board) });
  if (new TextEncoder().encode(raw).byteLength > maxBoardBytes) throw Error('Canvas board exceeds the file size limit.');
  return raw;
}

function parseShelf(raw: string): Shelf {
  const value = parseJson(raw, maxShelfBytes);
  if (!plainRecord(value) || !keysAllowed(value, ['format', 'version', 'boards', 'activeId']) ||
      value.format !== shelfFormat || value.version !== 1) throw Error('Expected a version 1 PoE2 canvas shelf.');
  return validateBoards(value.boards, value.activeId);
}
function serializeShelf(shelf: Shelf) {
  return JSON.stringify({ format: shelfFormat, version: 1, ...shelf });
}

function initialShelf(): Shelf {
  return { boards: [{ id: 'canvas-1', title: 'Theorycrafting board', nodes: [], edges: [] }], activeId: 'canvas-1' };
}

let mode: Mode = 'uninitialized';
let memory = initialShelf();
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
  if (!value) throw Error('Canvas storage unavailable.');
  return value;
}

function initialize() {
  if (mode !== 'uninitialized') return;
  try {
    port = storage();
    known = port.getItem(CANVAS_STORAGE_KEY);
  } catch {
    setWarning('denied', 'Canvas storage unavailable. Changes are kept in this session; export boards before reloading.');
    return;
  }
  try {
    if (known !== null) memory = parseShelf(known);
    mode = 'durable';
    fresh = known === null;
  } catch (error) {
    setWarning('invalid', 'Stored canvas data is invalid and has been preserved. Local changes are session-only; export boards before reloading. ' +
      (error instanceof Error ? error.message : String(error)));
  }
}

function checkExternalChange() {
  if (mode !== 'durable' || !port) return;
  try {
    if (port.getItem(CANVAS_STORAGE_KEY) !== known) {
      setWarning('conflict', 'Canvas storage changed elsewhere. Your local copy is kept for this session; export it before reloading.');
    }
  } catch {
    setWarning('denied', 'Canvas storage unavailable. Changes are kept in this session; export boards before reloading.');
  }
}

export function readBoards(): ReadBoardsResult {
  initialize();
  checkExternalChange();
  const checked = validateBoards(memory.boards, memory.activeId);
  return { ...checked, ...(warning && { warning }), ...(fresh && { fresh: true }) };
}

export function saveBoards(boards: Board[], activeId: string): string | undefined {
  let checked: Shelf, serialized: string;
  try {
    checked = validateBoards(boards, activeId);
    serialized = serializeShelf(checked);
    if (new TextEncoder().encode(serialized).byteLength > maxShelfBytes) throw Error('Canvas shelf exceeds the file size limit.');
  } catch (error) {
    return error instanceof Error ? error.message : 'Canvas board data could not be saved.';
  }
  initialize();
  checkExternalChange();
  // Always retain the complete valid local document in memory, even when the
  // original storage is denied, invalid, or changed by another tab.
  memory = checked;
  fresh = false;
  if (mode !== 'durable' || !port) return warning;
  try {
    port.setItem(CANVAS_STORAGE_KEY, serialized);
    known = serialized;
    return undefined;
  } catch {
    setWarning('denied', 'Canvas storage unavailable or full. Changes are kept in this session; export boards before reloading.');
    return warning;
  }
}
