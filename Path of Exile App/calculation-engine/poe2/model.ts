import type { Poe2UpfrontManaCostInput } from './upfront-mana-cost.ts';
export const poe2DamageTypes = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const;
export type Poe2DamageType = typeof poe2DamageTypes[number];
export type Poe2ResistanceType = Exclude<Poe2DamageType, 'physical'>;
export type Poe2Pool = 'life' | 'mana' | 'spirit' | 'energyShield' | 'armour' | 'evasion' | 'ward';
export type Poe2Attribute = 'strength' | 'dexterity' | 'intelligence';
export type Poe2DefenceItemClass = 'Shield' | 'Focus' | 'Body Armour' | 'Helmet' | 'Gloves' | 'Boots';
export const poe2DefenceItemClasses: readonly Poe2DefenceItemClass[] = ['Shield', 'Focus', 'Body Armour', 'Helmet', 'Gloves', 'Boots'];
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
  'spiritReservationEfficiency' | 'scopedReservationEfficiencyMore' |
  'fireResistanceGrantsColdLightningHalf' | 'chaosResistanceDoubled' | 'maximumFireGrantsColdLightning' |
  'projectileSpeed' | 'bowProjectileSpeedConversion' | 'blockChance' | 'blockChanceMax' | 'blockChanceMaxOverride' |
  'accuracyPenalty' |
  'nonMinionReservationEfficiency' |
  'evadeChanceMax' | 'physicalDamageReductionMax' | 'physicalPreventedLifeRecoup' |
  'evasionGainAsArmour' | 'armourDefense' | 'armourAppliesToElemental' | 'armourAppliesToChaos' | 'evasionAppliesToPhysical' |
  'elementalDamageTaken' |
  'maximumLifeOverride' | 'spellBaseCritChanceOverride' | 'cannotGainSpiritFromEquipment' | 'noSpiritOverride' |
  'chaosDamageImmunity' | 'bleedingImmunity' |
  'doubledInherentAttributeBonuses' |
  'halvedLifeFromStrength' | 'noManaOverride' |
  'gemRequirementsUseHighestAttribute' |
  'excessAttackHitCriticalChance' |
  'damage' | 'attackDamage' | 'spellDamage' | 'elementalDamage' |
  'damageGainAs' | 'elementalPenetration' | `${Poe2ResistanceType}Penetration` |
  'attackSpeed' | 'castSpeed' | 'actionSpeed' | 'critChance' | 'critMultiplier' | 'cannotCrit' | 'accuracy' |
  'quiverEffect' | 'jewelleryEffect' | 'reservationEfficiency' | 'heraldReservationEfficiency' | 'physicalDamageReduction' | 'attributeRequirements' | 'itemAttributeRequirements' | 'weaponAttributeRequirements' |
  `${Poe2DamageType}Damage` | `${Poe2ResistanceType}Resistance` |
  `${Poe2ResistanceType}MaximumResistance`;

/** Normalized, source-tagged modifier. Percentages are percentage points. */
export interface Poe2Modifier {
  readonly hitTrace?: import('./conditional-hit.ts').HitTrace;
  readonly id: string;
  readonly stat: Poe2Stat;
  readonly kind: 'BASE' | 'INC' | 'MORE';
  readonly value: number;
  /** Source SkillType restriction for reservation efficiency. */
  readonly reservationSkillType?: 'Minion' | 'CreatesUndeadMinion' | 'CreatesCompanion' | 'Herald' | 'Meta';
  readonly reservationSkillTypeNegated?: boolean;
  /** Generic resistance families remain distinct from specific FireResist in PoB2. */
  readonly resistanceGroup?: 'elemental' | 'all';
  readonly conditions?: readonly string[];
  readonly notConditions?: readonly string[];
  readonly weaponSet?: number;
  readonly skillId?: string;
  /** Restrict an offensive modifier to hits from the selected actor kind. */
  readonly skillKind?: 'attack' | 'spell';
  /** Added damage endpoints for a typed BASE damage modifier. The scalar value must be zero. */
  readonly damageRange?: Poe2DamageRange;
  /** Base damage gained as extra damage, before destination damage scaling. */
  readonly gainAs?: { readonly from: 'all' | Poe2DamageType; readonly to: Poe2DamageType };
  /** Added physical damage equal to a percentage of the selected weapon's
   * local BASE Accuracy, as used by Penetrate. */
  readonly weaponAccuracyPercent?: number;
  /** Physical hit maximum only. Used for Heft's maximum-endpoint multiplier. */
  readonly damageEndpoint?: 'maximum';
  /** Local modifiers are resolved into item properties before player aggregation. */
  readonly scope?: 'local' | 'global';
  /** Locally resolved item property, before global defence scaling. */
  readonly equipmentDefence?: { readonly itemClass: Poe2DefenceItemClass | 'Other'; readonly itemId: string };
  /** Increased or more defence from an equipped item of this class only. */
  readonly equippedDefenceClass?: Poe2DefenceItemClass;
  /** Scale this modifier by complete units of a matching equipped item's ratings. */
  readonly perEquippedDefence?: { readonly itemClass: Poe2DefenceItemClass; readonly divisor: number;
    readonly percent?: number;
    readonly pools: readonly ('armour' | 'evasion' | 'energyShield')[] };
  readonly perAttribute?: { readonly attribute: Poe2Attribute; readonly divisor: number; readonly maximum?: number };
  readonly perResource?: { readonly resource: 'mana' | 'life'; readonly divisor: number };
  readonly perBlockChance?: { readonly divisor: number };
  readonly lowestAttribute?: { readonly divisor: number };
}

