import { validatePins } from '../market/compare-model.ts';
import { parseMappingSave } from '../market/mapping-model.ts';
import { parsePortfolio } from '../market/portfolio-model.ts';
import { validateShopping } from '../market/shopping-model.ts';
import { validateJournal } from '../market/trade-journal-model.ts';
import { parseSets } from '../filter-studio/model.ts';
import { parseLoadouts } from '../item-vault/loadouts.ts';
import { parseFolders } from '../item-vault/organization.ts';
import { parseSaleDrafts } from '../item-vault/sale-model.ts';
import { parseGearLocker } from '../gear-board/locker-model.ts';
import { parsePins } from '../tree-planner/map-pin-model.ts';
import { validateConceptStore } from '../discovery/concept-store.ts';
import { validateEncounterPresets } from '../intelligence/encounter-presets.ts';
import { validateNotebook } from '../notes/storage.ts';
import { validateBoards } from '../canvas/storage.ts';
import { validateBuild, validateEquipmentItem, poe2Patch, poe2SnapshotVersion } from '../platform.ts';
import { validateGoals } from '../decisions/goals.ts';
import { parseRecipe } from '../../../../../crafting-engine/poe2/recipe.ts';
import { parseNotebook } from '../research/notebook-model.ts';
import { parseLayouts, type LayoutRoute, type NamedLayout } from '../studio/layouts.ts';

export const archiveFormat = 'poe-companion-private-workspace';
export const archiveVersion = 1;
export const maxArchiveBytes = 10 * 1024 * 1024;

export type ArchiveEntry = { key: string; value: unknown };
export type WorkspaceArchiveFile = {
  format: typeof archiveFormat;
  version: typeof archiveVersion;
  createdAt: string;
  gamePatch: string;
  snapshotVersion: string;
  entries: ArchiveEntry[];
};
export type ArchiveCategory = {
  id: string;
  label: string;
  description: string;
  matches: (key: string) => boolean;
  defaultIncluded: boolean;
};

