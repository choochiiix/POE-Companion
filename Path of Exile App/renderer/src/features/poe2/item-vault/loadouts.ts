import { EQUIPMENT_SLOTS, availableEquipmentSlots, equipmentPatch, isRecord, type Poe2EquipmentSlot } from '../character-model.ts';
import { validateBuild, type Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { legacyHandoffBlock } from './legacy.ts';
import type { ItemData, VaultEntry } from './model.ts';

export type StagedPiece = { id: string; updatedAt: number };
export type Outfit = Partial<Record<Poe2EquipmentSlot, StagedPiece>>;
export type Loadout = { id: string; name: string; pieces: Outfit };
export const loadoutKey = 'poe-companion.poe2.vault-loadouts.v1';
const limit = 30;

export function eligibleSlots(entry: VaultEntry, data: ItemData, build: Build = {}) {
  const { item } = entry.snapshot;
  const special = item.special as Record<string, unknown> | undefined;
  if (legacyHandoffBlock(entry.snapshot) || special?.destroyed || special?.sanctified ||
      special?.hinekoraLock || special?.putrefied || special?.uniqueRecipe) return [];
  const unique = data.uniques?.find(u => u.id === item.itemId && u.baseId === item.baseId);
  const base = data.catalog.bases.find(b => b.id === item.baseId &&
    (item.rarity === 'Unique' ? unique?.itemClass === item.itemClass : b.itemClass === item.itemClass));
  const available = new Set(availableEquipmentSlots(build));
  return EQUIPMENT_SLOTS.filter(s => available.has(s.key) &&
    (base?.allowedSlots.includes(s.key) || s.key === 'ring-three' && base?.allowedSlots.some(slot => slot === 'ring-one' || slot === 'ring-two')) &&
    (!unique || unique.allowedSlots.includes(s.key) ||
      s.key === 'ring-three' && unique.allowedSlots.some(slot => slot === 'ring-one' || slot === 'ring-two')) &&
    (!Array.isArray(item.allowedSlots) || item.allowedSlots.includes(s.key) ||
      s.key === 'ring-three' && item.allowedSlots.some(slot => slot === 'ring-one' || slot === 'ring-two')));
}

export function activeSet(build: Build) {
  return weaponSetsFor(build).find(set => set === build.weaponSet) ?? 1;
}

/** Resolve pinned Vault revisions; design changes must be reviewed and restaged. */
export function outfitCandidate(build: Build, pieces: Outfit, entries: VaultEntry[], data: ItemData) {
  const rows = EQUIPMENT_SLOTS.filter(slot => pieces[slot.key]);
  if (!rows.length) throw Error('Stage at least one piece.');
  const set = activeSet(build);
  const ids = new Set<string>();
  let next = build;
  // A sparse weapon set shadows legacy equipment hands in the engine.
  // Avoid losing a legacy hand during a multi-piece proposal.
  if (rows.some(slot => slot.weapon) && isRecord(build.equipment) &&
      ['main-hand', 'off-hand'].some(slot => {
        const weaponSet = isRecord(build.weaponSets) ? build.weaponSets[String(set)] : undefined;
        return !rows.some(row => row.key === slot) && isRecord((build.equipment as Record<string, unknown>)[slot]) &&
          (!isRecord(weaponSet) || !(slot in weaponSet));
      })) throw Error('Resolve legacy weapon slots in Character before staging weapons.');
  for (const slot of rows) {
    const piece = pieces[slot.key]!;
    const entry = entries.find(e => e.id === piece.id);
    if (!entry || entry.updatedAt !== piece.updatedAt) throw Error(slot.label + ' changed or is missing. Choose the item again.');
    if (ids.has(entry.id)) throw Error('Use a different Vault copy for each slot.');
    ids.add(entry.id);
    if (!eligibleSlots(entry, data, build).some(s => s.key === slot.key))
      throw Error(entry.label + ' has no verified destination in ' + slot.label + '.');
    next = { ...next, ...equipmentPatch(next, slot.key, set, structuredClone(entry.snapshot.item)) };
  }
  return validateBuild(next);
}

export { parse as parseLoadouts };
function parse(raw: string): Loadout[] {
  if (raw.length > 100_000) throw Error('Loadouts exceed the local size limit.');
  const archive: unknown = JSON.parse(raw);
  if (!isRecord(archive) || archive.version !== 1 || !Array.isArray(archive.loadouts) ||
      archive.loadouts.length > limit) throw Error('Invalid saved loadouts.');
  const ids = new Set<string>();
  return archive.loadouts.map((row): Loadout => {
    if (!isRecord(row) || typeof row.id !== 'string' || !/^[\w.-]{1,100}$/.test(row.id) || ids.has(row.id) ||
        typeof row.name !== 'string' || !row.name.trim() || row.name.length > 120 || !isRecord(row.pieces))
      throw Error('Invalid saved loadout.');
    ids.add(row.id);
    const pieces: Outfit = {};
    const seen = new Set<string>();
    for (const [key, piece] of Object.entries(row.pieces)) {
      const slot = EQUIPMENT_SLOTS.find(s => s.key === key);
      if (!slot || !isRecord(piece) || typeof piece.id !== 'string' || !/^[\w.-]{1,100}$/.test(piece.id) ||
          seen.has(piece.id) || typeof piece.updatedAt !== 'number' ||
          !Number.isSafeInteger(piece.updatedAt) || piece.updatedAt < 0) throw Error('Invalid saved piece.');
      pieces[slot.key] = { id: piece.id, updatedAt: piece.updatedAt };
      seen.add(piece.id);
    }
    if (!seen.size) throw Error('Saved loadout has no pieces.');
    return { id: row.id, name: row.name, pieces };
  });
}

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
export class LoadoutStore {
  rows: Loadout[] = [];
  warning = '';
  private known: string | null = null;
  private storage?: StoragePort;
  private conflict = false;

  constructor(storage?: StoragePort) {
    try {
      this.storage = storage ?? window.localStorage;
      this.known = this.storage.getItem(loadoutKey);
    } catch { this.session(); return; }
    try {
      this.rows = this.known === null ? [] : parse(this.known);
    } catch {
      this.conflict = true;
      this.warning = 'Saved loadouts could not be read. Original data is preserved.';
    }
  }

  private session() {
    this.storage = undefined;
    this.warning = 'Loadouts are available in this session only. Local storage is unavailable.';
  }

  private commit(rows: Loadout[]) {
    if (this.conflict) throw Error(this.warning);
    const encoded = JSON.stringify({ version: 1, loadouts: rows });
    const checked = parse(encoded);
    if (this.storage) {
      try {
        if (this.storage.getItem(loadoutKey) !== this.known) {
          this.conflict = true;
          this.warning = 'Saved loadouts changed elsewhere. Reload to review them.';
        }
      } catch { this.session(); }
      if (this.conflict) throw Error(this.warning);
      try {
        this.storage?.setItem(loadoutKey, encoded);
        this.known = encoded;
      } catch { this.session(); }
    }
    this.rows = checked;
  }

  save(name: string, pieces: Outfit) {
    this.commit([...this.rows, { id: crypto.randomUUID(), name: name.trim(), pieces }]);
  }

  remove(id: string) {
    this.commit(this.rows.filter(row => row.id !== id));
  }
}
