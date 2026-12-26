import { EQUIPMENT_SLOTS, availableEquipmentSlots, getEquippedItem, itemStableId, normalizeItemInstance, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { eligibleSlots, activeSet } from '../item-vault/loadouts.ts';
import type { ItemData, VaultEntry } from '../item-vault/model.ts';
import type { Build } from '../platform.ts';
import { exactVaultItem } from '../decisions/exact.ts';
import { modifierDiff } from '../gear-board/swap-model.ts';

function ordered(value: unknown) {
  return JSON.stringify(value, (_key, row) => row && typeof row === 'object' && !Array.isArray(row)
    ? Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]])) : row);
}

/** Compare stored equipment evidence. Display names, artwork, and ordinary
 * instance IDs can differ between independent copies of an identical design.
 */
export function gearEvidence(item: Poe2ItemRecord | null) {
  const normalized = normalizeItemInstance(item);
  if (!normalized) return null;
  const { id, itemId, name, icon, ...source } = normalized;
  return ordered({ ...source, ...(item?.rarity === 'Unique' ? { uniqueId: itemId ?? id } : {}) });
}

export function relatedBase(first: Poe2ItemRecord, second: Poe2ItemRecord) {
  const base = (item: Poe2ItemRecord) => item.baseId ?? itemStableId(item);
  if (!base(first) || base(first) !== base(second)) return false;
  return first.rarity === 'Unique' || second.rarity === 'Unique'
    ? first.rarity === 'Unique' && second.rarity === 'Unique' && itemStableId(first) === itemStableId(second)
    : true;
}

export type TargetGearRow = {
  key: string; slot: Poe2EquipmentSlot; label: string; set?: 1 | 2 | 3; lockedSet: boolean;
  currentSlotActive: boolean; targetSlotActive: boolean;
  current: Poe2ItemRecord | null; target: Poe2ItemRecord | null; matched: boolean;
  exact: VaultEntry[]; related: VaultEntry[]; assigned?: VaultEntry;
  diff: ReturnType<typeof modifierDiff>;
};

export function targetGearPlan(current: Build, target: Build, entries: VaultEntry[], data?: ItemData) {
  const targetSet = activeSet(target);
  const currentSlots = new Set(availableEquipmentSlots(current));
  const targetSlots = new Set(availableEquipmentSlots(target));
  const sets = [...weaponSetsFor(target)].sort((a, b) => (a === targetSet ? -1 : 0) - (b === targetSet ? -1 : 0) || a - b);
  const currentSets = weaponSetsFor(current);
  const available = data ? entries.map(entry => ({
    entry, signature: gearEvidence((data.sourceCatalog &&
      exactVaultItem(entry.snapshot, data, data.sourceCatalog)) ?? entry.snapshot.item),
    slots: eligibleSlots(entry, data, target).map(slot => slot.key),
  })) : [];
  const rows: TargetGearRow[] = [];
  function row(slot: typeof EQUIPMENT_SLOTS[number], set?: 1 | 2 | 3) {
    const lockedSet = set !== undefined && !currentSets.includes(set);
    const currentSlotActive = currentSlots.has(slot.key);
    const targetSlotActive = targetSlots.has(slot.key);
    const before = lockedSet ? null : getEquippedItem(current, slot.key, set ?? 1);
    const after = getEquippedItem(target, slot.key, set ?? 1);
    const signature = gearEvidence(after);
    const matched = currentSlotActive === targetSlotActive && gearEvidence(before) === signature;
    const eligible = after && targetSlotActive ? available.filter(candidate => candidate.slots.includes(slot.key)) : [];
    const exact = eligible.filter(candidate => candidate.signature === signature).map(candidate => candidate.entry);
    const related = after && targetSlotActive ? eligible.filter(candidate => candidate.signature !== signature &&
      relatedBase(after, candidate.entry.snapshot.item)).map(candidate => candidate.entry) : [];
    rows.push({ key: set ? set + ':' + slot.key : slot.key, slot: slot.key, label: slot.label, set, lockedSet,
      current: before, target: after, matched, exact, related, currentSlotActive, targetSlotActive, diff: modifierDiff(before, after ?? {}) });
  }
  EQUIPMENT_SLOTS.filter(slot => !slot.weapon && (slot.key !== 'ring-three' || currentSlots.has(slot.key) || targetSlots.has(slot.key) ||
    !!getEquippedItem(current, slot.key, 1) || !!getEquippedItem(target, slot.key, 1))).forEach(slot => row(slot));
  for (const set of sets) EQUIPMENT_SLOTS.filter(slot => slot.weapon).forEach(slot => row(slot, set));

  // A single saved planning copy cannot fulfil two target positions at once.
  // Alternate exact matches are considered before marking a slot as short.
  const allocated = new Map<string, TargetGearRow>();
  function assign(row: TargetGearRow, visited: Set<string>): boolean {
    for (const entry of row.exact) {
      if (visited.has(entry.id)) continue;
      visited.add(entry.id);
      const previous = allocated.get(entry.id);
      if (!previous || assign(previous, visited)) {
        allocated.set(entry.id, row);
        row.assigned = entry;
        return true;
      }
    }
    return false;
  }
  for (const row of rows) if (!row.matched && row.target) assign(row, new Set());
  return { rows, sets, targetSet, currentSet: activeSet(current) };
}

export function targetGearStatus(row: TargetGearRow, vaultReady: boolean) {
  if (row.matched) return row.target ? 'Matching equipped profile' : 'Empty as planned';
  if (row.slot === 'ring-three' && row.target && !row.targetSlotActive) return 'Inactive until Unfurled Finger is allocated';
  if (!row.target) return 'Target slot empty';
  if (!vaultReady) return 'Vault availability unverified';
  if (row.assigned) return 'Exact Vault copy available';
  if (row.exact.length) return 'Exact copy allocated elsewhere';
  if (row.related.length) return 'Related Vault base';
  return 'Acquire target item';
}

export function targetGearChecklist(rows: TargetGearRow[], vaultReady: boolean) {
  return rows.filter(row => !row.matched).map(row => {
    const slot = row.label + (row.set ? ' · Weapon set ' + row.set : '');
    if (!row.target) return '[ ] ' + slot + ': leave empty (currently ' + String(row.current?.name ?? 'equipped') + ').';
    const name = String(row.target.name ?? row.target.baseType ?? 'Target item');
    const base = typeof row.target.baseType === 'string' && row.target.baseType !== name ? ' · ' + row.target.baseType : '';
    return [
      '[ ] ' + slot + ': ' + name + base,
      '    ' + targetGearStatus(row, vaultReady) + (row.assigned ? ' · ' + row.assigned.label : '') +
        (row.lockedSet ? ' · requires weapon set unlock' : ''),
      ...(row.related.length && !row.assigned ? ['    Related Vault copies: ' + row.related.map(entry => entry.label).join(', ')] : []),
      ...row.diff.added.map(line => '    Target ' + line.band.toLowerCase() + ': ' + line.text),
      ...row.diff.unchanged.map(line => '    Retain target ' + line.band.toLowerCase() + ': ' + line.text),
      ...row.diff.removed.map(line => '    Replaced ' + line.band.toLowerCase() + ': ' + line.text),
    ].join('\n');
  }).join('\n\n');
}
