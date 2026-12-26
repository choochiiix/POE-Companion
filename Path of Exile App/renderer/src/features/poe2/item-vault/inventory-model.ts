import { itemStableId, normalizeItemInstance, type Poe2EquipmentSlot } from '../character-model.ts';
import { eligibleSlots, type Outfit, type StagedPiece } from './loadouts.ts';
import type { ItemData, VaultEntry } from './model.ts';
import type { Build } from '../platform.ts';

export type InventoryFilters = Record<string, string>;
export type InventoryView = { id: string; name: string; query: string; filters: InventoryFilters; sort: string };
const viewKey = 'poe-companion.poe2.vault-views.v1';
const filterKeys = ['rarity','source','itemClass','status','tag','favorite','duplicates','slot','equipped'];
const sorts = ['recent','name','level','created'];
const ordered = (value: unknown) => JSON.stringify(value, (_key, row) => row && typeof row === 'object' && !Array.isArray(row)
  ? Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]])) : row);

export function inventoryIdentity(entry: VaultEntry) {
  const item = entry.snapshot.item;
  return ordered([item.baseId ?? itemStableId(item), item.rarity,
    item.rarity === 'Unique' ? itemStableId(item) : null]);
}

export function inventoryProfile(entry: VaultEntry) {
  // Structured copies have authoritative raw source ranges and rolls.
  // Reference equality preserves the available evidence without inferring exact rolls.
  if (entry.snapshot.raw) {
    const { displayName, ...raw } = entry.snapshot.raw;
    return ordered(['structured', { ...raw, modifiers: raw.modifiers.map(({ instanceId, convertedFrom, ...roll }) => {
      if (!convertedFrom) return roll;
      const { instanceId: sourceInstance, ...source } = convertedFrom;
      return { ...roll, convertedFrom: source };
    }) }]);
  }
  const { id, itemId, name, icon, ...source } = normalizeItemInstance(entry.snapshot.item) ?? {};
  return ordered(['reference', source, entry.snapshot.item.rarity === 'Unique' ? itemId ?? id : null]);
}

export function duplicateGroups(entries: VaultEntry[]) {
  function groups(key: (entry: VaultEntry) => string) {
    const buckets = new Map<string, VaultEntry[]>();
    for (const entry of entries) {
      const signature = key(entry);
      const group = buckets.get(signature) ?? [];
      group.push(entry);
      buckets.set(signature, group);
    }
    return [...buckets.values()].filter(group => group.length > 1).sort((a, b) => b.length - a.length);
  }
  const exact = groups(inventoryProfile);
  const related = groups(inventoryIdentity).filter(group => new Set(group.map(inventoryProfile)).size > 1);
  return { exact, related,
    exactIds: new Set(exact.flatMap(group => group.map(entry => entry.id))),
    relatedIds: new Set(related.flatMap(group => group.map(entry => entry.id))),
  };
}

export function inventoryField(entry: VaultEntry, key: string) {
  return String(key === 'source' ? entry.source : key === 'status' ? entry.snapshot.status : entry.snapshot.item[key]);
}

