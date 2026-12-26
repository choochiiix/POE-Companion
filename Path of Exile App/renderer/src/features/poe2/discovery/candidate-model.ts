import { displayItemClass } from '../../../../../calculation-engine/poe2/discovery/labels.ts';
import type {
  Concept,
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { compareId, unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { restrictionFit } from '../../../../../calculation-engine/poe2/discovery/weapons.ts';
import { emptyQuestion, trialBase } from './explorer-model.ts';
import type { Build } from '../platform.ts';
import type { Poe2EquipmentSlot } from '../character-model.ts';

export type EquipmentOption = {
  id: string;
  items: Entity[];
  slots: Record<string, Poe2EquipmentSlot>;
  label: string;
  note: string;
};

/** Supply at most one low-requirement Normal example per verified hand layout.
 * Proposed bases have no implicit rolls or user data written into a build. */
export function weaponOptions(
  index: Index,
  concept: Concept,
  driver: Entity | undefined,
  q: Query,
): EquipmentOption[] {
  if (!driver?.weapons?.length) return [];
  const records = concept.pieces.flatMap((id) => index.byId.get(id) ?? []);
  const weapons = records.filter((e) => e.weapon);
  const main = weapons.find((e) => q.fixedSlots?.[e.id] === 'main-hand') ?? weapons[0];
  const off =
    records.find(
      (e) =>
        q.fixedSlots?.[e.id] === 'off-hand' ||
        (e.allowedSlots?.length === 1 && e.allowedSlots[0] === 'off-hand'),
    ) ?? weapons.find((e) => e !== main);
  if (
    restrictionFit(driver.weapons, main?.weapon ?? 'Unarmed', off?.weapon ?? off?.slot, true) ===
    'yes'
  )
    return [];
  const open = (key: string) => !q.openSlots || q.openSlots.includes(key);
  if (!main && !open('main-hand')) return [];
  const bases = index.entities
    .filter(
      (e) =>
        e.kind === 'base' &&
        e.selectable !== false &&
        e.rarity === 'Normal' &&
        !e.tags?.includes('not for sale') &&
        (!e.availability || e.availability === 'released') &&
        !/(?:unique\d*|demigods?\d*)$/i.test(e.rawId) &&
        !q.exclude?.includes(e.id) &&
        !q.disabled?.includes(e.id) &&
        (!q.level || !e.level || q.level >= e.level) &&
        Object.entries(e.requirements ?? {}).every(
          ([k, n]) => k === 'level' || (q.values?.['attribute:' + k] ?? Infinity) >= n,
        ),
    )
    // Drop level is a ranking hint only. It is not the character requirement.
    .sort(
      (a, b) =>
        (a.dropLevel ?? Infinity) - (b.dropLevel ?? Infinity) ||
        (a.level ?? Infinity) - (b.level ?? Infinity) ||
        compareId(a, b),
    );
  const list: EquipmentOption[] = [];
  const options = new Set<string>();
  function add(first: Entity | undefined, second?: Entity) {
    if (first && second && first.id === second.id) return;
    const firstType = first?.weapon ?? 'Unarmed',
      secondType = second?.weapon ?? second?.slot;
    if (restrictionFit(driver!.weapons!, firstType, secondType, true) !== 'yes') return;
    if (
      off &&
      first &&
      (first.tags?.includes('twohand') || first.tags?.includes('two hand weapon')) &&
      !(firstType === 'Bow' && secondType === 'Quiver')
    )
      return;
    if (second?.slot === 'Quiver' && firstType !== 'Bow') return;
    const key = firstType + '|' + (secondType ?? '');
    if (options.has(key)) return;
    options.add(key);
    const items = [first, second].filter((e): e is Entity => !!e && e !== main && e !== off);
    if (!items.length) return;
    const slots: EquipmentOption['slots'] = {};
    const parts: string[] = [];
    for (const e of items) {
      slots[e.rawId] = e === first ? 'main-hand' : 'off-hand';
      const req = Object.entries(e.requirements ?? {})
        .filter(([, v]) => v > 0)
        .map(([k, v]) => (k === 'level' ? 'Level ' + v : v + ' ' + k.slice(0, 3).toUpperCase()));
      parts.push([displayItemClass(e.slot), ...req].filter(Boolean).join(' · '));
    }
    list.push({
      id: items.map((e) => e.id).join('|'),
      items,
      slots,
      label: items.map((e) => e.name).join(' + '),
      note: parts.join(' / '),
    });
  }
  if (!main)
    for (const e of bases) if (e.weapon && e.allowedSlots?.includes('main-hand')) add(e, off);
  if (!off && open('off-hand')) {
    const second = bases.filter((e) => e.allowedSlots?.includes('off-hand'));
    const paired = driver.weapons.filter((s) => /Dual |Shield/.test(s));
    for (const condition of paired) {
      if (condition.endsWith('Shield') && !condition.startsWith('Dagger')) {
        for (const e of second) add(main, e);
      } else {
        const first =
          main ??
          bases.find(
            (e) =>
              e.allowedSlots?.includes('main-hand') &&
              !!e.weapon &&
              restrictionFit(
                [condition],
                e.weapon,
                condition.includes('Shield') ? 'Targe' : e.weapon,
                true,
              ) === 'yes',
          );
        if (first) for (const e of second) add(first, e);
      }
    }
  }
  return list.slice(0, 6);
}

export function configuredTrial(base: Build, q: Query, choices: Record<string, string>): Build {
  if (!Object.keys(choices).length) return base;
  const options: Record<string, string> = { ...choices, set: String(q.set ?? base.weaponSet ?? 1) };
  if (q.className) options.className = q.className;
  if (q.ascendancy) options.ascendancy = q.ascendancy;
  if (q.level !== undefined) options.level = String(q.level);
  for (const key of ['strength', 'intelligence', 'dexterity']) {
    const value = q.values?.['attribute:' + key];
    if (value !== undefined) options[key] = String(value);
  }
  const projected = trialBase({ ...emptyQuestion(), options }, {});
  const attributes = base.attributes && typeof base.attributes === 'object' ? base.attributes : {};
  return {
    ...base,
    ...projected,
    ...(projected.attributes
      ? { attributes: { ...attributes, ...(projected.attributes as object) } }
      : {}),
  };
}

export function stagedPieces(records: Entity[], choice: string, option?: EquipmentOption) {
  return unique(
    [...records, ...(option?.items ?? [])]
      .filter((e) => e.kind !== 'skill' || e.id === choice)
      // Keep the normal raw-ID handoff for current selectable records. A
      // historical/non-selectable unique keeps its exact entity ID so the plan
      // model can reject it instead of accidentally resolving it to Current.
      .map((e) =>
        e.kind === 'passive' && e.id.includes('@')
          ? e.id
          : e.kind === 'unique' && e.selectable === false
            ? e.id
            : e.rawId,
      ),
  );
}

/** An equipped crafted item can be identified by its base for search, but
 * replacing it with a fresh base would discard rolls and socket occupants. */
export function planReferences(records: Entity[], q: Query) {
  const kept = new Set(q.locked?.filter((id) => q.active?.includes(id) && q.fixedSlots?.[id]));
  for (const host of q.socketHosts ?? []) {
    if (!kept.has(host.host) || q.set !== host.set || q.fixedSlots?.[host.host] !== host.slot)
      continue;
    for (const row of host.occupants) kept.add(row.id);
    if (host.transformedBy) kept.add(host.transformedBy);
  }
  return {
    retained: records.filter((e) => kept.has(e.id)),
    changes: records.filter((e) => !kept.has(e.id)),
  };
}
