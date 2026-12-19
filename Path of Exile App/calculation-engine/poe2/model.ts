export const poe2DamageTypes = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const;
export type Poe2DamageType = typeof poe2DamageTypes[number];
export type Poe2ResistanceType = Exclude<Poe2DamageType, 'physical'>;
export type Poe2Pool = 'life' | 'mana' | 'spirit' | 'energyShield' | 'armour' | 'evasion' | 'ward';
export type Poe2Attribute = 'strength' | 'dexterity' | 'intelligence';
export const poe2CampaignRewardIds = [
  'act1.beira.cold-resistance',
  'act1.king-in-mists.spirit',
  'act1.candlemass.life',
  'act2.sisters.lightning-resistance',
  'act3.blackjaw.fire-resistance',
  'act3.ignagduk.spirit',
  'act4.hinekora.mana',
  'act4.tawhoa.dexterity',
  'act4.tawhoa.lightning-resistance',
  'act4.tasalio.intelligence',
  'act4.tasalio.cold-resistance',
  'act4.ngamahu.strength',
  'act4.ngamahu.fire-resistance',
  'act5.mysterious-vial.life',
  'act5.heart-of-the-blight.spirit',
  'endgame.vorana.elemental-resistance',
  'endgame.uhtred.spirit',
  'endgame.medved.life-mana',
] as const;
export type Poe2CampaignRewardId = typeof poe2CampaignRewardIds[number];
export type Poe2CampaignRewardState = Partial<Record<Poe2CampaignRewardId, 'present' | 'absent'>>;
export type Poe2Stat = Poe2Pool | Poe2Attribute |
  'damage' | 'attackDamage' | 'spellDamage' | 'elementalDamage' |
  'attackSpeed' | 'castSpeed' | 'actionSpeed' | 'critChance' | 'critMultiplier' | 'accuracy' |
  'reservationEfficiency' | `${Poe2DamageType}Damage` | `${Poe2ResistanceType}Resistance` |
  `${Poe2ResistanceType}MaximumResistance`;

/** Normalized, source-tagged modifier. Percentages are percentage points. */
export interface Poe2Modifier {
  readonly id: string;
  readonly stat: Poe2Stat;
  readonly kind: 'BASE' | 'INC' | 'MORE';
  readonly value: number;
  readonly conditions?: readonly string[];
  readonly notConditions?: readonly string[];
  readonly weaponSet?: number;
  readonly skillId?: string;
  /** Local modifiers are resolved into item properties before player aggregation. */
  readonly scope?: 'local' | 'global';
}

export interface Poe2ModifierSource {
  readonly id: string;
  readonly kind: 'equipment' | 'passive' | 'skill' | 'configuration' | 'character';
  readonly modifiers: readonly Poe2Modifier[];
  readonly unsupported?: readonly string[];
}

/** Class/source bases and level are inputs; equipment and tree effects stay in sources. */
export interface Poe2CharacterInput {
  readonly className?: string;
  readonly level: number;
  readonly baseAttributes?: Partial<Record<Poe2Attribute, number>>;
  /** RePoE character record values before the per-level and attribute additions. */
  readonly baseLife?: number;
  readonly baseMana?: number;
  /** Must be explicit because campaign rewards and some character effects add Spirit. */
  readonly baseSpirit?: number;
  /** Explicit full rating override for imported or caller-supplied character sheets. */
  readonly baseAccuracy?: number;
}

export interface Poe2ItemRequirementInput {
  readonly sourceId: string;
  readonly kind?: 'equipment' | 'active-gem' | 'support-gem';
  readonly itemId?: string;
  readonly slot: string;
  readonly weaponSet?: number;
  readonly itemLevel?: number;
  readonly requiredLevel?: number;
  readonly requiredAttributes?: Partial<Record<Poe2Attribute, number>>;
  readonly allowedSlots?: readonly string[];
  readonly requirementsKnown: boolean;
}

export interface Poe2RequirementResult {
  readonly sourceId: string;
  readonly itemId?: string;
  readonly slot: string;
  readonly status: 'met' | 'unmet' | 'unknown' | 'invalid';
  readonly deficits: Partial<Record<Poe2Attribute | 'level', number>>;
  readonly reasons: readonly string[];
}

export interface Poe2ReservationSupportInput {
  readonly id: string;
  /** Source-backed flat Spirit cost from the support's selected level. */
  readonly addedSpirit?: number;
  /** Source-backed supported-skill multiplier, as a factor (1.2 = 20% more). */
  readonly multiplier?: number;
  readonly unresolved?: readonly string[];
}