export const archiveCategories: readonly ArchiveCategory[] = [
  { id: 'build', label: 'Builds and variants', description: 'Active build, variants and checkpoints', matches: key => key === 'poe-companion.poe2.build.v1' || key === 'poe-companion.poe2.lab.v1' || key === 'poe-companion.targets.v1.poe2', defaultIncluded: true },
  { id: 'notes', label: 'Notes and boards', description: 'Notes, Canvas boards, notebooks and research boards', matches: key => /^poe-companion\.poe2\.(notes|canvas|research-notebooks)\.v1$|^poe2\.research-boards\.v1$/.test(key), defaultIncluded: true },
  { id: 'references', label: 'Pins and preferences', description: 'Bookmarks, layouts, presets and planning preferences', matches: key => /^(poe-companion\.workspace-layouts\.v1\.poe2|poe-companion\.poe2\.(bookmarks|tree-bookmarks|link-presets|gear-locker|encounter-presets|scenario|guide-outline)\.v1|poe-companion\.(affix-targets|item-scout)\.v1|poe-companion\.poe2\.tree-pins\.v1\.[\w-]{1,80})$/.test(key), defaultIncluded: true },
  { id: 'items', label: 'Item Vault and loadouts', description: 'Saved item copies, loadouts, folders and views', matches: key => /^poe-companion\.poe2\.(item-vault|vault-loadouts|vault-folders|vault-views)\.v1$/.test(key), defaultIncluded: true },
  { id: 'crafting', label: 'Crafting and loot filters', description: 'Recipe drafts, design state and offline filter sets', matches: key => /^poe-companion\.poe2\.(crafting-design|recipe|loot-filter-sets)\.v1$/.test(key), defaultIncluded: true },
  { id: 'guides', label: 'Guide progress', description: 'Saved itinerary and campaign checklist records', matches: key => key === 'poe-companion.poe2.guide-outline.v1' || /^poe-companion\.poe2\.guide-itinerary\.v1:[\w-]{1,80}$/.test(key) || /^poe-companion\.campaign-checklist\.v1\.poe2:[\w-]{1,80}$/.test(key), defaultIncluded: true },
  { id: 'private', label: 'Manual sale drafts and protected interactions', description: 'Private sale drafts, protected interactions and original pasted imports', matches: key => key === 'poe-companion.poe2.vault-sale-drafts.v1' || key === 'poe-companion.poe2.protected-interactions.v1', defaultIncluded: false },
  { id: 'market', label: 'Market records', description: 'League pins, shopping lists, positions, journals and mapping logs. May include private notes and prices.',
    matches: key => /^poe-companion:market-(?:compare|shopping|portfolio|trade-journal):v1:[\w%.!~*'()-]{1,512}$/.test(key) || key === 'poe-companion:mapping-log:v1', defaultIncluded: false },
  { id: 'concepts', label: 'Discover library', description: 'Saved concepts, pins and trials', matches: key => key === 'poe-companion.poe2.concepts.v1', defaultIncluded: true },
  { id: 'planning', label: 'Goals and item plans', description: 'Per-build goals and pinned item comparisons', matches: key => /^poe-companion\.poe2\.(?:goals|item-plan)\.v1:[\w-]{1,80}$/.test(key), defaultIncluded: true },
];

const categoryFor = (key: string) => archiveCategories.find(category => category.matches(key));
export const archiveCategoryFor = categoryFor;

function assertJson(value: unknown, depth = 0): void {
  if (depth > 40) throw new Error('Archive data is nested too deeply.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (!value || typeof value !== 'object') throw new Error('Archive contains a non JSON value.');
  const isArray = Array.isArray(value);
  if (Object.getPrototypeOf(value) !== (isArray ? Array.prototype : Object.prototype)) throw new Error('Archive contains an unsupported object.');
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'string' && /^(?:authorization|password|cookie|secret|accessToken|apiKey|refreshToken|credentials|poesessid)$/i.test(key))
      throw Error('Credential fields cannot be archived.');
    if (typeof key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('Archive contains an unsafe property.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !('value' in descriptor) || (!descriptor.enumerable && !(isArray && key === 'length'))) throw new Error('Archive contains an unsafe property.');
    if (key !== 'length') assertJson(descriptor.value, depth + 1);
  }
}

function byteLength(raw: string) { return new TextEncoder().encode(raw).byteLength; }

export function validateArchive(value: unknown): WorkspaceArchiveFile {
  assertJson(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Choose a workspace archive JSON file.');
  const file = value as Record<string, unknown>;
  if (Object.keys(file).some(key => !['format', 'version', 'createdAt', 'gamePatch', 'snapshotVersion', 'entries'].includes(key))) throw new Error('Archive manifest contains an unknown field.');
  if (file.format !== archiveFormat || file.version !== archiveVersion || file.gamePatch !== poe2Patch || file.snapshotVersion !== poe2SnapshotVersion) throw new Error('This workspace archive version or game data snapshot is not supported.');
  if (typeof file.createdAt !== 'string' || !Number.isFinite(Date.parse(file.createdAt)) || !Array.isArray(file.entries) || file.entries.length > 512) throw new Error('The archive manifest or entry count is invalid.');
  const keys = new Set<string>();
  const entries = file.entries.map((entry): ArchiveEntry => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Archive entry is invalid.');
    const row = entry as Record<string, unknown>;
    if (Object.keys(row).some(key => !['key', 'value'].includes(key))) throw new Error('Archive entry contains an unknown field.');
    if (typeof row.key !== 'string' || !categoryFor(row.key) || keys.has(row.key)) throw new Error('Archive includes an unknown or duplicate storage key.');
    keys.add(row.key);
    assertJson(row.value);
    return { key: row.key, value: row.value };
  });
  const normalized = { format: archiveFormat, version: archiveVersion, createdAt: file.createdAt, gamePatch: poe2Patch, snapshotVersion: poe2SnapshotVersion, entries } satisfies WorkspaceArchiveFile;
  if (byteLength(JSON.stringify(normalized)) > maxArchiveBytes) throw new Error('Workspace archive exceeds the 10 MB limit.');
  return normalized;
}

export function parseArchive(raw: string): WorkspaceArchiveFile {
  if (typeof raw !== 'string' || byteLength(raw) > maxArchiveBytes) throw new Error('Workspace archive exceeds the 10 MB limit.');
  let value: unknown;
  try { value = JSON.parse(raw, (key, item) => { if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('Unsafe archive property.'); return item; }); }
  catch (error) { throw new Error(`Could not read archive JSON: ${error instanceof Error ? error.message : String(error)}`); }
  return validateArchive(value);
}

export function makeArchive(entries: ArchiveEntry[], createdAt = new Date().toISOString()): WorkspaceArchiveFile {
  return validateArchive({ format: archiveFormat, version: archiveVersion, createdAt, gamePatch: poe2Patch, snapshotVersion: poe2SnapshotVersion, entries });
}

function perBuildId(key: string): string | undefined {
  if (key.startsWith('poe-companion.poe2.goals.v1:') || key.startsWith('poe-companion.poe2.item-plan.v1:') || key.startsWith('poe-companion.poe2.guide-itinerary.v1:') || key.startsWith('poe-companion.campaign-checklist.v1.poe2:')) return key.slice(key.indexOf(':') + 1);
  const treePins = 'poe-companion.poe2.tree-pins.v1.';
  return key.startsWith(treePins) ? key.slice(treePins.length) : undefined;
}

type IdMap = Map<string, string>;
const recordArrays: Record<string, string[]> = {
  'poe-companion.poe2.lab.v1': ['variants'], 'poe-companion.poe2.notes.v1': ['notes'],
  'poe-companion.workspace-layouts.v1.poe2': ['layouts'],
  'poe-companion.poe2.canvas.v1': ['boards'], 'poe-companion.poe2.research-notebooks.v1': ['collections'],
  'poe2.research-boards.v1': ['boards'],
  'poe-companion.poe2.link-presets.v1': ['presets'], 'poe-companion.poe2.gear-locker.v1': ['sets'],
  'poe-companion.poe2.item-vault.v1': ['entries'], 'poe-companion.poe2.vault-loadouts.v1': ['loadouts'],
  'poe-companion.poe2.vault-folders.v1': ['folders'], 'poe-companion.poe2.vault-views.v1': ['views'],
  'poe-companion.poe2.concepts.v1': ['concepts'],
  'poe-companion.poe2.encounter-presets.v1': ['presets'],
};
const workspaceLayoutRoutes: readonly LayoutRoute[] = [
  'studio', 'character', 'skills', 'tree', 'theorycrafting', 'canvas', 'notes', 'compendium',
  'crafting', 'items', 'filters', 'market',
];
function recordIds(entry: ArchiveEntry): string[] {
  if (entry.key === 'poe-companion.poe2.build.v1') return ['working'];
  if (entry.key === 'poe-companion.poe2.lab.v1' && entry.value && typeof entry.value === 'object') {
    const variants = (entry.value as Record<string, unknown>).variants;
    if (Array.isArray(variants)) return variants.flatMap(variant => {
      if (!variant || typeof variant !== 'object') return [];
      const row = variant as Record<string, unknown>;
      return [row.id, ...(Array.isArray(row.checkpoints) ? row.checkpoints.map(cp => cp && typeof cp === 'object' ? (cp as Record<string, unknown>).id : undefined) : []), ...(Array.isArray(row.milestones) ? row.milestones.map(m => m && typeof m === 'object' ? (m as Record<string, unknown>).id : undefined) : [])].filter((id): id is string => typeof id === 'string');
    });
  }
  if (entry.key === 'poe-companion.poe2.canvas.v1' && entry.value && typeof entry.value === 'object') {
    const boards = (entry.value as Record<string, unknown>).boards;
    if (Array.isArray(boards)) return boards.flatMap(board => {
      if (!board || typeof board !== 'object') return [];
      const row = board as Record<string, unknown>;
      return [row.id, ...(Array.isArray(row.nodes) ? row.nodes.map(node => node && typeof node === 'object' ? (node as Record<string, unknown>).id : undefined) : [])].filter((id): id is string => typeof id === 'string');
    });
  }
  if (entry.key === 'poe-companion.poe2.guide-outline.v1' && entry.value && typeof entry.value === 'object') {
    const rows = (entry.value as Record<string, unknown>).entries;
    if (Array.isArray(rows)) return rows.flatMap(row => Array.isArray(row) && typeof row[0] === 'string' ? [row[0]] : []);
  }
  const value = entry.value as Record<string, unknown>;
  if (entry.key === 'poe-companion.poe2.loot-filter-sets.v1' || entry.key === 'poe-companion.poe2.encounter-presets.v1')
    return Array.isArray(entry.value) ? entry.value.flatMap(row => [row.id, ...(row.rules ?? []).map((rule: { id: string }) => rule.id)]) : [];
  const fields = recordArrays[entry.key] ?? [];
  return fields.flatMap(field => Array.isArray(value?.[field]) ? (value[field] as unknown[]).flatMap(row => {
    if (!row || typeof row !== 'object') return [];
    const record = row as Record<string, unknown>;
    return [record.id, ...(entry.key === 'poe-companion.poe2.loot-filter-sets.v1' && Array.isArray(record.rules) ? record.rules.map(rule => rule && typeof rule === 'object' ? (rule as Record<string, unknown>).id : undefined) : [])].filter((id): id is string => typeof id === 'string');
  }) : []);
}
function rewriteLinks(entry: ArchiveEntry, ids: IdMap, keyMap: Map<string, string>): ArchiveEntry {
  const clone = structuredClone(entry.value) as Record<string, unknown>;
  const mapped = (value: unknown) => typeof value === 'string' ? ids.get(value) ?? value : value;
  const mappedTarget = (value: unknown) => {
    if (typeof value !== 'string') return value;
    const checkpoint = /^checkpoint:([\w-]{1,80}):([\w-]{1,80})$/.exec(value);
    return checkpoint ? `checkpoint:${ids.get(checkpoint[1]!) ?? checkpoint[1]}:${ids.get(checkpoint[2]!) ?? checkpoint[2]}` : mapped(value);
  };
  if (entry.key === 'poe-companion.poe2.notes.v1') {
    if (Array.isArray(clone.notes)) for (const note of clone.notes) if (note && typeof note === 'object') {
      const row = note as Record<string, unknown>; row.id = mapped(row.id); if ('buildId' in row) row.buildId = mapped(row.buildId);
      if (Array.isArray(row.links)) for (const link of row.links) if (link && typeof link === 'object') {
        const reference = link as Record<string, unknown>;
        if (reference.kind === 'note' || reference.kind === 'build') reference.sourceId = mapped(reference.sourceId);
      }
    }
    if ('activeId' in clone) clone.activeId = mapped(clone.activeId);
  } else if (entry.key === 'poe-companion.poe2.lab.v1' && Array.isArray(clone.variants)) {
    for (const variant of clone.variants) if (variant && typeof variant === 'object') {
      const row = variant as Record<string, unknown>; row.id = mapped(row.id);
      for (const field of ['checkpoints', 'milestones']) if (Array.isArray(row[field])) for (const child of row[field] as unknown[]) if (child && typeof child === 'object') (child as Record<string, unknown>).id = mapped((child as Record<string, unknown>).id);
    }
  } else if (entry.key === 'poe-companion.poe2.guide-outline.v1') {
    if (Array.isArray(clone.entries)) for (const pair of clone.entries) if (Array.isArray(pair) && typeof pair[0] === 'string') pair[0] = mapped(pair[0]);
  } else if (entry.key === 'poe-companion.poe2.canvas.v1') {
    if ('activeId' in clone) clone.activeId = mapped(clone.activeId);
    if (Array.isArray(clone.boards)) for (const board of clone.boards) if (board && typeof board === 'object') {
      const row = board as Record<string, unknown>; row.id = mapped(row.id);
      if (Array.isArray(row.nodes)) for (const node of row.nodes) if (node && typeof node === 'object') {
        const card = node as Record<string, unknown>; card.id = mapped(card.id);
        if (card.kind === 'note' || card.kind === 'build') card.sourceId = mapped(card.sourceId);
      }
      if (Array.isArray(row.edges)) for (const edge of row.edges) if (edge && typeof edge === 'object') {
        const link = edge as Record<string, unknown>; link.from = mapped(link.from); link.to = mapped(link.to);
      }
    }
  } else {
    if (Array.isArray(clone) && ['poe-companion.poe2.loot-filter-sets.v1', 'poe-companion.poe2.encounter-presets.v1'].includes(entry.key))
      for (const row of clone) {
        row.id = mapped(row.id);
        if (Array.isArray(row.rules)) for (const rule of row.rules) rule.id = mapped(rule.id);
      }
    const field = recordArrays[entry.key]?.[0];
    if (field && Array.isArray(clone[field])) for (const row of clone[field] as unknown[]) if (row && typeof row === 'object') {
      const record = row as Record<string, unknown>;
      if ('id' in record) record.id = mapped(record.id);
      if ('buildId' in record) record.buildId = mapped(record.buildId);
      if (entry.key === 'poe-companion.poe2.vault-folders.v1' && Array.isArray(record.items))
        record.items = record.items.map(mapped);
      if (entry.key === 'poe-companion.poe2.loot-filter-sets.v1' && Array.isArray(record.rules)) for (const rule of record.rules) if (rule && typeof rule === 'object') (rule as Record<string, unknown>).id = mapped((rule as Record<string, unknown>).id);
    }
  }
  let key = entry.key;
  for (const [oldKey, newKey] of keyMap) if (key === oldKey) key = newKey;
  const linkedBuildId = perBuildId(key);
  if (linkedBuildId) {
    const newId = ids.get(linkedBuildId);
    if (newId) key = key.startsWith('poe-companion.poe2.tree-pins.v1.') ? 'poe-companion.poe2.tree-pins.v1.' + newId : key.slice(0, key.lastIndexOf(':') + 1) + newId;
    if (key.startsWith('poe-companion.poe2.item-plan.v1:')) {
      (clone as Record<string, unknown>).buildId = mapped(clone.buildId);
      if ('vaultId' in clone) clone.vaultId = mapped(clone.vaultId);
    }
  }
  if (entry.key === 'poe-companion.targets.v1.poe2' && Array.isArray(entry.value)) {
    return { key, value: (entry.value as unknown[]).map(pair => Array.isArray(pair) ? pair.map(mappedTarget) : pair) };
  }
  if (entry.key === 'poe-companion.poe2.vault-sale-drafts.v1' && Array.isArray(clone.rows))
    for (const row of clone.rows) row.id = mapped(row.id);
  if (entry.key === 'poe-companion.poe2.protected-interactions.v1' && Array.isArray(clone.interactions)) {
    for (const item of clone.interactions) if (item && typeof item === 'object') (item as Record<string, unknown>).buildId = mapped((item as Record<string, unknown>).buildId);
  }
  if (entry.key === 'poe-companion.poe2.vault-loadouts.v1' && Array.isArray(clone.loadouts)) for (const loadout of clone.loadouts) if (loadout && typeof loadout === 'object' && (loadout as Record<string, unknown>).pieces && typeof (loadout as Record<string, unknown>).pieces === 'object') {
    const pieces = (loadout as Record<string, unknown>).pieces as Record<string, Record<string, unknown>>; for (const piece of Object.values(pieces)) piece.id = mapped(piece.id);
  }
  return { key, value: clone };
}

export function remapArchiveCopy(archive: WorkspaceArchiveFile, existingValues: Iterable<unknown>, makeId: () => string, seedIds: IdMap = new Map()): WorkspaceArchiveFile {
  const used = new Set<string>();
  for (const value of existingValues) if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    for (const field of new Set(Object.values(recordArrays).flat())) if (Array.isArray(row[field])) for (const item of row[field] as unknown[]) if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (typeof record.id === 'string') used.add(record.id);
      for (const nested of ['checkpoints', 'milestones', 'nodes', 'rules']) if (Array.isArray(record[nested])) for (const child of record[nested] as unknown[]) if (child && typeof child === 'object' && typeof (child as Record<string, unknown>).id === 'string') used.add((child as Record<string, string>).id);
    }
  }
  const imported = new Set<string>(); archive.entries.forEach(entry => recordIds(entry).forEach(id => imported.add(id)));
  for (const entry of archive.entries) { const id = perBuildId(entry.key); if (id) imported.add(id); }
  const mapping = new Map<string, string>(seedIds);
  for (const id of imported) {
    if (mapping.has(id)) continue;
    let next = makeId();
    while (used.has(next) || mappingHasValue(mapping, next)) next = makeId();
    mapping.set(id, next);
  }
  const keyMap = new Map<string, string>();
  return makeArchive(archive.entries.map(entry => rewriteLinks(entry, mapping, keyMap)), archive.createdAt);
}
function mappingHasValue(map: Map<string, string>, value: string) { return [...map.values()].includes(value); }

export type RestorePreview = { entries: ArchiveEntry[]; collisions: string[]; missingLinks: string[]; bytes: number };
export function previewRestore(archive: WorkspaceArchiveFile, current: Map<string, string | null>): RestorePreview {
  const collisions = archive.entries.filter(entry => current.get(entry.key) !== null && current.has(entry.key)).map(entry => entry.key);
  const ids = new Set<string>(); archive.entries.forEach(entry => { recordIds(entry).forEach(id => ids.add(id)); });
  const missingLinks: string[] = [];
  for (const entry of archive.entries) {
    const visit = (value: unknown, path: string) => {
      if (Array.isArray(value)) value.forEach((row, i) => visit(row, `${path}[${i}]`));
      else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) {
        if (/^(activeId|buildId|noteId|boardId|vaultId|targetId)$/.test(key) && typeof child === 'string' && child && !ids.has(child)) missingLinks.push(`${entry.key}: ${path}${key} → ${child}`);
        else visit(child, `${path}${key}.`);
      }
    };
    visit(entry.value, '');
    if (entry.key === 'poe-companion.targets.v1.poe2' && Array.isArray(entry.value)) for (const [index, pair] of entry.value.entries()) if (Array.isArray(pair)) for (const [side, id] of pair.entries()) if (typeof id === 'string' && id) {
      const checkpoint = /^checkpoint:([\w-]{1,80}):([\w-]{1,80})$/.exec(id);
      const missing = checkpoint ? !ids.has(checkpoint[1]!) || !ids.has(checkpoint[2]!) : !ids.has(id);
      if (missing) missingLinks.push(`${entry.key}: pair[${index}][${side}] → ${id}`);
    }
    if (entry.key === 'poe-companion.poe2.vault-loadouts.v1' && entry.value && typeof entry.value === 'object') {
      const loadouts = (entry.value as Record<string, unknown>).loadouts;
      if (Array.isArray(loadouts)) for (const [i, loadout] of loadouts.entries()) if (loadout && typeof loadout === 'object' && (loadout as Record<string, unknown>).pieces && typeof (loadout as Record<string, unknown>).pieces === 'object') for (const [slot, piece] of Object.entries((loadout as { pieces: Record<string, unknown> }).pieces)) if (piece && typeof piece === 'object' && typeof (piece as Record<string, unknown>).id === 'string' && !ids.has((piece as Record<string, string>).id)) missingLinks.push(`${entry.key}: loadouts[${i}].pieces.${slot} → ${(piece as Record<string, string>).id}`);
    }
  }
  return { entries: archive.entries, collisions, missingLinks, bytes: byteLength(JSON.stringify(archive)) };
}

