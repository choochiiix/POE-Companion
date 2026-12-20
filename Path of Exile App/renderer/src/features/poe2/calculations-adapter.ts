import { calculatePoe2Requirements, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';
import type {
  Poe2CharacterInput,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2CampaignRewardState,
  Poe2DamageRange,
  Poe2DamageType,
  Poe2ItemRequirementInput,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2RequirementResult,
  Poe2ReservationGroupInput,
  Poe2Stat,
  Poe2IssueDomain,
  Poe2UnsupportedIssue,
} from '../../../../calculation-engine/poe2/index.ts';
import { applyLocalModifiers, resolvePoe2Item } from '../../../../calculation-engine/poe2/equipment.ts';
import { poe2DamageTypes } from '../../../../calculation-engine/poe2/model.ts';
import { validatePoe2CampaignRewardState } from '../../../../calculation-engine/poe2/campaign.ts';
import {
  equipmentPatch,
  normalizeCharacterIdentity,
  type Poe2CharacterClass,
  type Poe2EquipmentSlot,
  type Poe2ItemRecord,
} from './character-model.ts';
import { supportCompatibility } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';
import { weaponSetsFor } from './weaponSets.ts';
import type { Build } from './platform.ts';

type JsonRecord = Record<string, unknown>;

export interface Poe2CalculationData {
  readonly tree?: unknown;
  readonly skills?: unknown;
  readonly items?: unknown;
  readonly characters?: unknown;
  readonly snapshotId?: string;
  readonly patch?: string;
}

export interface Poe2CalculationBuild extends JsonRecord {
  className?: string;
  ascendancy?: string;
  level?: number;
  equipment?: Record<string, unknown>;
  weaponSets?: Record<string, unknown>;
  weaponSet?: number;
  baseStats?: Record<string, unknown>;
  stats?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  tree?: Record<string, unknown>;
  poe2Skills?: unknown[];
  calculation?: Record<string, unknown>;
}

const poolAliases: Readonly<Record<string, Poe2Pool>> = {
  life: 'life', maxLife: 'life', maximumLife: 'life', maximum_life: 'life',
  mana: 'mana', maxMana: 'mana', maximumMana: 'mana', maximum_mana: 'mana',
  spirit: 'spirit', energyShield: 'energyShield', energy_shield: 'energyShield',
  armour: 'armour', armor: 'armour', evasion: 'evasion', ward: 'ward',
};

const statAliases: Readonly<Record<string, Poe2Stat>> = {
  ...poolAliases,
  strength: 'strength', dexterity: 'dexterity', intelligence: 'intelligence',
  damage: 'damage', attackDamage: 'attackDamage', spellDamage: 'spellDamage',
  elementalDamage: 'elementalDamage', attackSpeed: 'attackSpeed', castSpeed: 'castSpeed',
  actionSpeed: 'actionSpeed', critChance: 'critChance', criticalStrikeChance: 'critChance',
  critMultiplier: 'critMultiplier', accuracy: 'accuracy',
  physicalDamage: 'physicalDamage', fireDamage: 'fireDamage', coldDamage: 'coldDamage',
  lightningDamage: 'lightningDamage', chaosDamage: 'chaosDamage',
  fireResistance: 'fireResistance', coldResistance: 'coldResistance',
  lightningResistance: 'lightningResistance', chaosResistance: 'chaosResistance',
  fireMaximumResistance: 'fireMaximumResistance', coldMaximumResistance: 'coldMaximumResistance',
  lightningMaximumResistance: 'lightningMaximumResistance', chaosMaximumResistance: 'chaosMaximumResistance',
  fireMaxResistance: 'fireMaximumResistance', coldMaxResistance: 'coldMaximumResistance',
  lightningMaxResistance: 'lightningMaximumResistance', chaosMaxResistance: 'chaosMaximumResistance',
};

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function numberFrom(source: JsonRecord | undefined, keys: readonly string[]): number | undefined {
  if (!source) return undefined;
  for (const key of keys) {
    const value = finite(source[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function asRows(value: unknown): JsonRecord[] {
  if (Array.isArray(value)) return value.map(record).filter((row): row is JsonRecord => Boolean(row));
  const source = record(value);
  if (!source) return [];
  return Object.entries(source).map(([key, row]) => ({ id: key, ...(record(row) ?? {}) }));
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length ? value : undefined;
}

function normalizeStat(value: unknown): Poe2Stat | undefined {
  if (typeof value !== 'string') return undefined;
  return statAliases[value] ?? statAliases[value.replaceAll('_', '')] ?? statAliases[value.replaceAll('_', '')[0]?.toLowerCase() + value.replaceAll('_', '').slice(1)];
}

function makeModifier(id: string, stat: Poe2Stat, kind: 'BASE' | 'INC' | 'MORE', value: number): Poe2Modifier {
  return { id, stat, kind, value };
}

function plainStatText(text: string): string {
  return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key);
}

/** Translate only simple, unambiguous source lines; everything else is reported. */
export function parsePoe2StatLine(text: string, id: string): Poe2Modifier[] {
  const line = plainStatText(text.trim())
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const value = '([+-]?\\d+(?:\\.\\d+)?)';
  const attackRange = line.match(/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Fire|Cold|Lightning|Chaos) Damage to (Attacks)$/i);
  if (attackRange && Number(attackRange[2]) >= Number(attackRange[1])) {
    return [{ ...makeModifier(id, `${attackRange[3]!.toLowerCase()}Damage` as Poe2Stat, 'BASE', 0),
      scope: 'global', skillKind: attackRange[4]!.toLowerCase() === 'attacks' ? 'attack' : 'spell',
      damageRange: { min: Number(attackRange[1]), max: Number(attackRange[2]) } }];
  }
  const scopedIncrease = line.match(new RegExp(`^${value}%\\s+(increased|reduced|more|less) (Elemental Damage with Attacks|Critical (?:Hit|Strike) Chance for (?:Spells|Attacks)|Critical Spell Damage Bonus|Critical Damage Bonus for Attack Damage)$`, 'i'));
  if (scopedIncrease) {
    const label = scopedIncrease[3]!.toLowerCase();
    const stat = label.startsWith('elemental') ? 'elementalDamage' : label.includes('chance') ? 'critChance' : 'critMultiplier';
    const direction = scopedIncrease[2]!.toLowerCase();
    return [{ ...makeModifier(id, stat, direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      (direction === 'less' || direction === 'reduced' ? -1 : 1) * Math.abs(Number(scopedIncrease[1]))),
      scope: 'global', skillKind: /attacks|attack damage/.test(label) ? 'attack' : 'spell' }];
  }
  const allAttributes = line.match(new RegExp(`^${value}\\s+to\\s+all Attributes$`, 'i'));
  if (allAttributes) return (['strength', 'dexterity', 'intelligence'] as const)
    .map(stat => makeModifier(`${id}:${stat}`, stat, 'BASE', Number(allAttributes[1])));
  const pairedAttributes = line.match(new RegExp(`^${value}\\s+to\\s+(Strength|Dexterity|Intelligence) and (Strength|Dexterity|Intelligence)$`, 'i'));
  if (pairedAttributes && pairedAttributes[2]!.toLowerCase() !== pairedAttributes[3]!.toLowerCase()) {
    return [pairedAttributes[2]!, pairedAttributes[3]!].map(attribute => {
      const stat = attribute.toLowerCase() as 'strength' | 'dexterity' | 'intelligence';
      return makeModifier(`${id}:${stat}`, stat, 'BASE', Number(pairedAttributes[1]));
    });
  }
  // Source translations also use one roll for multiple maximum resources.
  // Require the complete line so recovery, cost and conditional effects stay unresolved.
  const pairedPools = line.match(new RegExp(`^${value}\\s+to\\s+maximum (Life|Mana|Energy Shield) and (Life|Mana|Energy Shield)$`, 'i'));
  if (pairedPools && pairedPools[2]!.toLowerCase() !== pairedPools[3]!.toLowerCase()) {
    return [pairedPools[2]!, pairedPools[3]!].map(label => {
      const stat = label.toLowerCase() === 'energy shield' ? 'energyShield' : label.toLowerCase() as 'life' | 'mana';
      return makeModifier(`${id}:${stat}`, stat, 'BASE', Number(pairedPools[1]));
    });
  }
  const flat = line.match(new RegExp(`^${value}\\s+(?:to\\s+)?(Maximum )?(Life|Mana|Spirit|Energy Shield|Armour|Armor|Evasion(?: Rating)?|Ward|Strength|Dexterity|Intelligence|Accuracy Rating)$`, 'i'));
  if (flat) {
    const key = flat[3]!.toLowerCase().replaceAll(' ', '');
    const stat = normalizeStat(key === 'energyshield' ? 'energyShield' : key === 'accuracyrating' ? 'accuracy' : key === 'evasionrating' ? 'evasion' : key);
    return stat ? [makeModifier(id, stat, 'BASE', Number(flat[1]))] : [];
  }

  const allElements = line.match(/^([+-]?\d+)% to all (maximum )?elemental resistances$/i);
  if (allElements) {
    return ['fire', 'cold', 'lightning'].map(element => {
      const stat = normalizeStat(element + (allElements[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(id + ':' + element, stat, 'BASE', Number(allElements[1]));
    });
  }
  const allResistances = line.match(/^([+-]?\d+)% to all (maximum )?resistances$/i);
  if (allResistances) {
    return ['fire', 'cold', 'lightning', 'chaos'].map(element => {
      const stat = normalizeStat(element + (allResistances[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(`${id}:${element}`, stat, 'BASE', Number(allResistances[1]));
    });
  }

  const resistance = line.match(new RegExp(`^${value}%?\\s+to\\s+(?:Maximum )?(Fire|Cold|Lightning|Chaos) Resistance$`, 'i'));
  if (resistance) {
    const element = resistance[2]!.toLowerCase();
    const isMaximum = /maximum/i.test(line);
    const stat = normalizeStat(`${element}${isMaximum ? 'Maximum' : ''}Resistance`);
    return stat ? [makeModifier(id, stat, 'BASE', Number(resistance[1]))] : [];
  }

  const increase = line.match(new RegExp(`^${value}%\\s+(increased|reduced|more|less)\\s+(.+)$`, 'i'));
  if (!increase) return [];
  const direction = increase[2]!.toLowerCase();
  const kind = direction === 'more' || direction === 'less' ? 'MORE' : 'INC';
  const amount = Number(increase[1]);
  const modifierValue = direction === 'less' || direction === 'reduced' ? -Math.abs(amount) : amount;
  const description = increase[3]!.toLowerCase().replace(/^maximum /, '').replace(/\s+$/, '');
  if (description === 'global physical damage') return [{ ...makeModifier(id, 'physicalDamage', kind, modifierValue), scope: 'global' }];
  // Match the complete clause so conditional damage and recovery never inflate global totals.
  const simple: Record<string, Poe2Stat[]> = {
    life: ['life'], mana: ['mana'], spirit: ['spirit'], 'energy shield': ['energyShield'],
    armour: ['armour'], armor: ['armour'], evasion: ['evasion'], 'evasion rating': ['evasion'],
    'armour and evasion rating': ['armour', 'evasion'], 'armour and energy shield': ['armour', 'energyShield'],
    'armour and evasion': ['armour', 'evasion'],
    'armour, evasion and energy shield': ['armour', 'evasion', 'energyShield'],
    'life, mana and energy shield': ['life', 'mana', 'energyShield'],
    'life and mana': ['life', 'mana'], 'life and energy shield': ['life', 'energyShield'],
    'mana and energy shield': ['mana', 'energyShield'],
    'evasion rating and energy shield': ['evasion', 'energyShield'],
    'evasion and energy shield': ['evasion', 'energyShield'], ward: ['ward'],
    'attack speed': ['attackSpeed'], 'cast speed': ['castSpeed'], 'action speed': ['actionSpeed'],
    'attack and cast speed': ['attackSpeed', 'castSpeed'], 'critical hit chance': ['critChance'],
    // PoB's Speed stat contributes to both player attack and cast rates.
    'skill speed': ['attackSpeed', 'castSpeed'],
    'critical strike chance': ['critChance'], 'critical damage bonus': ['critMultiplier'], 'accuracy rating': ['accuracy'],
    damage: ['damage'], 'attack damage': ['attackDamage'], 'spell damage': ['spellDamage'],
    'elemental damage': ['elementalDamage'], 'physical damage': ['physicalDamage'],
    // Support normalization checks delivery before applying this stat.
    'melee physical damage': ['physicalDamage'],
    'fire damage': ['fireDamage'], 'cold damage': ['coldDamage'],
    'lightning damage': ['lightningDamage'], 'chaos damage': ['chaosDamage'],
    strength: ['strength'], dexterity: ['dexterity'], intelligence: ['intelligence'],
    attributes: ['strength', 'dexterity', 'intelligence'],
  };
  const candidates = Object.hasOwn(simple, description) ? simple[description]! : [];
  return candidates.map((stat, index) => makeModifier(`${id}:${index}`, stat, kind, modifierValue));
}

function issueDomainForStat(stat: Poe2Stat): Poe2IssueDomain | undefined {
  if (['strength', 'dexterity', 'intelligence', 'life', 'mana', 'spirit', 'armour', 'evasion',
    'energyShield', 'ward', 'accuracy'].includes(stat)) return stat as Poe2IssueDomain;
  if (/^(fire|cold|lightning|chaos)(?:Maximum)?Resistance$/.test(stat))
    return stat.replace('MaximumResistance', 'Resistance') as Poe2IssueDomain;
  if (stat === 'reservationEfficiency') return 'reservation';
  if (/Damage$|^damage$|Speed$|^critChance$|^critMultiplier$/.test(stat)) return 'offence';
  return undefined;
}

function normalizedModifiers(value: unknown, sourceId: string, unsupported: string[], issues?: Poe2UnsupportedIssue[]): Poe2Modifier[] {
  if (!Array.isArray(value)) return [];
  const modifiers: Poe2Modifier[] = [];
  for (const [index, rowValue] of value.entries()) {
    const row = record(rowValue);
    const stat = normalizeStat(row?.stat);
    const kind = row?.kind;
    const amount = finite(row?.value);
    const id = stringValue(row?.id) ?? `${sourceId}:${index}`;
    if (!row || !stat || !['BASE', 'INC', 'MORE'].includes(String(kind)) || amount === undefined) {
      const domain = stat && issueDomainForStat(stat);
      if (domain && issues) {
        issues.push({ effect: `Unresolved normalized modifier at ${sourceId} #${index + 1}`, domains: [domain] });
        continue;
      }
      if (!stringValue(row?.text) && !stringValue(row?.description)) {
        unsupported.push(`Unresolved normalized modifier at ${sourceId} #${index + 1}`);
      }
      continue;
    }
    const modifier: Poe2Modifier = {
      id,
      stat,
      kind: kind as Poe2Modifier['kind'],
      value: amount,
      ...(typeof row.weaponSet === 'number' ? { weaponSet: row.weaponSet } : {}),
      ...(typeof row.skillId === 'string' ? { skillId: row.skillId } : {}),
      ...(row.scope === 'global' || row.local === false ? { scope: 'global' as const } : row.scope === 'local' || row.local === true ? { scope: 'local' as const } : {}),
      ...(Array.isArray(row.conditions) ? { conditions: row.conditions.filter((item): item is string => typeof item === 'string') } : {}),
      ...(Array.isArray(row.notConditions) ? { notConditions: row.notConditions.filter((item): item is string => typeof item === 'string') } : {}),
    };
    modifiers.push(modifier);
  }
  return modifiers;
}

function lines(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    if (typeof entry === 'string') return [entry];
    const row = record(entry);
    return [row?.text, row?.description, row?.line].filter((text): text is string => typeof text === 'string');
  });
}

const weaponPhysicalRangePattern = /^Adds?\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+Physical Damage$/i;

type SelectedSkillContext = { id: string; bow: boolean; melee?: boolean; projectile?: boolean; weaponHands?: 1 | 2;
  weaponClass?: string; meleeWeapon?: boolean; attackArea?: boolean };

function addLineModifiers(
  target: Poe2Modifier[],
  unsupported: string[],
  value: unknown,
  sourceId: string,
  skillContext?: SelectedSkillContext,
): void {
  const values = lines(value);
  for (const [index, text] of values.entries()) {
    const areaDamage = plainStatText(text).trim().match(/^(\d+(?:\.\d+)?)% (increased|reduced) Attack Area Damage$/i);
    if (areaDamage && skillContext?.attackArea !== undefined) {
      if (skillContext.attackArea) target.push({
        ...makeModifier(`${sourceId}:line:${index}`, 'attackDamage', 'INC',
          Number(areaDamage[1]) * (areaDamage[2]!.toLowerCase() === 'reduced' ? -1 : 1)),
        skillId: skillContext.id, skillKind: 'attack',
      });
      continue;
    }
    const weaponDamage = plainStatText(text).trim().match(/^(\d+(?:\.\d+)?)% (increased|reduced) Damage with (One|Two) Handed (Melee )?Weapons$/i);
    if (weaponDamage && skillContext?.weaponHands !== undefined) {
      const hands = weaponDamage[3]!.toLowerCase() === 'one' ? 1 : 2;
      if (hands === skillContext.weaponHands && (!weaponDamage[4] || skillContext.meleeWeapon === true)) target.push({
        ...makeModifier(`${sourceId}:line:${index}`, 'damage', 'INC',
          Number(weaponDamage[1]) * (weaponDamage[2]!.toLowerCase() === 'reduced' ? -1 : 1)),
        skillId: skillContext.id, skillKind: 'attack',
      });
      continue;
    }
    const weaponClassDamage = plainStatText(text).trim().match(/^(\d+(?:\.\d+)?)% (increased|reduced) (?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage with (Flails|Bows|Spears|Swords|Daggers|Crossbows|Axes)$/i);
    if (weaponClassDamage && skillContext?.weaponClass) {
      if (weaponClassDamage[4]!.toLowerCase() === skillContext.weaponClass) target.push({
        ...makeModifier(`${sourceId}:line:${index}`, (weaponClassDamage[3]
          ? weaponClassDamage[3].toLowerCase() + 'Damage' : 'damage') as Poe2Stat, 'INC',
          Number(weaponClassDamage[1]) * (weaponClassDamage[2]!.toLowerCase() === 'reduced' ? -1 : 1)),
        skillId: skillContext.id, skillKind: 'attack',
      });
      continue;
    }
    const delivery = plainStatText(text).trim().match(/^(\d+(?:\.\d+)?)% (increased|reduced) (Melee|Projectile) Damage$/i);
    if (delivery && skillContext) {
      const applies = delivery[3]!.toLowerCase() === 'melee' ? skillContext.melee : skillContext.projectile;
      if (applies !== undefined) {
        const direction = delivery[2]!.toLowerCase();
        if (applies) target.push({ ...makeModifier(`${sourceId}:line:${index}`, 'damage',
          'INC', Number(delivery[1]) * (direction === 'reduced' ? -1 : 1)), skillId: skillContext.id });
        continue;
      }
    }
    // The generic passive/item path has no verified melee-delivery flag.
    // Applying this as global physical damage would also affect spells and
    // non-melee attacks. Support handling resolves its own delivery scope.
    if (/\bmelee physical damage\b/i.test(plainStatText(text))) {
      unsupported.push(`Unresolved modifier: ${text.slice(0, 240)}`);
      continue;
    }
    const parsed = parsePoe2StatLine(text, `${sourceId}:line:${index}`);
    if (parsed.length) target.push(...parsed);
    else if (text.trim()) unsupported.push(`Unresolved modifier: ${text.slice(0, 240)}`);
  }
}

function poolValues(build: Poe2CalculationBuild): { pools: Partial<Record<Poe2Pool, number>>; baseResistances: Record<string, number> } {
  // Only the explicit baseStats contract may override class/source bases.
  // Imported/current `stats` and `attributes` are computed totals and stay inert.
  const base = record(build.baseStats) ?? {};
  const pools: Partial<Record<Poe2Pool, number>> = {};
  for (const [key, value] of Object.entries(base)) {
    const pool = poolAliases[key];
    const number = finite(value);
    if (pool && number !== undefined && number >= 0) pools[pool] = number;
  }
  const baseResistances: Record<string, number> = {};
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const value = numberFrom(base, [`${type}Resistance`, `${type}_resistance`]);
    if (value !== undefined) baseResistances[type] = value;
  }
  return { pools, baseResistances };
}

function characterInput(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
): Poe2CharacterInput {
  const classes = characterClasses(data);
  const identity = normalizeCharacterIdentity(build, classes);
  const characterClass = classes.find(row => row.name === identity.className);
  const baseStats = record(characterClass?.baseStats) ?? {};
  const supplied = record(build.baseStats) ?? {};
  const baseAttributes = Object.fromEntries((['strength', 'dexterity', 'intelligence'] as const).flatMap(attribute => {
    const value = numberFrom(supplied, [attribute]) ?? numberFrom(baseStats, [attribute]);
    return value === undefined ? [] : [[attribute, value]];
  })) as Poe2CharacterInput['baseAttributes'];
  return {
    className: identity.className,
    level: identity.level,
    ...(baseAttributes ? { baseAttributes } : {}),
    ...(numberFrom(baseStats, ['life']) !== undefined ? { baseLife: numberFrom(baseStats, ['life']) } : {}),
    ...(numberFrom(baseStats, ['mana']) !== undefined ? { baseMana: numberFrom(baseStats, ['mana']) } : {}),
    ...(numberFrom(supplied, ['baseSpirit', 'base_spirit']) !== undefined
      ? { baseSpirit: numberFrom(supplied, ['baseSpirit', 'base_spirit']) } : {}),
    ...(numberFrom(supplied, ['baseAccuracy', 'base_accuracy']) !== undefined
      ? { baseAccuracy: numberFrom(supplied, ['baseAccuracy', 'base_accuracy']) } : {}),
  };
}

function characterClasses(data: Poe2CalculationData | undefined): Poe2CharacterClass[] {
  const root = record(data?.characters);
  return Array.isArray(root?.classes)
    ? root.classes.map(record).filter((row): row is JsonRecord => row !== undefined && typeof row.name === 'string')
      .map(row => row as unknown as Poe2CharacterClass)
    : [];
}

function dataRows(data: unknown, keys: readonly string[]): JsonRecord[] {
  const object = record(data);
  for (const key of keys) {
    const rows = object?.[key];
    if (rows) return asRows(rows);
  }
  return asRows(data);
}

function lookupRows(data: unknown, keys: readonly string[], id: string): JsonRecord | undefined {
  const object = record(data);
  for (const key of keys) {
    const collection = object?.[key];
    const direct = record(collection)?.[id];
    if (direct) return record(direct);
    const found = asRows(collection).find(row => row.id === id || row.key === id || row.baseId === id);
    if (found) return found;
  }
  return record(object?.[id]);
}

function itemCatalogRecord(item: JsonRecord, data: Poe2CalculationData | undefined): JsonRecord {
  const itemId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const catalog = lookupRows(data?.items, ['bases', 'items'], itemId);
  return { ...(record(catalog?.baseStats) ?? {}), ...(record(item.baseStats) ?? {}),
    ...(record(item.weapon) ?? {}), ...(record(item.fields) ?? {}) };
}

function itemBaseStats(item: JsonRecord, data: Poe2CalculationData | undefined): Partial<Record<Poe2Pool, number>> {
  const source = { ...itemCatalogRecord(item, data), ...item };
  const output: Partial<Record<Poe2Pool, number>> = {};
  const fields: Record<string, readonly string[]> = {
    armour: ['armour', 'armor', 'armourRating', 'armour_rating'],
    evasion: ['evasion', 'evasionRating', 'evasion_rating'],
    energyShield: ['energyShield', 'energy_shield', 'energyShieldRating', 'energy_shield_rating'],
    spirit: ['spirit'],
    ward: ['ward'],
  };
  for (const [pool, keys] of Object.entries(fields)) {
    const value = numberFrom(source, keys);
    if (value !== undefined && value >= 0) output[pool as Poe2Pool] = value;
  }
  return output;
}

function ordinaryItemQuality(item: JsonRecord): number | undefined {
  if (item.qualityType || record(record(item.pobReference)?.typedQuality)) return undefined;
  const quality = finite(item.quality);
  return quality !== undefined && quality >= 0 && quality <= 100 ? quality : undefined;
}

function itemModifierLines(value: unknown): Array<{ id?: string; text: string; stats?: Array<{ id: string; value: number }> }> {
  const values = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  return values.flatMap((entry, index) => {
    if (typeof entry === 'string') return [{ text: entry, id: `line:${index}` }];
    const row = record(entry);
    if (!row) return [];
    const statRows = Array.isArray(row.stats) ? row.stats.flatMap(statValue => {
      const stat = record(statValue);
      const low = finite(stat?.min);
      const high = finite(stat?.max);
      const value = finite(stat?.value) ?? (low !== undefined && high === low ? low : undefined);
      return typeof stat?.id === 'string' && value !== undefined ? [{ id: stat.id, value }] : [];
    }) : [];
    return [{ id: stringValue(row.id) ?? `line:${index}`, text: stringValue(row.text) ?? '',
      ...(statRows.length ? { stats: statRows } : {}) }];
  });
}

function filterItemLineOccurrences(
  value: unknown,
  excludedRows: readonly { text: string }[],
): string[] {
  const remaining = new Map<string, number>();
  for (const row of new Set(excludedRows)) {
    if (row.text) remaining.set(row.text, (remaining.get(row.text) ?? 0) + 1);
  }
  return lines(value).filter(text => {
    const count = remaining.get(text) ?? 0;
    if (count === 0) return true;
    remaining.set(text, count - 1);
    return false;
  });
}

export function structuredAttackRange(stats: readonly { id: string; value: number }[]):
  { stat: Poe2Stat; range: Poe2DamageRange } | undefined {
  return structuredAddedRange(stats, 'attack');
}

export function structuredAddedRange(
  stats: readonly { id: string; value: number }[], actor: 'attack' | 'spell',
): { stat: Poe2Stat; range: Poe2DamageRange } | undefined {
  if (stats.length !== 2) return undefined;
  const minimum = stats.find(stat => new RegExp(`^${actor}_minimum_added_(physical|fire|cold|lightning|chaos)_damage$`).test(stat.id));
  const maximum = stats.find(stat => new RegExp(`^${actor}_maximum_added_(physical|fire|cold|lightning|chaos)_damage$`).test(stat.id));
  if (!minimum || !maximum || !Number.isFinite(minimum.value) || !Number.isFinite(maximum.value) ||
      minimum.value < 0 || minimum.value > maximum.value ||
      minimum.id.replace('_minimum_', '_maximum_') !== maximum.id) return undefined;
  const type = minimum.id.split('_')[3];
  return { stat: `${type}Damage` as Poe2Stat, range: { min: minimum.value, max: maximum.value } };
}

// RePoE gem-level IDs are exact scopes, not generic character modifiers.
export const poe2GemLevelStatScopes: Readonly<Record<string, {
  label: string;
  types?: readonly string[];
  requirementAttribute?: 'strength' | 'dexterity' | 'intelligence';
}>> = {
  'spell_skill_gem_level_+': { label: 'Spell', types: ['Spell'] },
  'melee_skill_gem_level_+': { label: 'Melee', types: ['Melee'] },
  'projectile_skill_gem_level_+': { label: 'Projectile', types: ['Projectile'] },
  'fire_spell_skill_gem_level_+': { label: 'Fire Spell', types: ['Fire', 'Spell'] },
  'cold_spell_skill_gem_level_+': { label: 'Cold Spell', types: ['Cold', 'Spell'] },
  'lightning_spell_skill_gem_level_+': { label: 'Lightning Spell', types: ['Lightning', 'Spell'] },
  'chaos_spell_skill_gem_level_+': { label: 'Chaos Spell', types: ['Chaos', 'Spell'] },
  'physical_spell_skill_gem_level_+': { label: 'Physical Spell', types: ['Physical', 'Spell'] },
  'strength_skill_gem_level_+': { label: 'Skills with a Strength requirement', requirementAttribute: 'strength' },
  'dexterity_skill_gem_level_+': { label: 'Skills with a Dexterity requirement', requirementAttribute: 'dexterity' },
  'intelligence_skill_gem_level_+': { label: 'Skills with an Intelligence requirement', requirementAttribute: 'intelligence' },
};

function gemLevelEffect(line: { text: string; stats?: Array<{ id: string; value: number }> }):
  { value: number; types?: readonly string[]; requirementAttribute?: 'strength' | 'dexterity' | 'intelligence' } | undefined {
  const exactScopeLabel = (scope: (typeof poe2GemLevelStatScopes)[string]) =>
    scope.requirementAttribute ? scope.label : `${scope.label} Skills`;
  if (line.stats?.length === 1) {
    const stat = line.stats[0]!;
    const scope = poe2GemLevelStatScopes[stat.id];
    if (!scope || !Number.isInteger(stat.value) || stat.value < 0) return undefined;
    if (line.text && line.text.trim() !== `+${stat.value} to Level of all ${exactScopeLabel(scope)}`) return undefined;
    return { value: stat.value, ...(scope.types ? { types: scope.types } : {}),
      ...(scope.requirementAttribute ? { requirementAttribute: scope.requirementAttribute } : {}) };
  }
  if (line.stats?.length) return undefined;
  const match = line.text.trim().match(/^\+(\d+) to Level of all (.+)$/);
  const scope = match && Object.values(poe2GemLevelStatScopes).find(row => exactScopeLabel(row) === match[2]);
  return match && scope ? { value: Number(match[1]), ...(scope.types ? { types: scope.types } : {}),
    ...(scope.requirementAttribute ? { requirementAttribute: scope.requirementAttribute } : {}) } : undefined;
}

function equippedGemLevelBonus(build: Poe2CalculationBuild, weaponSet: number, definition: JsonRecord | undefined,
  requirementWeights: JsonRecord | undefined):
  { bonus: number; known: boolean } {
  const types = Array.isArray(definition?.types) && definition.types.length &&
    definition.types.every(type => typeof type === 'string') ? definition.types : undefined;
  const weapons = selectedWeaponItems(build, weaponSet);
  const equipment = Object.entries(record(build.equipment) ?? {}).flatMap(([slot, value]) => {
    const item = record(value);
    return item && (!['main-hand', 'off-hand'].includes(slot) || !weapons.some(([activeSlot]) => activeSlot === slot)) ? [item] : [];
  });
  let bonus = 0;
  let known = true;
  for (const item of [...equipment, ...weapons.map(([, item]) => item)]) {
    // These fields are alternate representations of the same item rolls.
    // Prefer the split representation when available, retaining equal distinct
    // rolls within each field.
    const split = ['implicit', 'explicit', 'implicitMods', 'explicitMods'].some(key => item[key] !== undefined);
    const fields = split
      ? [item.implicit ?? item.implicitMods, item.explicit ?? item.explicitMods]
      : [item.modifiers ?? item.modLines ?? item.lines];
    for (const field of fields) {
      for (const line of itemModifierLines(field)) {
        const effect = gemLevelEffect(line);
        if (!effect) {
          if (line.stats?.some(stat => /(?:skill|gem).*gem_level|gem_level/i.test(stat.id)) ||
              /(?:level of .*(?:skills|gems)|(?:skills|gems).*levels?)/i.test(line.text)) known = false;
          continue;
        }
        if (effect.requirementAttribute) {
          const weight = finite(requirementWeights?.[effect.requirementAttribute]);
          if (weight === undefined) known = false;
          else if (weight > 0) bonus += effect.value;
        } else if (!types || !effect.types) known = false;
        else if (effect.types.every(type => types.includes(type))) bonus += effect.value;
      }
    }
  }
  return { bonus, known };
}

export function globalItemStat(id: string): { stats: Poe2Stat[]; kind: Poe2Modifier['kind']; skillKind?: 'attack' | 'spell' } | undefined {
  const scoped: Record<string, { stat: Poe2Stat; kind: Poe2Modifier['kind']; skillKind: 'attack' | 'spell' }> = {
    'elemental_damage_with_attack_skills_+%': { stat: 'elementalDamage', kind: 'INC', skillKind: 'attack' },
    'spell_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC', skillKind: 'spell' },
    'base_spell_critical_strike_multiplier_+': { stat: 'critMultiplier', kind: 'INC', skillKind: 'spell' },
    'attack_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC', skillKind: 'attack' },
    'attack_critical_strike_multiplier_+': { stat: 'critMultiplier', kind: 'INC', skillKind: 'attack' },
  };
  if (Object.hasOwn(scoped, id)) {
    const effect = scoped[id]!;
    return { stats: [effect.stat], kind: effect.kind, skillKind: effect.skillKind };
  }
  if (['wand_mod_all_spell_damage_+%_final', 'staff_mod_all_spell_damage_+%_final',
    'foci_mod_all_spell_damage_+%_final'].includes(id)) {
    return { stats: ['spellDamage'], kind: 'MORE', skillKind: 'spell' };
  }
  const flat: Record<string, Poe2Stat[]> = {
    additional_strength: ['strength'], additional_dexterity: ['dexterity'],
    additional_intelligence: ['intelligence'], additional_all_attributes: ['strength', 'dexterity', 'intelligence'],
    base_maximum_life: ['life'], base_maximum_mana: ['mana'],
    base_maximum_energy_shield: ['energyShield'], base_spirit_from_equipment: ['spirit'],
    base_physical_damage_reduction_rating: ['armour'], base_evasion_rating: ['evasion'],
    accuracy_rating: ['accuracy'],
    'base_resist_all_elements_%': ['fireResistance', 'coldResistance', 'lightningResistance'],
    'additional_maximum_all_elemental_resistances_%': ['fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance'],
    'additional_maximum_all_resistances_%': ['fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance', 'chaosMaximumResistance'],
  };
  if (Object.hasOwn(flat, id)) return { stats: flat[id]!, kind: 'BASE' };
  const resistance = id.match(/^base_(maximum_)?(fire|cold|lightning|chaos)_damage_resistance_%$/);
  if (resistance) return {
    stats: [(`${resistance[2]}${resistance[1] ? 'Maximum' : ''}Resistance`) as Poe2Stat], kind: 'BASE',
  };
  const increased: Record<string, Poe2Stat> = {
    'base_cast_speed_+%': 'castSpeed', 'attack_speed_+%': 'attackSpeed',
    'accuracy_rating_+%': 'accuracy', 'physical_damage_reduction_rating_+%': 'armour',
    'evasion_rating_+%': 'evasion', 'energy_shield_+%': 'energyShield',
    'maximum_energy_shield_+%': 'energyShield', 'maximum_life_+%': 'life', 'maximum_mana_+%': 'mana',
    'attack_damage_+%': 'attackDamage', 'spell_damage_+%': 'spellDamage',
    'elemental_damage_+%': 'elementalDamage', 'physical_damage_+%': 'physicalDamage',
    'fire_damage_+%': 'fireDamage', 'cold_damage_+%': 'coldDamage',
    'lightning_damage_+%': 'lightningDamage', 'chaos_damage_+%': 'chaosDamage',
    'base_critical_strike_multiplier_+': 'critMultiplier', 'critical_strike_chance_+%': 'critChance',
  };
  return Object.hasOwn(increased, id) ? { stats: [increased[id]!], kind: 'INC' } : undefined;
}

export function resolvedLocalItemStat(id: string, weapon: boolean, bases: Partial<Record<Poe2Pool, number>>): boolean {
  const flat = localFlatDefence(id);
  if (flat) return bases[flat] !== undefined;
  if (id === 'local_spirit_+%') return bases.spirit !== undefined;
  if (id === 'local_physical_damage_reduction_rating_+%') return bases.armour !== undefined;
  const defence = id.match(/^local_(armour|evasion_rating|energy_shield)_\+%$/);
  if (defence) {
    const pool = defence[1] === 'armour' ? 'armour' : defence[1] === 'evasion_rating' ? 'evasion' : 'energyShield';
    return bases[pool] !== undefined;
  }
  if (/^local_(?:armour|evasion|energy_shield)(?:_and_(?:armour|evasion|energy_shield|stun_threshold))+(?:_rating)?_\+%$/.test(id)) {
    const pools = [...new Set(id.match(/armour|evasion|energy_shield/g) ?? [])];
    return pools.some(pool => bases[pool === 'energy_shield' ? 'energyShield' : pool as Poe2Pool] !== undefined);
  }
  return weapon && (
    /^local_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
    /^local_(?:physical|fire|cold|lightning|chaos)_damage_\+%$/.test(id) ||
    ['local_attack_speed_+%', 'local_critical_strike_chance_+%', 'local_accuracy_rating', 'local_accuracy_rating_+%'].includes(id)
  );
}

function localFlatDefence(id: string): 'armour' | 'evasion' | 'energyShield' | undefined {
  if (id === 'local_base_physical_damage_reduction_rating') return 'armour';
  if (id === 'local_base_evasion_rating') return 'evasion';
  if (id === 'local_energy_shield') return 'energyShield';
  return undefined;
}

function addSource(
  sources: Poe2ModifierSource[],
  id: string,
  kind: Poe2ModifierSource['kind'],
  modifiers: Poe2Modifier[],
  unsupported: string[],
  issues: readonly Poe2UnsupportedIssue[] = [],
): void {
  const ids = new Map<string, Poe2Modifier>();
  const unique = modifiers.filter(modifier => {
    const previous = ids.get(modifier.id);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(modifier)) unsupported.push(`Conflicting modifier identifier ${modifier.id}`);
      return false;
    }
    ids.set(modifier.id, modifier);
    return true;
  });
  sources.push({ id, kind, modifiers: unique, ...(unsupported.length ? { unsupported } : {}),
    ...(issues.length ? { unsupportedIssues: issues } : {}) });
}

function addSimplePropertyModifiers(
  modifiers: Poe2Modifier[],
  stats: Partial<Record<Poe2Pool, number>>,
  id: string,
): void {
  for (const [pool, value] of Object.entries(stats)) {
    if (value !== undefined) modifiers.push(makeModifier(`${id}:${pool}`, pool as Poe2Pool, 'BASE', value));
  }
}

function selectedWeaponItems(build: Poe2CalculationBuild, set: number): [string, JsonRecord][] {
  const selectedSet = record(build.weaponSets)?.[String(set)];
  const weapons = record(selectedSet);
  if (weapons) return Object.entries(weapons)
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
  return Object.entries(record(build.equipment) ?? {})
    .filter(([slot]) => ['main-hand', 'off-hand'].includes(slot))
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
}

/** A focus or shield occupies the off hand without being a second weapon. */
export function singleWeaponForProfile(items: readonly [string, JsonRecord][], data?: Poe2CalculationData): boolean | undefined {
  const offHand = items.find(([slot]) => slot === 'off-hand')?.[1];
  if (!offHand) return true;
  const baseId = stringValue(offHand.baseId) ?? stringValue(offHand.itemId) ?? stringValue(offHand.id);
  const base = baseId ? lookupRows(data?.items, ['bases', 'items'], baseId) : undefined;
  const itemClass = stringValue(base?.itemClass) ?? stringValue(offHand.itemClass);
  if (!itemClass) return undefined;
  if (['Focus', 'Buckler', 'CrestShield', 'Targe', 'TowerShield', 'Quiver'].includes(itemClass)) return true;
  if (['One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Two Hand Axe', 'Two Hand Mace',
    'Two Hand Sword', 'Bow', 'Crossbow', 'Claw', 'Dagger', 'Flail', 'Sceptre', 'Spear',
    'Staff', 'Warstaff', 'Wand'].includes(itemClass)) return false;
  return undefined;
}

function resolveStatSet(sets: JsonRecord[], setId: string | undefined, part: number | undefined): JsonRecord | undefined {
  if (part !== undefined && (!Number.isInteger(part) || part < 1 || part > sets.length)) return undefined;
  const byId = setId ? sets.find(row => row.id === setId) : undefined;
  if (setId && !byId) return undefined;
  if (byId && part !== undefined && sets[part - 1] !== byId) return undefined;
  return byId ?? (part !== undefined ? sets[part - 1] : sets.length === 1 ? sets[0] : undefined);
}

function requirementsForBuild(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  activeWeaponSet: number,
): Poe2ItemRequirementInput[] {
  const equipment = Object.entries(record(build.equipment) ?? {})
    .map(([slot, value]) => [slot, record(value)] as const)
    .filter((row): row is readonly [string, JsonRecord] => Boolean(row[1]));
  const selectedWeapons = selectedWeaponItems(build, activeWeaponSet);
  const all = [...equipment.filter(([slot]) => !['main-hand', 'off-hand'].includes(slot)), ...selectedWeapons];
  const gearRequirements = all.map(([slot, item]) => {
    const id = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
    const base = lookupRows(data?.items, ['bases', 'items'], id);
    const requirements = record(item.requirements) ?? record(base?.requirements);
    const attributes = Object.fromEntries((['strength', 'dexterity', 'intelligence'] as const).flatMap(attribute => {
      const value = numberFrom(requirements, [attribute]);
      return value === undefined ? [] : [[attribute, value]];
    })) as Poe2ItemRequirementInput['requiredAttributes'];
    const weaponSet = selectedWeapons.some(([activeSlot, active]) => activeSlot === slot && active === item) ? activeWeaponSet : undefined;
    const itemClass = (stringValue(item.itemClass) ?? stringValue(base?.itemClass) ?? '').toLowerCase();
    const classSlots = itemClass.includes('ring') ? ['ring-one', 'ring-two']
      : itemClass.includes('amulet') ? ['amulet']
      : itemClass.includes('belt') ? ['belt']
      : itemClass.includes('helmet') || itemClass.includes('helm') ? ['helmet']
      : itemClass.includes('body armour') || itemClass.includes('body armor') ? ['body-armour']
      : itemClass.includes('glove') ? ['gloves']
      : itemClass.includes('boot') ? ['boots']
      : /shield|focus|quiver/.test(itemClass) ? ['off-hand']
      : /two hand|bow|staff|crossbow|quarterstaff|spear/.test(itemClass) ? ['main-hand']
      : /one hand|wand|mace|sword|axe|flail/.test(itemClass) ? ['main-hand', 'off-hand']
      : undefined;
    const allowed = Array.isArray(item.allowedSlots) ? item.allowedSlots.filter((value): value is string => typeof value === 'string')
      : Array.isArray(base?.allowedSlots) ? base!.allowedSlots as string[] : classSlots;
    return {
      sourceId: weaponSet === undefined ? `equipment:${slot}` : `weapon-set-${weaponSet}:${slot}`,
      ...(id ? { itemId: id } : {}), slot,
      ...(weaponSet !== undefined ? { weaponSet } : {}),
      ...(numberFrom(requirements, ['level']) !== undefined ? { requiredLevel: numberFrom(requirements, ['level']) } : {}),
      ...(attributes ? { requiredAttributes: attributes } : {}),
      ...(allowed ? { allowedSlots: allowed } : {}),
      requirementsKnown: requirements !== undefined && allowed !== undefined && allowed.length > 0,
    };
  });
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => !!row) : [];
  const gems = dataRows(data?.skills, ['gems']);
  const gemRequirements: Poe2ItemRequirementInput[] = [];
  for (const [index, group] of groups.entries()) {
    if (group.enabled === false || (finite(group.weaponSet) ?? 1) !== activeWeaponSet) continue;
    const skillId = stringValue(group.skillId);
    if (!skillId) continue;
    const gem = gems.find(row => row.id === skillId);
    const defs = Array.isArray(gem?.skillDefinitions) ? gem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requestedDefinition = stringValue(group.skillDefinitionId);
    const primaries = defs.filter(row => row.primary === true);
    const primary = requestedDefinition ? defs.find(row => row.id === requestedDefinition)
      : primaries.length === 1 ? primaries[0] : defs.length === 1 ? defs[0] : undefined;
    const part = finite(group.skillPart);
    const sets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(group.statSetId), part);
    const level = finite(group.level);
    // Equipment requirements use the socketed gem's saved level. PoB's
    // sourceGem.reqLevel is read from grantedEffect.levels[level].
    const levelRow = Array.isArray(set?.levels)
      ? set!.levels.map(record).find(row => row?.level === level) : undefined;
    const weights = record(gem?.requirementWeights) ?? {};
    const activeRequiredAttributes = gemAttributeRequirements(weights, finite(record(levelRow)?.requiredLevel), false);
    gemRequirements.push({
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      kind: 'active-gem', itemId: skillId, slot: 'active-gem', weaponSet: activeWeaponSet,
      ...(finite(record(levelRow)?.requiredLevel) !== undefined ? { requiredLevel: finite(record(levelRow)?.requiredLevel) } : {}),
      ...(activeRequiredAttributes ? { requiredAttributes: activeRequiredAttributes } : {}),
      requirementsKnown: Boolean(gem && levelRow && activeRequiredAttributes),
    });
    const supportIds = Array.isArray(group.supports) ? group.supports.filter((value): value is string => typeof value === 'string') : [];
    const metadata = record(group.supportMetadata) ?? {};
    for (const supportId of supportIds) {
      if (record(metadata[supportId])?.enabled === false) continue;
      const support = gems.find(row => row.id === supportId);
      const supportDefs = Array.isArray(support?.skillDefinitions)
        ? support!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportDef = supportDefs.find(row => record(row.supportRules)) ?? supportDefs[0];
      const supportLevel = finite(record(metadata[supportId])?.level);
      const supportSets = Array.isArray(supportDef?.statSets)
        ? supportDef!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportSet = resolveStatSet(supportSets, stringValue(record(metadata[supportId])?.statSetId), undefined);
      const supportLevelRow = Array.isArray(supportSet?.levels)
        ? supportSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      const supportWeights = record(support?.requirementWeights) ?? {};
      const supportRequiredAttributes = gemAttributeRequirements(
        supportWeights, finite(record(supportLevelRow)?.requiredLevel), true,
      );
      gemRequirements.push({
        sourceId: `support:${supportId}:${stringValue(group.groupId) ?? index}`,
        kind: 'support-gem', itemId: supportId, slot: 'support-gem', weaponSet: activeWeaponSet,
        ...(finite(record(supportLevelRow)?.requiredLevel) !== undefined
          ? { requiredLevel: finite(record(supportLevelRow)?.requiredLevel) } : {}),
        ...(supportRequiredAttributes ? { requiredAttributes: supportRequiredAttributes } : {}),
        requirementsKnown: Boolean(support && supportLevelRow && supportRequiredAttributes),
      });
    }
  }
  return [...gearRequirements, ...gemRequirements];
}

/**
 * Pinned PoB2's in-game gem requirement equation maps gem attribute weights and the level row's
 * required character level to exact attribute thresholds. Support gems have no attribute reqs.
 */
function gemAttributeRequirements(
  weights: JsonRecord,
  requiredLevel: number | undefined,
  isSupport: boolean,
): Poe2ItemRequirementInput['requiredAttributes'] | undefined {
  if (isSupport) return { strength: 0, dexterity: 0, intelligence: 0 };
  if (requiredLevel === undefined) return undefined;
  const result: NonNullable<Poe2ItemRequirementInput['requiredAttributes']> = {};
  for (const attribute of ['strength', 'dexterity', 'intelligence'] as const) {
    const weight = finite(weights[attribute]);
    if (weight === undefined || weight < 0 || weight > 100) return undefined;
    if (weight === 0) {
      result[attribute] = 0;
      continue;
    }
    const raw = (5 + (requiredLevel - 3) * 1.7) * (weight / 100) ** 0.9;
    const requirement = Math.floor(raw + 0.5) + 4;
    result[attribute] = requirement < 8 ? 0 : requirement;
  }
  return result;
}

/** Runs the canonical requirement stage for one preview item without recalculating offence/defence. */
export function candidatePoe2Requirement(
  input: Poe2CalculationInput,
  build: Record<string, unknown>,
  data: Poe2CalculationData | undefined,
  item: Poe2ItemRecord,
  slot: Poe2EquipmentSlot,
): Poe2RequirementResult | undefined {
  const weaponSet = input.weaponSet ?? 1;
  const changedBuild = { ...build, ...equipmentPatch(build, slot, weaponSet as 1 | 2 | 3, item) };
  const sourceId = slot === 'main-hand' || slot === 'off-hand'
    ? `weapon-set-${weaponSet}:${slot}`
    : `equipment:${slot}`;
  const sourceItem = record(item);
  if (!sourceItem) return undefined;
  const candidateSources: Poe2ModifierSource[] = [];
  addItemSource(candidateSources, sourceId, sourceItem, data,
    slot === 'main-hand' || slot === 'off-hand' ? weaponSet : undefined);
  const requirements = requirementsForBuild(changedBuild, data, weaponSet);
  const candidateInput: Poe2CalculationInput = {
    ...input,
    sources: [...input.sources.filter(source => source.id !== sourceId), ...candidateSources],
    equipment: requirements,
  };
  return calculatePoe2Requirements(candidateInput).find(row => row.sourceId === sourceId);
}

function addItemSource(
  sources: Poe2ModifierSource[],
  sourceId: string,
  item: JsonRecord,
  data: Poe2CalculationData | undefined,
  weaponSet?: number,
  bowContext?: SelectedSkillContext,
): void {
  const unsupported: string[] = [];
  const issues: Poe2UnsupportedIssue[] = [];
  const modifiers = normalizedModifiers(item.modifiers, sourceId, unsupported, issues);
  const weaponItem = weaponSet !== undefined;
  const baseStats = itemBaseStats(item, data);
  if (item.qualityType || record(record(item.pobReference)?.typedQuality)) {
    unsupported.push('Alternate item quality effects are unresolved.');
  } else if (item.quality !== undefined && ordinaryItemQuality(item) === undefined) {
    unsupported.push('Item quality is invalid.');
  }
  const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const pinnedBase = lookupRows(data?.items, ['bases'], baseId);
  if ((stringValue(pinnedBase?.itemClass) ?? stringValue(item.itemClass))?.toLowerCase() === 'sceptre' &&
      baseStats.spirit === undefined) {
    issues.push({ effect: `Equipped sceptre ${baseId || '(unknown base)'} has unresolved intrinsic Spirit in the pinned game data.`,
      domains: ['spirit'] });
  }
  const splitModLines = item.implicit !== undefined || item.explicit !== undefined ||
    item.implicitMods !== undefined || item.explicitMods !== undefined;
  const lineFields = ['implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
  if (!splitModLines) lineFields.unshift('modifiers');
  for (const field of lineFields) {
    const itemLinesForField = itemModifierLines(item[field]);
    const localStatLines = itemLinesForField.filter(line =>
      line.stats?.length && line.stats.every(stat =>
        resolvedLocalItemStat(stat.id, weaponItem, baseStats) || stat.id === 'local_spirit_+%'));
    const mixedLines = itemLinesForField.filter(line => line.stats?.some(stat =>
      resolvedLocalItemStat(stat.id, weaponItem, baseStats)) && line.stats.some(stat =>
      !resolvedLocalItemStat(stat.id, weaponItem, baseStats) || stat.id.includes('stun_threshold')));
    // PoB attaches unflagged local critical bonus to the attacking hand.
    // The current single-weapon profile resolves the main hand only.
    const localCritLines = weaponItem && sourceId.endsWith(':main-hand')
      ? itemLinesForField.filter(line => {
        if (line.stats?.length !== 1 || line.stats[0]!.id !== 'local_critical_strike_multiplier_+') return false;
        if (!line.text) return true;
        const translation = line.text.trim().match(/^\+(\d+(?:\.\d+)?)% to Critical Damage Bonus$/i);
        return !!translation && Number(translation[1]) === line.stats[0]!.value;
      }) : [];
    const bowLines = bowContext ? itemLinesForField.filter(line => {
      if (line.stats?.length !== 1 || line.stats[0]!.id !== 'damage_+%_with_bow_skills') return false;
      if (!line.text) return true;
      const translation = line.text.trim().match(/^(\d+(?:\.\d+)?)% increased Damage with Bow Skills$/i);
      return !!translation && Number(translation[1]) === line.stats[0]!.value;
    }) : [];
    const gemLevelLines = itemLinesForField.filter(line => !!gemLevelEffect(line));
    const structuredStatLines = itemLinesForField.filter(line => line.stats?.some(stat =>
      stat.id.startsWith('local_') || !!globalItemStat(stat.id) ||
      ['stun_threshold_+', 'stun_threshold_+%'].includes(stat.id)) ||
      line.stats?.some(stat => /^attack_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(stat.id)));
    const filteredLines = filterItemLineOccurrences(item[field], [
      ...localStatLines, ...structuredStatLines, ...bowLines, ...gemLevelLines, ...mixedLines,
      ...(weaponItem ? localCritLines : []),
    ]).filter(line => !weaponItem ||
      !/^Adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i.test(line));
    addLineModifiers(modifiers, unsupported, filteredLines, `${sourceId}:${field}`, bowContext);
    if (bowContext?.bow) for (const [index, line] of bowLines.entries()) {
      modifiers.push({ ...makeModifier(`${sourceId}:${field}:bow-damage:${index}`, 'damage', 'INC', line.stats![0]!.value),
        scope: 'global', skillId: bowContext.id });
    }
    for (const [index, line] of localCritLines.entries()) {
      modifiers.push({ ...makeModifier(`${sourceId}:${field}:local-crit:${index}`, 'critMultiplier', 'BASE', line.stats![0]!.value),
        scope: 'global', skillKind: 'attack' });
    }
    // Structured imported rolls can lack display text. Only accept complete
    // globally scoped stat identities with exact rolled values.
    for (const [index, line] of itemLinesForField.entries()) {
      if (localCritLines.includes(line) || bowLines.includes(line) || gemLevelLines.includes(line)) continue;
      const hasTypedIdentity = line.stats?.some(stat => stat.id.startsWith('local_') || !!globalItemStat(stat.id) ||
        ['stun_threshold_+', 'stun_threshold_+%'].includes(stat.id)) ||
        line.stats?.some(stat => /^attack_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(stat.id));
      if (!line.stats?.length || (line.text && !mixedLines.includes(line) && !hasTypedIdentity)) continue;
      if (/\b(?:if|while|when|unless|per|recently|during)\b/i.test(line.text)) {
        unsupported.push('Conditional structured item effect: ' + sourceId + ':' + field + ':' + index);
        continue;
      }
      // Spell pairs occur in raw unique records without released catalog linkage.
      // Leave them unresolved until their item applicability is established.
      const actor = 'attack' as const;
      // A modifier can contain multiple independent damage pairs and other
      // components. Consume only complete matching pairs, preserving the rest.
      const consumed = new Set<{ id: string; value: number }>();
      for (const element of ['physical', 'fire', 'cold', 'lightning', 'chaos']) {
        const pair = line.stats.filter(stat => stat.id === `${actor}_minimum_added_${element}_damage` ||
          stat.id === `${actor}_maximum_added_${element}_damage`);
        const range = structuredAddedRange(pair, actor);
        if (!range) continue;
        pair.forEach(stat => consumed.add(stat));
        modifiers.push({ ...makeModifier(`${sourceId}:${field}:${index}:${actor}-range:${element}`, range.stat, 'BASE', 0),
          scope: 'global', skillKind: actor, damageRange: range.range });
      }
      const remaining = line.stats.filter(stat => !consumed.has(stat));
      if (remaining.every(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats))) continue;
      const mapped = remaining.filter(stat => !resolvedLocalItemStat(stat.id, weaponItem, baseStats))
        .map(stat => ({ stat, mapping: globalItemStat(stat.id) }));
      if (mapped.some(entry => !entry.mapping && !['stun_threshold_+', 'stun_threshold_+%'].includes(entry.stat.id))) {
        unsupported.push(`Unresolved structured item effect: ${sourceId}:${field}:${index}`);
      }
      for (const [statIndex, entry] of mapped.entries()) {
        if (!entry.mapping) {
          if (['stun_threshold_+', 'stun_threshold_+%'].includes(entry.stat.id)) issues.push({ effect: `${sourceId}:${field}:${index}: stun threshold`, domains: ['stunThreshold'] });
          continue;
        }
        for (const stat of entry.mapping!.stats) {
          modifiers.push({ id: `${sourceId}:${field}:${index}:${statIndex}:${stat}`,
            stat, kind: entry.mapping!.kind, value: entry.stat.value, scope: 'global',
            ...(entry.mapping!.skillKind ? { skillKind: entry.mapping!.skillKind } : {}) });
        }
      }
    }
  }
  if(Array.isArray(item.sockets)){
    for(const [index,socket] of item.sockets.entries()){
      const aug=record(socket)
      if(!aug||!Array.isArray(aug.effects))continue
      const id=sourceId+':socket:'+index
      for(const [line,text] of aug.effects.entries()){
        if(typeof text!=='string')continue
        const parsed=parsePoe2StatLine(text,id+':'+line)
        if(parsed.length&&parsed.every(m=>/Resistance$|^(life|mana|spirit)$/.test(m.stat)))modifiers.push(...parsed)
        else unsupported.push('Socket '+(index+1)+' · '+text)
      }
    }
  }
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const structuredLocalPoolRolls = itemLines.flatMap(line => (line.stats ?? []).flatMap(stat => {
    const flat = localFlatDefence(stat.id);
    if (flat && baseStats[flat] !== undefined) return [{ stat: flat, kind: 'BASE', value: stat.value }];
    const single: Record<string, Poe2Pool> = {
      'local_armour_+%': 'armour', 'local_evasion_rating_+%': 'evasion', 'local_energy_shield_+%': 'energyShield',
      'local_spirit_+%': 'spirit',
      'local_physical_damage_reduction_rating_+%': 'armour',
    };
    if (single[stat.id]) return [{ stat: single[stat.id]!, kind: 'INC', value: stat.value }];
    const combined = stat.id.match(/^local_(?:armour|evasion|energy_shield)(?:_and_(?:armour|evasion|energy_shield|stun_threshold))+(?:_rating)?_\+%$/);
    if (!combined) return [];
    return [...new Set(stat.id.match(/armour|evasion|energy_shield/g) ?? [])].map(pool => ({
      stat: (pool === 'energy_shield' ? 'energyShield' : pool) as Poe2Pool, kind: 'INC', value: stat.value,
    }));
  }));
  const textualLocalPoolRolls = itemLines.flatMap(line => {
    const match = line.text.match(/^(\d+(?:\.\d+)?)% increased (Armour|Armor|Evasion(?: Rating)?|Energy Shield|Spirit)$/i);
    if (!match) return [];
    const label = match[2]!.toLowerCase();
    const stat = label.includes('armour') || label === 'armor' ? 'armour'
      : label.startsWith('evasion') ? 'evasion' : label === 'spirit' ? 'spirit' : 'energyShield';
    return [{ stat, kind: 'INC' as const, value: Number(match[1]) }];
  });
  const localPoolModifiers = modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield', 'spirit'].includes(modifier.stat) &&
    baseStats[modifier.stat as Poe2Pool] !== undefined && modifier.scope !== 'global' &&
    !structuredLocalPoolRolls.some(row => row.stat === modifier.stat && row.kind === modifier.kind && row.value === modifier.value) &&
    !textualLocalPoolRolls.some(row => row.stat === modifier.stat && row.kind === modifier.kind && row.value === modifier.value));
  const localLines = itemLines.filter(line => !/\b(?:if|while|when|unless|per|recently|during)\b/i.test(line.text)).filter(line => line.stats?.some(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats)) ||
    ((weaponItem || Object.keys(baseStats).length > 0) && /^(?:Adds \d+ to \d+ (?:Physical|Fire|Cold|Lightning|Chaos) Damage|\d+% increased (?:Armour|Armor|Evasion|Energy Shield|Spirit|Physical Damage))$/i.test(line.text)) ||
    (weaponItem && /^\+\d+(?:\.\d+)? to Accuracy Rating$/i.test(line.text)));
  const resolved = resolvePoe2Item({
    sourceId,
    slot: sourceId.split(':').at(-1) ?? 'unknown',
    ...(weaponSet !== undefined ? { weaponSet } : {}),
    itemId: stringValue(item.itemId) ?? stringValue(item.id),
    baseId: stringValue(item.baseId),
    alreadyRolled: item.alreadyRolled === true || item.rolled === true || record(item.weapon)?.alreadyRolled === true,
    quality: ordinaryItemQuality(item),
    baseStats: baseStats as Readonly<Record<string, unknown>>,
    modifiers: [
      ...localPoolModifiers.map(modifier => ({ ...modifier, scope: 'local' as const })),
      ...structuredLocalPoolRolls.filter(row => row.kind === 'BASE').map((row, index) => ({
        id: `${sourceId}:local-defence-flat:${index}`, stat: row.stat as Poe2Pool,
        kind: 'BASE' as const, value: row.value, scope: 'local' as const,
      })),
    ],
    explicit: localLines.filter(line => !line.stats?.every(stat =>
      !!localFlatDefence(stat.id) && baseStats[localFlatDefence(stat.id)!] !== undefined))
      .map(line => ({ ...line, ...(line.stats ? { stats: line.stats.filter(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats)).map(stat =>
        stat.id === 'local_physical_damage_reduction_rating_+%'
          ? { ...stat, id: 'local_armour_+%' } : stat) } : {}) })),
  });
  for (const diagnostic of resolved.diagnostics) {
    if (diagnostic.endsWith(': unsupported stun threshold')) {
      issues.push({ effect: diagnostic, domains: ['stunThreshold'] });
    } else unsupported.push(diagnostic);
  }
  const resolvedProperties: Poe2Modifier[] = Object.entries(resolved.properties).flatMap(([pool, value]) =>
    value === undefined ? [] : [makeModifier(`${sourceId}:resolved:${pool}`, pool as Poe2Pool, 'BASE', value)]);
  const localPropertyIds = new Set(modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield', 'spirit'].includes(modifier.stat) &&
    baseStats[modifier.stat as Poe2Pool] !== undefined && modifier.scope !== 'global')
    .map(modifier => modifier.id));
  const effectiveModifiers = modifiers.filter(modifier => {
    if (modifier.scope === 'global') return true;
    if (localPropertyIds.has(modifier.id)) return false;
    if (weaponItem && ['physicalDamage', 'attackSpeed', 'critChance', 'accuracy'].includes(modifier.stat) &&
        !modifier.conditions?.length && !modifier.skillId) return false;
    return true;
  }).concat(resolvedProperties);
  const scoped = weaponSet === undefined ? effectiveModifiers : effectiveModifiers.map(modifier => ({ ...modifier, weaponSet }));
  addSource(sources, sourceId, 'equipment', scoped, unsupported, issues);
}

