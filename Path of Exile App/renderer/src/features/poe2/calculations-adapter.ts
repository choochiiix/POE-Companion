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

/** Translate only simple, unambiguous source lines; everything else is reported. */
export function parsePoe2StatLine(text: string, id: string): Poe2Modifier[] {
  const line = text.trim().replace(/\[([^\]|]+)\]/g, '$1').replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const value = '([+-]?\\d+(?:\\.\\d+)?)';
  const flat = line.match(new RegExp(`^${value}\\s+(?:to\\s+)?(Maximum )?(Life|Mana|Spirit|Energy Shield|Armour|Armor|Evasion|Ward|Strength|Dexterity|Intelligence|Accuracy Rating)$`, 'i'));
  if (flat) {
    const key = flat[3]!.toLowerCase().replaceAll(' ', '');
    const stat = normalizeStat(key === 'energyshield' ? 'energyShield' : key === 'accuracyrating' ? 'accuracy' : key);
    return stat ? [makeModifier(id, stat, 'BASE', Number(flat[1]))] : [];
  }

  const allElements = line.match(/^([+-]?\d+)% to all (maximum )?elemental resistances$/i);
  if (allElements) {
    return ['fire', 'cold', 'lightning'].map(element => {
      const stat = normalizeStat(element + (allElements[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(id + ':' + element, stat, 'BASE', Number(allElements[1]));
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
    'evasion rating and energy shield': ['evasion', 'energyShield'], ward: ['ward'],
    'attack speed': ['attackSpeed'], 'cast speed': ['castSpeed'], 'action speed': ['actionSpeed'],
    'attack and cast speed': ['attackSpeed', 'castSpeed'], 'critical hit chance': ['critChance'],
    'critical strike chance': ['critChance'], 'accuracy rating': ['accuracy'],
    damage: ['damage'], 'attack damage': ['attackDamage'], 'spell damage': ['spellDamage'],
    'elemental damage': ['elementalDamage'], 'physical damage': ['physicalDamage'],
    'melee physical damage': ['physicalDamage'],
    'fire damage': ['fireDamage'], 'cold damage': ['coldDamage'],
    'lightning damage': ['lightningDamage'], 'chaos damage': ['chaosDamage'],
  };
  const candidates = Object.hasOwn(simple, description) ? simple[description]! : [];
  return candidates.map((stat, index) => makeModifier(`${id}:${index}`, stat, kind, modifierValue));
}

function normalizedModifiers(value: unknown, sourceId: string, unsupported: string[]): Poe2Modifier[] {
  if (!Array.isArray(value)) return [];
  const modifiers: Poe2Modifier[] = [];
  for (const [index, rowValue] of value.entries()) {
    const row = record(rowValue);
    const stat = normalizeStat(row?.stat);
    const kind = row?.kind;
    const amount = finite(row?.value);
    const id = stringValue(row?.id) ?? `${sourceId}:${index}`;
    if (!row || !stat || !['BASE', 'INC', 'MORE'].includes(String(kind)) || amount === undefined) {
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

function addLineModifiers(
  target: Poe2Modifier[],
  unsupported: string[],
  value: unknown,
  sourceId: string,
): void {
  const values = lines(value);
  for (const [index, text] of values.entries()) {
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
    ward: ['ward'],
  };
  for (const [pool, keys] of Object.entries(fields)) {
    const value = numberFrom(source, keys);
    if (value !== undefined && value >= 0) output[pool as Poe2Pool] = value;
  }
  return output;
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

function addSource(
  sources: Poe2ModifierSource[],
  id: string,
  kind: Poe2ModifierSource['kind'],
  modifiers: Poe2Modifier[],
  unsupported: string[],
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
  sources.push({ id, kind, modifiers: unique, ...(unsupported.length ? { unsupported } : {}) });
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
  const slotAliases: Record<string, readonly string[]> = {
    helmet: ['helmet'], 'body-armour': ['body-armour'], gloves: ['gloves'], boots: ['boots'], belt: ['belt'],
    amulet: ['amulet'], 'ring-one': ['ring-one', 'ring-two'], 'ring-two': ['ring-one', 'ring-two'],
    'main-hand': ['main-hand', 'off-hand'], 'off-hand': ['off-hand'],
  };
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
      : slotAliases[slot];
    const allowed = Array.isArray(item.allowedSlots) ? item.allowedSlots.filter((value): value is string => typeof value === 'string')
      : Array.isArray(base?.allowedSlots) ? base!.allowedSlots as string[] : classSlots;
    return {
      sourceId: weaponSet === undefined ? `equipment:${slot}` : `weapon-set-${weaponSet}:${slot}`,
      ...(id ? { itemId: id } : {}), slot,
      ...(weaponSet !== undefined ? { weaponSet } : {}),
      ...(numberFrom(requirements, ['level']) !== undefined ? { requiredLevel: numberFrom(requirements, ['level']) } : {}),
      ...(attributes ? { requiredAttributes: attributes } : {}),
      ...(allowed ? { allowedSlots: allowed } : {}),
      requirementsKnown: requirements !== undefined,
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
    const primary = defs.find(row => row.primary === true) ?? defs[0];
    const part = finite(group.skillPart);
    const sets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = sets[part === undefined ? 0 : Math.trunc(part) - 1];
    const level = finite(group.level);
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
      const supportSet = Array.isArray(supportDef?.statSets)
        ? supportDef!.statSets.map(record).find(row => !!row) : undefined;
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
): void {
  const unsupported: string[] = [];
  const modifiers = normalizedModifiers(item.modifiers, sourceId, unsupported);
  const weaponItem = weaponSet !== undefined;
  const splitModLines = item.implicit !== undefined || item.explicit !== undefined ||
    item.implicitMods !== undefined || item.explicitMods !== undefined;
  const lineFields = ['implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
  if (!splitModLines) lineFields.unshift('modifiers');
  for (const field of lineFields) {
    const sourceLines = weaponItem ? lines(item[field]).filter(line => !/^Adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i.test(line)) : item[field];
    addLineModifiers(modifiers, unsupported, sourceLines, `${sourceId}:${field}`);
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
  const baseStats = itemBaseStats(item, data);
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const structuredLocalPoolRolls = itemLines.flatMap(line => (line.stats ?? []).flatMap(stat => {
    const single: Record<string, Poe2Pool> = {
      'local_armour_+%': 'armour', 'local_evasion_rating_+%': 'evasion', 'local_energy_shield_+%': 'energyShield',
    };
    if (single[stat.id]) return [{ stat: single[stat.id]!, kind: 'INC', value: stat.value }];
    const combined = stat.id.match(/^local_(?:armour|evasion)(?:_and_(?:armour|evasion|energy_shield))+(?:_rating)?_\+%$/);
    if (!combined) return [];
    return [...new Set(stat.id.match(/armour|evasion|energy_shield/g) ?? [])].map(pool => ({
      stat: (pool === 'energy_shield' ? 'energyShield' : pool) as Poe2Pool, kind: 'INC', value: stat.value,
    }));
  }));
  const textualLocalPoolRolls = itemLines.flatMap(line => {
    const match = line.text.match(/^(\d+(?:\.\d+)?)% increased (Armour|Armor|Evasion(?: Rating)?|Energy Shield)$/i);
    if (!match) return [];
    const label = match[2]!.toLowerCase();
    const stat = label.includes('armour') || label === 'armor' ? 'armour'
      : label.startsWith('evasion') ? 'evasion' : 'energyShield';
    return [{ stat, kind: 'INC' as const, value: Number(match[1]) }];
  });
  const localPoolModifiers = modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield'].includes(modifier.stat) && modifier.scope !== 'global' &&
    !structuredLocalPoolRolls.some(row => row.stat === modifier.stat && row.kind === modifier.kind && row.value === modifier.value) &&
    !textualLocalPoolRolls.some(row => row.stat === modifier.stat && row.kind === modifier.kind && row.value === modifier.value));
  const localLines = itemLines.filter(line => line.stats?.some(stat => /^local_(?:armour|evasion|energy_shield|physical|fire|cold|lightning|chaos)/.test(stat.id)) ||
    /^(?:Adds \d+ to \d+ (?:Physical|Fire|Cold|Lightning|Chaos) Damage|\d+% increased (?:Armour|Armor|Evasion|Energy Shield|Physical Damage))$/i.test(line.text) ||
    (weaponItem && /^\+\d+(?:\.\d+)? to Accuracy Rating$/i.test(line.text)));
  const resolved = resolvePoe2Item({
    sourceId,
    slot: sourceId.split(':').at(-1) ?? 'unknown',
    ...(weaponSet !== undefined ? { weaponSet } : {}),
    itemId: stringValue(item.itemId) ?? stringValue(item.id),
    baseId: stringValue(item.baseId),
    alreadyRolled: item.alreadyRolled === true || item.rolled === true || record(item.weapon)?.alreadyRolled === true,
    baseStats: baseStats as Readonly<Record<string, unknown>>,
    modifiers: localPoolModifiers.map(modifier => ({ ...modifier, scope: 'local' as const })),
    explicit: localLines,
  });
  unsupported.push(...resolved.diagnostics);
  const resolvedProperties: Poe2Modifier[] = Object.entries(resolved.properties).flatMap(([pool, value]) =>
    value === undefined ? [] : [makeModifier(`${sourceId}:resolved:${pool}`, pool as Poe2Pool, 'BASE', value)]);
  const localPropertyIds = new Set(modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield'].includes(modifier.stat) && modifier.scope !== 'global')
    .map(modifier => modifier.id));
  const effectiveModifiers = modifiers.filter(modifier => {
    if (modifier.scope === 'global') return true;
    if (localPropertyIds.has(modifier.id)) return false;
    if (weaponItem && ['physicalDamage', 'attackSpeed', 'critChance', 'accuracy'].includes(modifier.stat) &&
        !modifier.conditions?.length && !modifier.skillId) return false;
    return true;
  }).concat(resolvedProperties);
  const scoped = weaponSet === undefined ? effectiveModifiers : effectiveModifiers.map(modifier => ({ ...modifier, weaponSet }));
  addSource(sources, sourceId, 'equipment', scoped, unsupported);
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
  for (const id of allocated) {
    const assignedSets = Array.isArray(nodeSets?.[id]) ? nodeSets[id] as unknown[] : undefined;
    if (assignedSets?.length && !assignedSets.includes(weaponSet)) continue;
    const node = nodes.get(id);
    const nodeId = `passive:${id}`;
    if (!node) {
      warnings.push(`Allocated passive ${id} is absent from the loaded tree snapshot.`);
      continue;
    }
    const unsupported: string[] = [];
    const dataTree = record(data?.tree);
    const classOverrides = record(dataTree?.classNodeOverrides) ?? record(dataTree?.classOverrides);
    const classRows = record(classOverrides?.[build.className ?? '']);
    const effectiveNode = { ...node, ...record(classRows?.[id]) };
    const modifiers = normalizedModifiers(effectiveNode.modifiers, nodeId, unsupported);
    if (effectiveNode.isGenericAttribute === true) {
      const choice = record(tree.attributeSelections)?.[id];
      const stat = choice === 'strength' || choice === 'dexterity' || choice === 'intelligence' ? choice : undefined;
      const attributeLines = lines(effectiveNode.stats);
      const match = attributeLines.length === 1 ? /^\+(\d+) to any \[Attributes\|Attribute\]$/.exec(attributeLines[0]) : null;
      if (stat && match) modifiers.push(makeModifier(`${nodeId}:attribute`, stat, 'BASE', Number(match[1])));
      else unsupported.push(`Passive ${id} needs a verified attribute selection.`);
    } else addLineModifiers(modifiers, unsupported, effectiveNode.stats, nodeId);
    const selectedVariant = record(tree.variantSelections)?.[id];
    if (typeof selectedVariant === 'number' && Number.isInteger(selectedVariant)) {
      const variant = asRows(effectiveNode.variantEffects ?? effectiveNode.variants).find(row => row.effectId === selectedVariant);
      if (variant) addLineModifiers(modifiers, unsupported, variant.stats ?? variant.effects, `${nodeId}:variant:${selectedVariant}`);
      else unsupported.push(`Selected passive variant ${selectedVariant} has no normalized effect record.`);
    }
    const mastery = record(tree.masterySelections)?.[id];
    if (typeof mastery === 'string') {
      const masteryMap = record(effectiveNode.masteryEffects) ?? record(effectiveNode.masteries);
      const masteryRow = record(masteryMap?.[mastery]) ?? asRows(effectiveNode.masteryEffects ?? effectiveNode.masteries).find(row => row.id === mastery);
      if (masteryRow) addLineModifiers(modifiers, unsupported, masteryRow.stats ?? masteryRow.effects, `${nodeId}:mastery:${mastery}`);
      else unsupported.push(`Selected mastery ${mastery} has no normalized effect record.`);
    }
    addSource(sources, nodeId, 'passive', modifiers, unsupported);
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
    baseStats: canonicalStats,
    modifiers: itemLocalModifiers,
    explicit: itemModifierRows,
  });
  if (Object.keys(resolved.damage).length) profile.damage = resolved.damage;
  const attackTimeMs = numberFrom(source, ['attackTimeMs', 'attack_time', 'attackTime']);
  const importedAttackRate = numberFrom(source, ['attackRate', 'attacksPerSecond', 'baseAttackRate']);
  const resolvedLocalModifiers = [...itemLocalModifiers, ...resolved.modifiers];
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

function skillInput(
  group: JsonRecord,
  definition: JsonRecord | undefined,
  weapon: JsonRecord | undefined,
  characterStats: JsonRecord,
  data: Poe2CalculationData | undefined,
  unsupported: string[],
): Poe2CalculationInput['skill'] | undefined {
  const nestedDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const requestedDefinition = stringValue(group.skillDefinitionId);
  const nested = (requestedDefinition ? nestedDefinitions.find(entry => entry.id === requestedDefinition) : undefined) ??
    nestedDefinitions.find(entry => entry.primary === true) ?? nestedDefinitions[0] ?? definition;
  if (requestedDefinition && !nestedDefinitions.some(entry => entry.id === requestedDefinition)) {
    unsupported.push(`Selected skill definition ${requestedDefinition} is absent from the pinned record.`);
    return undefined;
  }
  const calculation = record(group.calculation) ?? record(nested?.calculation) ?? record(definition?.calculation) ?? {};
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
    numericRanges(calculation.damage) ?? numericRanges(group.damage) ?? skillDamageFromLines(levelRow?.statLines, selectedLevel);
  const types = Array.isArray(nested?.types) ? nested.types.filter((value): value is string => typeof value === 'string') : [];
  const actorUnsupported = types.find(type => /^(?:Minion|Totem|Trap|Mine|Triggered|Meta|Buff|Persistent|OngoingSkill)$/i.test(type));
  if (actorUnsupported) {
    unsupported.push(`${actorUnsupported} skill actors/deliveries are outside the player hit model.`);
    return undefined;
  }
  if (types.some(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type))) {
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
  const baseTime = directTime ?? (kind === 'spell' && castTimeMs !== undefined && castTimeMs > 0
    ? castTimeMs / 1000 : kind === 'attack' ? profile.baseTime : undefined);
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
    name: stringValue(group.name) ?? stringValue(definition?.name) ?? stringValue(nested?.displayName),
    kind,
    damage: damage ?? {},
    ...(weaponDamage ? { weaponDamage } : {}),
    ...(damageEffectiveness !== undefined ? { damageEffectiveness } : {}),
    baseTime,
    ...(finite(levelRow?.attackSpeedModifier) !== undefined
      ? { baseSpeedModifier: finite(levelRow?.attackSpeedModifier) } : {}),
    ...(requestedPart !== undefined ? { skillPart: requestedPart } : {}),
    ...(baseCritChance !== undefined ? { baseCritChance } : {}),
    ...(critMultiplier !== undefined ? { critMultiplier } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}),
  };
}

function adaptSkills(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  activeWeaponSet: number,
): Poe2CalculationInput['skill'] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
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
  const skill = skillInput(selected, definition, weapon, characterStats, data, unsupported);
  if (!definition && !record(selected.calculation)) unsupported.push(`Selected skill ${id || '(missing ID)'} is absent from the loaded skill snapshot.`);
  if (!skill && !unsupported.length) unsupported.push(`No normalized base damage and action time are available for ${stringValue(selected.name) ?? id}; offence is suppressed.`);
  const supportIds = Array.isArray(selected.supports)
    ? selected.supports.filter((support): support is string => typeof support === 'string')
    : [];
  const roots = dataRows(data?.skills, ['gems']);
  const activeGem = roots.find(row => row.id === id);
  const activeSkillDefinitions = Array.isArray(activeGem?.skillDefinitions)
    ? activeGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const activeDefinition = activeSkillDefinitions.find(row => row.primary === true) ?? activeSkillDefinitions[0];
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
    if (finite(metadata.quality) !== undefined && Number(metadata.quality) > 0) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality effects are not normalized.`);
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
    const supportSet = supportSets[0];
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
      // Movement speed changes travel time in the world, not hit damage or
      // activation rate in this single-hit offence model.
      if (/\bMovement Speed\b/i.test(text)) return [];
      const effect = text.replace(/^Supported Skills\s+(?:deal|have)\s+/i, '');
      // PoB2 distinguishes support compatibility from modifier flags. The
      // Heavy Swing support is link-compatible with Skewer, but its
      // ModFlag.Melee physical bonus does not affect the Travel hit; its
      // Attack speed penalty still applies to attacks.
      if (/\bMelee Physical Damage\b/i.test(effect) && types.includes('Travel')) return [];
      const parsed = parsePoe2StatLine(effect, `support:${supportId}:level:${metadata.level}:${index}`);
      if (!parsed.length) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      return parsed.map(modifier => ({ ...modifier, skillId: id }));
    });
    if (supportMods.length) addSource(sources, `support:${supportId}`, 'skill', supportMods, []);
    else unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} has no normalized supported hit effect.`);
    if (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.includes(id)) {
      unsupported.push(`${stringValue(support.name) ?? supportId} is marked incompatible with ${stringValue(selected.name) ?? id}.`);
    }
  }
  addSource(sources, `skill:${id || 'selected'}`, 'skill', [], unsupported);
  return skill;
}

function reservationGroupsForBuild(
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
    const primary = skillDefinitions.find(row => row.primary === true) ?? skillDefinitions[0];
    const isPersistent = gem
      ? gem.gemType === 'spirit' || skillDefinitions.some(row => Array.isArray(row.types) &&
        row.types.some(type => typeof type === 'string' && /^(?:Persistent|HasReservation|OngoingSkill)$/i.test(type)))
      : group.enabled !== false && !record(group.calculation);
    if (!isPersistent) return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`, level: Math.max(1, Math.trunc(finite(group.level) ?? 1)),
      weaponSet: activeWeaponSet, enabled: group.enabled !== false, persistent: false,
    };
    const level = finite(group.level);
    const validLevel = level !== undefined && Number.isInteger(level) && level >= 1 ? level : 1;
    const unresolved: string[] = [];
    if (!gem || !primary) unresolved.push(`Gem ${skillId || '(missing ID)'} is absent from the pinned skill data.`);
    if (level === undefined || !Number.isInteger(level) || level < 1) unresolved.push('Selected persistent skill level is missing or invalid.');
    const statSets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const levelRows = statSets.flatMap(statSet => Array.isArray(statSet.levels)
      ? statSet.levels.map(record).filter((row): row is JsonRecord => !!row) : []);
    const levelRow = levelRows.find(row => row.level === validLevel && record(row.reservations)?.spirit !== undefined);
    const baseSpirit = finite(record(levelRow?.reservations)?.spirit);
    if (baseSpirit === undefined) unresolved.push(`Level ${validLevel} Spirit reservation is unavailable in the selected gem stat set.`);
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
      if (!supportGem || !supportDefinition) supportIssues.push('Support source data is unavailable.');
      if (supportLevel === undefined || !Number.isInteger(supportLevel) || supportLevel < 1) {
        supportIssues.push('Support level is unspecified.');
      }
      if (supportGem && gem) {
        const compatibility = supportCompatibility(gem as unknown as SkillGem, supportGem as unknown as SkillGem, knownTypes);
        if (compatibility.state !== 'eligible') supportIssues.push(compatibility.message);
      }
      const supportStatSet = Array.isArray(supportDefinition?.statSets)
        ? supportDefinition!.statSets.map(record).find(row => !!row) : undefined;
      const supportLevelRow = Array.isArray(supportStatSet?.levels)
        ? supportStatSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      if (supportLevel !== undefined && !supportLevelRow) supportIssues.push(`Level ${supportLevel} data is unavailable.`);
      const staticCostMultiplier = finite(record(supportDefinition?.supportRules)?.costMultiplier);
      let addedSpirit: number | undefined;
      let multiplier = staticCostMultiplier;
      for (const lineValue of Array.isArray(supportLevelRow?.statLines) ? supportLevelRow!.statLines : []) {
        const text = stringValue(record(lineValue)?.text) ?? '';
        const flat = text.match(/(?:Supported Skills )?(?:reserve|require) (\d+(?:\.\d+)?) additional Spirit/i);
        const more = text.match(/(?:Supported Skills )?(?:reserve|require) (\d+(?:\.\d+)?)% more Spirit/i);
        if (flat) addedSpirit = (addedSpirit ?? 0) + Number(flat[1]);
        else if (more) multiplier = (multiplier ?? 1) * (1 + Number(more[1]) / 100);
        else if (/spirit|reservation/i.test(text)) supportIssues.push(`Unresolved reservation effect: ${text}`);
      }
      return [{ id: supportId, ...(addedSpirit !== undefined ? { addedSpirit } : {}),
        ...(multiplier !== undefined ? { multiplier } : {}), ...(supportIssues.length ? { unresolved: supportIssues } : {}) }];
    });
    return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`,
      ...(stringValue(group.name) ? { name: stringValue(group.name) } : {}),
      level: validLevel,
      weaponSet: activeWeaponSet,
      enabled: group.enabled !== false,
      persistent: true,
      ...(baseSpirit !== undefined ? { baseSpirit } : {}),
      ...(supports.length ? { supports } : {}),
      ...(unresolved.length ? { unresolved } : {}),
    };
  });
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
  for (const [slot, itemValue] of Object.entries(equipment)) {
    const item = record(itemValue);
    if (item && (!['main-hand', 'off-hand'].includes(slot) || !activeWeapons.some(([activeSlot]) => activeSlot === slot))) {
      addItemSource(sources, `equipment:${slot}`, item, data);
    }
  }
  for (const [slot, item] of activeWeapons) {
    addItemSource(sources, `weapon-set-${activeWeaponSet}:${slot}`, item, data, activeWeaponSet);
  }
  adaptTree(build, data, sources, warnings, activeWeaponSet);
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
