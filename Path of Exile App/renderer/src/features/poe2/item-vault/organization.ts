import { EQUIPMENT_SLOTS, getEquippedItem, itemStableId, normalizeItemInstance } from '../character-model.ts';
import type { Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import type { VaultEntry } from './model.ts';

type Folder = { id: string; name: string; items: string[] };
const key = 'poe-companion.poe2.vault-folders.v1';
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w.-]{1,100}$/.test(id);

export { parse as parseFolders };
function parse(raw: string): Folder[] {
  if (raw.length > 500_000) throw Error('Folder preferences exceed the size limit.');
  const value = JSON.parse(raw);
  if (value?.version !== 1 || !Array.isArray(value.folders) || value.folders.length > 30) throw Error('Invalid folder preferences.');
  const ids = new Set<string>();
  return value.folders.map((folder: Folder) => {
    if (!folder || !validId(folder.id) || ids.has(folder.id) || typeof folder.name !== 'string' || !folder.name.trim() ||
        folder.name.length > 80 || !Array.isArray(folder.items) || folder.items.length > 100 || !folder.items.every(validId) ||
        new Set(folder.items).size !== folder.items.length) throw Error('Invalid folder record.');
    ids.add(folder.id);
    return { id: folder.id, name: folder.name, items: [...folder.items] };
  });
}

export class VaultFolders {
  folders: Folder[] = [];
  warning = '';
  private storage?: StoragePort;
  private known: string | null = null;
  private conflict = false;

  constructor(storage?: StoragePort) {
    try { this.storage = storage ?? window.localStorage; this.known = this.storage.getItem(key); }
    catch { this.session(); return; }
    try { if (this.known !== null) this.folders = parse(this.known); }
    catch { this.conflict = true; this.warning = 'Folder preferences could not be read. Original data preserved.'; }
  }

  private session() {
    this.storage = undefined;
    this.warning = 'Folders are available for this session only.';
  }

  private save(folders: Folder[]) {
    if (this.conflict) throw Error(this.warning);
    const raw = JSON.stringify({ version: 1, folders });
    const valid = parse(raw);
    if (this.storage) {
      try {
        if (this.storage.getItem(key) !== this.known) {
          this.conflict = true;
          this.warning = 'Folders changed elsewhere. Reload to review latest preferences.';
        }
      } catch { this.session(); }
      if (this.conflict) throw Error(this.warning);
      try { this.storage?.setItem(key, raw); this.known = raw; } catch { this.session(); }
    }
    this.folders = valid;
  }

  create(name: string, items: string[]) {
    const row = { id: crypto.randomUUID(), name: name.trim(), items: [...new Set(items)] };
    if (this.folders.some(folder => folder.name.toLocaleLowerCase() === row.name.toLocaleLowerCase())) throw Error('A folder already uses this name.');
    this.save([...this.folders, row]);
    return row.id;
  }

  organize(id: string, items: string[], liveIds: string[], include: boolean) {
    if (!this.folders.some(folder => folder.id === id)) throw Error('Choose an existing folder.');
    this.save(this.folders.map(folder => folder.id !== id ? folder : {
      ...folder,
      items: include
        ? [...new Set([...folder.items.filter(item => liveIds.includes(item)), ...items])]
        : folder.items.filter(item => !items.includes(item)),
    }));
  }
}

const evidence = (item: Record<string,unknown>) => JSON.stringify([
  itemStableId(item), item.baseId, item.rarity, item.variantId, item.implicit, item.explicit, item.modifiers,
  item.quality, item.qualityType, item.sockets, item.itemLevel, item.special, item.corruption, item.infusion,
], (_key, row) => row && typeof row === 'object' && !Array.isArray(row)
  ? Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]])) : row);

export function equippedMatches(build: Build, entries: VaultEntry[]) {
  const equipment = EQUIPMENT_SLOTS.flatMap(slot => (slot.weapon ? weaponSetsFor(build) : [1] as const).flatMap(set => {
    const item = normalizeItemInstance(getEquippedItem(build, slot.key, set));
    return item ? [{ item, label: slot.label + (slot.weapon ? ' · Set ' + set : '') }] : [];
  }));
  return new Map(entries.map(entry => [entry.id, equipment.filter(row => evidence(row.item) === evidence(entry.snapshot.item)).map(row => row.label)]));
}