function treeNodes(data: Poe2CalculationData | undefined): Map<string, JsonRecord> {
  const tree = record(data?.tree);
  const entries = dataRows(tree?.nodes ? tree : data?.tree, ['nodes'])
    .map(node => [stringValue(node.id) ?? stringValue(node.key) ?? '', node] as const)
    .filter(([id]) => Boolean(id));
  return new Map(entries);
}

function adaptTree(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  weaponSet: number,
  skillContext?: SelectedSkillContext,
): void {
  const tree = record(build.tree);
  if (!tree) return;
  if (tree.pointBudgetProvenance === 'unverified') {
    warnings.push('Imported passive tree point budget is unverified; legality cannot be established from this allocation.');
  }
  const allocated = Array.isArray(tree.allocatedNodeIds)
    ? tree.allocatedNodeIds.filter((id): id is string => typeof id === 'string')
    : [];
  const nodeSets = record(tree.nodeWeaponSets);
  const nodes = treeNodes(data);
  for (const id of new Set(allocated)) {
    const assignedSets = Array.isArray(nodeSets?.[id]) ? nodeSets[id] as unknown[] : undefined;
    if (assignedSets?.length && !assignedSets.includes(weaponSet)) continue;
    const node = nodes.get(id);
    const nodeId = `passive:${id}`;
    if (!node) {
      warnings.push(`Allocated passive ${id} is absent from the loaded tree snapshot.`);
      continue;
    }
    const unsupported: string[] = [];
    const issues: Poe2UnsupportedIssue[] = [];
    const dataTree = record(data?.tree);
    const classOverrides = record(dataTree?.classNodeOverrides) ?? record(dataTree?.classOverrides);
    const className = normalizeCharacterIdentity(build, characterClasses(data)).className;
    const classRows = record(classOverrides?.[className]);
    const effectiveNode = { ...node, ...record(classRows?.[id]) };
    const modifiers = normalizedModifiers(effectiveNode.modifiers, nodeId, unsupported, issues);
    if (effectiveNode.isGenericAttribute === true) {
      const choice = record(tree.attributeSelections)?.[id];
      const stat = choice === 'strength' || choice === 'dexterity' || choice === 'intelligence' ? choice : undefined;
      const attributeLines = lines(effectiveNode.stats);
      const match = attributeLines.length === 1 ? /^\+(\d+) to any \[Attributes\|Attribute\]$/.exec(attributeLines[0]) : null;
      if (stat && match) modifiers.push(makeModifier(`${nodeId}:attribute`, stat, 'BASE', Number(match[1])));
      else issues.push({ effect: `Passive ${id} needs a verified attribute selection.`,
        domains: ['strength', 'dexterity', 'intelligence'] });
    } else {
      let nodeStats = lines(effectiveNode.stats);
      if (effectiveNode.type === 'choiceParent') {
        const choices = [...new Set(allocated)].filter(childId =>
          nodes.get(childId)?.multipleChoiceParent === id &&
          (!Array.isArray(nodeSets?.[childId]) || !(nodeSets[childId] as unknown[]).length ||
            (nodeSets[childId] as unknown[]).includes(weaponSet)));
        if (choices.length !== 1) unsupported.push(`Passive ${id} requires exactly one allocated choice option.`);
        // The source instruction describes selection UI, not a stat effect.
        if (choices.length === 1) nodeStats = nodeStats.filter(text =>
          text !== 'Choose a culture from which to learn and unlock passive benefits');
      }
      if (effectiveNode.isMultipleChoiceVariant === true &&
          typeof record(tree.variantSelections)?.[id] === 'number' &&
          asRows(effectiveNode.variantEffects ?? effectiveNode.variants).some(row =>
            row.effectId === record(tree.variantSelections)?.[id])) {
        nodeStats = nodeStats.filter(text =>
          text !== 'Select a Skill learned from your time with a Warband\nEnables a set of passives associated with the selected Skill');
      }
      addLineModifiers(modifiers, unsupported, nodeStats, nodeId, skillContext);
    }
    const selectedVariant = record(tree.variantSelections)?.[id];
    if (effectiveNode.isMultipleChoiceVariant === true && selectedVariant === undefined) {
      unsupported.push(`Passive ${id} requires a selected variant effect.`);
    }
    if (selectedVariant !== undefined && (typeof selectedVariant !== 'number' || !Number.isInteger(selectedVariant))) {
      unsupported.push(`Passive ${id} has an invalid variant selection.`);
    }
    if (typeof selectedVariant === 'number' && Number.isInteger(selectedVariant)) {
      const variant = asRows(effectiveNode.variantEffects ?? effectiveNode.variants).find(row => row.effectId === selectedVariant);
      if (variant) addLineModifiers(modifiers, unsupported, variant.stats ?? variant.effects, `${nodeId}:variant:${selectedVariant}`, skillContext);
      else unsupported.push(`Selected passive variant ${selectedVariant} has no normalized effect record.`);
    }
    const mastery = record(tree.masterySelections)?.[id];
    if (effectiveNode.isMastery === true && mastery === undefined) {
      unsupported.push(`Passive ${id} requires a selected mastery effect.`);
    }
    if (mastery !== undefined && typeof mastery !== 'string') {
      unsupported.push(`Passive ${id} has an invalid mastery selection.`);
    }
    if (typeof mastery === 'string') {
      const masteryMap = record(effectiveNode.masteryEffects) ?? record(effectiveNode.masteries);
      const masteryRow = record(masteryMap?.[mastery]) ?? asRows(effectiveNode.masteryEffects ?? effectiveNode.masteries).find(row => row.id === mastery);
      if (masteryRow) addLineModifiers(modifiers, unsupported, masteryRow.stats ?? masteryRow.effects, `${nodeId}:mastery:${mastery}`, skillContext);
      else unsupported.push(`Selected mastery ${mastery} has no normalized effect record.`);
    }
    addSource(sources, nodeId, 'passive', modifiers, unsupported, issues);
  }
}

