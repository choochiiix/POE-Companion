import type { Poe2Modifier } from './model.ts';

export interface CriticalTravelContext {
  readonly skillId: string;
  /** Explicit source flags only. Bow and Projectile alone do not establish Arrow. */
  readonly skillTypes?: readonly string[];
  readonly projectile?: boolean;
  readonly enemyDistanceMeters?: number;
}

function plainLine(text: string): string {
  return text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
}

const ambushing = /^([+-]?\d+(?:\.\d+)?)% increased Critical Damage Bonus with Ambushing Skills$/i;
const arrows = /^Arrows gain Critical Damage Bonus as they travel farther, up to ([+-]?\d+(?:\.\d+)?)% increased Critical Damage Bonus after 7 metres$/i;

/** These clauses depend on an explicit source flag or distance. */
export function isScopedCriticalTravelLine(text: string): boolean {
  const line = plainLine(text);
  return ambushing.test(line) || arrows.test(line);
}

/** PoB2 v0.26.0 ModParser.lua:5026 uses Arrow and a DistanceRamp
 * of {35,0},{70,1}. ModStore.lua:722-734 linearly interpolates skillDist,
 * which CalcActiveSkill.lua:710-724 obtains from configured enemy distance.
 */
export function mapScopedCriticalTravel(
  text: string, id: string, context: CriticalTravelContext | undefined,
): Poe2Modifier[] | undefined {
  const line = plainLine(text);
  const ambush = ambushing.exec(line);
  const arrow = arrows.exec(line);
  if (!ambush && !arrow) return undefined;
  if (!context) return undefined;
  const types = new Set(context.skillTypes?.map(type => type.toLowerCase()));
  if (ambush) {
    if (!types.has('ambushing')) return undefined;
    return [{ id, stat: 'critMultiplier', kind: 'INC', value: Number(ambush[1]),
      scope: 'global', skillId: context.skillId }];
  }
  if (context.projectile === false) return [];
  if (!types.has('arrow')) return undefined;
  const distance = context.enemyDistanceMeters;
  if (distance === undefined || !Number.isFinite(distance) || distance < 0) return undefined;
  const ramp = Math.max(0, Math.min(1, (distance - 3.5) / 3.5));
  return [{ id, stat: 'critMultiplier', kind: 'INC', value: Number(arrow![1]) * ramp,
    scope: 'global', skillId: context.skillId }];
}
