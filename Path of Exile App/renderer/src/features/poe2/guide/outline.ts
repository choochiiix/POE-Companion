import { useCallback, useSyncExternalStore } from 'react';
import { sections, type Section } from './types.ts';

export type OutlineState = {
  order: Section[];
  hidden: Section[];
  title: string;
  intro: string;
  comments: Partial<Record<Section, string>>;
};

export const labels: Record<Section, string> = {
  portrait: 'Build overview',
  skills: 'Skill gems',
  gear: 'Equipment',
  tree: 'Passive tree',
  progression: 'Progression',
  combat: 'Combat and metrics',
  notes: 'Research notes',
};

export const outlineStorageKey = 'poe-companion.poe2.guide-outline.v1';
export const outlineLimits = { title: 200, intro: 2000, comment: 500 } as const;
// Includes the working build, 30 Lab variants and their 20 checkpoints, with room for historical IDs.
const maxEntries = 700;

function validSection(value: unknown): value is Section {
  return typeof value === 'string' && (sections as readonly string[]).includes(value);
}
function validId(value: unknown): value is string {
  return typeof value === 'string' && /^(?:checkpoint:[\w-]{1,80}:)?[\w-]{1,80}$/.test(value);
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function validText(value: unknown, max: number, multiline = false): value is string {
  if (typeof value !== 'string' || value.length > max || /[\ud800-\udfff]/u.test(value)) return false;
  return !(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u : /[\u0000-\u001f\u007f-\u009f]/u).test(value);
}

export function defaultOutline(): OutlineState {
  return { order: [...sections], hidden: ['notes'], title: '', intro: '', comments: {} };
}

/** Normalize an existing preference without inventing sections or retaining note data. */
export function normalizeOutline(value: unknown): OutlineState {
  const source = object(value) ? value : {};
  const order = [...new Set(Array.isArray(source.order) ? source.order.filter(validSection) : sections)];
  for (const section of sections) if (!order.includes(section)) order.push(section);
  const hidden = [...new Set(Array.isArray(source.hidden) ? source.hidden.filter(validSection) : ['notes' as const])];
  const comments: OutlineState['comments'] = {};
  if (object(source.comments)) for (const section of sections) {
    const text = source.comments[section];
    if (validText(text, outlineLimits.comment, true) && text) comments[section] = text;
  }
  return {
    order, hidden, title: validText(source.title, outlineLimits.title) ? source.title : '',
    intro: validText(source.intro, outlineLimits.intro, true) ? source.intro : '', comments,
  };
}

export function parseOutlineStore(raw: string | null): Map<string, OutlineState> | undefined {
  if (raw === null) return new Map();
  if (raw.length > 30_000_000) return;
  try {
    const value: unknown = JSON.parse(raw);
    if (!object(value) || value.version !== 1 || !Array.isArray(value.entries)) return;
    const result = new Map<string, OutlineState>();
    for (const entry of value.entries.slice(-maxEntries)) {
      if (!Array.isArray(entry) || entry.length !== 2 || !validId(entry[0]) || !object(entry[1])) continue;
      result.delete(entry[0]);
      result.set(entry[0], normalizeOutline(entry[1]));
    }
    return result;
  } catch { return undefined; }
}

export function moveSection(order: Section[], section: Section, direction: -1 | 1): Section[] {
  const index = order.indexOf(section), destination = index + direction;
  if (index < 0 || destination < 0 || destination >= order.length) return order;
  const next = order.slice();
  [next[index], next[destination]] = [next[destination]!, next[index]!];
  return next;
}

type Shelf = { entries: Map<string, OutlineState>; warning?: string };
let temporary = false;
let temporaryWarning = 'Guide outline edits are available for this session only.';
function read(): Shelf {
  try {
    const entries = parseOutlineStore(localStorage.getItem(outlineStorageKey));
    if (entries) return { entries };
    temporary = true;
    temporaryWarning = 'Saved guide outlines could not be read. Original data is preserved; edits last for this session.';
    return { entries: new Map(), warning: temporaryWarning };
  } catch {
    temporary = true;
    return { entries: new Map(), warning: 'Guide outline edits are available for this session only.' };
  }
}
let shelf = read();
const subscribers = new Set<() => void>();
const subscribe = (listener: () => void) => {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
};
const snapshot = () => shelf;
function publish(next: Shelf) {
  shelf = next;
  for (const listener of subscribers) listener();
}

function validPatch(patch: Partial<OutlineState>): boolean {
  if (!object(patch)) return false;
  if (patch.title !== undefined && !validText(patch.title, outlineLimits.title)) return false;
  if (patch.intro !== undefined && !validText(patch.intro, outlineLimits.intro, true)) return false;
  if (patch.order !== undefined && (!Array.isArray(patch.order) || patch.order.length !== sections.length
    || !patch.order.every(validSection) || new Set(patch.order).size !== sections.length)) return false;
  if (patch.hidden !== undefined && (!Array.isArray(patch.hidden) || !patch.hidden.every(validSection))) return false;
  if (patch.comments !== undefined && (!object(patch.comments) || Object.entries(patch.comments)
    .some(([section, text]) => !validSection(section) || !validText(text, outlineLimits.comment, true)))) return false;
  return true;
}

export function changeOutline(buildId: string, patch: Partial<OutlineState>) {
  if (!validId(buildId) || !validPatch(patch)) {
    publish({ ...shelf, warning: 'The guide edit has invalid text or section order. Check the field limits.' });
    return;
  }
  let current = shelf.entries;
  if (!temporary) {
    try {
      // Merge the latest other-build preferences before saving this patch.
      const stored = parseOutlineStore(localStorage.getItem(outlineStorageKey));
      if (stored) current = stored;
      else {
        temporary = true;
        temporaryWarning = 'Saved guide outlines could not be read. Original data is preserved; edits last for this session.';
      }
    } catch { temporary = true; }
  }
  const next = new Map(current);
  next.delete(buildId);
  next.set(buildId, normalizeOutline({ ...(current.get(buildId) ?? defaultOutline()), ...patch }));
  while (next.size > maxEntries) next.delete(next.keys().next().value!);
  if (temporary) {
    publish({ entries: next, warning: temporaryWarning });
    return;
  }
  try {
    localStorage.setItem(outlineStorageKey, JSON.stringify({ version: 1, entries: [...next] }));
    temporary = false;
    publish({ entries: next });
  } catch {
    temporary = true;
    publish({ entries: next, warning: 'Guide outline edits are available for this session only.' });
  }
}

if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (temporary || event.key !== null && event.key !== outlineStorageKey) return;
  const next = parseOutlineStore(event.key === null ? null : event.newValue);
  if (next) publish({ entries: next });
  else {
    temporary = true;
    temporaryWarning = 'An updated guide outline could not be read. Original data is preserved; edits last for this session.';
    publish({ ...shelf, warning: temporaryWarning });
  }
});

const fallback = defaultOutline();

export function useOutline(buildId: string) {
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  const change = useCallback((patch: Partial<OutlineState>) => changeOutline(buildId, patch), [buildId]);
  return { ...(state.entries.get(buildId) ?? fallback), warning: state.warning, change };
}
