export const poe2DamageTypes = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const;
export type Poe2DamageType = typeof poe2DamageTypes[number];
export type Poe2ResistanceType = Exclude<Poe2DamageType, 'physical'>;
export type Poe2Pool = 'life' | 'mana' | 'spirit' | 'energyShield' | 'armour' | 'evasion' | 'ward';
export type Poe2Stat = Poe2Pool | 'strength' | 'dexterity' | 'intelligence' |
  'damage' | 'attackDamage' | 'spellDamage' | 'elementalDamage' |
  'attackSpeed' | 'castSpeed' | 'actionSpeed' | 'critChance' | 'critMultiplier' | 'accuracy' |
  `${Poe2DamageType}Damage` | `${Poe2ResistanceType}Resistance` |
  `${Poe2ResistanceType}MaximumResistance`;

/** Normalized, source-tagged modifier used by the PoE2 adapter. Percent values are points. */
export interface Poe2Modifier {
  readonly id: string;
  readonly stat: Poe2Stat;
  readonly kind: 'BASE' | 'INC' | 'MORE';
  readonly value: number;
  readonly conditions?: readonly string[];
  readonly notConditions?: readonly string[];
  readonly weaponSet?: number;
  readonly skillId?: string;
  readonly scope?: 'local' | 'global';
}

export interface Poe2ModifierSource {
  readonly id: string;
  readonly kind: 'equipment' | 'passive' | 'skill' | 'configuration' | 'character';
  readonly modifiers: readonly Poe2Modifier[];
  readonly unsupported?: readonly string[];
}

export interface Poe2DamageRange {
  readonly min: number;
  readonly max: number;
}

export interface Poe2SkillInput {
  readonly id: string;
  readonly name?: string;
  readonly kind: 'attack' | 'spell';
  readonly damage: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  /** Optional weapon-local damage range and a normalized multiplier from the active skill. */
  readonly weaponDamage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  readonly damageEffectiveness?: number;
  /** Seconds per activation before speed modifiers. */
  readonly baseTime: number;
  /** Critical strike chance in percentage points. */
  readonly baseCritChance?: number;
  /** Critical strike multiplier, where 1.5 is 150% of a normal hit. */
  readonly critMultiplier?: number;
  readonly accuracy?: number;
}

export interface Poe2EnemyInput {
  readonly accuracy?: number;
  readonly evasion?: number;
  readonly resistances?: Partial<Record<Poe2ResistanceType, number>>;
}

export interface Poe2IncomingHit {
  readonly damage: Partial<Record<Poe2DamageType, number>>;
}

export interface Poe2CalculationInput {
  readonly version: 1;
  readonly ruleset: string;
  readonly sources: readonly Poe2ModifierSource[];
  readonly weaponSet?: number;
  readonly conditions?: readonly string[];
  readonly pools: Partial<Record<Poe2Pool, number>>;
  readonly resistances?: Partial<Record<Poe2ResistanceType, number>>;
  readonly resistancePenalty?: number;
  readonly enemy?: Poe2EnemyInput;
  readonly skill?: Poe2SkillInput;
  readonly incomingHit?: Poe2IncomingHit;
}

export interface Poe2Contribution extends Poe2Modifier {
  readonly sourceId: string;
}

export interface Poe2Breakdown {
  readonly base: number;
  readonly increased: number;
  readonly more: number;
  readonly value: number;
  readonly contributions: readonly Poe2Contribution[];
}

export interface Poe2Metric {
  readonly value: number | null;
  readonly reason?: string;
  readonly breakdown?: Poe2Breakdown;
}

export interface Poe2ResistanceResult {
  readonly total: number;
  readonly maximum: number;
  readonly effective: number;
  readonly uncapped: number;
  readonly damageTakenMultiplier: number;
  readonly contributions: readonly Poe2Contribution[];
}

export interface Poe2OffenceResult {
  readonly skillId: string;
  readonly skillName?: string;
  readonly averageHit: number;
  readonly rate: number;
  readonly dps: number;
  readonly chanceToHit: number | null;
  readonly criticalChance: number | null;
  readonly damage: Readonly<Record<Poe2DamageType, { min: number; max: number; average: number }>>;
}

export interface Poe2CalculationResult {
  readonly version: 1;
  readonly ruleset: string;
  readonly status: 'supported-subset' | 'partial';
  readonly diagnostics: readonly { sourceId: string; effect: string }[];
  readonly resources: Readonly<Record<Poe2Pool, Poe2Metric>>;
  readonly resistances: Readonly<Record<Poe2ResistanceType, Poe2ResistanceResult>>;
  readonly offence: Poe2OffenceResult | null;
  readonly incomingHit: {
    readonly raw: number;
    readonly afterDefences: number | null;
    readonly byType: Readonly<Record<Poe2DamageType, { raw: number; afterDefences: number | null }>>;
  } | null;
  readonly assumptions: readonly string[];
}
