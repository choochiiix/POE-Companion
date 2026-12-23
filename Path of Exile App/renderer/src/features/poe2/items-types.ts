export type ItemRarity = 'Normal' | 'Magic' | 'Rare' | 'Unique' | string;

export interface ItemStatRange {
  id: string;
  min: number | null;
  max: number | null;
}

export interface ItemModLine {
  id: string;
  text: string;
  stats: ItemStatRange[];
  tags?: string[];
  source?: string;
  /** Stable local instance identity, when this line came from a crafted item. */
  instanceId?: string;
  /** Verified source family for lines that did not come from a natural roll. */
  origin?: 'natural' | 'essence' | 'desecrated' | 'artifice' | 'emotion' | 'corrupted' | 'enchanted' | 'unique' | 'implicit';
  sourceId?: string;
}

export interface ItemVariant {
  id: string;
  label: string;
  implicit: ItemModLine[];
  explicit: ItemModLine[];
}

export interface ItemRequirements {
  level: number;
  strength: number;
  dexterity: number;
  intelligence: number;
}

export interface ItemModPoolLink {
  id: string;
  requiredItemLevel: number | null;
  family: string;
  affixType: 'prefix' | 'suffix';
}

export interface ItemModPoolGroup {
  tags: string[];
  prefix: ItemModPoolLink[];
  suffix: ItemModPoolLink[];
  conditionalMods: unknown;
}

export interface ItemRecord {
  id: string;
  name: string;
  baseType: string;
  itemClass: string;
  category: string;
  rarity: ItemRarity;
  family: string;
  baseId?: string;
  variant?: string;
  variantId?: string;
  variants: ItemVariant[];
  tags: string[];
  level: number;
  dropLevel: number | null;
  requirements: ItemRequirements;
  baseStats: Record<string, number | string>;
  implicit: ItemModLine[];
  explicit: ItemModLine[];
  modifiers: ItemModLine[];
  properties: string[];
  modPool: string[];
  modPoolLinks?: ItemModPoolLink[];
  modPoolGroups: ItemModPoolGroup[];
  allowedSlots: string[];
  icon: string | null;
  flavorText?: string;
  detailStatus?: string;
  availability?: string;
  source: { dataset: string; recordId: string; detailDataset?: string; detailRecordId?: string };
  search: string;
}

export type ItemAffixType = 'prefix' | 'suffix' | 'implicit' | 'unique' | 'other' | 'unknown';

export interface ModRecord {
  id: string;
  name: string | null;
  text: string | null;
  domain: string | null;
  affixType: ItemAffixType;
  family: string;
  groups: string[];
  tags: string[];
  requiredLevel: number | null;
  spawnWeights: { tag: string; weight: number }[];
  generationWeights: { tag: string; weight: number }[];
  levelRange: { min: number | null; max: number | null } | null;
  tier: string | null;
  stats: ItemStatRange[];
  sourceRecord: Record<string, unknown>;
}

export interface ItemCatalogData {
  game: 'poe2';
  patch: string;
  source: { id: string; revision: string; version: string };
  counts: Record<string, number>;
  bases: ItemRecord[];
  uniques: ItemRecord[];
  mods: ModRecord[];
  report: {
    artwork: { matched: number; missing: number };
    uniqueDetails: { matched: number; missing: number; unmatchedPobRecords: number };
    exclusions: { bases: number; uniques: number };
    diagnostics: { kind: string; recordId: string; message: string }[];
    limitations: string[];
  };
}

export interface ItemFilters {
  mode: 'base' | 'unique';
  search: string;
  category: string;
  itemClass: string;
  rarity: string;
  tag: string;
  attribute: '' | 'strength' | 'dexterity' | 'intelligence';
  maxLevel: string;
}
