import type { Poe2Modifier, Poe2Stat } from './model.ts';

export interface Poe2LineContext {
  readonly skillId: string;
  readonly kind?: 'attack' | 'spell';
  readonly melee?: boolean;
  readonly projectile?: boolean;
  readonly attackArea?: boolean;
  readonly weaponHands?: 1 | 2;
  readonly meleeWeapon?: boolean;
  /** Singular canonical item class, for example Bow or Spear. */
  readonly weaponClass?: string;
}

/**
 * Translate complete scoped passive clauses for the selected skill. Undefined
 * means the clause or its applicability is unknown. An empty list means the
 * clause is understood and does not apply to this skill.
 */
export function mapScopedStatLine(
  text: string, id: string, context: Poe2LineContext | undefined,
): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) (.+)$/i.exec(line);
  if (!match) return undefined;
  const clause = match[3]!;
  const delivery = /^(Melee|Projectile|Attack Area) (?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage$/i.exec(clause);
  const hands = /^(?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (One|Two) Handed (Melee )?Weapons$/i.exec(clause);
  const weapon = /^(?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (Bows|Spears|Swords|Daggers|Crossbows|Axes|Maces|Flails|Claws|Warstaves|Staves|Wands)$/i.exec(clause);
  if (!delivery && !hands && !weapon) return undefined;
  if (!context) return undefined;
  let applies: boolean | undefined;
  let damageType: string | undefined;
  if (delivery) {
    const mode = delivery[1]!.toLowerCase();
    applies = mode === 'melee' ? context.melee : mode === 'projectile'
      ? context.projectile : context.attackArea;
    damageType = delivery[2];
  } else if (hands || weapon) {
    if (context.kind === 'spell') return [];
    if (context.kind !== 'attack') return undefined;
    if (hands) {
      const count = hands[2]!.toLowerCase() === 'one' ? 1 : 2;
      if (context.weaponHands === undefined) return undefined;
      applies = context.weaponHands === count;
      if (applies && hands[3]) applies = context.meleeWeapon;
      damageType = hands[1];
    } else if (weapon) {
      if (!context.weaponClass) return undefined;
      const plural = weapon[2]!.toLowerCase();
      const singular = plural === 'warstaves' ? 'warstaff' : plural === 'staves' ? 'staff' : plural.slice(0, -1);
      applies = [singular, plural, ...(plural === 'warstaves' ? ['warstaffs'] : plural === 'staves' ? ['staffs'] : [])]
        .includes(context.weaponClass.toLowerCase());
      damageType = weapon[1];
    }
  }
  if (applies === undefined) return undefined;
  if (!applies) return [];
  const direction = match[2]!.toLowerCase();
  const value = Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1);
  const stat = (damageType ? damageType.toLowerCase() + 'Damage'
    : delivery?.[1]?.toLowerCase() === 'attack area' ? 'attackDamage' : 'damage') as Poe2Stat;
  return [{ id, stat, value, kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
    scope: 'global', skillId: context.skillId,
    ...((hands || weapon || delivery?.[1]?.toLowerCase() === 'attack area') ? { skillKind: 'attack' as const } : {}) }];
}