export type Poe2IssueDomain = 'strength' | 'dexterity' | 'intelligence' | 'life' | 'mana' |
  'spirit' | 'reservation' | 'armour' | 'evasion' | 'energyShield' | 'ward' | 'accuracy' |
  'resistance' | `${Poe2ResistanceType}Resistance` | 'offence' | 'mitigation' | 'stunThreshold' |
  'recovery' | 'minion' | 'ailment' | 'movement' | 'duration' | 'area' | 'projectile' | 'cost' | 'thorns' | 'utility';

export interface Poe2UnsupportedIssue {
  readonly effect: string;
  /** Empty means that the effect's scope is unknown. */
  readonly domains: readonly Poe2IssueDomain[];
}

export interface Poe2ModifierSource {
  readonly equipmentBaseClass?: string;
  readonly quiverScalingUnresolved?: boolean;
  readonly weaponSet?: number;
  readonly equipmentClass?: Poe2DefenceItemClass | 'Other';
  readonly defenceKnown?: boolean;
  readonly id: string;
  readonly kind: 'equipment' | 'passive' | 'skill' | 'configuration' | 'character';
  readonly modifiers: readonly Poe2Modifier[];
  readonly unsupported?: readonly string[];
  readonly unsupportedIssues?: readonly Poe2UnsupportedIssue[];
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
  readonly weapon?: boolean;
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
  readonly level?: number;
  readonly sourceId?: string;
  /** Source-backed flat Spirit cost from the support's selected level. */
  readonly addedSpirit?: number;
  /** Source-backed supported-skill multiplier, as a factor (1.2 = 20% more). */
  readonly multiplier?: number;
  /** Applicable increased reservation efficiency in percentage points. */
  readonly reservationEfficiency?: number;
  readonly spiritReservationEfficiency?: number;
  /** Maximum-life percentage points reserved per base Spirit. */
  readonly lifePercentPerSpirit?: number;
  readonly unresolved?: readonly string[];
}

export interface Poe2ReservationGroupInput {
  readonly component?: import('./persistent-components.ts').PersistentComponent;
  readonly skillTypes?: readonly string[];
  readonly sourceId: string;
  readonly skillId: string;
  /** Selected stat set and part, when the source provides them. */
  readonly statSetId?: string;
  readonly partId?: string;
  readonly name?: string;
  readonly level: number;
  readonly weaponSet: number;
  readonly enabled: boolean;
  readonly persistent: boolean;
  readonly baseSpirit?: number;
  /** Chargeable count after source-defined free minions, for MultipleReservation. */
  readonly chargeableMinionCount?: number;
  /** Applicable increased reservation efficiency, in percentage points. */
  readonly reservationEfficiency?: number;
  readonly spiritReservationEfficiency?: number;
  readonly supports?: readonly Poe2ReservationSupportInput[];
  readonly unresolved?: readonly string[];
}

export interface Poe2DamageRange {
  readonly min: number;
  readonly max: number;
}