function skillDefinitions(data: Poe2CalculationData | undefined): Map<string, JsonRecord> {
  const rows = dataRows(data?.skills, ['gems', 'skills', 'activeSkills']);
  const definitions = rows.flatMap(row => {
    const nested = Array.isArray(row.skillDefinitions) ? row.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
    return [row, ...nested];
  });
  const entries = definitions.map(row => [stringValue(row.id) ?? stringValue(row.skillId) ?? '', row] as const)
    .filter(([id]) => Boolean(id));
  return new Map(entries);
}

function numericRanges(value: unknown): Partial<Record<Poe2DamageType, Poe2DamageRange>> | undefined {
  const object = record(value);
  if (!object) return undefined;
  const result: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  for (const type of ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const) {
    const raw = record(object[type]);
    if (!raw) continue;
    const min = finite(raw.min);
    const max = finite(raw.max);
    if (min !== undefined && max !== undefined && min >= 0 && max >= min) result[type] = { min, max };
  }
  return result;
}

function skillDamageFromLines(linesValue: unknown, selectedLevel: number): Partial<Record<Poe2DamageType, Poe2DamageRange>> {
  const damage: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  const rows = Array.isArray(linesValue) ? linesValue : [];
  for (const rowValue of rows) {
    const row = record(rowValue);
    const text = stringValue(row?.text) ?? stringValue(row?.description) ?? '';
    const values = Array.isArray(row?.values) ? row.values.map(finite).filter((item): item is number => item !== undefined) : [];
    const element = text.match(/\b(physical|fire|cold|lightning|chaos) damage\b/i)?.[1]?.toLowerCase() as Poe2DamageType | undefined;
    if (!element || values.length < 2) continue;
    const levelValues = record(row?.byLevel) ?? record(row?.levels);
    const levelRange = record(levelValues?.[String(selectedLevel)]);
    const min = finite(levelRange?.min) ?? values[0];
    const max = finite(levelRange?.max) ?? values[1];
    if (min !== undefined && max !== undefined && max >= min) damage[element] = { min, max };
  }
  return damage;
}

