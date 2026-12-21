import type { Poe2Modifier } from './model.ts';

type Colour = 'r' | 'g' | 'b';
export type SocketedSupportCounts = Readonly<Record<Colour, number>>;
export interface SupportCountGroup {
  readonly weaponSet?: number;
  readonly enabled?: boolean;
  readonly supports?: readonly string[];
  readonly supportMetadata?: Readonly<Record<string, { readonly enabled?: boolean }>>;
}
export interface SupportCountGem {
  readonly id: string;
  readonly kind: string;
  readonly color?: string | null;
}

/**
 * Count socketed support gems, including repeated IDs in different groups.
 * With no set specified this follows PoB2 CalcSetup's all-enabled-groups count.
 * A specified set restricts the count to that set. Unknown IDs/colors fail closed.
 */
export function countSocketedSupports(
  groups: readonly SupportCountGroup[], gems: readonly SupportCountGem[], weaponSet?: number,
): { counts: SocketedSupportCounts | null; reasons: readonly string[] } {
  const counts = { r: 0, g: 0, b: 0 };
  const reasons: string[] = [];
  const byId = new Map(gems.map(gem => [gem.id, gem]));
  for (const group of groups) {
    if (group.enabled === false || (weaponSet !== undefined && (group.weaponSet ?? 1) !== weaponSet)) continue;
    if (!group.supports) {
      reasons.push('A skill group has no socketed support list.');
      continue;
    }
    for (const id of group.supports) {
      if (group.supportMetadata?.[id]?.enabled === false) continue;
      const gem = byId.get(id);
      if (!gem || gem.kind !== 'support' || !['r', 'g', 'b', 'w'].includes(gem.color ?? '')) {
        reasons.push(`Unknown socketed support or colour: ${id}.`);
        continue;
      }
      if (gem.color === 'r' || gem.color === 'g' || gem.color === 'b') counts[gem.color]++;
    }
  }
  return { counts: reasons.length ? null : counts, reasons: [...new Set(reasons)] };
}

/** Maps the two complete resistance clauses after the caller establishes counts. */
export function mapSocketedSupportResistance(
  text: string, id: string, counts: SocketedSupportCounts | null,
): Poe2Modifier[] | undefined {
  if (!counts || !Object.values(counts).every(value => Number.isInteger(value) && value >= 0)) return undefined;
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const per = /^\+(\d+)% to Maximum (Fire|Cold|Lightning) Resistance per (\d+) (Red|Green|Blue) Support Gems Socketed$/i.exec(line);
  if (per && Number(per[3]) > 0) {
    const colour = per[4]![0]!.toLowerCase() as Colour;
    const stat = `${per[2]!.toLowerCase()}MaximumResistance` as 'fireMaximumResistance' | 'coldMaximumResistance' | 'lightningMaximumResistance';
    return [{ id, stat, kind: 'BASE', value: Number(per[1]) * Math.floor(counts[colour] / Number(per[3])) }];
  }
  const all = /^\+(\d+)% to all Maximum Elemental Resistances if you have at least (\d+) Red, Green and Blue Support Gems Socketed$/i.exec(line);
  if (!all) return undefined;
  if (!Object.values(counts).every(value => value >= Number(all[2]))) return [];
  return (['fire', 'cold', 'lightning'] as const).map(element => ({
    id: `${id}:${element}`, stat: `${element}MaximumResistance` as const, kind: 'BASE', value: Number(all[1]),
    resistanceGroup: 'elemental' as const,
  }));
}