export function validateStoreEntry(entry: ArchiveEntry): void {
  if (!categoryFor(entry.key)) throw Error('Unknown workspace store.');
  const raw = JSON.stringify(entry.value);
  if (categoryFor(entry.key)?.id === 'market') {
    const league = decodeURIComponent(entry.key.split(':').at(-1)!);
    const source = entry.value as Record<string, unknown>;
    const parsed = entry.key.includes(':market-portfolio:') ? parsePortfolio(source, league)
      : entry.key.includes(':market-shopping:') ? validateShopping(source, league)
      : entry.key.includes(':market-trade-journal:') ? validateJournal(source, league)
      : entry.key.includes(':market-compare:') ? validatePins(source) : parseMappingSave(source);
    const canonical = (obj: unknown) => JSON.stringify(obj, (_, row) => row && typeof row === 'object' && !Array.isArray(row)
      ? Object.fromEntries(Object.keys(row).sort().map(k => [k, row[k]])) : row);
    if (!parsed || canonical(parsed) !== canonical(source)) throw Error('Invalid or incomplete market record.');
  }
  if (entry.key === 'poe-companion.poe2.concepts.v1') validateConceptStore(entry.value);
  if (entry.key === 'poe-companion.poe2.gear-locker.v1') parseGearLocker(raw);
  if (entry.key === 'poe-companion.poe2.vault-folders.v1') parseFolders(raw);
  if (entry.key === 'poe-companion.poe2.vault-sale-drafts.v1') parseSaleDrafts(raw);
  if (entry.key === 'poe-companion.poe2.encounter-presets.v1') validateEncounterPresets(entry.value);
  if (entry.key === 'poe-companion.workspace-layouts.v1.poe2') parseLayouts(raw, workspaceLayoutRoutes);
  if (entry.key === 'poe-companion.poe2.research-notebooks.v1') parseNotebook(raw);
  if (entry.key.startsWith('poe-companion.poe2.tree-pins.v1.')) parsePins(raw);
  if (raw === undefined || byteLength(raw) > 5 * 1024 * 1024) throw new Error(`Storage entry ${entry.key} is too large or not JSON.`);
  if (entry.key === 'poe-companion.poe2.item-vault.v1') {
    if (byteLength(raw) > 2 * 1024 * 1024) throw new Error('Item Vault archive entry exceeds 2 MiB.');
    const value = entry.value as Record<string, unknown>;
    if (!value || value.format !== 'poe-companion-poe2-item-vault' || value.schemaVersion !== 1 || value.game !== 'poe2' || value.snapshot !== poe2SnapshotVersion || !Number.isSafeInteger(value.revision) || (value.revision as number) < 0 || !Array.isArray(value.entries) || value.entries.length > 100) throw new Error('Item Vault archive entry has an unsupported shape or snapshot.');
    const ids = new Set<string>();
    for (const rawEntry of value.entries) {
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) throw new Error('Item Vault contains an invalid entry.');
      const item = rawEntry as Record<string, unknown>; const snapshot = item.snapshot as Record<string, unknown> | undefined;
      if (typeof item.id !== 'string' || !/^[\w.-]{1,100}$/.test(item.id) || ids.has(item.id) || typeof item.label !== 'string' || !item.label.trim() || item.label.length > 120 || !Array.isArray(item.tags) || item.tags.length > 12 || item.tags.some(tag => typeof tag !== 'string' || tag.length > 40) || typeof item.notes !== 'string' || item.notes.length > 1000 || typeof item.favorite !== 'boolean' || !Number.isSafeInteger(item.createdAt) || !Number.isSafeInteger(item.updatedAt) || (item.createdAt as number) < 0 || (item.updatedAt as number) < (item.createdAt as number) || !['manual','crafted','catalog','clipboard','equipped'].includes(item.source as string) || !snapshot || !snapshot.item || typeof snapshot.item !== 'object' || !['reference','structured'].includes(snapshot.status as string) || !Array.isArray(snapshot.warnings) || snapshot.warnings.length > 100 || snapshot.warnings.some(warning => typeof warning !== 'string' || warning.length > 2000)) throw new Error('Item Vault archive contains an invalid item record.');
      ids.add(item.id); validateEquipmentItem(snapshot.item);
    }
  }
  // Validate the strict stores with their owning model before any write.
  if (entry.key === 'poe-companion.poe2.notes.v1') {
    const value = entry.value as Record<string, unknown>;
    if (value?.format !== 'poe-companion-poe2-notebook' || value.version !== 1 || !Array.isArray(value.notes)) throw new Error('Notebook archive entry has an unsupported shape.');
    validateNotebook(value.notes, value.activeId);
  }
  if (entry.key === 'poe-companion.poe2.canvas.v1') {
    const value = entry.value as Record<string, unknown>;
    if (value?.format !== 'poe-companion-poe2-canvas' || value.version !== 1 || !Array.isArray(value.boards)) throw new Error('Canvas archive entry has an unsupported shape.');
    validateBoards(value.boards, value.activeId);
  }
  if (entry.key === 'poe-companion.poe2.build.v1') validateBuild(entry.value);
  if (entry.key === 'poe-companion.poe2.lab.v1') {
    const value = entry.value as Record<string, unknown>;
    if (byteLength(raw) > 4_900_000 || value?.schemaVersion !== 1 || !Array.isArray(value.variants) || value.variants.length > 30) throw new Error('Lab archive entry has an unsupported shape or exceeds 30 variants.');
    const variantIds = new Set<string>();
    for (const variant of value.variants) {
      if (!variant || typeof variant !== 'object' || Array.isArray(variant)) throw new Error('Lab archive contains an invalid variant.');
      const row = variant as Record<string, unknown>;
      if (typeof row.id !== 'string' || !/^[\w-]{1,80}$/.test(row.id) || row.id === 'working' || variantIds.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 200 || !Number.isFinite(row.updatedAt) || !Array.isArray(row.checkpoints) || row.checkpoints.length > 20 || (row.notes !== undefined && (typeof row.notes !== 'string' || row.notes.length > 4000)) || (row.milestones !== undefined && (!Array.isArray(row.milestones) || row.milestones.length > 30))) throw new Error('Lab archive contains an invalid variant.');
      variantIds.add(row.id); validateBuild(row.build);
      const checkpointIds = new Set<string>();
      for (const cp of row.checkpoints) {
        if (!cp || typeof cp !== 'object' || Array.isArray(cp)) throw new Error('Lab archive contains an invalid checkpoint.');
        const checkpoint = cp as Record<string, unknown>;
        if (typeof checkpoint.id !== 'string' || !/^[\w-]{1,80}$/.test(checkpoint.id) || checkpointIds.has(checkpoint.id) || typeof checkpoint.name !== 'string' || !checkpoint.name.trim() || checkpoint.name.length > 200 || !Number.isFinite(checkpoint.createdAt)) throw new Error('Lab archive contains invalid checkpoint metadata.');
        checkpointIds.add(checkpoint.id); validateBuild(checkpoint.build);
      }
      if (Array.isArray(row.milestones)) for (const milestone of row.milestones) {
        if (!milestone || typeof milestone !== 'object' || Array.isArray(milestone)) throw new Error('Lab archive contains an invalid milestone.');
        const item = milestone as Record<string, unknown>;
        if (typeof item.id !== 'string' || !/^[\w-]{1,80}$/.test(item.id) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 200 || !Number.isInteger(item.level) || (item.level as number) < 1 || (item.level as number) > 100 || typeof item.notes !== 'string' || item.notes.length > 4000 || !Array.isArray(item.done) || item.done.length > 100 || item.done.some(text => typeof text !== 'string' || text.length > 300)) throw new Error('Lab archive contains an invalid milestone.');
        validateBuild(item.build);
      }
    }
  }
  if (entry.key.startsWith('poe-companion.poe2.goals.v1:')) validateGoals(entry.value);
  if (entry.key.startsWith('poe-companion.poe2.item-plan.v1:')) {
    const id = entry.key.slice(entry.key.indexOf(':') + 1); const plan = entry.value as Record<string, unknown>;
    const encounter = plan?.encounter as Record<string, unknown> | undefined;
    if (!plan || plan.buildId !== id || plan.snapshot !== poe2SnapshotVersion || typeof plan.name !== 'string' || !plan.item || typeof plan.item !== 'object' || !encounter || typeof encounter !== 'object' || !Number.isFinite(encounter.penalty) || !Number.isFinite(encounter.enemy) || !['helmet','body-armour','gloves','boots','belt','amulet','ring-one','ring-two','ring-three','main-hand','off-hand'].includes(plan.slot as string) || typeof plan.baseId !== 'string' || (plan.item as Record<string, unknown>).baseId !== plan.baseId || !Number.isSafeInteger(plan.itemLevel) || (plan.item as Record<string, unknown>).itemLevel !== plan.itemLevel || ![1, 2, 3].includes(plan.set as number) || (plan.vaultId !== undefined && (typeof plan.vaultId !== 'string' || !Number.isSafeInteger(plan.vaultRevision)))) throw new Error('This item plan needs a new comparison.');
    validateEquipmentItem(plan.item); validateGoals(plan.goals); validateGoals(plan.rolls);
  }
  if (entry.key === 'poe-companion.poe2.protected-interactions.v1') {
    const value = entry.value as Record<string, unknown>;
    if (!value || value.version !== 1 || !Array.isArray(value.interactions) || value.interactions.length > 200 || value.interactions.some(row => !row || typeof row !== 'object' || typeof (row as Record<string, unknown>).id !== 'string' || typeof (row as Record<string, unknown>).buildId !== 'string' || typeof (row as Record<string, unknown>).title !== 'string' || !Number.isFinite((row as Record<string, unknown>).protectedAt))) throw new Error('Protected interactions archive entry has an unsupported shape.');
  }
  if (entry.key === 'poe-companion.poe2.guide-outline.v1') {
    const value = entry.value as Record<string, unknown>;
    if (!value || value.version !== 1 || !Array.isArray(value.entries) || value.entries.length > 700 || value.entries.some(pair => !Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !/^(?:checkpoint:[\w-]{1,80}:)?[\w-]{1,80}$/.test(pair[0]) || !pair[1] || typeof pair[1] !== 'object' || Array.isArray(pair[1]))) throw new Error('Guide outline archive entry has an unsupported shape.');
  }
  if (entry.key === 'poe-companion.poe2.recipe.v1') parseRecipe(JSON.stringify(entry.value));
  const limits: Record<string, number> = { 'poe-companion.targets.v1.poe2': 150, 'poe-companion.poe2.vault-loadouts.v1': 30, 'poe-companion.poe2.loot-filter-sets.v1': 30 };
  if (entry.key === 'poe-companion.targets.v1.poe2' && byteLength(raw) > 90_000) throw new Error('Target pairings exceed the 90 KB limit.');
  const collection = Array.isArray(entry.value) ? entry.value : entry.value && typeof entry.value === 'object' ? Object.values(entry.value as Record<string, unknown>).find(Array.isArray) : undefined;
  if (limits[entry.key] !== undefined && (!Array.isArray(collection) || collection.length > limits[entry.key])) throw new Error(`Storage entry ${entry.key} exceeds its supported record limit.`);
  if (entry.key === 'poe-companion.targets.v1.poe2' && Array.isArray(entry.value) && entry.value.some(pair => !Array.isArray(pair) || pair.length !== 2 || pair.some(id => typeof id !== 'string' || !/^(?:checkpoint:[\w-]{1,80}:)?[\w-]{1,80}$/.test(id)) || pair[0] === pair[1])) throw new Error('Target archive entry contains an invalid pairing.');
  if (entry.key === 'poe-companion.poe2.vault-loadouts.v1') parseLoadouts(raw);
  if (entry.key === 'poe-companion.poe2.loot-filter-sets.v1') parseSets(raw);
}