export interface Poe2ReservationGroupInput {
  readonly sourceId: string;
  readonly skillId: string;
  readonly name?: string;
  readonly level: number;
  readonly weaponSet: number;
  readonly enabled: boolean;
  readonly persistent: boolean;
  readonly baseSpirit?: number;
  readonly supports?: readonly Poe2ReservationSupportInput[];
  readonly unresolved?: readonly string[];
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
  /** Optional weapon-local damage range and normalized effectiveness (1 = 100%). */
  readonly weaponDamage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  readonly damageEffectiveness?: number;
  /** Seconds per activation before speed modifiers. */
  readonly baseTime: number;
  /** Exact pinned per-skill attack speed modifier, in percentage points. */
  readonly baseSpeedModifier?: number;
  readonly skillPart?: number;
  /** Critical chance in percentage points. */
  readonly baseCritChance?: number;
  /** Critical hit multiplier as a factor (e.g. 1.5 = 150% damage). */
  readonly critMultiplier?: number;
  /** Item-local accuracy rating added to the character's derived rating. */
  readonly accuracy?: number;
}

export interface Poe2EnemyInput {
  readonly accuracy?: number;
  readonly evasion?: number;
  readonly distanceMeters?: number;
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
  /** Explicit already-computed base overrides; absent keys remain source-derived or unknown. */
  readonly pools: Partial<Record<Poe2Pool, number>>;
  readonly resistances?: Partial<Record<Poe2ResistanceType, number>>;
  /** Explicit campaign penalty applied to Fire, Cold, and Lightning Resistance only. */
  readonly resistancePenalty?: number;
  readonly character?: Poe2CharacterInput;
  /** Explicit permanent reward state; omitted reward IDs remain unknown. */
  readonly campaignRewards?: Poe2CampaignRewardState;
  readonly equipment?: readonly Poe2ItemRequirementInput[];
  /** All active-set skill groups, independent of which group supplies offence. */
  readonly reservationGroups?: readonly Poe2ReservationGroupInput[];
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
  readonly ruleId?: string;
  readonly components?: readonly { readonly id: string; readonly label: string; readonly value: number; readonly unit?: string }[];
}

export interface Poe2Metric {
  readonly value: number | null;
  readonly reason?: string;
  readonly breakdown?: Poe2Breakdown;
}

export type Poe2MetricTrustStatus = 'verified' | 'conditional' | 'unavailable' | 'unsupported' | 'illegal';

export interface Poe2MetricValidity {
  readonly status: Poe2MetricTrustStatus;
  readonly reasons: readonly string[];
}

export interface Poe2ResistanceResult {
  readonly total: number;
  readonly maximum: number;
  readonly effective: number;
  readonly uncapped: number;
  readonly damageTakenMultiplier: number;
  readonly contributions: readonly Poe2Contribution[];
}

export interface Poe2ReservationGroupResult {
  readonly sourceId: string;
  readonly skillId: string;
  readonly name?: string;
  readonly level: number;
  readonly cost: number | null;
  readonly reason?: string;
}

export interface Poe2ReservationResult {
  readonly capacity: Poe2Metric;
  readonly knownUsed: number;
  readonly used: Poe2Metric;
  readonly remaining: Poe2Metric;
  readonly overReserved: boolean | null;
  readonly groups: readonly Poe2ReservationGroupResult[];
}

export interface Poe2OffenceResult {
  readonly skillId: string;
  readonly skillName?: string;
  /** Expected hit after supported enemy resistance, criticals and attack accuracy. */
  readonly averageHit: number;
  readonly rawAverageHit: number;
  readonly rate: number;
  readonly dps: number;
  readonly dpsBeforeHitChance: number;
  readonly chanceToHit: number | null;
  readonly criticalChance: number | null;
  readonly criticalMultiplier: number | null;
  readonly damage: Readonly<Record<Poe2DamageType, { min: number; max: number; average: number; afterResistance: number }>>;
}

export interface Poe2CalculationResult {
  readonly version: 1;
  readonly ruleset: string;
  readonly status: 'supported-subset' | 'partial';
  readonly diagnostics: readonly { sourceId: string; effect: string }[];
  readonly attributes: Readonly<Record<Poe2Attribute, Poe2Metric>>;
  readonly resources: Readonly<Record<Poe2Pool, Poe2Metric>>;
  readonly resistances: Readonly<Record<Poe2ResistanceType, Poe2ResistanceResult>>;
  readonly requirements: readonly Poe2RequirementResult[];
  readonly reservation: Poe2ReservationResult;
  readonly defences: {
    readonly playerAccuracy: Poe2Metric;
    readonly playerEvasion: Poe2Metric;
    readonly outgoingChanceToHit: Poe2Metric;
    readonly incomingChanceToHit: Poe2Metric;
    readonly chanceToEvadeIncomingHit: Poe2Metric;
  };
  readonly offence: Poe2OffenceResult | null;
  readonly incomingHit: {
    readonly raw: number;
    readonly afterDefences: number | null;
    readonly byType: Readonly<Record<Poe2DamageType, { raw: number; afterDefences: number | null }>>;
  } | null;
  readonly assumptions: readonly string[];
  /** Canonical trust gate for comparison, feasibility, and future optimizer inputs. */
  readonly validity: Readonly<Record<string, Poe2MetricValidity>>;
}
