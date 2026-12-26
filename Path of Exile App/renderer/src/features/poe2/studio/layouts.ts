import type { Route } from '@/App';

export type LayoutRoute = Exclude<Route, 'settings'>;
export type Arrangement = { left: LayoutRoute; right: LayoutRoute | null; ratio: number };
export type NamedLayout = Arrangement & { id: string; name: string };
export type TemplateLayout = NamedLayout & { description: string };
export const maximumLayouts = 16;
export const layoutStorageKey = 'poe-companion.workspace-layouts.v1.poe2';

export const workflowLayouts: readonly TemplateLayout[] = [
  { id: 'research-notes', name: 'Field journal', description: 'Take linked notes alongside the theorycrafter', left: 'theorycrafting', right: 'notes', ratio: 58 },
  { id: 'character-tree', name: 'Character planner', description: 'Stats and passive allocations', left: 'character', right: 'tree', ratio: 40 },
  { id: 'canvas-theory', name: 'Interaction lab', description: 'Build map and mechanic research', left: 'canvas', right: 'theorycrafting', ratio: 54 },
  { id: 'items-crafting', name: 'Crafting station', description: 'Item references beside crafting', left: 'items', right: 'crafting', ratio: 40 },
  { id: 'studio-skills', name: 'Build development', description: 'Variant lab and skill groups', left: 'studio', right: 'skills', ratio: 46 },
  { id: 'character-skills', name: 'Gem tuning', description: 'Character stats beside gem links', left: 'character', right: 'skills', ratio: 46 },
  { id: 'market-items', name: 'Item research', description: 'Market and item catalog', left: 'market', right: 'items', ratio: 56 },
  { id: 'filter-items', name: 'Filter testing', description: 'Look up bases while writing rules', left: 'filters', right: 'items', ratio: 56 },
  { id: 'reference-notes', name: 'Reference desk', description: 'Capture notes while reading references', left: 'compendium', right: 'notes', ratio: 56 },
];

export function suggestedLayouts(current: Arrangement | null, allowed: readonly LayoutRoute[]) {
  function rank(layout: TemplateLayout) {
    if (!current) return 0;
    if (sameArrangement(layout, current)) return 0;
    const panes = [layout.left, layout.right];
    const primary = panes.includes(current.left);
    const secondary = current.right && panes.includes(current.right);
    if (primary && secondary) return 1;
    if (layout.left === current.left) return 2;
    if (primary) return 3;
    return secondary ? 4 : 5;
  }
  return workflowLayouts
    .filter(layout => allowed.includes(layout.left) && (!layout.right || allowed.includes(layout.right)))
    .sort((a, b) => rank(a) - rank(b));
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function isRoute(value: unknown, allowed: readonly LayoutRoute[]): value is LayoutRoute {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) && value !== 'settings';
}
function isRatio(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 30 && value <= 70;
}
export function normalizeArrangement(left: Route, right: Route | null, ratio: number, allowed: readonly LayoutRoute[]): Arrangement | null {
  if (!isRoute(left, allowed) || right !== null && !isRoute(right, allowed)) return null;
  return { left, right: right !== left ? right : null, ratio: Number.isFinite(ratio) ? Math.min(70, Math.max(30, Math.round(ratio))) : 50 };
}
export const sameArrangement = (a: Arrangement, b: Arrangement | null) => Boolean(b && a.left === b.left && a.right === b.right && (a.right === null || a.ratio === b.ratio));