function weaponProfile(item: JsonRecord | undefined, data?: Poe2CalculationData): {
  damage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  baseTime?: number;
  baseCritChance?: number;
  accuracy?: number;
} {
  if (!item) return {};
  const source = { ...itemCatalogRecord(item, data), ...item };
  const profile: ReturnType<typeof weaponProfile> = {};
  const canonicalStats: Record<string, unknown> = {};
  for (const type of poe2DamageTypes) {
    const minimum = numberFrom(source, [`${type}DamageMin`, `${type}_damage_min`, `${type}Min`, `min_${type}_damage`, `min_${type === 'physical' ? 'physical' : type}_damage`]);
    const maximum = numberFrom(source, [`${type}DamageMax`, `${type}_damage_max`, `${type}Max`, `max_${type}_damage`, `max_${type === 'physical' ? 'physical' : type}_damage`]);
    if (minimum !== undefined) canonicalStats[`${type}DamageMin`] = minimum;
    if (maximum !== undefined) canonicalStats[`${type}DamageMax`] = maximum;
  }
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const normalized = normalizedModifiers(item.modifiers, 'weapon-profile', []);
  const splitLines = item.implicit !== undefined || item.explicit !== undefined || item.implicitMods !== undefined || item.explicitMods !== undefined;
  const itemModifierRows = splitLines ? itemLines : [...itemLines, ...itemModifierLines(item.modifiers)];
  const lineRolls = itemModifierRows.flatMap(line => {
    const increased = line.text.match(/^(\d+)% increased (Physical|Fire|Cold|Lightning|Chaos) Damage$/i);
    return increased ? [{ stat: `${increased[2]!.toLowerCase()}Damage`, kind: 'INC', value: Number(increased[1]) }] : [];
  });
  const itemLocalModifiers = normalized.filter(modifier => modifier.scope !== 'global' &&
    (modifier.stat.endsWith('Damage') || modifier.stat === 'attackSpeed' || modifier.stat === 'critChance' || modifier.stat === 'accuracy') &&
    !lineRolls.some(line => line.stat === modifier.stat && line.kind === modifier.kind && line.value === modifier.value))
    .map(modifier => ({ ...modifier, scope: 'local' as const }));
  const alreadyRolled = source.alreadyRolled === true || source.rolled === true || item.alreadyRolled === true || item.rolled === true;
  const resolved = resolvePoe2Item({
    sourceId: 'weapon-profile', slot: 'main-hand',
    alreadyRolled,
    quality: ordinaryItemQuality(source),
    baseStats: canonicalStats,
    modifiers: itemLocalModifiers,
    explicit: itemModifierRows,
  });
  if (Object.keys(resolved.damage).length) profile.damage = resolved.damage;
  const attackTimeMs = numberFrom(source, ['attackTimeMs', 'attack_time', 'attackTime']);
  const importedAttackRate = numberFrom(source, ['attackRate', 'attacksPerSecond', 'baseAttackRate']);
  const resolvedLocalModifiers = resolved.modifiers;
  const localSpeed = resolvedLocalModifiers.filter(modifier => modifier.stat === 'attackSpeed' && modifier.kind !== 'BASE');
  const speedFactor = alreadyRolled ? 1 : applyLocalModifiers(1, localSpeed);
  if (alreadyRolled && importedAttackRate !== undefined && importedAttackRate > 0) {
    profile.baseTime = 1 / (Math.round(importedAttackRate * 100) / 100);
  } else if (attackTimeMs !== undefined && attackTimeMs > 0 && speedFactor > 0) {
    // RePoE stores displayed attack time in rounded milliseconds; recover the
    // game's two-decimal base attack rate before applying local weapon speed.
    const displayedSeconds = attackTimeMs > 20 ? attackTimeMs / 1000 : attackTimeMs;
    const baseRate = Math.round((1 / displayedSeconds) * 100) / 100;
    const localAttackRate = Math.round(baseRate * speedFactor * 100) / 100;
    profile.baseTime = 1 / localAttackRate;
  }
  const critRaw = numberFrom(source, ['baseCritChancePercent', 'baseCritChance', 'criticalStrikeChance', 'critical_strike_chance', 'critChance']);
  const baseCrit = source.critical_strike_chance === critRaw && critRaw !== undefined && critRaw > 100 ? critRaw / 100 : critRaw;
  const critMods = resolvedLocalModifiers.filter(modifier => modifier.stat === 'critChance');
  const crit = baseCrit === undefined ? undefined : alreadyRolled ? baseCrit : applyLocalModifiers(baseCrit, critMods);
  if (crit !== undefined && crit >= 0 && crit <= 100) profile.baseCritChance = crit;
  const accuracy = numberFrom(source, ['accuracy', 'baseAccuracy']);
  const accuracyMods = resolvedLocalModifiers.filter(modifier => modifier.stat === 'accuracy');
  const localFlatAccuracy = accuracyMods.filter(modifier => modifier.kind === 'BASE')
    .reduce((sum, modifier) => sum + modifier.value, 0);
  const resolvedAccuracy = accuracy === undefined
    ? localFlatAccuracy || undefined
    : alreadyRolled ? accuracy : applyLocalModifiers(accuracy, accuracyMods);
  if (resolvedAccuracy !== undefined && resolvedAccuracy >= 0) profile.accuracy = resolvedAccuracy;
  return profile;
}

