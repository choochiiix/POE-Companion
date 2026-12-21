export type TreeNodeType =
  | 'small'
  | 'notable'
  | 'keystone'
  | 'jewelSocket'
  | 'attribute'
  | 'classStart'
  | 'ascendancyStart'
  | 'masteryMarker'
  | 'choiceParent'
  | 'choiceOption'
  | 'variant';

export interface TreeVariantEffect {
  effectId: number;
  stats: string[];
  skillName?: string;
  grantedSkillId?: number;
}

export interface Poe2TreeNode {
  id: string;
  sourceId: string;
  skillId?: number;
  name: string;
  stats: string[];
  icon?: string;
  x: number;
  y: number;
  group: string;
  orbit: number;
  orbitIndex: number;
  links: string[];
  connections?: {to: string; orbit?: number; orbitX?: number; orbitY?: number}[];
  type: TreeNodeType;
  classStartIndexes?: number[];
  classNames?: string[];
  ascendancyId?: string;
  ascendancyName?: string;
  className?: string;
  isNotable?: boolean;
  isKeystone?: boolean;
  isJewelSocket?: boolean;
  isMastery?: boolean;
  isFree?: boolean;
  isMultipleChoice?: boolean;
  isMultipleChoiceOption?: boolean;
  isMultipleChoiceVariant?: boolean;
  isGenericAttribute?: boolean;
  isBlighted?: boolean;
  isAscendancyStart?: boolean;
  multipleChoiceParent?: string;
  variantEffects?: TreeVariantEffect[];
  passivePointsGranted?: number;
  weaponPassivePointsGranted?: number;
  grantedPassivePoints?: number;
  unlockConstraint?: {nodes?: string[]; ascendancy?: string; [key: string]: unknown};
  recipe?: unknown;
  flavourText?: string[] | string;
  activeEffectImage?: string;
  grantedSkill?: unknown;
}

export interface TreeClass {
  name: string;
  treeIndex: number;
  startNodeId: string;
  baseAttributes: {strength: number; dexterity: number; intelligence: number};
  portraitSource?: string;
  ascendancies: {id: string; name: string; portraitSource?: string}[];
}

export interface TreeGroup {
  id: string;
  x: number;
  y: number;
  nodes: string[];
  orbits: number[];
}

export interface Poe2TreeData {
  game: 'poe2';
  version: string;
  sourceCommit: string;
  retrievedOn: string;
  bounds: {minX: number; minY: number; maxX: number; maxY: number};
  classes: TreeClass[];
  ascendancies: Record<string, {id: string; name: string; className: string}>;
  classStartNodeIds: Record<string, string>;
  ascendancyStartNodeIds: Record<string, string>;
  rootConnections: string[];
  groups: Record<string, TreeGroup>;
  nodes: Record<string, Poe2TreeNode>;
  classNodeOverrides: Record<string, Record<string, Partial<Poe2TreeNode>>>;
  jewelSlots: string[];
  assetAtlases: string[];
}

export type WeaponSetId = 1 | 2 | 3;
export type TreeAllocationMode = 0 | WeaponSetId;
export type AttributeChoice = 'strength' | 'dexterity' | 'intelligence' | 'damage' | 'defences' | 'costEfficiency';

export interface TreeSnapshot {
  className: string;
  ascendancy: string;
  allocatedNodeIds: string[];
  nodeWeaponSets: Record<string, WeaponSetId[]>;
  attributeSelections: Record<string, AttributeChoice>;
  variantSelections: Record<string, number>;
  masterySelections: Record<string, string>;
  passivePointBudget: number;
  ascendancyPointBudget: number;
  weaponSetPointBudgets: Record<'1' | '2' | '3', number>;
  pointBudgetProvenance?: 'verified' | 'manual' | 'unverified';
}

export interface Poe2TreeBuildState extends TreeSnapshot {
  schemaVersion: 1;
  allocationMode: TreeAllocationMode;
  savedStates: Record<string, TreeSnapshot>;
}
