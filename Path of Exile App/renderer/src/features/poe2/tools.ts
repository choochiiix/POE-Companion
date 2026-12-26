import { useEffect, useSyncExternalStore } from 'react';
import type { Route } from '@/App';

export const destinations = {
  notes: ['notes', 'Notes', 'Link gems, uniques, passives and builds with @ or [[ and organize notes with tags'],
  newNote: ['notes', 'New note', 'Start a blank note in your journal'],
  play: ['play', 'Run clock', 'Track campaign splits and compare personal bests in Play Mode'],
  session: ['play', 'Session board', 'Track goals during a play session'],
  loot: ['play', 'Loot tally', 'Count drops and check cached prices'],
  triage: ['play', 'Drop check', 'Paste an item to try it against your equipment'],
  rotation: ['play', 'Rotation planner', 'Arrange skill uses on a timing and Mana timeline'],
  debrief: ['play', 'Session debrief', 'Compare splits and save a recap to Notes'],
  xp: ['play', 'XP pace', 'Track experience and observed time per level'],
  canvas: ['canvas', 'Canvas', 'Connect gems, gear and paths on a freeform board'],
  draft: ['canvas', 'Wild Draft', 'Deal a new set of skill and equipment ideas'],
  target: ['studio', 'Target build', 'Track the gear, gems and passives for another build'],
  targetTree: ['tree', 'Target passives', 'Plan routes to the missing notables in your target build'],
  items: ['items', 'Item library', 'Browse equipment, bases and uniques'],
  compare: ['studio', 'Compare builds', 'Explore four builds side by side'],
  projection: ['studio', 'Level projection', 'Scrub through level and gear requirements'],
  recipes: ['crafting', 'Recipe designer', 'Build a repeatable sequence of crafting steps'],
  mechanics: ['theorycrafting', 'Mechanic browser', 'Explore ailments, conditions, defence and skill delivery'],
  marketCompare: ['market', 'Price comparison', 'Compare up to five cached price histories'],
  overview: ['studio', 'Build overview', 'Open your build dashboard and checkpoints'],
  guide: ['studio', 'Build guide', 'Illustrate your gear, skill links, leveling path and notes. Print or export for offline reading.'],
  new: ['studio', 'New build', 'Choose a class, starting skill and weapon'],
  remix: ['studio', 'Remix builds', 'Combine equipment, skill links and passives'],
  roadmap: ['studio', 'Progression roadmap', 'Plan leveling milestones and gear transitions'],
  character: ['character', 'Character', 'Change character level and equipment'],
  lab: ['character', 'Build Lab', 'Manage variants, archives and Build Doctor'],
  campaign: ['character', 'Campaign planner', 'Review act rewards and choices'],
  stress: ['character', 'Encounter stress lab', 'Test defensive thresholds against incoming hits'],
  stats: ['character', 'Calculations', 'Inspect resources, defence and damage'],
  tree: ['tree', 'Passive route planner', 'Queue destinations on the skill tree'],
  skills: ['skills', 'Skills', 'Browse active gems and support sockets'],
  links: ['skills', 'Link studio', 'Experiment with support combinations'],
  trial: ['theorycrafting', 'Theorycrafting experiment', 'Stage supports, unique equipment and passives together'],
  discover: ['theorycrafting', 'Discover build ideas', 'Find a mechanic, connect pieces and try a theorycrafting concept in isolation'],
  interactions: ['theorycrafting', 'Skill interaction map', 'Trace gear, passive and support connections'],
  craft: ['crafting', 'Crafting Workshop', 'Work on your active item'],
  simulate: ['crafting', 'Simulation lab', 'Sample crafting results, odds and costs'],
  bench: ['crafting', 'Branch bench', 'Try independent crafts from a checkpoint'],
  scout: ['items', 'Item scout', 'Find items by modifier and compare a shortlist'],
  filters: ['filters', 'Loot filters', 'Create, simulate and export Show rules'],
  loadout: ['items', 'Loadout studio', 'Stage an outfit from the Item Vault'],
  compendium: ['compendium', 'Compendium', 'Research mechanics and source references'],
  portfolio: ['market', 'Market portfolio', 'Track holdings, valuations and targets'],
  mapping: ['market', 'Mapping log', 'Track runs, costs and profit per hour'],
  settings: ['settings', 'Settings', 'Appearance, display, import and export'],
} as const satisfies Record<string, readonly [Route, string, string]>;
export type Tool = keyof typeof destinations;

type ItemReveal = { kind: 'Base' | 'Unique'; id: string };
let request: { tool: Tool; item?: ItemReveal } | undefined;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function notify() { for (const listener of listeners) listener(); }
const snapshot = () => request;
function onRoute() {
  if (request && location.hash.slice(1) !== destinations[request.tool][0]) request = undefined;
  notify();
}
if (typeof window !== 'undefined') window.addEventListener('hashchange', onRoute);

/** Leave the request alive while a lazy page and its local data load. Never reopen on a later visit. */
export function openItem(kind: ItemReveal['kind'], id: string) {
  request = { tool: 'items', item: { kind, id } };
  location.hash = 'items';
  notify();
}

export function useItemReveal(run: (kind: ItemReveal['kind'], id: string) => void, ready: boolean) {
  const current = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => {
    if (!ready || !current?.item || request !== current || location.hash !== '#items') return;
    request = undefined;
    notify();
    run(current.item.kind, current.item.id);
  }, [current, ready, run]);
}

export function openTool(tool: Tool) {
  request = { tool };
  location.hash = destinations[tool][0];
  notify();
}

export function useTool(tool: Tool, run: () => void, ready = true) {
  const current = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => {
    if (!ready || current?.item || current?.tool !== tool || request !== current ||
        location.hash.slice(1) !== destinations[tool][0]) return;
    request = undefined;
    notify();
    run();
  }, [current, ready, run, tool]);
}

export function focusSection(selector: string, expand = false) {
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>('.poe2-page:not([hidden]) ' + selector);
    if (!target) return;
    if (expand && target instanceof HTMLDetailsElement) target.open = true;
    target.scrollIntoView({ block: 'start' });
    const focus = target.querySelector<HTMLElement>('summary, input, button');
    focus?.focus({ preventScroll: true });
  });
}