/** Merge a remapped archive into a local store without replacing existing records. */
const copyCollections: Record<string, string> = {
  'poe-companion.poe2.lab.v1': 'variants',
  'poe-companion.targets.v1.poe2': '$root',
  'poe-companion.workspace-layouts.v1.poe2': 'layouts',
  'poe-companion.poe2.notes.v1': 'notes',
  'poe-companion.poe2.canvas.v1': 'boards',
  'poe-companion.poe2.research-notebooks.v1': 'collections',
  'poe2.research-boards.v1': 'boards',
  'poe-companion.poe2.bookmarks.v1': 'bookmarks',
  'poe-companion.poe2.tree-bookmarks.v1': '$root',
  'poe-companion.poe2.link-presets.v1': 'presets',
  'poe-companion.poe2.gear-locker.v1': 'sets',
  'poe-companion.poe2.item-vault.v1': 'entries',
  'poe-companion.poe2.vault-loadouts.v1': 'loadouts',
  'poe-companion.poe2.vault-folders.v1': 'folders',
  'poe-companion.poe2.vault-views.v1': 'views',
  'poe-companion.affix-targets.v1': 'targets',
  'poe-companion.item-scout.v1': 'targets',
  'poe-companion.poe2.loot-filter-sets.v1': '$root',
  'poe-companion.poe2.concepts.v1': 'concepts',
  'poe-companion.poe2.vault-sale-drafts.v1': 'rows',
  'poe-companion.poe2.encounter-presets.v1': '$root',
  'poe-companion.poe2.guide-outline.v1': 'entries',
  'poe-companion.poe2.protected-interactions.v1': 'interactions',
};

