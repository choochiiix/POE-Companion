import type { Poe2Modifier, Poe2Stat } from './model.ts';
import { mapOrdinaryPassiveStatLine } from './passive-stat-lines.ts';

export interface Poe2LineContext {
  readonly skillId: string;
  readonly kind?: 'attack' | 'spell';
  readonly melee?: boolean;
  readonly projectile?: boolean;
  readonly attackArea?: boolean;
  /** Whether the selected spell deals area damage. */
  readonly spellArea?: boolean;
  readonly weaponHands?: 1 | 2;
  readonly meleeWeapon?: boolean;
  /** Whether the equipped weapon is a martial weapon, including for spells. */
  readonly martialWeapon?: boolean;
  readonly holdingShield?: boolean;
  readonly dualWielding?: boolean;
  readonly movementState?: 'moving' | 'stationary';
  readonly herald?: boolean;
  readonly skillTypes?: readonly string[];
  /** Explicit configured distance to the target, in metres. */
  readonly enemyDistanceMeters?: number;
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
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ')
    .replace(/^Attack Skills deal ([+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less)) Damage(?= while )/i, '$1 Attack Damage');
  const accuracyFromIntelligence = /^Gain Accuracy Rating equal to your Intelligence$/i.test(line);
  if (accuracyFromIntelligence) return [{ id, stat: 'accuracy', kind: 'BASE', value: 1,
    perAttribute: { attribute: 'intelligence', divisor: 1 } }];
  const movement = /^(.+) while (moving|stationary)$/i.exec(line);
  if (movement && context?.movementState !== undefined) {
    const mapped = mapScopedStatLine(movement[1]!, id, context);
    if (mapped !== undefined) return context.movementState === movement[2]!.toLowerCase() ? mapped : [];
  }
  const herald = /^Herald Skills deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Damage$/i.exec(line);
  if (herald) {
    if (!context?.kind || context.herald === undefined) return undefined;
    if (!context.herald) return [];
    const direction = herald[2]!.toLowerCase();
    return [{ id, stat: 'damage', value: Math.abs(Number(herald[1])) *
      (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: context.kind }];
  }
  const taggedDeal = /^(Plant|Grenade|Hazard|Fragment) Skills deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Damage$/i.exec(line);
  if (taggedDeal) return mapScopedStatLine(
    `${taggedDeal[2]}% ${taggedDeal[3]} ${taggedDeal[1]} Skills`, id, context);
  // These source clauses modify hits only. The calculation engine models hit
  // damage; distance is required even when the delivery type is established.
  const projectileDistance = /^Projectiles deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Damage with Hits against Enemies (further than|within) (\d+(?:\.\d+)?)m$/i.exec(line);
  const projectileCriticalDistance = /^Projectiles have ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Critical Damage Bonus against Enemies (further than|within) (\d+(?:\.\d+)?)m$/i.exec(line);
  const meleeDistance = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Melee Damage with Hits on targets within (\d+(?:\.\d+)?) metres$/i.exec(line);
  if (projectileDistance || projectileCriticalDistance || meleeDistance) {
    const match = (projectileDistance ?? projectileCriticalDistance ?? meleeDistance)!;
    const delivery = projectileDistance || projectileCriticalDistance ? context?.projectile : context?.melee;
    if (delivery === false) return [];
    if (delivery === undefined || context?.enemyDistanceMeters === undefined ||
      !Number.isFinite(context.enemyDistanceMeters) || context.enemyDistanceMeters < 0) return undefined;
    const distance = context.enemyDistanceMeters;
    const projectile = Boolean(projectileDistance || projectileCriticalDistance);
    const threshold = Number(projectile ? match[4] : match[3]);
    const further = projectile && match[3]!.toLowerCase() === 'further than';
    if (further ? distance <= threshold : distance > threshold) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: projectileCriticalDistance ? 'critMultiplier' : 'damage', value: Math.abs(Number(match[1])) *
      (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId }];
  }
  const equipment = /^(.+) while (holding a Shield|Dual Wielding)$/i.exec(line);
  if (equipment && context) {
    const applies = equipment[2]!.toLowerCase() === 'dual wielding' ? context.dualWielding : context.holdingShield;
    const ordinary = mapOrdinaryPassiveStatLine(equipment[1]!, id);
    // Attack/skill-specific clauses use the scoped rules below.
    if (ordinary?.every(modifier => ['life', 'mana', 'spirit', 'energyShield', 'armour', 'evasion', 'ward',
      'strength', 'dexterity', 'intelligence', 'fireResistance', 'coldResistance', 'lightningResistance',
      'chaosResistance', 'fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance',
      'chaosMaximumResistance'].includes(modifier.stat)) && ordinary.length) {
      if (applies === undefined) return undefined;
      return applies ? ordinary : [];
    }
  }
  const match = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) (.+)$/i.exec(line);
  if (!match) return undefined;
  const clause = match[3]!;
  const taggedSpeed = /^(Attack and Cast Speed|Attack Speed|Cast Speed|Skill Speed) with (Fire|Cold|Lightning|Chaos|Physical|Elemental) Skills$/i.exec(clause);
  if (taggedSpeed) {
    if (!context?.kind || !context.skillTypes) return undefined;
    const tag = taggedSpeed[2]!.toLowerCase();
    const tags = new Set(context.skillTypes.map(type => type.toLowerCase()));
    if (tag === 'elemental' ? !['fire', 'cold', 'lightning'].some(type => tags.has(type)) : !tags.has(tag)) return [];
    const label = taggedSpeed[1]!.toLowerCase();
    if ((label === 'attack speed' && context.kind !== 'attack') ||
        (label === 'cast speed' && context.kind !== 'spell')) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: context.kind === 'attack' ? 'attackSpeed' : 'castSpeed',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: context.kind }];
  }
  const taggedDamage = /^(Plant|Grenade|Hazard|Fragment) (?:Skills|Damage)$/i.exec(clause);
  if (taggedDamage) {
    if (!context?.kind || !context.skillTypes) return undefined;
    const tag = taggedDamage[1]!.toLowerCase();
    if (!context.skillTypes.some(type => type.toLowerCase() === tag)) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: 'damage', value: Math.abs(Number(match[1])) *
      (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: context.kind }];
  }
  const taggedSkills = /^Damage with (Plant|Grenade|Hazard|Fragment) Skills$/i.exec(clause);
  if (taggedSkills) return mapScopedStatLine(
    `${match[1]}% ${match[2]} ${taggedSkills[1]} Skills`, id, context);
  if (/^Melee Attack Speed$/i.test(clause)) {
    if (!context?.kind) return undefined;
    if (context.kind !== 'attack' || context.melee === false) return [];
    if (context.melee === undefined) return undefined;
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: 'attackSpeed',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: 'attack' }];
  }
  const equipmentCondition = /^(Attack Damage|Attack Speed|Accuracy Rating) while (holding a Shield|Dual Wielding)$/i.exec(clause);
  if (equipmentCondition) {
    const label = equipmentCondition[1]!.toLowerCase();
    if (!context?.kind) return undefined;
    if (context.kind !== 'attack' && label !== 'accuracy rating') return [];
    const applies = equipmentCondition[2]!.toLowerCase() === 'dual wielding'
      ? context.dualWielding : context.holdingShield;
    if (applies === undefined) return undefined;
    if (!applies) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: label === 'attack damage' ? 'attackDamage' : label === 'attack speed' ? 'attackSpeed' : 'accuracy',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', ...(label === 'accuracy rating' ? {} : { skillId: context.skillId, skillKind: 'attack' as const }) }];
  }
  const martial = /^(Spell|Attack) Damage while wielding a Martial Weapon$/i.exec(clause);
  if (martial) {
    const kind = martial[1]!.toLowerCase();
    if (!context?.kind) return undefined;
    if (context.kind !== kind || context.martialWeapon === false) return [];
    if (context.martialWeapon === undefined) return undefined;
    return mapScopedStatLine(line.replace(/ while wielding a Martial Weapon$/i, ''), id, context);
  }
  const areaClause = /^(?:(Attack|Spell) )?Area Damage$/i.exec(clause);
  if (areaClause && areaClause[1]?.toLowerCase() !== 'spell') {
    if (!context?.kind) return undefined;
    if (areaClause[1] && context.kind !== 'attack') return [];
    const area = context.kind === 'attack' ? context.attackArea : context.spellArea;
    if (area === undefined) return undefined;
    if (!area) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: context.kind === 'attack' ? 'attackDamage' : 'spellDamage',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: context.kind }];
  }
  if (/^Spell Area Damage$/i.test(clause)) {
    if (!context?.kind) return undefined;
    if (context.kind !== 'spell' || context.spellArea === false) return [];
    if (context.spellArea === undefined) return undefined;
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: 'spellDamage', value: Math.abs(Number(match[1])) *
      (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: 'spell' }];
  }
  const weaponStat = /^(Attack Speed|Accuracy Rating|Critical (?:Strike|Hit) Chance|Critical Damage Bonus) with (Bows|Spears|Swords|Daggers|Crossbows|Axes|Maces|Flails|Claws|Warstaves|Quarterstaves|Staves|Wands|(?:One|Two) Handed (?:Melee )?Weapons)$/i.exec(clause);
  const meleeWeaponStat = /^(Attack Speed|Accuracy Rating|Critical (?:Strike|Hit) Chance|Critical Damage Bonus) with Melee Weapons$/i.exec(clause);
  if (meleeWeaponStat) {
    if (!context?.kind) return undefined;
    if (context.kind !== 'attack' || context.meleeWeapon === false) return [];
    if (context.meleeWeapon === undefined) return undefined;
    const label = meleeWeaponStat[1]!.toLowerCase();
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: label === 'attack speed' ? 'attackSpeed' : label === 'accuracy rating'
      ? 'accuracy' : label.includes('chance') ? 'critChance' : 'critMultiplier',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: 'attack' }];
  }
  if (weaponStat) {
    const mapped = mapScopedStatLine(line.replace(weaponStat[1] + ' with', 'Damage with'), id, context);
    const label = weaponStat[1]!.toLowerCase();
    const stat = label === 'attack speed' ? 'attackSpeed' : label === 'accuracy rating'
      ? 'accuracy' : label.includes('chance') ? 'critChance' : 'critMultiplier';
    return mapped?.map(modifier => ({ ...modifier, stat }));
  }
  const critical = /^(Critical (?:Strike|Hit) Chance for (Attacks|Spells)|Critical (Spell|Attack) Damage Bonus|Critical Damage Bonus for (Attacks|Spells)|Critical Damage Bonus for (Attack|Spell) Damage)$/i.exec(clause);
  if (critical) {
    if (!context?.kind) return undefined;
    const kind = (critical[2] ?? critical[3] ?? critical[4] ?? critical[5])!.toLowerCase().startsWith('attack') ? 'attack' : 'spell';
    if (context.kind !== kind) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: clause.toLowerCase().includes('chance') ? 'critChance' : 'critMultiplier',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: kind }];
  }
  // The source also expresses attack area damage with a trailing delivery clause.
  if (/^Area Damage for Attacks$/i.test(clause)) {
    if (!context?.kind) return undefined;
    if (context.kind === 'spell' || context.attackArea === false) return [];
    if (context.attackArea === undefined) return undefined;
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: 'attackDamage', value: Math.abs(Number(match[1])) *
      (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: 'attack' }];
  }
  const actor = /^(?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage (?:with (Attacks|Spells)|for (Attacks|Spells))$/i.exec(clause);
  const actorPrefix = /^(Attack|Spell) (?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage$/i.exec(clause);
  if (actor || actorPrefix) {
    if (!context?.kind) return undefined;
    const kind = (actor?.[2] ?? actor?.[3] ?? actorPrefix?.[1])!.toLowerCase().startsWith('attack') ? 'attack' : 'spell';
    if (context.kind !== kind) return [];
    const type = actor?.[1] ?? actorPrefix?.[2];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: (type ? type.toLowerCase() + 'Damage' : kind + 'Damage') as Poe2Stat,
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      scope: 'global', skillId: context.skillId, skillKind: kind }];
  }
  const delivery = /^(Melee|Projectile|Attack Area) (?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage$/i.exec(clause);
  const hands = /^(?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (One|Two) Handed (Melee )?Weapons$/i.exec(clause);
  const weapon = /^(?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (Bows|Spears|Swords|Daggers|Crossbows|Axes|Maces|Flails|Claws|Warstaves|Quarterstaves|Staves|Wands)$/i.exec(clause);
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
      const singular = plural === 'warstaves' ? 'warstaff' : plural === 'quarterstaves' ? 'quarterstaff'
        : plural === 'staves' ? 'staff' : plural.slice(0, -1);
      const weaponClass = context.weaponClass.toLowerCase().replace(/^(?:one|two) hand /, '');
      const aliases = [singular, plural, ...(plural === 'warstaves' ? ['warstaffs', 'quarterstaff']
        : plural === 'quarterstaves' ? ['warstaff'] : plural === 'staves' ? ['staffs'] : [])];
      applies = aliases.includes(weaponClass);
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