export function parseLayouts(raw: string | null, allowed: readonly LayoutRoute[]): NamedLayout[] {
  if (raw === null) return [];
  if (raw.length > 25_000) throw new TypeError('Saved layouts are too large.');
  const value: unknown = JSON.parse(raw);
  if (!record(value) || value.version !== 1 || !Array.isArray(value.layouts) || value.layouts.length > maximumLayouts) throw new TypeError('Invalid workspace layouts.');
  const ids = new Set<string>();
  const names = new Set<string>();
  return value.layouts.flatMap<NamedLayout>(row => {
    if (!record(row) || typeof row.id !== 'string' || !/^[\w-]{1,80}$/.test(row.id) || ids.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 60 || names.has(row.name.trim().toLocaleLowerCase()) || row.left === row.right || !isRatio(row.ratio)) throw new TypeError('Invalid saved workspace layout.');
    ids.add(row.id); names.add(row.name.trim().toLocaleLowerCase());
    // Keep the surviving pane of a legacy split without rewriting storage on load.
    if (row.left === 'play' && row.right === null) return [];
    const left = row.left === 'play' ? row.right : row.left;
    const right = row.left === 'play' || row.right === 'play' ? null : row.right;
    if (!isRoute(left, allowed) || right !== null && !isRoute(right, allowed)) {
      throw new TypeError('Invalid saved workspace layout.');
    }
    return { id: row.id, name: row.name.trim(), left, right, ratio: row.ratio };
  });
}

export function appendLayout(layouts: readonly NamedLayout[], name: string, arrangement: Arrangement, id: string, allowed: readonly LayoutRoute[]): NamedLayout[] {
  if (layouts.length >= maximumLayouts) throw new TypeError('Save up to 16 layouts. Remove one first.');
  const clean = name.trim();
  if (!clean || clean.length > 60) throw new TypeError('Enter a name of 1–60 characters.');
  if (layouts.some(layout => layout.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new TypeError('A layout with this name already exists.');
  const next = [...layouts, { ...arrangement, name: clean, id }];
  return parseLayouts(JSON.stringify({ version: 1, layouts: next }), allowed);
}

type Snapshot = { layouts: readonly NamedLayout[]; warning: string };
let snapshot: Snapshot | undefined;
let savedRaw: string | null = null;
let sessionOnly = false;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());

export function readLayoutSnapshot(allowed: readonly LayoutRoute[]): Snapshot {
  if (snapshot) return snapshot;
  try { savedRaw = localStorage.getItem(layoutStorageKey); }
  catch { sessionOnly = true; snapshot = { layouts: [], warning: 'Storage unavailable. Layouts will last for this session.' }; return snapshot; }
  try { snapshot = { layouts: parseLayouts(savedRaw, allowed), warning: '' }; }
  catch { snapshot = { layouts: [], warning: 'Saved layouts could not be read. You can save a new arrangement.' }; }
  return snapshot;
}

export function subscribeLayouts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function commitLayouts(layouts: NamedLayout[], allowed: readonly LayoutRoute[]) {
  const checked = parseLayouts(JSON.stringify({ version: 1, layouts }), allowed);
  let warning = '';
  if (!sessionOnly) {
    let current: string | null;
    try { current = localStorage.getItem(layoutStorageKey); }
    catch { sessionOnly = true; current = savedRaw; }
    if (!sessionOnly && current !== savedRaw) {
      snapshot = undefined;
      readLayoutSnapshot(allowed);
      publish();
      throw new TypeError('Layouts changed in another tab. Review and try again.');
    }
    if (!sessionOnly) {
      const raw = JSON.stringify({ version: 1, layouts: checked });
      try { localStorage.setItem(layoutStorageKey, raw); savedRaw = raw; }
      catch { sessionOnly = true; }
    }
  }
  if (sessionOnly) warning = 'Storage unavailable. Layouts will last for this session.';
  snapshot = { layouts: checked, warning };
  publish();
}

export function saveLayout(name: string, arrangement: Arrangement, allowed: readonly LayoutRoute[]) {
  const current = readLayoutSnapshot(allowed);
  commitLayouts(appendLayout(current.layouts, name, arrangement, crypto.randomUUID(), allowed), allowed);
}
export function removeLayout(id: string, allowed: readonly LayoutRoute[]) {
  const current = readLayoutSnapshot(allowed);
  commitLayouts(current.layouts.filter(layout => layout.id !== id), allowed);
}

if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key !== layoutStorageKey && event.key !== null) return;
  if (sessionOnly) { if (snapshot) snapshot = { ...snapshot, warning: 'Another tab changed layouts. Session layouts are retained.' }; }
  else snapshot = undefined;
  publish();
});
