import { itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import type { ModRecord } from '../../../../../crafting-engine/poe2/engine.ts';
import { displayModText, resolveDraft, structuredSnapshot, type ExactDraft, type ItemData } from './item-bridge.ts';

export type ForgeMode = 'minimum' | 'midpoint' | 'maximum' | 'custom';
type RollField = 'implicitRolls' | 'modifiers';
export type ForgeStat = {
  key: string; id: string; min: number; max: number; current: number;
};
export type ForgeAffix = {
  key: string; field: RollField; index: number; label: string; type: string;
  locked?: string; stats: ForgeStat[];
};
export type ForgeCustom = Record<string, string>;

export const forgeModes: { key: ForgeMode; label: string }[] = [
  { key: 'minimum', label: 'Minimum' },
  { key: 'midpoint', label: 'Midpoint' },
  { key: 'maximum', label: 'Maximum' },
  { key: 'custom', label: 'Custom' },
];

export function forgeAffixes(data: ItemData, raw: ExactDraft): ForgeAffix[] {
  const { item, engine } = resolveDraft(data, raw);
  const implicits = itemImplicits(item);
  const protectedItem = raw.corruption || raw.infusion || raw.special?.corrupted || raw.special?.mirrored ||
    raw.special?.sanctified || raw.special?.hinekoraLock || raw.special?.putrefied;
  function describe(
    field: RollField, index: number,
    line: Pick<ModRecord, 'id' | 'name' | 'text' | 'stats'>, type: string,
  ): ForgeAffix {
    const roll = raw[field]![index];
    const explicit = field === 'modifiers' ? raw.modifiers[index] : undefined;
    const locked = protectedItem ? 'Protected item state' :
      raw.fracturedId === roll.id ? 'Fracture locked' :
      explicit?.origin && explicit.origin !== 'natural' ? 'Retained ' + explicit.origin + ' source' :
      explicit?.convertedFrom || explicit?.sourceId ? 'Retained source roll' :
      (raw.craftedId === roll.id || raw.retainedCrafts?.includes(roll.id)) ? 'Retained crafted roll' : undefined;
    const key = field + ':' + index;
    return {
      field, index, key, type, locked, label: displayModText(line, roll.values),
      stats: line.stats.map(stat => {
        if (!Number.isSafeInteger(stat.min) || !Number.isSafeInteger(stat.max))
          throw Error('Unverified range for ' + stat.id);
        return { id: stat.id, key: key + ':' + stat.id,
          min: Math.min(stat.min!, stat.max!), max: Math.max(stat.min!, stat.max!),
          current: roll.values[stat.id] };
      }),
    };
  }
  return [
    ...(raw.implicitRolls ?? []).map((_, index) => describe('implicitRolls', index,
      { ...implicits[index], name: null }, 'Implicit')),
    ...raw.modifiers.map((roll, index) => {
      const line = engine.byId.get(roll.id);
      if (!line) throw Error('Source definition unavailable for ' + roll.id);
      return describe('modifiers', index, line, line.affixType === 'prefix' ? 'Prefix' :
        line.affixType === 'suffix' ? 'Suffix' : 'Other');
    }),
  ];
}

export function rollPosition(stat: ForgeStat, value: number): number | null {
  return stat.max === stat.min ? null : (value - stat.min) * 100 / (stat.max - stat.min);
}

export function forgeValue(stat: ForgeStat, mode: ForgeMode, locked = false, custom?: ForgeCustom) {
  if (locked || stat.min === stat.max) return stat.current;
  if (mode === 'minimum') return stat.min;
  if (mode === 'maximum') return stat.max;
  if (mode === 'midpoint') return Math.floor(stat.min + (stat.max - stat.min) / 2);
  const text = custom?.[stat.key];
  if (text === undefined) return stat.current;
  const value = Number(text);
  if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(value) || value < stat.min || value > stat.max)
    throw Error(stat.id + ' requires an integer from ' + stat.min + ' to ' + stat.max + '.');
  return value;
}

/** Generate a hypothetical copy through the same source validation as the editor.
 * Affix identities, source metadata, implicit definitions, sockets and quality are retained.
 */
export function forgeVariant(data: ItemData, raw: ExactDraft, mode: ForgeMode, custom?: ForgeCustom) {
  const next = structuredClone(raw);
  for (const affix of forgeAffixes(data, raw)) {
    const roll = next[affix.field]![affix.index];
    for (const stat of affix.stats)
      roll.values[stat.id] = forgeValue(stat, mode, Boolean(affix.locked), custom);
  }
  return structuredSnapshot(data, next);
}

export function affixPreset(affix: ForgeAffix, mode: Exclude<ForgeMode, 'custom'> | 'current'): ForgeCustom {
  return Object.fromEntries(affix.stats.map(stat => [
    stat.key, String(mode === 'current' ? stat.current : forgeValue(stat, mode, Boolean(affix.locked))),
  ]));
}