/** Classify source stat identities by their effect on a player hit. */
export function skillMechanicProfile(
  definition: JsonRecord | undefined, statSet: JsonRecord | undefined,
  levelRow: JsonRecord | undefined, level: number, kind: 'attack' | 'spell', singleWeapon?: boolean,
): NonNullable<Poe2CalculationInput['skill']>['mechanicProfile'] {
  const definitionId = stringValue(definition?.id);
  const statSetId = stringValue(statSet?.id);
  if (!definitionId || !statSetId || !levelRow) return undefined;
  const types = Array.isArray(definition?.types) ? definition.types.filter((t): t is string => typeof t === 'string') : [];
  const hitReasons: string[] = [];
  const dpsReasons: string[] = [];
  const definitionSets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter(Boolean) : [];
  const matchingSets = definitionSets.filter(set => set?.id === statSetId);
  const setLevels = Array.isArray(statSet?.levels) ? statSet.levels.map(record).filter(Boolean) : [];
  if (matchingSets.length !== 1 || !Number.isInteger(level) || level < 1 ||
      levelRow.level !== level || setLevels.filter(row => row?.level === level).length !== 1)
    hitReasons.push('The selected definition, stat set and level do not identify one source row.');
  if (kind === 'attack' && finite(levelRow.additionalAttackTime) === undefined)
    dpsReasons.push('Pinned per-level additional attack timing is unavailable for this skill definition.');
  if (kind === 'attack' && singleWeapon === false) {
    hitReasons.push('Dual-wield hit selection is unresolved.');
    dpsReasons.push('Dual-wield attack timing is unresolved.');
  }
  if (!types.includes('Hit') || !types.includes(kind === 'attack' ? 'Attack' : 'Spell'))
    hitReasons.push('Source does not establish a player hit of the selected actor type.');
  if (types.includes('Attack') && types.includes('Spell'))
    hitReasons.push('Source identifies both attack and spell actors.');
  const knownTypes = new Set(['Attack','Spell','Hit','Melee','Strike','Slam','Travel','Physical','Fire','Cold','Lightning','Chaos',
    'Area','AreaSpell','Projectile','ProjectilesFromUser','Duration','Totemable','Multicastable','Triggerable',
    'Unleashable','Invokable','UsableWhileMoving','ConsumesInfusion','GeneratesCharges','CannotSpiritStrike','AttackInPlace',
    'RangedAttack','Bow','Spear','DoesNotBreakStealth','CanCancelActions','UsableWhileShapeshifted',
    'ProjectileSpeed','ProjectileNumber','GroundTargetedProjectile','Cascadable','Nova','CreatesGroundEffect','Cooldown']);
  const lines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow.statLines) ? levelRow.statLines : [])];
  const sourceIds = lines.flatMap(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  });
  for (const element of ['physical','fire','cold','lightning','chaos']) {
    const minimum = 'spell_minimum_base_' + element + '_damage';
    const maximum = 'spell_maximum_base_' + element + '_damage';
    if (sourceIds.filter(id => id === minimum).length > 1 || sourceIds.filter(id => id === maximum).length > 1)
      hitReasons.push('Multiple source damage ranges for ' + element + ' are unresolved.');
  }
  // The uninfused, non-Frostbolt nova is one cold hit. The other source
  // sets change its origin or create chilled ground, which has no hit.
  const baseNova = kind === 'spell' && types.includes('Nova') &&
    sourceIds.length > 0 && sourceIds.every(id => ['active_skill_base_area_of_effect_radius', 'global_knockback',
      'active_skill_chill_effect_+%_final', 'active_skill_hit_damage_freeze_multiplier_+%_final',
      'spell_minimum_base_cold_damage', 'spell_maximum_base_cold_damage'].includes(id)) &&
    sourceIds.includes('spell_minimum_base_cold_damage') && sourceIds.includes('spell_maximum_base_cold_damage');
  const reviewedNovaFlags = new Set(['Nova', 'Cascadable', 'CreatesGroundEffect']);
  const unknownTypes = types.filter(t => !knownTypes.has(t) && !(baseNova && reviewedNovaFlags.has(t)));
  if (unknownTypes.length) hitReasons.push('Unreviewed skill flags: ' + unknownTypes.join(', ') + '.');
  // A melee strike with only knockback, on-hit armour break, and a
  // dual-wield-only speed modifier has one direct hit per activation when
  // using one weapon. Armour break changes subsequent target state.
  const singleArmourBreakStrike = kind === 'attack' && singleWeapon === true &&
    types.includes('Strike') && types.includes('Melee') &&
    types.every(type => ['Attack','Hit','Strike','Melee','Area','Physical','AttackInPlace','Totemable'].includes(type)) &&
    sourceIds.includes('apply_X_armour_break_on_hit') &&
    sourceIds.every(id => ['apply_X_armour_break_on_hit','global_knockback',
      'active_skill_attack_speed_+%_final_while_dual_wielding'].includes(id));
  const deliveryDeferred = types.filter(t => (['Projectile','ProjectilesFromUser','Duration','Area','ConsumesInfusion'].includes(t) &&
    !(t === 'Area' && singleArmourBreakStrike) &&
    !(baseNova && ['Duration','Area','ConsumesInfusion'].includes(t))) ||
    (t === 'Travel' && !(types.includes('Strike') && singleWeapon === true)));
  if (deliveryDeferred.length) dpsReasons.push('Whole-skill hit multiplicity or timing is unresolved for ' + deliveryDeferred.join(', ') + '.');
  if (types.includes('Cooldown')) dpsReasons.push('Cooldown-limited activation timing is unresolved.');
  for (const value of lines) {
    const line = record(value);
    const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
    if (singleArmourBreakStrike && ids.length === 1 &&
        ['apply_X_armour_break_on_hit','active_skill_attack_speed_+%_final_while_dual_wielding'].includes(ids[0]!)) continue;
    // Weakness and its immunity affect the target's subsequent state. The
    // dual-wield modifier applies only when both weapons hit separately.
    if (ids.length === 1 && ['apply_weakness_for_%_of_max_health_on_hit', 'skill_specific_stat_description_mode'].includes(ids[0]!)) continue;
    // Charge generation follows the hit; the current charge count is not a
    // multiplier in the modeled hit formula.
    if (ids.length === 1 && ids[0] === 'chance_to_gain_1_more_charge_%') continue;
    if (ids.length === 2 && ids.includes('display_skill_hits_with_both_weapons_when_dual_wielding') &&
        ids.includes('active_skill_damage_+%_final_while_dual_wielding')) {
      if (singleWeapon !== true) {
        hitReasons.push('Dual-wield hit scaling is unresolved.');
        dpsReasons.push('Dual-wield hit multiplicity is unresolved.');
      }
      continue;
    }
    const isSpellRange = kind === 'spell' && ids.length === 2 && ['physical','fire','cold','lightning','chaos'].some(element =>
      ids.includes('spell_minimum_base_' + element + '_damage') && ids.includes('spell_maximum_base_' + element + '_damage'));
    // Radius, ailment magnitude and knockback do not change one hit's damage.
    const independent = ids.length > 0 && ids.every(id =>
      /^(?:active_skill_(?:base_(?:area_of_effect|tertiary_area_of_effect)_radius|chill_effect_\+%_final|hit_damage_freeze_multiplier_\+%_final)|global_knockback|shock_effect_\+%)$/.test(id));
    if (isSpellRange || independent) continue;
    const deferred = ids.length > 0 && ids.every(id => /^(?:base_number_of_projectiles|base_skill_effect_duration|always_pierce|number_of_chains)$/.test(id));
    if (deferred) { dpsReasons.push('Deferred delivery effect: ' + ids.join(', ') + '.'); continue; }
    hitReasons.push('Unreviewed active skill effect: ' + (ids.join(', ') || stringValue(line?.text) || 'missing source identity') + '.');
  }
  return { definitionId, statSetId, level, actor: 'player',
    delivery: types.includes('Projectile') ? 'projectile' : types.includes('Strike') ? 'strike' : kind === 'spell' ? 'spell' : 'other',
    formula: kind === 'attack' ? 'weapon' : 'spell-base', hitReasons, dpsReasons };
}