export function mergeArchiveCopy(current: unknown, imported: unknown, key?: string): unknown {
  if (current === undefined || current === null) return imported;
  const field = key ? copyCollections[key] : undefined;
  if (key === 'poe-companion.poe2.loot-filter-sets.v1') {
    const existing = parseSets(JSON.stringify(current));
    const names = new Set(existing.map(row => row.name.toLocaleLowerCase()));
    const copies = parseSets(JSON.stringify(imported)).map(row => {
      let n = 1, name = row.name;
      while (names.has(name.toLocaleLowerCase())) name = row.name.slice(0, 80) + ' · copy ' + n++;
      names.add(name.toLocaleLowerCase());
      return { ...row, name };
    });
    return [...existing, ...copies];
  }
  if (key === 'poe-companion.workspace-layouts.v1.poe2') {
    const existing = parseLayouts(JSON.stringify(current), workspaceLayoutRoutes);
    const copies = parseLayouts(JSON.stringify(imported), workspaceLayoutRoutes);
    const names = new Set(existing.map(row => row.name.toLocaleLowerCase()));
    const merged: NamedLayout[] = [...existing];
    for (const row of copies) {
      let name = row.name;
      let suffix = 1;
      while (names.has(name.toLocaleLowerCase())) {
        const tail = ` · copy ${suffix++}`;
        name = row.name.slice(0, 60 - tail.length) + tail;
      }
      names.add(name.toLocaleLowerCase());
      merged.push({ ...row, name });
    }
    return { version: 1, layouts: merged };
  }
  if (field === '$root' && Array.isArray(current) && Array.isArray(imported)) return [...current, ...imported];
  if (current && imported && typeof current === 'object' && typeof imported === 'object' && !Array.isArray(current) && !Array.isArray(imported)) {
    const left = current as Record<string, unknown>;
    const right = imported as Record<string, unknown>;
    if (field && field !== '$root' && Array.isArray(right[field]) && Array.isArray(left[field])) {
      return { ...left, [field]: [...left[field] as unknown[], ...right[field] as unknown[]], ...(typeof right.activeId === 'string' ? { activeId: right.activeId } : {}) };
    }
  }
  throw new Error('This saved data is a single record and cannot be restored as a copy yet. Keep its original export or use the feature’s own import flow.');
}