/** Source-resolved scope of the player hit model. */
export interface Poe2SkillMechanicProfile {
  readonly definitionId: string;
  readonly statSetId: string;
  readonly level: number;
  readonly actor: 'player';
  readonly delivery: 'strike' | 'spell' | 'projectile' | 'other';
  readonly formula: 'weapon' | 'spell-base';
  readonly alwaysHits?: boolean;
  /** The selected event has no independent repeat rate. */
  readonly singleEventOnly?: boolean;
  readonly hitReasons: readonly string[];
  readonly dpsReasons: readonly string[];
}

export interface Poe2DualWieldHandInput {
  readonly weaponDamage: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  readonly weaponClass?: string;
  readonly baseTime?: number;
  readonly baseSpeedModifier?: number;
  readonly baseCritChance?: number;
  readonly critMultiplier?: number;
  readonly accuracy?: number;
  readonly weaponBaseAccuracy?: number;
}

export interface Poe2SkillInput {
  readonly id: string;
  readonly groupSourceId?: string;
  readonly name?: string;
  readonly kind: 'attack' | 'spell';
  /** Verified attack delivery with two independently resolved eligible weapons. */
  readonly dualWield?: {
    readonly mode: 'alternating' | 'separate-hits';
    readonly mainHand: Poe2DualWieldHandInput;
    readonly offHand: Poe2DualWieldHandInput;
  };
  /** Source-resolved class of the weapon used by this attack. */
  readonly weaponClass?: string;
  readonly damage: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  /** Verified hits on the modeled target per activation. Omission means one
   * hit. Callers must establish delivery and timing before supplying this. */
  readonly hitsPerUse?: number;
  /** Optional weapon-local damage range and normalized effectiveness (1 = 100%). */
  readonly weaponDamage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  readonly damageEffectiveness?: number;
  /** One unconditional skill-local physical conversion, in percentage points. */
  readonly intrinsicPhysicalConversion?: { readonly destination: Exclude<Poe2DamageType, 'physical'>; readonly percent: number };
  /** Simultaneous destinations draw from the same original range. */
  readonly intrinsicPhysicalSplits?: readonly NonNullable<Poe2SkillInput['intrinsicPhysicalConversion']>[];
  /** Seconds per activation before speed modifiers. */
  readonly baseTime?: number;
  /** Verified time between replenished cooldown uses, in seconds. */
  readonly cooldownSeconds?: number;
  /** Ordered source-resolved steps of a complete repeated attack sequence. */
  readonly attackSequenceSharesActivation?: boolean;
  readonly attackSequence?: readonly {
    readonly statSetId: string; readonly uses: number; readonly hitsPerUse: number; readonly baseTime: number;
    readonly baseSpeedModifier?: number; readonly damageEffectiveness: number;
    readonly damageMore?: number;
    readonly intrinsicPhysicalConversion?: NonNullable<Poe2SkillInput['intrinsicPhysicalConversion']>;
  }[];
  /** Present only for verified flat upfront Mana costs without conversion. */
  readonly upfrontManaCost?: Poe2UpfrontManaCostInput;
  /** Exact pinned per-skill attack speed multiplier adjustment, in percentage points. */
  readonly baseSpeedModifier?: number;
  readonly skillPart?: number;
  readonly skillDefinitionId?: string;
  readonly statSetId?: string;
  readonly supportMechanicsVerified?: boolean;
  /** Source-verified enabled support identities, including supports whose
   * conditional effects currently contribute no modifiers. */
  readonly verifiedSupportIds?: readonly string[];
  readonly mechanicProfile?: Poe2SkillMechanicProfile;
  /** Critical chance in percentage points. */
  readonly baseCritChance?: number;
  /** Critical hit multiplier as a factor (e.g. 1.5 = 150% damage). */
  readonly critMultiplier?: number;
  /** Item-local accuracy rating added to the character's derived rating. */
  readonly accuracy?: number;
  /** Selected weapon's local BASE Accuracy before global or increased scaling. */
  readonly weaponBaseAccuracy?: number;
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
  /** Source coordinates only. UI scenario assumptions never enter ranking or saved build data. */
  readonly componentSelections?: readonly import('./components/source.ts').ComponentSelection[];
  readonly armourBreak?: import('./armour-break.ts').ArmourBreak;
  readonly actionLimits?: {
    readonly id: string;
    readonly level: number;
    readonly terms: readonly import('./action-limits.ts').ActionLimit[];
  };
  readonly effectWindow?: {
    readonly id: string;
    readonly level: number;
    readonly quality: number;
    readonly source: import('./effect-window.ts').WindowSource;
  };
  readonly componentTiming?: {
    readonly id: string;
    readonly level: number;
    readonly terms: readonly import('./delivery.ts').TimingTerm[];
  };
  readonly version: 1;
  readonly ruleset: string;
  readonly sources: readonly Poe2ModifierSource[];
  readonly weaponSet?: number;
  /** Equipped shield's locally resolved attack block chance, before global modifiers. */
  readonly baseBlockChance?: number;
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
  readonly statSetId?: string;
  readonly partId?: string;
  readonly supports?: readonly Poe2ReservationSupportInput[];
  readonly name?: string;
  readonly level: number;
  readonly cost: number | null;
  readonly lifePercent?: number | null;
  readonly reason?: string;
}

