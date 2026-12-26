import { availableEquipmentSlots, itemEligibleForSlot, EQUIPMENT_SLOTS, getEquippedItem, isRecord, itemStableId, type Poe2ItemRecord, type Poe2EquipmentSlot } from '../character-model.ts';
import { validateBuild, validateEquipmentItem, type Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';

type SetNumber = 1 | 2 | 3;
export type GearPosition = { slot: Poe2EquipmentSlot; set?: SetNumber; item: Poe2ItemRecord | null };
export type GearSet = { id: string; name: string; owner: string; saved: number; positions: GearPosition[] };
const key = 'poe-companion.poe2.gear-locker.v1';
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
export const positionKey = (row: GearPosition) => (row.set ? row.set + ':' : '') + row.slot;
const canonical = (value: unknown) => JSON.stringify(value, (_key, item) => isRecord(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
export const sameGear = (a: Poe2ItemRecord | null, b: Poe2ItemRecord | null) => canonical(a) === canonical(b);

export function captureGear(build: Build): GearPosition[] {
  validateBuild(build);
  const enabled = new Set(availableEquipmentSlots(build));
  return EQUIPMENT_SLOTS.filter(s => enabled.has(s.key) || getEquippedItem(build, s.key, 1)).flatMap(slot => (slot.weapon ? weaponSetsFor(build) : [undefined]).map(set => ({
    slot: slot.key, ...(set ? {set} : {}), item: structuredClone(getEquippedItem(build, slot.key, set ?? 1)),
  })));
}

function validatePositions(positions: GearPosition[]) {
  if (!Array.isArray(positions) || positions.length < 12 || positions.length > 15) throw Error('Invalid gear set positions.');
  const ids = new Set<string>();
  for (const row of positions) {
    const slot = EQUIPMENT_SLOTS.find(slot => slot.key === row.slot);
    if (!slot || (slot.weapon ? ![1,2,3].includes(row.set ?? 0) : row.set !== undefined) || ids.has(positionKey(row))) throw Error('Duplicate or invalid equipment position.');
    if (row.item !== null) validateEquipmentItem(row.item);
    ids.add(positionKey(row));
  }
  const capturedSets = positions.some(row => row.set === 3) ? [1,2,3] : [1,2];
  if (!EQUIPMENT_SLOTS.every(slot => slot.weapon ? capturedSets.every(set => ids.has(set+':'+slot.key)) : slot.key === 'ring-three' || ids.has(slot.key))) throw Error('Incomplete outfit snapshot.');
}

export function applyGearSet(build: Build, saved: GearSet, selected: string[], catalog: Poe2ItemRecord[]) {
  validatePositions(saved.positions);
  const targets = saved.positions.filter(row => selected.includes(positionKey(row)));
  if (!targets.length || targets.length !== selected.length) throw Error('Choose valid equipment positions.');
  const allowedSets = weaponSetsFor(build);
  const equipment = { ...(isRecord(build.equipment) ? build.equipment : {}) };
  const weaponSets = { ...(isRecord(build.weaponSets) ? build.weaponSets : {}) };
  for (const row of targets) {
    if (row.set && !allowedSets.includes(row.set)) throw Error('Weapon set '+row.set+' is not available on this character.');
    if (row.item) {
      if (!availableEquipmentSlots(build).includes(row.slot)) throw Error('Ring 3 requires Unfurled Finger.');
      const item = row.item;
      const base = catalog.find(source => itemStableId(source) === item.baseId && source.rarity !== 'Unique');
      const unique = catalog.find(source => itemStableId(source) === itemStableId(item) && source.rarity === 'Unique');
      const sourceValid = item.rarity === 'Unique' ? unique && (unique.baseId ?? unique.id) === item.baseId && unique.itemClass === item.itemClass && itemEligibleForSlot(unique, row.slot)
        : base && base.itemClass === item.itemClass && itemEligibleForSlot(base, row.slot);
      if (!sourceValid || (Array.isArray(item.allowedSlots) && !itemEligibleForSlot(item, row.slot))) throw Error(String(item.name ?? itemStableId(item))+' has no verified eligibility for '+row.slot+'.');
      if (base && !itemEligibleForSlot(base, row.slot)) throw Error('Base source conflicts with '+row.slot+'.');
    }
    const item = structuredClone(row.item);
    if (row.set) {
      const previous = weaponSets[String(row.set)];
      weaponSets[String(row.set)] = { ...(isRecord(previous) ? previous : {}), [row.slot]: item };
    } else equipment[row.slot] = item;
  }
  return validateBuild({ ...build, ...(targets.some(row => !row.set) ? {equipment} : {}),
    ...(targets.some(row => row.set) ? {weaponSets} : {}) });
}

export { parse as parseGearLocker };
function parse(raw: string): GearSet[] {
  if (raw.length > 2_000_000) throw Error('Gear locker exceeds the local size limit.');
  const value = JSON.parse(raw);
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.sets) || value.sets.length > 24) throw Error('Invalid gear locker.');
  const ids = new Set<string>();
  return value.sets.map((row: GearSet) => {
    if (!isRecord(row) || typeof row.id !== 'string' || !/^[\w.-]{1,100}$/.test(row.id) || ids.has(row.id) ||
      typeof row.name !== 'string' || !row.name.trim() || row.name.length > 120 ||
      typeof row.owner !== 'string' || row.owner.length > 120 || !Number.isSafeInteger(row.saved) || row.saved < 0) throw Error('Invalid saved gear set.');
    validatePositions(row.positions);
    ids.add(row.id);
    return { id: row.id, name: row.name, owner: row.owner, saved: row.saved, positions: row.positions };
  });
}

export class GearLockerStore {
  sets: GearSet[] = [];
  warning = '';
  private storage?: StoragePort;
  private known: string | null = null;
  private conflict = false;
  constructor(storage?: StoragePort) {
    try {this.storage=storage??window.localStorage;this.known=this.storage.getItem(key);}catch{this.session();return;}
    try {if(this.known!==null)this.sets=parse(this.known);}catch{this.conflict=true;this.warning='Gear locker data could not be read. Original contents preserved.';}
  }
  private session() {
    this.storage=undefined;this.warning='Gear sets are available in this session only.';
  }
  save(name: string, owner: string, build: Build) {
    if(this.conflict)throw Error(this.warning);
    const row: GearSet = {id:crypto.randomUUID(), name:name.trim().slice(0,120),owner:owner.slice(0,120),saved:Date.now(),positions:captureGear(build)};
    const raw=JSON.stringify({version:1,sets:[...this.sets,row]});
    const sets=parse(raw);
    if(this.storage){
      try{if(this.storage.getItem(key)!==this.known){this.conflict=true;this.warning='Gear sets changed elsewhere. Reload to review latest saved gear.';}}catch{this.session();}
      if(this.conflict)throw Error(this.warning);
      try{this.storage?.setItem(key,raw);this.known=raw;}catch{this.session();}
    }
    this.sets=sets;
    return row;
  }
}