export type ArchiveStoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type PreparedArchiveWrite = { key: string; value: string; previous: string | null };

export function requireRestoreConsent(consented: boolean): void {
  if (!consented) throw new Error('Review the archive and consent before restoring workspace records.');
}

export function prepareArchiveWrites(archive: WorkspaceArchiveFile, port: ArchiveStoragePort, makeId: () => string): PreparedArchiveWrite[] {
  // The active build is a singleton in the app. Copy it into a fresh Lab variant,
  // including when a local working build key already exists.
  archive.entries.forEach(validateStoreEntry);
  const incoming = archive.entries.map(entry => ({ ...entry }));
  const seedIds = new Map<string, string>();
  const active = incoming.find(entry => entry.key === 'poe-companion.poe2.build.v1');
  if (active) {
    const occupied = new Set<string>();
    const importedLab = incoming.find(entry => entry.key === 'poe-companion.poe2.lab.v1')?.value as Record<string, unknown> | undefined;
    const localRaw = port.getItem('poe-companion.poe2.lab.v1');
    for (const source of [importedLab, localRaw ? JSON.parse(localRaw) as Record<string, unknown> : undefined]) if (Array.isArray(source?.variants)) for (const row of source.variants) if (row && typeof row === 'object' && typeof (row as Record<string, unknown>).id === 'string') occupied.add((row as Record<string, string>).id);
    let variantId = makeId();
    while (occupied.has(variantId)) variantId = makeId();
    if (!/^[\w-]{1,80}$/.test(variantId) || variantId === 'working') throw new Error('Could not make a valid new Lab variant identity.');
    seedIds.set('working', variantId);
    const lab = incoming.find(entry => entry.key === 'poe-companion.poe2.lab.v1');
    const variant = { id: 'working', name: 'Archived working build', build: validateBuild(active.value), updatedAt: Date.now(), checkpoints: [], notes: '', milestones: [] };
    if (lab && lab.value && typeof lab.value === 'object' && Array.isArray((lab.value as Record<string, unknown>).variants)) {
      lab.value = { ...(lab.value as Record<string, unknown>), variants: [...(lab.value as { variants: unknown[] }).variants, variant] };
    } else incoming.push({ key: 'poe-companion.poe2.lab.v1', value: { schemaVersion: 1, variants: [variant] } });
    incoming.splice(incoming.indexOf(active), 1);
  }
  const effectiveArchive = makeArchive(incoming, archive.createdAt);
  const current = new Map<string, string | null>();
  effectiveArchive.entries.forEach(entry => current.set(entry.key, port.getItem(entry.key)));
  const existingValues = [...current.values()].flatMap(raw => raw === null ? [] : [JSON.parse(raw) as unknown]);
  const copy = remapArchiveCopy(effectiveArchive, existingValues, makeId, seedIds);
  return copy.entries.map(entry => {
    const previous = port.getItem(entry.key);
    const existing = previous === null ? undefined : JSON.parse(previous) as unknown;
    const value = mergeArchiveCopy(existing, entry.value, entry.key);
    const checkedEntry = { key: entry.key, value };
    if (existing !== undefined) validateStoreEntry({ key: entry.key, value: existing });
    validateStoreEntry(entry);
    validateStoreEntry(checkedEntry);
    return { key: entry.key, value: JSON.stringify(value), previous };
  });
}

export function commitArchiveWrites(port: ArchiveStoragePort, writes: PreparedArchiveWrite[]): void {
  for (const write of writes) if (port.getItem(write.key) !== write.previous) throw new Error(`Restore stopped because ${write.key} changed after the archive was reviewed. Reload the workspace and preview again.`);
  const completed: PreparedArchiveWrite[] = [];
  try {
    for (const write of writes) { completed.push(write); port.setItem(write.key, write.value); }
  } catch (cause) {
    let rollbackFailed = false;
    for (const write of completed.reverse()) {
      try { if (write.previous === null) port.removeItem(write.key); else port.setItem(write.key, write.previous); }
      catch { rollbackFailed = true; }
    }
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`${reason}${rollbackFailed ? ' Rollback could not restore every key because browser storage rejected a recovery write.' : ' Previous saved values were restored.'}`);
  }
}