export interface Poe2ReservationResult {
  readonly capacity: Poe2Metric;
  readonly knownUsed: number;
  readonly used: Poe2Metric;
  readonly remaining: Poe2Metric;
  readonly overReserved: boolean | null;
  readonly lifeReserved?: number | null;
  readonly lifeRemaining?: number | null;
  readonly groups: readonly Poe2ReservationGroupResult[];
}

export interface Poe2OffenceResult {
  readonly delivery?: import('./delivery.ts').HitDelivery;
  readonly skillId: string;
  readonly skillName?: string;
  /** Expected hit after supported enemy resistance, criticals and attack accuracy. */
  readonly averageHit: number;
  readonly rawAverageHit: number;
  readonly rate: number | null;
  readonly dps: number | null;
  readonly dpsBeforeHitChance: number | null;
  readonly chanceToHit: number | null;
  readonly criticalChance: number | null;
  readonly criticalMultiplier: number | null;
  readonly damage: Readonly<Record<Poe2DamageType, { min: number; max: number; average: number; afterResistance: number }>>;
}

export interface Poe2CalculationResult {
  readonly version: 1;
  readonly ruleset: string;
  readonly characterIdentity?: { readonly className?: string; readonly level?: number };
  readonly resistancePenalty: number;
  readonly skillIdentity?: { readonly skillId: string; readonly skillPart: number; readonly supportIds: readonly string[];
    readonly skillDefinitionId?: string; readonly statSetId?: string; readonly mechanicProfile?: Poe2SkillMechanicProfile; readonly supportMechanicsVerified: boolean };
  readonly status: 'supported-subset' | 'partial';
  readonly diagnostics: readonly { sourceId: string; effect: string; domains?: readonly Poe2IssueDomain[] }[];
  readonly attributes: Readonly<Record<Poe2Attribute, Poe2Metric>>;
  readonly resources: Readonly<Record<Poe2Pool, Poe2Metric>>;
  readonly resistances: Readonly<Record<Poe2ResistanceType, Poe2ResistanceResult>>;
  readonly requirements: readonly Poe2RequirementResult[];
  readonly reservation: Poe2ReservationResult;
  readonly skillManaCost: Poe2Metric;
  readonly defences: {
    readonly playerAccuracy: Poe2Metric;
    readonly playerEvasion: Poe2Metric;
    readonly outgoingChanceToHit: Poe2Metric;
    readonly incomingChanceToHit: Poe2Metric;
    readonly chanceToEvadeIncomingHit: Poe2Metric;
  };
  /** Initial non-spread chaos debuff only. Decay and subsequent applications are separate. */
  readonly dot?: { readonly skillId: string; readonly level: number; readonly quality: number;
    readonly durationMs: number; readonly perSecond: number };
  readonly offence: Poe2OffenceResult | null;
  readonly incomingHit: {
    readonly raw: number;
    readonly afterDefences: number | null;
    /** Local amount over the full recoup period, before recovery modifiers. */
    readonly lifeRecoup?: { percent: number; prevented: number | null; amount: number | null };
    readonly byType: Readonly<Record<Poe2DamageType, {
      raw: number;
      afterDefences: number | null;
      stages?: {
        appliedDefence: number;
        armourPercent: number;
        flatReduction: number;
        reductionCap: number;
        reductionPercent: number;
        resistance: number;
        takenMultiplier: number;
        immune: boolean;
        beforeRounding: number;
      };
    }>>;
  } | null;
  readonly assumptions: readonly string[];
  /** Canonical trust gate for comparison, feasibility, and future optimizer inputs. */
  readonly validity: Readonly<Record<string, Poe2MetricValidity>>;
}

