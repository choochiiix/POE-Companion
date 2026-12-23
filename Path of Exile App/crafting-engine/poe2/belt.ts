import type { BaseRecord, Item, ModLine } from './engine.ts';

// RePoE stores these level-specific implicits in mods.json, outside base_items.implicits.
// At 1.0 the earlier 60+ tier granting three slots was removed. The equipment importer
// keeps its old fixed list so an old copy never gains a guessed roll when opened.
export function beltImplicit(level: number): ModLine {
  const max = level < 30 ? 1 : 2;
  return {
    id: 'BeltImplicitCharmSlots' + max,
    text: max === 1 ? 'Has 1 Charm Slot' : 'Has (1-2) Charm Slots',
    stats: [{ id: 'local_charm_slots', min: 1, max }],
  };
}

export function implicitDefinitions(base: BaseRecord, level: number, count: number) {
  return base.itemClass === 'Belt' && count === base.implicit.length + 1
    ? [...base.implicit, beltImplicit(level)]
    : base.implicit;
}

export function itemImplicits(item: Pick<Item, 'base' | 'itemLevel' | 'implicitRolls'>) {
  return implicitDefinitions(item.base, item.itemLevel, item.implicitRolls?.length ?? 0);
}

export function beltSlotsKnown(item: Item) {
  return item.base.itemClass === 'Belt' &&
    item.implicitRolls?.[item.base.implicit.length]?.id === beltImplicit(item.itemLevel).id;
}