function skillInput(
  group: JsonRecord,
  definition: JsonRecord | undefined,
  weapon: JsonRecord | undefined,
  characterStats: JsonRecord,
  data: Poe2CalculationData | undefined,
  unsupported: string[],
  singleWeapon?: boolean,
): Poe2CalculationInput['skill'] | undefined {
  const nestedDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const requestedDefinition = stringValue(group.skillDefinitionId);
  if (!requestedDefinition && nestedDefinitions.length > 1 &&
      nestedDefinitions.filter(entry => entry.primary === true).length !== 1) {
    unsupported.push('Selected skill definition is ambiguous; choose an exact granted skill.');
    return undefined;
  }
  const nested = (requestedDefinition ? nestedDefinitions.find(entry => entry.id === requestedDefinition) : undefined) ??
    nestedDefinitions.find(entry => entry.primary === true) ?? nestedDefinitions[0] ?? definition;
  if (requestedDefinition && !nestedDefinitions.some(entry => entry.id === requestedDefinition)) {
    unsupported.push(`Selected skill definition ${requestedDefinition} is absent from the pinned record.`);
    return undefined;
  }
  const pinnedStatSets = Array.isArray(nested?.statSets) && nested.statSets.length > 0;
  if (pinnedStatSets && (record(group.calculation) || group.damage !== undefined || group.baseTime !== undefined)) {
    unsupported.push('Selected skill caller calculation overrides are unsupported for a pinned skill stat set.');
  }
  const calculation = pinnedStatSets ? {} :
    record(group.calculation) ?? record(nested?.calculation) ?? record(definition?.calculation) ?? {};
  const calculationLevelRows = Array.isArray(calculation.levels)
    ? calculation.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const statSets = Array.isArray(nested?.statSets)
    ? nested.statSets.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
  const directBuildCalculation = Object.keys(calculation).length > 0 && !statSets.length && !calculationLevelRows.length;
  const selectedLevel = finite(group.level) ?? (directBuildCalculation ? 1 : undefined);
  if (selectedLevel === undefined || !Number.isInteger(selectedLevel) || selectedLevel < 1) {
    unsupported.push('Selected skill level is missing or invalid; no level fallback was used.');
    return undefined;
  }
  const requestedSet = stringValue(group.statSetId);
  const requestedPart = finite(group.skillPart);
  if (!requestedSet && requestedPart === undefined && statSets.length > 1) {
    unsupported.push('Selected skill part is ambiguous; choose an exact stat set.');
    return undefined;
  }
  const statSet = requestedSet
    ? statSets.find(entry => entry.id === requestedSet)
    : statSets[requestedPart === undefined ? 0 : Math.trunc(requestedPart) - 1];
  if (requestedSet && !statSet) {
    unsupported.push(`Selected skill stat set ${requestedSet} is absent from the pinned record.`);
    return undefined;
  }
  if (requestedPart !== undefined && (!Number.isInteger(requestedPart) || requestedPart < 1 || requestedPart > statSets.length)) {
    unsupported.push(`Selected skill part ${requestedPart} has no pinned stat set.`);
    return undefined;
  }
  if (requestedSet && requestedPart !== undefined && statSets[requestedPart - 1] !== statSet) {
    unsupported.push('Selected skill part and stat set do not identify the same source record.');
    return undefined;
  }
  const levelRows = Array.isArray(statSet?.levels) ? statSet.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
  const levelRow = levelRows.find(row => row.level === selectedLevel);
  const levelCalculation = calculationLevelRows.find(row => row.level === selectedLevel);
  if ((statSets.length && !levelRow) || (calculationLevelRows.length && !levelCalculation)) {
    unsupported.push(`Selected skill level ${selectedLevel} is absent from its pinned stat set.`);
    return undefined;
  }
  const baseStats = { ...characterStats, ...(record(definition?.baseStats) ?? {}) };
  const profile = weaponProfile(weapon, data);
  const damage = numericRanges(levelRow?.damage) ?? numericRanges(levelCalculation?.damage) ??
    numericRanges(calculation.damage) ?? (!pinnedStatSets ? numericRanges(group.damage) : undefined) ??
    skillDamageFromLines(levelRow?.statLines, selectedLevel);
  const types = Array.isArray(nested?.types) ? nested.types.filter((value): value is string => typeof value === 'string') : [];
  const description = stringValue(nested?.description) ?? stringValue(definition?.description) ?? '';
  if (/\b(?:series of (?:spinning )?strikes|strikes? \d+ (?:additional )?times|repeatedly strikes?)\b/i.test(description)) {
    unsupported.push('Selected skill describes multiple strikes; total hit multiplicity and activation timing are not normalized.');
  }
  const actorUnsupported = types.find(type => /^(?:Minion|Totem|Trap|Mine|Triggered|Meta|Buff|Persistent|OngoingSkill)$/i.test(type));
  if (actorUnsupported) {
    unsupported.push(`${actorUnsupported} skill actors/deliveries are outside the player hit model.`);
    return undefined;
  }
  if (!statSet && types.some(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type))) {
    unsupported.push(`Selected skill has unsupported delivery/repetition tags (${types.filter(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type)).join(', ')}); calculated hit is one supported hit only.`);
  }
  const hasAttack = types.some(type => /^Attack$/i.test(type));
  const hasSpell = types.some(type => /^Spell$/i.test(type));
  const explicitKind = calculation.kind === 'attack' || calculation.kind === 'spell' ? calculation.kind : undefined;
  if (!explicitKind && hasAttack === hasSpell) {
    unsupported.push(hasAttack ? 'Skill is tagged as both attack and spell; its actor is ambiguous.'
      : 'Pinned skill data does not identify an attack or spell actor.');
    return undefined;
  }
  const kind = explicitKind ?? (hasSpell ? 'spell' : 'attack');
  const directTime = numberFrom(levelCalculation, ['baseTime', 'attackTime', 'castTime']) ??
    numberFrom(calculation, ['baseTime', 'attackTime', 'castTime']) ??
    (directBuildCalculation ? numberFrom(group, ['baseTime']) : undefined);
  const castTimeMs = finite(nested?.castTimeMs);
  const sourceBaseTime = directTime ?? (kind === 'spell' && castTimeMs !== undefined && castTimeMs > 0
    ? castTimeMs / 1000 : kind === 'attack' ? profile.baseTime : undefined);
  const attackSpeedModifier = numberFrom(levelRow, ['attackSpeedModifier']);
  const additionalAttackTime = numberFrom(levelRow, ['additionalAttackTime']);
  // Pinned PoB2 CalcOffence first scales the weapon AttackRate by the skill
  // speed modifier, converts that rate back to time, then adds additional
  // attack time divided by the same factor. The net action-time increment is
  // therefore the source weapon time plus the exact additionalAttackTime.
  const baseTime = directTime === undefined && sourceBaseTime !== undefined && kind === 'attack' && additionalAttackTime !== undefined
    ? sourceBaseTime + additionalAttackTime
    : sourceBaseTime;
  const multiplier = numberFrom(levelRow, ['damageMultiplier']) ?? numberFrom(levelCalculation, ['damageMultiplier']);
  const damageEffectiveness = numberFrom(levelRow, ['damageEffectiveness']) ??
    numberFrom(levelCalculation, ['damageEffectiveness']) ?? numberFrom(calculation, ['damageEffectiveness']) ??
    (multiplier !== undefined ? multiplier / 100 : undefined);
  const weaponDamage = kind === 'attack' && damageEffectiveness !== undefined ? profile.damage : undefined;
  if ((!damage || !Object.keys(damage).length) && (!weaponDamage || !Object.keys(weaponDamage).length)) {
    unsupported.push(`Selected level ${selectedLevel} has no normalized hit damage range.`);
    return undefined;
  }
  if (baseTime === undefined || baseTime <= 0) {
    unsupported.push(kind === 'attack' ? 'Selected attack has no resolved weapon attack time.' : 'Selected spell has no pinned cast time.');
    return undefined;
  }
  const id = stringValue(group.skillId) ?? stringValue(group.id) ?? 'selected-skill';
  const baseCritChance = numberFrom(levelRow, ['baseCritChance', 'critChance']) ?? numberFrom(levelCalculation, ['baseCritChance', 'critChance']) ??
    numberFrom(calculation, ['baseCritChance', 'critChance']) ??
    numberFrom(nested, ['baseCritChance', 'critChance', 'criticalStrikeChance']) ??
    (kind === 'attack' ? profile.baseCritChance : undefined);
  const critMultiplier = numberFrom(levelRow, ['critMultiplier']) ?? numberFrom(calculation, ['critMultiplier']) ?? numberFrom(nested, ['critMultiplier']);
  const accuracy = numberFrom(calculation, ['accuracy']) ?? numberFrom(nested, ['accuracy']) ?? numberFrom(baseStats, ['baseAccuracy']) ?? profile.accuracy;
  return {
    id,
    ...(stringValue(nested?.id) ? { skillDefinitionId: stringValue(nested?.id) } : {}),
    ...(stringValue(statSet?.id) ? { statSetId: stringValue(statSet?.id) } : {}),
    name: stringValue(group.name) ?? stringValue(definition?.name) ?? stringValue(nested?.displayName),
    kind,
    mechanicProfile: skillMechanicProfile(nested, statSet, levelRow, selectedLevel, kind, singleWeapon),
    damage: damage ?? {},
    ...(weaponDamage ? { weaponDamage } : {}),
    ...(damageEffectiveness !== undefined ? { damageEffectiveness } : {}),
    baseTime,
    ...(attackSpeedModifier !== undefined ? { baseSpeedModifier: attackSpeedModifier } : {}),
    ...(statSet ? { skillPart: statSets.indexOf(statSet) + 1 }
      : requestedPart !== undefined ? { skillPart: requestedPart } : {}),
    ...(baseCritChance !== undefined ? { baseCritChance } : {}),
    ...(critMultiplier !== undefined ? { critMultiplier } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}),
  };
}

// Source effect identities establish meaning, rather than naming approved support gems
// or captured link combinations. Unknown, composite, and conditional effects stay open.
const reviewedSupportEffects: Readonly<Record<string, readonly [Poe2Stat, Poe2Modifier['kind']] | 'movement-only' | 'skill-speed' | 'element-pair'>> = {
  'support_melee_physical_damage_+%_final': ['physicalDamage', 'MORE'],
  'support_melee_physical_damage_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_deliberation_damage_+%_final': ['damage', 'MORE'],
  'support_deliberation_movement_speed_penalty_+%_final_while_performing_action': 'movement-only',
  'support_additional_accurary_rating_+%_final': ['accuracy', 'MORE'],
  'support_pinpoint_critical_strike_chance_+%_final': ['critChance', 'MORE'],
  'support_pinpoint_critical_strike_multiplier_+%_final': ['critMultiplier', 'MORE'],
  'base_critical_strike_multiplier_+': ['critMultiplier', 'INC'],
  'support_critical_damage_critical_strike_chance_+%_final': ['critChance', 'MORE'],
  'support_slow_cast_cast_speed_+%_final': ['castSpeed', 'MORE'],
  'support_slow_cast_spell_damage_+%_final': ['damage', 'MORE'],
  'support_controlled_destruction_spell_damage_+%_final': ['damage', 'MORE'],
  'support_deadly_poison_hit_damage_+%_final': ['damage', 'MORE'],
  'support_deep_cuts_hit_damage_+%_final': ['damage', 'MORE'],
  'support_wall_fortress_hit_damage_+%_final': ['damage', 'MORE'],
  'support_faster_attacks_damage_+%_final': ['damage', 'MORE'],
  'support_hourglass_damage_+%_final': ['damage', 'MORE'],
  'support_multiple_damage_+%_final': ['damage', 'MORE'],
  'support_meginord_damage_+%_final': ['damage', 'MORE'],
  'support_gem_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_overextend_critical_strike_multiplier_+%_final': ['critMultiplier', 'MORE'],
  'support_ancestral_call_damage_+%_final': ['damage', 'MORE'],
  'support_nova_projectiles_damage_+%_final': ['damage', 'MORE'],
  'support_combo_finisher_damage_+%_final': ['damage', 'MORE'],
  'support_deadly_heralds_damage_+%_final': ['damage', 'MORE'],
  'support_decay_damage_+%_final': ['damage', 'MORE'],
  'support_echoing_cry_damage_+%_final': ['damage', 'MORE'],
  'support_attack_skills_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_steel_infusion_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_brutality_physical_damage_+%_final': ['physicalDamage', 'MORE'],
  'support_additional_fissures_damage_+%_final': ['damage', 'MORE'],
  'support_clustertrap_damage_+%_final': ['damage', 'MORE'],
  'support_spell_cascade_damage_+%_final': ['damage', 'MORE'],
  'support_multicast_cast_speed_+%_final': ['castSpeed', 'MORE'],
  'support_auto_shotgun_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_auto_shotgun_damage_+%_final': ['damage', 'MORE'],
  'support_overpower_damage_+%_final': ['damage', 'MORE'],
  'support_short_fuse_damage_+%_final': ['damage', 'MORE'],
  'support_stronger_ignites_hit_damage_+%_final': ['damage', 'MORE'],
  'support_unstable_earth_damage_+%_final': ['damage', 'MORE'],
  'support_zerphis_legacy_damage_+%_final': ['damage', 'MORE'],
  'support_dual_cascade_aftershocks_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_crit_cooldown_crit_chance_+%_final': ['critChance', 'MORE'],
  'support_fusillade_skill_speed_+%_final': 'skill-speed',
  'support_mobile_assault_skill_speed_+%_final': 'skill-speed',
  'support_scattershot_skill_speed_+%_final': 'skill-speed',
  'support_additional_fissures_skill_speed_+%_final': 'skill-speed',
  'support_fire_and_lightning_damage_+%_final': 'element-pair',
  'support_cold_and_lightning_damage_+%_final': 'element-pair',
  'support_cold_and_fire_damage_+%_final': 'element-pair',
  'attack_speed_+%': ['attackSpeed', 'INC'],
  'base_cast_speed_+%': ['castSpeed', 'INC'],
};

function supportEffectText(text: string): string {
  return text.replace(/^Supported (?:Skills|Spells|Spell Skills)\s+(?:deal|have)\s+/i, '')
    .replace(/chance to Critically Hit$/i, 'Critical Hit Chance')
    .replace(/Elemental Attack damage$/i, 'Elemental Damage with Attacks')
    .replace(/^(.*?% (?:more|less|increased|reduced)) (?:Hit Damage|Damage with Hits)$/i, '$1 Damage');
}

function parseSupportEffect(text: string, id: string, sourceId: string): Poe2Modifier[] {
  if (reviewedSupportEffects[sourceId] === 'element-pair') {
    const pair = supportEffectText(text).match(/^([+-]?\d+(?:\.\d+)?% (?:more|less|increased|reduced)) (Fire|Cold|Lightning) and (Fire|Cold|Lightning) Damage$/i);
    if (!pair || pair[2]!.toLowerCase() === pair[3]!.toLowerCase()) return [];
    const expected = sourceId.slice('support_'.length).split('_damage_')[0];
    if ([pair[2]!, pair[3]!].map(element => element.toLowerCase()).join('_and_') !== expected) return [];
    return [pair[2]!, pair[3]!].flatMap((element, index) =>
      parsePoe2StatLine(`${pair[1]} ${element} Damage`, `${id}:${index}`));
  }
  return parsePoe2StatLine(supportEffectText(text), id);
}