export function filterInventory(entries: VaultEntry[], filters: InventoryFilters, query: string, sort: string,
  duplicates: ReturnType<typeof duplicateGroups>, matches?: Map<string,string[]>, slots?: Map<string,string[]>) {
  const term = query.trim().toLocaleLowerCase();
  return entries.filter(entry => Object.entries(filters).every(([key, value]) => {
    if (!value) return true;
    if (key === 'tag') return entry.tags.some(tag => tag.toLocaleLowerCase() === value.toLocaleLowerCase());
    if (key === 'favorite') return entry.favorite;
    if (key === 'equipped') return matches?.get(entry.id)?.length ? value === 'yes' : value === 'no';
    if (key === 'slot') return slots?.get(entry.id)?.includes(value) ?? false;
    if (key === 'duplicates') return value === 'exact' ? duplicates.exactIds.has(entry.id) : duplicates.relatedIds.has(entry.id);
    return inventoryField(entry, key) === value;
  }) && [entry.label, entry.tags.join(' '), entry.notes, entry.snapshot.item.name, entry.snapshot.item.baseType,
    entry.snapshot.item.itemClass, entry.snapshot.item.itemId, entry.snapshot.item.baseId, entry.id, JSON.stringify(entry.snapshot.item.modifiers), String(entry.snapshot.item.tags)]
    .join(' ').toLocaleLowerCase().includes(term))
    .sort((a, b) => sort === 'name' ? a.label.localeCompare(b.label) : sort === 'level' ?
      (Number(b.snapshot.item.itemLevel ?? -1) - Number(a.snapshot.item.itemLevel ?? -1)) || b.updatedAt - a.updatedAt :
      sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
}

export function stageInventory(existing: Outfit, selected: StagedPiece[], entries: VaultEntry[], data: ItemData, build: Build = {}) {
  const pieces = { ...existing };
  const occupied = new Set(Object.keys(existing));
  const alreadyStaged = new Set(Object.values(existing).map(piece => piece?.id));
  const candidates = selected.flatMap(piece => {
    const entry = entries.find(entry => entry.id === piece.id && entry.updatedAt === piece.updatedAt);
    return entry && !alreadyStaged.has(entry.id) ? [{ entry, slots: eligibleSlots(entry, data, build)
      .map(slot => slot.key).filter(slot => !occupied.has(slot)) }] : [];
  });
  const allocation = new Map<Poe2EquipmentSlot, typeof candidates[number]>();
  function assign(candidate: typeof candidates[number], seen: Set<Poe2EquipmentSlot>): boolean {
    for (const slot of candidate.slots) {
      if (seen.has(slot)) continue;
      seen.add(slot);
      const previous = allocation.get(slot);
      if (!previous || assign(previous, seen)) { allocation.set(slot, candidate); return true; }
    }
    return false;
  }
  const seenIds = new Set<string>();
  for (const candidate of candidates) {
    if (!seenIds.has(candidate.entry.id)) assign(candidate, new Set());
    seenIds.add(candidate.entry.id);
  }
  for (const [slot, { entry }] of allocation) pieces[slot] = { id: entry.id, updatedAt: entry.updatedAt };
  return { pieces, staged: allocation.size, skipped: selected.length - allocation.size };
}

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
function parseViews(raw: string): InventoryView[] {
  if (raw.length > 50_000) throw Error('Saved views exceed the size limit.');
  const value = JSON.parse(raw);
  if (!value || value.version !== 1 || !Array.isArray(value.views) || value.views.length > 24) throw Error('Invalid Inventory views.');
  const ids = new Set<string>();
  return value.views.map((row: InventoryView) => {
    if (!row || typeof row.id !== 'string' || !/^[\w.-]{1,100}$/.test(row.id) || ids.has(row.id) ||
      typeof row.name !== 'string' || !row.name.trim() || row.name.length > 80 ||
      typeof row.query !== 'string' || row.query.length > 512 || !sorts.includes(row.sort) ||
      !row.filters || typeof row.filters !== 'object' || Array.isArray(row.filters) ||
      Object.entries(row.filters).some(([key, value]) => !filterKeys.includes(key) || typeof value !== 'string' || value.length > 256))
      throw Error('Invalid saved Inventory view.');
    ids.add(row.id);
    return { id: row.id, name: row.name.trim(), query: row.query, sort: row.sort, filters: { ...row.filters } };
  });
}

export class InventoryViewsStore {
  rows: InventoryView[] = [];
  warning = '';
  private storage?: StoragePort;
  private known: string | null = null;
  private conflict = false;
  constructor(storage?: StoragePort) {
    try { this.storage = storage ?? window.localStorage; this.known = this.storage.getItem(viewKey); }
    catch { this.session(); return; }
    try { this.rows = this.known === null ? [] : parseViews(this.known); }
    catch { this.conflict = true; this.warning = 'Saved views could not be read. Original data is preserved.'; }
  }
  private session() {
    this.storage = undefined;
    this.warning = 'Inventory views are available in this session only.';
  }
  save(name: string, query: string, filters: InventoryFilters, sort: string) {
    if (this.conflict) throw Error(this.warning);
    const next = JSON.stringify({ version: 1, views: [...this.rows, { id: crypto.randomUUID(), name: name.trim(), query, filters, sort }] });
    const rows = parseViews(next);
    if (this.storage) {
      try {
        if (this.storage.getItem(viewKey) !== this.known) {
          this.conflict = true;
          this.warning = 'Inventory views changed elsewhere. Reload to review latest views.';
        }
      } catch { this.session(); }
      if (this.conflict) throw Error(this.warning);
      try { this.storage?.setItem(viewKey, next); this.known = next; }
      catch { this.session(); }
    }
    this.rows = rows;
  }
}
