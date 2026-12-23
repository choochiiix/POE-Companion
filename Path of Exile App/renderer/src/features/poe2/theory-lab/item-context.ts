import type { Build } from '../platform';
import { mergePoe2Build, validateEquipmentItem } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { ItemRecord } from '../theory-data';
import type { ItemRecord as CatalogItem, ItemRequirements, ItemVariant, ItemModLine } from '../items-types';
import { EQUIPMENT_SLOTS, equipmentPatch, getEquippedItem, isRecord, type Poe2EquipmentSlot } from '../character-model';
import { makeItemInstance } from '../items-model';
import { weaponSetsFor } from '../weaponSets';
import { evaluateBuild } from '../evaluation';

export type ItemContextSlot = {
  key: Poe2EquipmentSlot;
  label: string;
  replacing: string;
  changes?: Build;
  warning?: string;
};

export type ItemContextResult = {
  slots: ItemContextSlot[];
  notes: string[];
  variant?: string;
  variantId?: string;
  variants?: Pick<ItemVariant, 'id' | 'label'>[];
  requirements?: ItemRequirements;
  implicit?: ItemModLine[];
  explicit?: ItemModLine[];
  weaponSet?: 1 | 2 | 3;
};

function catalogRows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

/** Resolve the exact pinned source and stage equipment through the shared handoff and independent evaluator. */
export function itemContext(build: Build, item: ItemRecord, data: Poe2CalculationData, requestedVariantId?: string): ItemContextResult {
  const empty = (note: string): ItemContextResult => ({ slots: [], notes: [note] });
  if (!isRecord(data.items)) return empty('The local equipment catalog is unavailable.');
  const unique = catalogRows(data.items.uniques).find(row => row.id === item.id && row.rarity === 'Unique');
  if (!unique || typeof unique.baseId !== 'string') return empty('No exact unique and base association is available from the pinned catalog.');
  if (item.baseId && item.baseId !== unique.baseId) return empty('The selected reference conflicts with the current pinned base association.');
  const base = catalogRows(data.items.bases).find(row => row.id === unique.baseId && row.itemClass === unique.itemClass);
  if (!base || !Array.isArray(unique.allowedSlots) || !Array.isArray(base.allowedSlots)) {
    return empty('No verified base and equipment slot association is available.');
  }
  if (typeof unique.detailStatus === 'string' && unique.detailStatus) return empty(unique.detailStatus);

  const source = unique as unknown as CatalogItem;
  const variants = catalogRows(unique.variants).filter(row => typeof row.id === 'string' && typeof row.label === 'string') as unknown as ItemVariant[];
  const requested = requestedVariantId || (typeof item.variantId === 'string' ? item.variantId : undefined) || source.variantId;
  const variant = requested ? variants.find(row => row.id === requested) : variants.length === 1 ? variants[0] : undefined;
  if (requested && !variant && variants.length) return empty('The requested item variant is absent from the pinned source.');
  if (!requested && variants.length > 1) return empty('Several variants exist and the pinned record has no default selection.');
  if (requestedVariantId && !variant) return empty('The requested item variant is unavailable.');
  const notes: string[] = [];
  if (variants.length > 1) notes.push('The trial uses the selected source variant.');
  if (source.variant && !variant && variants.length === 0) notes.push('The trial uses the listed source variant.');

  const set = weaponSetsFor(build).find(number => number === build.weaponSet) ?? 1;
  if (build.weaponSet === 3 && set !== 3) notes.push('The third weapon set is unavailable for this character; trials target Set 1.');
  const result: ItemContextResult = {
    slots: [], notes,
    variant: variant?.label ?? source.variant ?? 'Current',
    variantId: variant?.id ?? '',
    variants: variants.map(({ id, label }) => ({ id, label })),
    requirements: source.requirements,
    implicit: variant?.implicit ?? source.implicit,
    explicit: variant?.explicit ?? source.explicit,
    weaponSet: set,
  };
  const allowed = EQUIPMENT_SLOTS.filter(slot => base.allowedSlots instanceof Array && base.allowedSlots.includes(slot.key) &&
    source.allowedSlots.includes(slot.key));
  if (!allowed.length) {
    result.notes.push('This source has no supported equipment destination.');
    return result;
  }

  let instance: Record<string, unknown>;
  try {
    instance = { ...makeItemInstance(source, variant), allowedSlots: source.allowedSlots, icon: source.icon };
    validateEquipmentItem(instance);
  } catch {
    result.notes.push('The source equipment record could not be converted into a valid item instance.');
    return result;
  }

  for (const slot of allowed) {
    const before = getEquippedItem(build, slot.key, set);
    const replacing = before ? String(before.name ?? before.baseType ?? before.itemId ?? before.id ?? 'Equipped item') : 'Empty';
    const preview: ItemContextSlot = { key: slot.key, label: slot.weapon ? slot.label + ' · Set ' + set : slot.label, replacing };
    result.slots.push(preview);
    try {
      const changes = equipmentPatch(build, slot.key, set, instance);
      const candidate = mergePoe2Build(build, changes);
      const evaluated = evaluateBuild(candidate, data);
      const sourceId = slot.weapon ? 'weapon-set-' + set + ':' + slot.key : 'equipment:' + slot.key;
      const row = evaluated.result.requirements.find(entry => entry.sourceId === sourceId);
      const legality = evaluated.legality.equipment;
      const deficits = row ? Object.entries(row.deficits).map(([stat, value]) => stat + ' short by ' + value) : [];
      const reasons = row ? [...row.reasons, ...deficits] : [];
      if (row?.status === 'unmet' || row?.status === 'invalid') {
        preview.warning = reasons.join(' · ') || 'The resulting character does not meet this item’s requirements.';
        continue;
      }
      if (legality === 'illegal') {
        preview.warning = 'The resulting equipment combination is illegal. Review the other slots, level and weapon pairing.';
        continue;
      }
      preview.changes = changes;
      if (!row || row.status !== 'met') {
        preview.warning = (reasons.join(' · ') || 'Item requirements are unresolved in the current model.') + ' Trial is provisional.';
      } else if (legality !== 'verified') {
        preview.warning = 'Item requirements are met; equipment compatibility or effects remain unverified. Trial is provisional.';
      }
    } catch {
      preview.warning = 'The proposed equipment could not be evaluated from the local calculation inputs.';
    }
  }
  return result;
}
