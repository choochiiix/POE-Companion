import type { BaseRecord, Item, Rng } from './engine.ts';
import { gearGrants, grantNames, uniqueGrants } from './grants.generated.ts';

export { grantNames };

export interface GrantedSkills {
  readonly ids: readonly string[];
  /** Generated maximum, before a Perfect Flux upgrade or character requirements. */
  readonly level: number;
  readonly sockets: number;
  readonly jewellerId?: string;
}

// Inclusive ranges. Overlap at high levels is intentional. These are eligibility
// bounds, not weights. See docs/POE2-WORKSHOP-GRANTS.md for patch sources.
const levels = [
  [1, 2], [3, 5], [6, 9], [10, 13], [14, 17], [18, 21], [22, 25], [26, 30], [31, 35],
  [36, 40], [41, 45], [46, 51], [52, 57], [58, 69], [62, 73], [66, 77], [70, 81],
  [74, 84], [78, 100], [80, 100],
] as const;

export function grantedLevels(level: number) {
  return levels.flatMap(([min, max], i) => min <= level && level <= max ? [i + 1] : []);
}

export function initialSupportSockets(skillLevel: number) {
  return skillLevel >= 20 ? 5 : skillLevel >= 15 ? 4 : skillLevel >= 10 ? 3 : 2;
}

export function workshopEquipment(base: BaseRecord): boolean {
  return base.itemClass !== 'HeistEquipmentWeapon' && !/^(?:DNT|UNUSED)\b/.test(base.name);
}

export function grantPool(item: Pick<Item, 'base' | 'special' | 'rarity'>) {
  if (item.rarity === 'unique') return uniqueGrants[item.special?.uniqueId ?? ''] ?? [];
  return gearGrants[item.base.id] ?? [];
}

function pick<T>(values: readonly T[], rng: Rng) {
  return values[values.length === 1 ? 0 : Math.floor(rng.next() * values.length)]!;
}

/** Choose an actual buff on a random-grant amulet. Fixed multi-skill items grant the full list. */
export function withGrantedSkills(item: Item, rng: Rng): Item {
  const possible = grantPool(item);
  const { grantedSkills: previous, ...rest } = item;
  if (!possible.length) return previous ? rest : item;
  const selected = item.rarity !== 'unique' && possible.length > 1 ? [pick(possible, rng)] : [...possible];
  // Retain an already rolled grant when an upgrade on the same base keeps that grant.
  if (previous && selected.length === previous.ids.length && selected.every((id, i) => previous.ids[i] === id))
    return item;
  const level = pick(grantedLevels(item.itemLevel), rng);
  return { ...rest, grantedSkills: {
    ids: selected, level, sockets: initialSupportSockets(level),
  } };
}

export function validateGrantedSkills(item: Item): string | null {
  const roll = item.grantedSkills;
  // A legacy imported base can have no recorded grant. Never add one on read.
  const options = grantPool(item);
  if (roll === undefined) return item.rarity === 'unique' && options.length
    ? 'The Unique is missing its granted skill record.' : null;
  if (!roll || !Array.isArray(roll.ids) || !options.length || !roll.ids.length ||
      Object.keys(roll).some(k => !['ids', 'level', 'sockets', 'jewellerId'].includes(k)) ||
      (item.rarity === 'unique' ? (roll.ids.length !== options.length ||
        roll.ids.some((id, i) => id !== options[i])) : (roll.ids.length !== 1 || !options.includes(roll.ids[0]!))))
    return 'Granted skill identities do not match this exact base or Unique.';
  if (!grantedLevels(item.itemLevel).includes(roll.level))
    return 'The granted skill level is unavailable at this item level.';
  const start = initialSupportSockets(roll.level);
  if (!Number.isInteger(roll.sockets) || roll.sockets > 5 || roll.sockets < start ||
      (roll.jewellerId === undefined ? roll.sockets !== start :
       roll.sockets === start || roll.jewellerId !== 'Metadata/Items/Currency/CurrencyAddSkillGemSocket' + roll.sockets))
    return 'Invalid granted skill support socket count or Jeweller source.';
  return null;
}