export function reviewedSupportLine(value: unknown): boolean {
  const line = record(value);
  const text = stringValue(line?.text);
  const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
  if (!text || ids.length !== 1) return false;
  const id = ids[0]!;
  // A source identity and its complete translated line must agree. This
  // recognizes equivalent unconditional effects across support definitions.
  const direct = id.match(/^support_[a-z0-9_]+_(physical|fire|cold|lightning|chaos|elemental)_damage_\+%_final$/);
  const generic = /^support_[a-z0-9_]+_(?:hit_)?damage_\+%_final$/.test(id);
  const speed = id.match(/^support_[a-z0-9_]+_(attack|cast)_speed_\+%(_final)?$/);
  const critical = id.match(/^support_[a-z0-9_]+_critical_strike_(chance|multiplier)_\+%(_final)?$/);
  const rule = reviewedSupportEffects[id] ?? (direct
    ? [`${direct[1]}Damage` as Poe2Stat, 'MORE'] as const
    : generic ? ['damage', 'MORE'] as const
    : speed ? [speed[1] === 'attack' ? 'attackSpeed' : 'castSpeed', speed[2] ? 'MORE' : 'INC'] as const
    : critical ? [critical[1] === 'chance' ? 'critChance' : 'critMultiplier', critical[2] ? 'MORE' : 'INC'] as const
    : undefined);
  if (!rule) return false;
  if (rule === 'movement-only') return /movement speed/i.test(text) && !/attack speed|cast speed|damage/i.test(text);
  const parsed = parseSupportEffect(text, `review:${id}`, id);
  const sourceValue = finite(record(line?.valuesById)?.[id]);
  if (rule === 'element-pair') return sourceValue !== undefined && parsed.length === 2 &&
    parsed.every(mod => mod.kind === 'MORE' && mod.value === sourceValue) &&
    new Set(parsed.map(mod => mod.stat)).size === 2;
  if (rule === 'skill-speed') return sourceValue !== undefined && parsed.length === 2 &&
    parsed.every(mod => mod.kind === 'MORE' && mod.value === sourceValue) &&
    parsed.some(mod => mod.stat === 'attackSpeed') && parsed.some(mod => mod.stat === 'castSpeed');
  return parsed.length === 1 && parsed[0]!.stat === rule[0] && parsed[0]!.kind === rule[1] &&
    sourceValue !== undefined && parsed[0]!.value === sourceValue;
}

/** Quality is harmless to the modeled hit and reservation only when every
 * normal-quality source stat is known to affect geometry or ailment magnitude. */
export function qualityOutsideHitAndReservation(statSet: JsonRecord | undefined): boolean {
  if (!statSet || !Array.isArray(statSet.qualityLines)) return false;
  return statSet.qualityLines.every(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) && ids.length > 0 && ids.every(id => typeof id === 'string' &&
      /^(?:active_skill_base_(?:area_of_effect|tertiary_area_of_effect)_radius|active_skill_chill_effect_\+%_final|active_skill_hit_damage_freeze_multiplier_\+%_final|global_knockback|shock_effect_\+%)$/.test(id));
  });
}

/** Normal gem quality uses thousandths of a stat per quality point in
 * RePoE. Truncate the product as the pinned reference does before applying
 * the resulting stat. Unknown translations remain unresolved. */
function skillQualityModifiers(statSet: JsonRecord | undefined, quality: number, skillId: string):
  { complete: boolean; modifiers: Poe2Modifier[] } {
  if (quality === 0) return { complete: true, modifiers: [] };
  if (!statSet || !Array.isArray(statSet.qualityLines)) return { complete: false, modifiers: [] };
  const modifiers: Poe2Modifier[] = [];
  let complete = true;
  const rules: Record<string, readonly [Poe2Stat, Poe2Modifier['kind'], string]> = {
    'active_skill_cast_speed_+%_final': ['castSpeed', 'MORE', 'more Cast Speed'],
    'base_cast_speed_+%': ['castSpeed', 'INC', 'increased Cast Speed'],
    'attack_speed_+%': ['attackSpeed', 'INC', 'increased Attack Speed'],
    'active_skill_critical_strike_chance_+%_final': ['critChance', 'MORE', 'more Critical Hit Chance'],
  };
  for (const [index, value] of statSet.qualityLines.entries()) {
    const line = record(value);
    const ids = Array.isArray(line?.sourceIds) ? line.sourceIds : [];
    const id = ids.length === 1 && typeof ids[0] === 'string' ? ids[0] : undefined;
    const rule = id ? rules[id] : undefined;
    const raw = id ? finite(record(line?.valuesById)?.[id]) : undefined;
    const text = stringValue(line?.text);
    if (id && rule && raw !== undefined && text?.toLowerCase() ===
        `{${id}}% ${rule[2]}`.toLowerCase()) {
      modifiers.push({ ...makeModifier(`quality:${skillId}:${index}`, rule[0], rule[1], Math.trunc(raw * quality / 1000)),
        scope: 'global', skillId });
    } else if (!qualityOutsideHitAndReservation({ qualityLines: [value] })) complete = false;
  }
  return { complete, modifiers };
}

