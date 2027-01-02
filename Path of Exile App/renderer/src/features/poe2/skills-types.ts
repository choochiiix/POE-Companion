export type SkillGemKind = 'active' | 'support';

export interface SkillStatLine {
  text: string;
  values?: number[];
  valuesById?: Record<string, number>;
  sourceIds?: string[];
}

export interface SkillLevelData {
  level: number;
  costs: Record<string, number>;
  statLines: SkillStatLine[];
  valuesById: Record<string, number>;
  damageMultiplier?: number;
  requiredLevel?: number;
  attackSpeedModifier?: number;
  /** Pinned PoB2 additionalAttackTime in seconds. Applied after the skill speed multiplier. */
  additionalAttackTime?: number;
  reservations?: Record<string, number>;
}

export interface SkillStatSet {
  id: string;
  label: string;
  translationFile?: string;
  staticLines?: SkillStatLine[];
  qualityLines: SkillStatLine[];
  alternateQualityLines: SkillStatLine[];
  levels: SkillLevelData[];
}

export interface SkillSupportRules {
  allowedTypes: string[] | null;
  excludedTypes: string[] | null;
  addedTypes: string[] | null;
  supportsGemsOnly: boolean;
  costMultiplier?: number;
}

export interface SkillDefinition {
  id: string;
  /** Exact RePoE granted-effect key, distinct from the active skill ID. */
  sourceGrantId?: string;
  displayName: string;
  description: string;
  types: string[];
  manuallyCasted: boolean | null;
  weaponRestrictions: string[];
  castTimeMs: number | null;
  supportRules?: SkillSupportRules;
  statSets: SkillStatSet[];
  primary: boolean;
  calculation?: {
    kind: 'attack' | 'spell';
    damage?: Partial<Record<'physical' | 'fire' | 'cold' | 'lightning' | 'chaos', { min: number; max: number }>>;
    baseTime?: number;
    baseCritChance?: number;
    critMultiplier?: number;
    accuracy?: number;
    damageEffectiveness?: number;
    levels?: Array<{ level: number;
      damage?: Partial<Record<'physical' | 'fire' | 'cold' | 'lightning' | 'chaos', { min: number; max: number }>>;
      damageEffectiveness?: number;
      baseCritChance?: number;
    }>;
    unsupported?: string[];
  };
}

export interface SkillGem {
  id: string;
  name: string;
  kind: SkillGemKind;
  gemType: 'active' | 'spirit' | 'support';
  itemClass: string;
  releaseState: string;
  selectable: boolean;
  selectabilityReason?: string;
  tags: string[];
  tagLabels: string[];
  card?: { variantId?: string; primaryGrant?: string; type?: string; tags?: string; weapons?: string; naturalMax?: number };
  description: string;
  icon?: string | null;
  sourceIcon?: string | null;
  grantIds: string[];
  color?: string | null;
  dropLevel?: number | null;
  craftingTypes?: string[];
  craftingLevel?: number | null;
  requirementWeights: Record<'strength' | 'dexterity' | 'intelligence', number>;
  weaponTypes: string[];
  maxLevel?: number | null;
  maxQuality: number;
  qualityApplicable: boolean;
  skillDefinitions: SkillDefinition[];
  recommendedSupportIds: string[];
}

export interface SkillsSnapshot {
  game: 'poe2';
  patch: string;
  sourceVersion: string;
  snapshotVersion: string;
  retrievedAt: string;
  sourceCommit: string;
  gemCounts: { active: number; spirit: number; support: number; excluded: number };
  artwork: { available: number; missing: number };
  tagLabels: Record<string, string | null>;
  skillTypes: string[];
  gems: SkillGem[];
}

export interface PoE2SkillGroup {
  boneCageSingleSpike?: boolean;
  hexblastIsolatedTarget?: boolean;
  hexblastCurseReapplied?: boolean;
  hexblastCurseExpiredFraction?: number;
  groupId: string;
  name: string;
  skillId: string;
  level: number;
  quality: number;
  supports: string[];
  /** Explicit socketed active gem IDs. Absent when unknown. */
  socketedSkillIds?: string[];
  /** Explicit active minion count for supported per-minion Spirit reservations. */
  activeMinionCount?: number;
  selected: boolean;
  weaponSet: 1 | 2 | 3;
  skillPart?: number;
  corrupted?: boolean;
  corruptLevel?: number;
  sourceWeaponSets?: number[];
  skillDefinitionId?: string;
  statSetId?: string;
  /** Explicit consumed infusion for supported skills. Absent means unknown. */
  skillInfusion?: 'none' | 'fire' | 'cold' | 'lightning';
  /** Explicit Ice Nova origin. Absent means unknown. */
  nearFrostbolt?: boolean;
  /** Explicit Frostbolt hit and terrain targeting state. Absent means unknown. */
  firstEnemyHit?: boolean;
  terrainExplosionHitsTarget?: boolean;
  /** Explicit Frenzy Charges before the supported Spear Throw use. */
  frenzyCharges?: number;
  /** Explicit Power Charges before Flicker Strike use. */
  powerCharges?: number;
  /** Explicit seals before Freezing Salvo use. */
  seals?: number;
  /** Explicit landed projectile count for Freezing Shards. */
  projectileHits?: number;
  /** Explicit attack origin and resource expenditure for multi-hit projectiles. */
  fromStealth?: boolean;
  darknessSpent?: number;
  enabled?: boolean;
  supportMetadata?: Record<string, { socket?: number; level?: number; quality?: number; corrupted?: boolean; corruptLevel?: number; enabled?: boolean; verified?: boolean; statSetId?: string }>;
  [key: string]: unknown;
}