function adaptSkills(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  activeWeaponSet: number,
): Poe2CalculationInput['skill'] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const roots = dataRows(data?.skills, ['gems']);
  // Persistent skill effects may alter the selected hit even when the group
  // is not selected. Keep unmodeled buffs out of eligible offence results.
  for (const [index, group] of groups.entries()) {
    if (group.enabled === false || (finite(group.weaponSet) ?? 1) !== activeWeaponSet) continue;
    const gem = roots.find(row => row.id === stringValue(group.skillId));
    const defs = Array.isArray(gem?.skillDefinitions)
      ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requested = stringValue(group.skillDefinitionId);
    const def = requested ? defs.find(row => row.id === requested)
      : defs.find(row => row.primary === true) ?? (defs.length === 1 ? defs[0] : undefined);
    const types = Array.isArray(def?.types) ? def.types : [];
    if (gem?.gemType !== 'spirit' && !types.some(type => ['Persistent', 'HasReservation', 'OngoingSkill'].includes(String(type)))) continue;
    const sets = Array.isArray(def?.statSets) ? def.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(group.statSetId), finite(group.skillPart));
    const level = finite(group.level);
    const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === level) : undefined;
    const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
      ...(Array.isArray(row?.statLines) ? row.statLines : []),
      ...(Number(group.quality) > 0 && Array.isArray(set?.qualityLines) ? set.qualityLines : [])];
    const domains = new Set<Poe2IssueDomain>();
    let unknownScope = false;
    for (const line of lines.map(record)) {
      const text = stringValue(line?.text) ?? '';
      const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.join(' ') : '';
      const terms = text + ' ' + ids.replaceAll('_', ' ');
      // These source effects trigger secondary hits or apply Withered. They
      // do not change the reservation cost of the persistent skill itself.
      if (/^(?:display_herald_of_ice_behaviour|herald_of_thunder_storm_max_hits|skill_withering_presence_frequency_ms|herald_of_ash_overkill_threshold_%)$/.test(ids)) {
        domains.add('offence');
        continue;
      }
      if (/\b(?:damage|critical|accuracy|attack speed|cast speed)\b/i.test(terms)) domains.add('offence');
      if (/\bstrength\b/i.test(terms)) domains.add('strength');
      if (/\bdexterity\b/i.test(terms)) domains.add('dexterity');
      if (/\bintelligence\b/i.test(terms)) domains.add('intelligence');
      if (/\battributes?\b/i.test(terms)) {
        domains.add('strength'); domains.add('dexterity'); domains.add('intelligence');
      }
      if (/\blife\b/i.test(terms)) domains.add('life');
      if (/\bmana\b/i.test(terms)) domains.add('mana');
      if (/\bspirit\b/i.test(terms)) domains.add('spirit');
      if (/\barmou?r\b/i.test(terms)) domains.add('armour');
      if (/\bevasion\b/i.test(terms)) domains.add('evasion');
      if (/\benergy shield\b/i.test(terms)) domains.add('energyShield');
      if (/\bresistances?\b/i.test(terms)) domains.add('resistance');
      if (!/\b(?:damage|critical|accuracy|attack speed|cast speed|strength|dexterity|intelligence|attributes?|life|mana|spirit|armou?r|evasion|energy shield|resistances?)\b/i.test(terms) &&
          !/^(?:base_skill_effect_duration|active_skill_base_area_of_effect_radius|global_knockback)$/.test(ids))
        unknownScope = true;
    }
    const linkedSupports = Array.isArray(group.supports) && group.supports.some(supportId =>
      record(record(group.supportMetadata)?.[String(supportId)])?.enabled !== false);
    if (domains.size || unknownScope || linkedSupports || !set || !row) {
      const effect = `Persistent skill ${stringValue(gem?.name) ?? stringValue(group.skillId) ?? index} has unresolved effects.`;
      addSource(sources, `persistent-effects:${stringValue(group.groupId) ?? index}`, 'skill', [], [],
        [{ effect, domains: unknownScope || linkedSupports || !set || !row ? [] : [...domains] }]);
    }
  }
  const selected = groups.find(row => row.selected === true && (row.weaponSet === undefined || row.weaponSet === activeWeaponSet));
  if (!selected) {
    if (groups.length) warnings.push('No skill group is selected for the active weapon set.');
    return undefined;
  }
  if (selected.enabled === false) {
    warnings.push('The selected skill group is disabled.');
    return undefined;
  }
  const id = stringValue(selected.skillId) ?? stringValue(selected.id) ?? '';
  const definitions = skillDefinitions(data);
  const definition = definitions.get(id);
  const weapon = selectedWeaponItems(build, activeWeaponSet).find(([slot]) => slot === 'main-hand')?.[1] ??
    record(record(characterClasses(data).find(row => row.name === build.className)?.baseStats)?.unarmed);
  const characterStats = record(build.baseStats) ?? record(build.stats) ?? {};
  const unsupported: string[] = [];
  const gemDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requestedDefinition = stringValue(selected.skillDefinitionId);
  const selectedDefinition = requestedDefinition ? gemDefinitions.find(row => row.id === requestedDefinition)
    : gemDefinitions.find(row => row.primary === true) ?? (gemDefinitions.length === 1 ? gemDefinitions[0] : undefined);
  let qualityModifiers: Poe2Modifier[] = [];
  if (definition) {
    const quality = finite(selected.quality);
    if (quality === undefined || !Number.isInteger(quality) || quality < 0) {
      unsupported.push('Selected skill quality is missing or invalid; quality effects are unresolved.');
    } else {
      const set = Array.isArray(selectedDefinition?.statSets)
        ? resolveStatSet(selectedDefinition.statSets.map(record).filter((row): row is JsonRecord => !!row),
          stringValue(selected.statSetId), finite(selected.skillPart))
        : undefined;
      const result = skillQualityModifiers(set, quality, id);
      qualityModifiers = result.modifiers;
      if (!result.complete) unsupported.push('Selected skill quality effects are not normalized.');
    }
  }
  if (qualityModifiers.length) addSource(sources, `quality:${id}`, 'skill', qualityModifiers, []);
  const singleWeapon = singleWeaponForProfile(selectedWeaponItems(build, activeWeaponSet), data);
  const gemBonus = equippedGemLevelBonus(build, activeWeaponSet, selectedDefinition,
    record(definition?.requirementWeights));
  if (!gemBonus.known) unsupported.push('Equipped skill level modifiers or their skill applicability are unresolved.');
  const savedLevel = finite(selected.level);
  const effectiveSelected = savedLevel === undefined || !gemBonus.known ? selected :
    { ...selected, level: savedLevel + gemBonus.bonus };
  const skill = skillInput(effectiveSelected, definition, weapon, characterStats, data, unsupported, singleWeapon);
  if (!definition && !record(selected.calculation)) unsupported.push(`Selected skill ${id || '(missing ID)'} is absent from the loaded skill snapshot.`);
  if (!skill && !unsupported.length) unsupported.push(`No normalized base damage and action time are available for ${stringValue(selected.name) ?? id}; offence is suppressed.`);
  const supportIds = Array.isArray(selected.supports)
    ? selected.supports.filter((support): support is string => typeof support === 'string')
    : [];
  const verifiedSupports = new Set<string>();
  const activeGem = roots.find(row => row.id === id);
  const activeSkillDefinitions = Array.isArray(activeGem?.skillDefinitions)
    ? activeGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const activeDefinition = requestedDefinition
    ? activeSkillDefinitions.find(row => row.id === requestedDefinition)
    : activeSkillDefinitions.find(row => row.primary === true) ?? activeSkillDefinitions[0];
  const types = Array.isArray(activeDefinition?.types)
    ? activeDefinition!.types.filter((type): type is string => typeof type === 'string') : [];
  for (const supportId of supportIds) {
    const metadata = record(record(selected.supportMetadata)?.[supportId]);
    if (metadata?.enabled === false) continue;
    if (metadata?.verified === false) { unsupported.push(`Support ${supportId} compatibility is unverified; its effects are not calculated.`); continue; }
    const support = definitions.get(supportId);
    if (!support) {
      unsupported.push(`Support ${supportId} is not present in the loaded gem snapshot.`);
      continue;
    }
    if (metadata?.level === undefined || !Number.isInteger(metadata.level) || Number(metadata.level) < 1) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} has no selected level; no level fallback was used.`);
      continue;
    }
    const supportQuality = finite(metadata.quality);
    if (supportQuality === undefined || !Number.isInteger(supportQuality) || supportQuality < 0) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality is missing or invalid.`);
    }
    const root = roots.find(row => row.id === supportId);
    const supportDef = (Array.isArray(root?.skillDefinitions) ? root!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [])
      .find(row => record(row.supportRules) !== undefined) ??
      (Array.isArray(root?.skillDefinitions) ? record(root!.skillDefinitions[0]) : undefined);
    if (!root || !supportDef || !activeGem) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} eligibility is not source-resolved.`);
      continue;
    }
    const knownSkillTypes = Array.isArray(record(data?.skills)?.skillTypes)
      ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
    const compatibility = supportCompatibility(activeGem as unknown as SkillGem, root as unknown as SkillGem, knownSkillTypes);
    if (compatibility.state !== 'eligible') {
      unsupported.push(`${stringValue(support.name) ?? supportId}: ${compatibility.message}`);
      continue;
    }
    const supportSets = Array.isArray(supportDef?.statSets)
      ? supportDef!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requestedSupportSet = stringValue(metadata.statSetId);
    const supportSet = requestedSupportSet ? supportSets.find(row => row.id === requestedSupportSet)
      : supportSets.length === 1 ? supportSets[0] : undefined;
    if (!supportSet) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} stat set is missing or ambiguous.`);
      continue;
    }
    const supportQualityResult = skillQualityModifiers(supportSet, supportQuality ?? 0, id);
    if (!supportQualityResult.complete) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality effects are not normalized.`);
    }
    const supportLevels = Array.isArray(supportSet?.levels)
      ? supportSet!.levels.map(record).filter((row): row is JsonRecord => !!row) : [];
    const supportLevel = supportLevels.find(row => row.level === metadata.level);
    if (!supportLevel) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} is absent from its pinned stat set.`);
      continue;
    }
    const staticLines = Array.isArray(supportSet?.staticLines) ? supportSet.staticLines : [];
    const levelLines = Array.isArray(supportLevel.statLines) ? supportLevel.statLines : [];
    const supportLines = [...staticLines, ...levelLines];
    const supportMods = supportLines.flatMap((lineValue, index) => {
      const text = stringValue(record(lineValue)?.text);
      if (!text) return [];
      // Only source-reviewed effects may contribute to the calculation.
      if (!reviewedSupportLine(lineValue)) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      const sourceId = (record(lineValue)?.sourceIds as string[])[0]!;
      if (reviewedSupportEffects[sourceId] === 'movement-only') return [];
      const effect = supportEffectText(text);
      // PoB2 distinguishes support compatibility from modifier flags. The
      // Heavy Swing support is link-compatible with Skewer, but its
      // ModFlag.Melee physical bonus does not affect the Travel hit; its
      // Attack speed penalty still applies to attacks.
      if (/\bMelee Physical Damage\b/i.test(effect) && types.includes('Travel')) return [];
      const parsed = parseSupportEffect(text, `support:${supportId}:level:${metadata.level}:${index}`, sourceId);
      if (!parsed.length) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      return parsed.map(modifier => ({ ...modifier, skillId: id }));
    });
    if (supportLines.length > 0 && supportLines.every(reviewedSupportLine)) verifiedSupports.add(supportId);
    supportMods.push(...supportQualityResult.modifiers.map(mod => ({ ...mod, skillId: id, id: `support:${supportId}:${mod.id}` })));
    if (supportMods.length) addSource(sources, `support:${supportId}`, 'skill', supportMods, []);
    else if (!supportLines.every(reviewedSupportLine)) unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} has no normalized supported hit effect.`);
    if (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.includes(id)) {
      unsupported.push(`${stringValue(support.name) ?? supportId} is marked incompatible with ${stringValue(selected.name) ?? id}.`);
    }
  }
  // These errors arise only from the hit/activation resolver. Reservation
  // resolves its own selected stat set and cost independently below.
  const hitOnly = (effect: string) => /^Selected level \d+ has no normalized hit damage range\.$/.test(effect) ||
    /^Selected (?:attack has no resolved weapon attack time|spell has no pinned cast time)\.$/.test(effect);
  const hitIssues: Poe2UnsupportedIssue[] = unsupported.filter(hitOnly)
    .map(effect => ({ effect, domains: ['offence'] }));
  addSource(sources, `skill:${id || 'selected'}`, 'skill', [], unsupported.filter(effect => !hitOnly(effect)), hitIssues);
  const enabledSupportIds = supportIds.filter(supportId => record(record(selected.supportMetadata)?.[supportId])?.enabled !== false);
  return skill ? { ...skill, supportMechanicsVerified: new Set(enabledSupportIds).size === enabledSupportIds.length &&
    enabledSupportIds.every(id => verifiedSupports.has(id)) } : skill;
}

export function reservationGroupsForBuild(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  activeWeaponSet: number,
): Poe2ReservationGroupInput[] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => !!row) : [];
  const gems = dataRows(data?.skills, ['gems']);
  const knownTypes = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  return groups.filter(group => (finite(group.weaponSet) ?? 1) === activeWeaponSet).map((group, index) => {
    const skillId = stringValue(group.skillId) ?? stringValue(group.id) ?? '';
    const gem = gems.find(row => row.id === skillId);
    const skillDefinitions = Array.isArray(gem?.skillDefinitions)
      ? gem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const selectedDefinition = stringValue(group.skillDefinitionId);
    const primary = selectedDefinition ? skillDefinitions.find(row => row.id === selectedDefinition)
      : skillDefinitions.find(row => row.primary === true) ?? (skillDefinitions.length === 1 ? skillDefinitions[0] : undefined);
    const isPersistent = gem
      ? gem.gemType === 'spirit' || (primary ? [primary] : skillDefinitions).some(row =>
        (Array.isArray(row.types) && row.types.some(type => typeof type === 'string' &&
          /^(?:Persistent|HasReservation|OngoingSkill)$/i.test(type))) ||
        (Array.isArray(row.statSets) && row.statSets.some(set => {
          const levels = record(set)?.levels;
          return Array.isArray(levels) && levels.some(level => record(record(level)?.reservations)?.spirit !== undefined);
        })))
      : group.enabled !== false && !record(group.calculation);
    if (!isPersistent) return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`, level: Math.max(1, Math.trunc(finite(group.level) ?? 1)),
      weaponSet: activeWeaponSet, enabled: group.enabled !== false, persistent: false,
    };
    const savedLevel = finite(group.level);
    const gemBonus = equippedGemLevelBonus(build, activeWeaponSet, primary, record(gem?.requirementWeights));
    const level = savedLevel === undefined || !gemBonus.known ? undefined : savedLevel + gemBonus.bonus;
    const validLevel = level !== undefined && Number.isInteger(level) && level >= 1 ? level : 1;
    const unresolved: string[] = [];
    if (!gem || !primary) unresolved.push(`Gem ${skillId || '(missing ID)'} is absent from the pinned skill data.`);
    if (level === undefined || !Number.isInteger(level) || level < 1) unresolved.push('Selected persistent skill level is missing or invalid.');
    const statSets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const part = finite(group.skillPart);
    const setId = stringValue(group.statSetId);
    const selectedSet = setId ? statSets.find(row => row.id === setId)
      : part !== undefined && Number.isInteger(part) && part >= 1 ? statSets[part - 1]
        : statSets.length === 1 ? statSets[0] : undefined;
    if (!selectedSet || (setId && part !== undefined && statSets[part - 1] !== selectedSet)) {
      unresolved.push('Selected persistent skill stat set or part is missing, ambiguous, or inconsistent.');
    }
    const quality = finite(group.quality);
    if (quality === undefined || !Number.isInteger(quality) || quality < 0 ||
        (quality > 0 && !qualityOutsideHitAndReservation(selectedSet))) {
      unresolved.push('Persistent skill quality is missing, invalid, or not normalized.');
    }
    const levelRows = Array.isArray(selectedSet?.levels)
      ? selectedSet.levels.map(record).filter((row): row is JsonRecord => !!row) : [];
    const levelRow = levelRows.find(row => row.level === validLevel && record(row.reservations)?.spirit !== undefined);
    const baseSpirit = finite(record(levelRow?.reservations)?.spirit);
    if (baseSpirit === undefined) unresolved.push(`Level ${validLevel} Spirit reservation is unavailable in the selected gem stat set.`);
    const skillReservationLines = [
      ...(Array.isArray(selectedSet?.staticLines) ? selectedSet.staticLines : []),
      ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : []),
    ];
    for (const line of skillReservationLines) {
      const text = stringValue(record(line)?.text) ?? '';
      if (/spirit|reserv(?:e|es|ation)/i.test(text)) {
        unresolved.push(`Unresolved skill reservation effect: ${text}`);
      }
    }
    const supportRows = Array.isArray(group.supports) ? group.supports.filter((value): value is string => typeof value === 'string') : [];
    const metadata = record(group.supportMetadata) ?? {};
    const supports = supportRows.flatMap(supportId => {
      const meta = record(metadata[supportId]);
      if (meta?.enabled === false) return [];
      const supportGem = gems.find(row => row.id === supportId);
      const supportDefinitions = Array.isArray(supportGem?.skillDefinitions)
        ? supportGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportDefinition = supportDefinitions.find(row => record(row.supportRules)) ?? supportDefinitions[0];
      const supportLevel = finite(meta?.level);
      const supportIssues: string[] = [];
      const quality = finite(meta?.quality);
      if (quality === undefined || !Number.isInteger(quality) || quality < 0) {
        supportIssues.push('Support quality is missing, invalid, or not normalized.');
      }
      if (!supportGem || !supportDefinition) supportIssues.push('Support source data is unavailable.');
      if (supportLevel === undefined || !Number.isInteger(supportLevel) || supportLevel < 1) {
        supportIssues.push('Support level is unspecified.');
      }
      if (supportGem && gem) {
        const compatibility = supportCompatibility(gem as unknown as SkillGem, supportGem as unknown as SkillGem, knownTypes);
        if (compatibility.state !== 'eligible') supportIssues.push(compatibility.message);
      }
      const supportStatSets = Array.isArray(supportDefinition?.statSets)
        ? supportDefinition!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
      const requestedSupportSet = stringValue(meta?.statSetId);
      const supportStatSet = requestedSupportSet ? supportStatSets.find(row => row.id === requestedSupportSet)
        : supportStatSets.length === 1 ? supportStatSets[0] : undefined;
      if (quality !== undefined && quality > 0 && !qualityOutsideHitAndReservation(supportStatSet)) {
        supportIssues.push('Support quality reservation effects are not normalized.');
      }
      if (!supportStatSet) supportIssues.push('Support stat set is missing or ambiguous.');
      const supportLevelRow = Array.isArray(supportStatSet?.levels)
        ? supportStatSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      if (supportLevel !== undefined && !supportLevelRow) supportIssues.push(`Level ${supportLevel} data is unavailable.`);
      const staticCostMultiplier = finite(record(supportDefinition?.supportRules)?.costMultiplier);
      let addedSpirit: number | undefined;
      // Source costMultiplier is a percentage (100 is neutral), and the
      // generic cost field does not establish applicability to Spirit.
      let multiplier: number | undefined;
      if (staticCostMultiplier === undefined) supportIssues.push('Support cost multiplier data is unavailable.');
      else if (staticCostMultiplier !== 100) supportIssues.push('Support cost multiplier applicability to Spirit is unresolved.');
      const reservationLines = [
        ...(Array.isArray(supportStatSet?.staticLines) ? supportStatSet.staticLines : []),
        ...(Array.isArray(supportLevelRow?.statLines) ? supportLevelRow.statLines : []),
      ];
      for (const lineValue of reservationLines) {
        const text = stringValue(record(lineValue)?.text) ?? '';
        if (/reserv(?:e|es|ation).*\b(?:life|mana)\b|\b(?:life|mana)\b.*reserv/i.test(text.replace(/\\n|\n/g, ' '))) {
          supportIssues.push(`Unresolved resource reservation effect: ${text}`);
          continue;
        }
        const flat = text.match(/(?:Supported Skills )?(?:reserve|require) (\d+(?:\.\d+)?) additional Spirit/i);
        const more = text.match(/(?:Supported Skills )?(?:reserve|require) (\d+(?:\.\d+)?)% more Spirit/i);
        if (flat) addedSpirit = (addedSpirit ?? 0) + Number(flat[1]);
        else if (more) multiplier = (multiplier ?? 1) * (1 + Number(more[1]) / 100);
        else if (/spirit|reservation/i.test(text)) supportIssues.push(`Unresolved reservation effect: ${text}`);
      }
      return [{ id: supportId, ...(supportLevel !== undefined ? { level: supportLevel } : {}),
        ...(addedSpirit !== undefined ? { addedSpirit } : {}),
        ...(multiplier !== undefined ? { multiplier } : {}), ...(supportIssues.length ? { unresolved: supportIssues } : {}) }];
    });
    return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`,
      ...(stringValue(group.name) ? { name: stringValue(group.name) } : {}),
      level: validLevel,
      ...(stringValue(selectedSet?.id) ? { statSetId: stringValue(selectedSet?.id) } : {}),
      ...(part !== undefined ? { partId: String(part) } : {}),
      weaponSet: activeWeaponSet,
      enabled: group.enabled !== false,
      persistent: true,
      ...(baseSpirit !== undefined ? { baseSpirit } : {}),
      ...(supports.length ? { supports } : {}),
      ...(unresolved.length ? { unresolved } : {}),
    };
  });
}

function selectedBowContext(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number):
  SelectedSkillContext | undefined {
  const selected = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).find(row =>
    row?.selected === true && (row.weaponSet === undefined || row.weaponSet === weaponSet)) : undefined;
  const id = stringValue(selected?.skillId) ?? stringValue(selected?.id);
  if (!id) return undefined;
  const gem = dataRows(data?.skills, ['gems']).find(row => row.id === id);
  const definitions = Array.isArray(gem?.skillDefinitions)
    ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requested = stringValue(selected?.skillDefinitionId);
  const definition = requested ? definitions.find(row => row.id === requested)
    : definitions.find(row => row.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
  const types = Array.isArray(definition?.types) ? definition.types : [];
  if (!types.includes('Attack') && !types.includes('Spell')) return undefined;
  // A mixed delivery may contain both a projectile/melee hit and an area
  // component. Its damage flag cannot be inferred from the gem tag alone.
  const mixed = types.some(type => ['Area', 'Duration', 'Travel', 'Minion', 'Totem', 'DamageOverTime', 'Channel'].includes(String(type)));
  const mainHand = selectedWeaponItems(build, weaponSet).find(([slot]) => slot === 'main-hand')?.[1];
  const baseId = stringValue(mainHand?.baseId) ?? stringValue(mainHand?.itemId) ?? stringValue(mainHand?.id) ?? '';
  const base = lookupRows(data?.items, ['bases'], baseId);
  const tags = Array.isArray(base?.tags) ? base.tags : [];
  const weaponHands = types.includes('Attack') && !types.includes('Unarmed')
    ? tags.includes('onehand') ? 1 : tags.includes('twohand') ? 2 : undefined
    : undefined;
  const weaponClass = weaponHands
    ? ['flail', 'bow', 'spear', 'sword', 'dagger', 'crossbow', 'axe'].find(name => tags.includes(name))
    : undefined;
  const meleeWeapon = weaponHands !== undefined && /^(?:One Hand|Two Hand) (?:Sword|Axe|Mace)$|^(?:Spear|Dagger|Claw|Warstaff|Flail|Staff)$/.test(String(base?.itemClass ?? ''));
  const attackArea = !types.includes('Attack') || !types.includes('Area') ? false
    : types.some(type => ['Melee', 'Projectile', 'Travel', 'Duration', 'Minion', 'Totem', 'Channel', 'DamageOverTime'].includes(String(type)))
      ? undefined : true;
  return { id, bow: types.includes('Bow'),
    ...(attackArea !== undefined ? { attackArea } : {}),
    ...(weaponHands ? { weaponHands } : {}),
    ...(weaponClass ? { weaponClass: weaponClass + 's' } : {}),
    ...(meleeWeapon ? { meleeWeapon } : {}),
    melee: types.includes('Melee') ? mixed || types.includes('Projectile') ? undefined : true : false,
    projectile: types.includes('Projectile') ? mixed || types.includes('Melee') ? undefined : true : false };
}

/** Build a calculation input from the game-scoped UI state and pinned PoE2 data snapshots. */
export function adaptPoe2Build(
  rawBuild: Record<string, unknown>,
  data?: Poe2CalculationData,
  incomingHit?: { damage: Partial<Record<Poe2DamageType, number>> },
): Poe2CalculationInput {
  const build = rawBuild as Poe2CalculationBuild;
  const requestedWeaponSet = build.weaponSet;
  const activeWeaponSet = (requestedWeaponSet === 2 || requestedWeaponSet === 3) &&
    weaponSetsFor(build as unknown as Build).includes(requestedWeaponSet) ? requestedWeaponSet : 1;
  const sources: Poe2ModifierSource[] = [];
  const warnings: string[] = [];
  const { pools: suppliedPools, baseResistances } = poolValues(build);
  const equipment = record(build.equipment) ?? {};
  const activeWeapons = selectedWeaponItems(build, activeWeaponSet);
  const bowContext = selectedBowContext(build, data, activeWeaponSet);
  for (const [slot, itemValue] of Object.entries(equipment)) {
    const item = record(itemValue);
    if (item && (!['main-hand', 'off-hand'].includes(slot) || !activeWeapons.some(([activeSlot]) => activeSlot === slot))) {
      addItemSource(sources, `equipment:${slot}`, item, data, undefined, bowContext);
    }
  }
  for (const [slot, item] of activeWeapons) {
    addItemSource(sources, `weapon-set-${activeWeaponSet}:${slot}`, item, data, activeWeaponSet, bowContext);
  }
  adaptTree(build, data, sources, warnings, activeWeaponSet, bowContext);
  const skill = adaptSkills(build, data, sources, warnings, activeWeaponSet);
  const character = characterInput(build, data);
  if (!character.baseAttributes || !Object.keys(character.baseAttributes).length ||
      character.baseLife === undefined || character.baseMana === undefined) {
    warnings.push('Pinned class base data for Strength, Dexterity, Intelligence, Life, Mana, and Accuracy is incomplete.');
  }
  const calculation = record(build.calculation) ?? {};
  const campaignRewards = record(calculation.campaignRewards);
  validatePoe2CampaignRewardState(campaignRewards);
  const resistancePenalty = numberFrom(calculation, ['resistancePenalty']) ?? numberFrom(build, ['resistancePenalty']);
  const enemy = record(calculation.enemy) ?? {};
  const enemyResistances = record(enemy.resistances) ?? {};
  const enemyInput = {
    ...(numberFrom(enemy, ['distanceMeters', 'distance']) !== undefined
      ? { distanceMeters: numberFrom(enemy, ['distanceMeters', 'distance']) } : {}),
    ...(numberFrom(enemy, ['accuracy']) !== undefined ? { accuracy: numberFrom(enemy, ['accuracy']) } : {}),
    ...(numberFrom(enemy, ['evasion']) !== undefined ? { evasion: numberFrom(enemy, ['evasion']) } : {}),
    resistances: Object.fromEntries(['fire', 'cold', 'lightning', 'chaos'].flatMap(type => {
      const value = finite(enemyResistances[type]);
      return value === undefined ? [] : [[type, value]];
    })),
  };
  if (warnings.length) addSource(sources, 'calculation:adapter', 'configuration', [], warnings);
  return {
    version: 1,
    ruleset: poe2Rules.id,
    sources,
    weaponSet: activeWeaponSet,
    pools: suppliedPools,
    character,
    ...(campaignRewards ? { campaignRewards: campaignRewards as Poe2CampaignRewardState } : {}),
    equipment: requirementsForBuild(build, data, activeWeaponSet),
    reservationGroups: reservationGroupsForBuild(build, data, activeWeaponSet),
    resistances: baseResistances,
    ...(resistancePenalty !== undefined ? { resistancePenalty } : {}),
    ...(Object.keys(enemyInput.resistances).length || enemyInput.accuracy !== undefined || enemyInput.evasion !== undefined
      ? { enemy: enemyInput } : {}),
    ...(skill ? { skill } : {}),
    ...(incomingHit ? { incomingHit } : {}),
  };
}

export function calculatePoe2Build(
  build: Record<string, unknown>,
  data?: Poe2CalculationData,
  incomingHit?: { damage: Partial<Record<Poe2DamageType, number>> },
): Poe2CalculationResult {
  return evaluatePoe2(adaptPoe2Build(build, data, incomingHit)).result;
}

export type { Poe2CalculationResult };
