import { poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';
import type {
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2DamageRange,
  Poe2DamageType,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2Stat,
} from '../../../../calculation-engine/poe2/index.ts';
import { normalizeCharacterIdentity, type Poe2CharacterClass } from './character-model.ts';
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
  const line = text.trim().replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const value = '([+-]?\\d+(?:\\.\\d+)?)';
  const flat = line.match(new RegExp(`^${value}\\s+(?:to\\s+)?(Maximum )?(Life|Mana|Spirit|Energy Shield|Armour|Armor|Evasion|Ward|Strength|Dexterity|Intelligence)$`, 'i'));
  if (flat) {
    const key = flat[3]!.toLowerCase().replaceAll(' ', '');
    const stat = normalizeStat(key === 'energyshield' ? 'energyShield' : key);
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

  const increase = line.match(new RegExp(`^${value}%\\s+(increased|more)\\s+(.+)$`, 'i'));
  if (!increase) return [];
  const kind = increase[2]!.toLowerCase() === 'more' ? 'MORE' : 'INC';
  const description = increase[3]!.toLowerCase().replace(/^maximum /, '').replace(/\s+$/, '');
  if (description === 'global physical damage') return [{ ...makeModifier(id, 'physicalDamage', kind, Number(increase[1])), scope: 'global' }];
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
    'fire damage': ['fireDamage'], 'cold damage': ['coldDamage'],
    'lightning damage': ['lightningDamage'], 'chaos damage': ['chaosDamage'],
  };
  const candidates = Object.hasOwn(simple, description) ? simple[description]! : [];
  return candidates.map((stat, index) => makeModifier(`${id}:${index}`, stat, kind, Number(increase[1])));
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
  const base = record(build.baseStats) ?? record(build.stats) ?? record(build.attributes) ?? {};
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

function characterPoolValues(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: readonly Poe2ModifierSource[],
): Partial<Record<Poe2Pool, number>> {
  const classes = characterClasses(data);
  const identity = normalizeCharacterIdentity(build, classes);
  const characterClass = classes.find(row => row.name === identity.className);
  const baseStats = record(characterClass?.baseStats) ?? {};
  const supplied = record(build.baseStats) ?? record(build.stats) ?? {};
  const attributes = record(build.attributes) ?? {};
  const stat = (key: string) => numberFrom(supplied, [key]) ?? numberFrom(attributes, [key]) ?? numberFrom(baseStats, [key]) ?? 0;
  const level = identity.level;
  const extra = (key: 'strength' | 'intelligence') => sources.flatMap(source => source.modifiers)
    .filter(modifier => modifier.stat === key && modifier.kind === 'BASE')
    .reduce((total, modifier) => total + modifier.value, 0);
  const baseLife = numberFrom(baseStats, ['life']);
  const baseMana = numberFrom(baseStats, ['mana']);
  return {
    ...(numberFrom(supplied, ['life', 'maxLife', 'maximumLife']) !== undefined
      ? { life: numberFrom(supplied, ['life', 'maxLife', 'maximumLife']) }
      : baseLife !== undefined ? { life: baseLife + level * 12 + (stat('strength') + extra('strength')) * 2 } : {}),
    ...(numberFrom(supplied, ['mana', 'maxMana', 'maximumMana']) !== undefined
      ? { mana: numberFrom(supplied, ['mana', 'maxMana', 'maximumMana']) }
      : baseMana !== undefined ? { mana: baseMana + level * 4 + (stat('intelligence') + extra('intelligence')) * 2 } : {}),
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

function itemBaseStats(item: JsonRecord, data: Poe2CalculationData | undefined): Partial<Record<Poe2Pool, number>> {
  const itemId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const source = record(item.baseStats) ?? record(item.properties) ?? record(item.fields) ??
    lookupRows(data?.items, ['bases', 'items'], itemId);
  const output: Partial<Record<Poe2Pool, number>> = {};
  const fields: Record<string, readonly string[]> = {
    armour: ['armour', 'armor', 'armourRating', 'armour_rating'],
    evasion: ['evasion', 'evasionRating', 'evasion_rating'],
    energyShield: ['energyShield', 'energy_shield', 'energyShieldRating'],
    ward: ['ward'],
  };
  for (const [pool, keys] of Object.entries(fields)) {
    const value = numberFrom(source, keys);
    if (value !== undefined && value >= 0) output[pool as Poe2Pool] = value;
  }
  return output;
}

function addSource(
  sources: Poe2ModifierSource[],
  id: string,
  kind: Poe2ModifierSource['kind'],
  modifiers: Poe2Modifier[],
  unsupported: string[],
): void {
  const ids = new Set<string>();
  const unique = modifiers.filter(modifier => {
    if (ids.has(modifier.id)) {
      unsupported.push(`Repeated modifier identifier ${modifier.id}`);
      return false;
    }
    ids.add(modifier.id);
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
  if (!weapons) return [];
  return Object.entries(weapons)
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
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
  const weaponItem = weaponSet !== undefined && weaponProfile(item).damage?.physical !== undefined;
  const splitModLines = item.implicit !== undefined || item.explicit !== undefined ||
    item.implicitMods !== undefined || item.explicitMods !== undefined;
  const lineFields = ['implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
  if (!splitModLines) lineFields.unshift('modifiers');
  for (const field of lineFields) {
    const sourceLines = weaponItem ? lines(item[field]).filter(line => !weaponPhysicalRangePattern.test(line)) : item[field];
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
  addSimplePropertyModifiers(modifiers, baseStats, `${sourceId}:base`);
  // Local weapon damage rolls are already folded into weaponProfile(). Keep them
  // out of the global modifier list to avoid applying flat damage twice.
  const effectiveModifiers = weaponItem ? modifiers.filter(modifier => modifier.stat !== 'physicalDamage' || modifier.scope === 'global' ||
    modifier.conditions?.length || modifier.skillId) : modifiers;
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

function weaponProfile(item: JsonRecord | undefined): {
  damage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  baseTime?: number;
  baseCritChance?: number;
  accuracy?: number;
} {
  const source = record(item?.weapon) ?? record(item?.baseStats) ?? record(item?.properties) ?? record(item?.fields) ?? {};
  const explicitModifiers = normalizedModifiers(item?.modifiers, 'weapon-profile', []);
  const parsedModifiers = [item?.implicit, item?.explicit, item?.implicitMods, item?.explicitMods]
    .flatMap(lines)
    .flatMap((line, index) => parsePoe2StatLine(line, `weapon-profile:line:${index}`));
  const weaponModifiers = [...explicitModifiers, ...parsedModifiers.filter(parsed => !explicitModifiers.some(explicit =>
    explicit.stat === parsed.stat && explicit.kind === parsed.kind && explicit.value === parsed.value &&
    (explicit.scope === 'global') === (parsed.scope === 'global')))]
    .filter(modifier => !modifier.conditions?.length && !modifier.skillId && modifier.scope !== 'global');
  const physicalMin = numberFrom(source, ['physicalDamageMin', 'physical_damage_min', 'physicalMin']);
  const physicalMax = numberFrom(source, ['physicalDamageMax', 'physical_damage_max', 'physicalMax']);
  const profile: ReturnType<typeof weaponProfile> = {};
  if (physicalMin !== undefined && physicalMax !== undefined && physicalMin >= 0 && physicalMax >= physicalMin) {
    const localFlat = weaponModifiers.filter(modifier => modifier.stat === 'physicalDamage' && modifier.kind === 'BASE');
    const localInc = weaponModifiers.filter(modifier => modifier.stat === 'physicalDamage' && modifier.kind === 'INC');
    const flat = localFlat.reduce((sum, modifier) => sum + modifier.value, 0);
    const textRanges = [item?.implicit, item?.explicit, item?.implicitMods, item?.explicitMods]
      .flatMap(lines).map(line => line.match(weaponPhysicalRangePattern))
      .filter((match): match is RegExpMatchArray => match !== null);
    const split = [item?.implicit, item?.explicit, item?.implicitMods, item?.explicitMods].flatMap(value => Array.isArray(value) ? value : []);
    const structured = (split.length ? split : Array.isArray(item?.modifiers) ? item.modifiers : [])
      .flatMap(value => Array.isArray(record(value)?.stats) ? record(value)!.stats as unknown[] : [])
      .map(record).filter((stat): stat is JsonRecord => !!stat && finite(stat.min) !== undefined && stat.min === stat.max);
    const exactRoll = (id: string) => structured.filter(stat => stat.id === id).map(stat => Number(stat.min));
    const minimumRolls = exactRoll('local_minimum_added_physical_damage');
    const maximumRolls = exactRoll('local_maximum_added_physical_damage');
    const percentRolls = exactRoll('local_physical_damage_+%');
    const minimumAdded = minimumRolls.length ? minimumRolls.reduce((sum, roll) => sum + roll, 0) : textRanges.length ? textRanges.reduce((sum, match) => sum + Number(match[1]), 0) : flat;
    const maximumAdded = maximumRolls.length ? maximumRolls.reduce((sum, roll) => sum + roll, 0) : textRanges.length ? textRanges.reduce((sum, match) => sum + Number(match[2]), 0) : flat;
    const increase = percentRolls.length ? percentRolls.reduce((sum, roll) => sum + roll, 0) : localInc.reduce((sum, modifier) => sum + modifier.value, 0);
    const scale = 1 + increase / 100;
    const rolled = source.rolled === true || source.alreadyRolled === true;
    profile.damage = { physical: { min: Math.max(0, rolled ? physicalMin : (physicalMin + minimumAdded) * scale), max: Math.max(0, rolled ? physicalMax : (physicalMax + maximumAdded) * scale) } };
  }
  const attackTimeMs = numberFrom(source, ['attackTimeMs', 'attack_time', 'attackTime']);
  if (attackTimeMs !== undefined && attackTimeMs > 0) profile.baseTime = attackTimeMs > 20 ? attackTimeMs / 1000 : attackTimeMs;
  const crit = numberFrom(source, ['baseCritChance', 'criticalStrikeChance', 'critical_strike_chance', 'critChance']);
  if (crit !== undefined && crit >= 0 && crit <= 100) profile.baseCritChance = crit;
  const accuracy = numberFrom(source, ['accuracy', 'baseAccuracy']);
  if (accuracy !== undefined && accuracy >= 0) profile.accuracy = accuracy;
  return profile;
}

function skillInput(
  group: JsonRecord,
  definition: JsonRecord | undefined,
  weapon: JsonRecord | undefined,
  characterStats: JsonRecord,
): Poe2CalculationInput['skill'] | undefined {
  const nestedDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const nested = nestedDefinitions.find(entry => record(entry.calculation)?.damage || numericRanges(record(entry.calculation)?.damage)) ?? nestedDefinitions[0];
  const merged = { ...(definition ?? {}), ...(nested ?? {}), ...group };
  const calculation = record(group.calculation) ?? record(nested?.calculation) ?? record(definition?.calculation) ?? {};
  const calculationLevelRows = Array.isArray(calculation.levels)
    ? calculation.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const selectedLevel = finite(group.level) ?? 1;
  const levelCalculation = calculationLevelRows.find(row => row.level === selectedLevel) ??
    calculationLevelRows.find(row => row.level === 1) ?? {};
  const baseStats = { ...characterStats, ...(record(definition?.baseStats) ?? {}), ...(record(merged.baseStats) ?? {}) };
  const profile = weaponProfile(weapon);
  const damage = numericRanges(levelCalculation.damage) ?? numericRanges(calculation.damage) ?? numericRanges(merged.damage) ?? numericRanges(baseStats.damage) ??
    skillDamageFromLines(merged.statLines ?? nested?.statLines ?? definition?.statLines, selectedLevel);
  const explicitTime = numberFrom(levelCalculation, ['baseTime', 'attackTime', 'castTime']) ??
    numberFrom(calculation, ['baseTime', 'attackTime', 'castTime']) ??
    numberFrom(merged, ['baseTime', 'attackTime', 'castTime']);
  const sourceMilliseconds = numberFrom(merged, ['attack_time', 'cast_time']);
  const baseTime = explicitTime ?? (sourceMilliseconds !== undefined ? sourceMilliseconds / 1000 : undefined) ?? profile.baseTime ??
    numberFrom(baseStats, ['baseTime', 'attackTime', 'castTime']);
  const kind = calculation.kind === 'spell' || merged.kind === 'spell' ||
    (Array.isArray(definition?.tags) && definition!.tags.includes('spell')) ? 'spell' : 'attack';
  const damageEffectiveness = numberFrom(levelCalculation, ['damageEffectiveness']) ??
    numberFrom(calculation, ['damageEffectiveness']);
  const weaponDamage = kind === 'attack' && damageEffectiveness !== undefined ? profile.damage : undefined;
  if ((!damage && !weaponDamage) || baseTime === undefined || baseTime <= 0) return undefined;
  const id = stringValue(group.skillId) ?? stringValue(group.id) ?? 'selected-skill';
  const baseCritChance = numberFrom(levelCalculation, ['baseCritChance', 'critChance']) ??
    numberFrom(calculation, ['baseCritChance', 'critChance']) ??
    numberFrom(merged, ['baseCritChance', 'critChance', 'criticalStrikeChance']) ??
    (kind === 'attack' ? profile.baseCritChance : undefined);
  const critMultiplier = numberFrom(calculation, ['critMultiplier']) ?? numberFrom(merged, ['critMultiplier']);
  const accuracy = numberFrom(calculation, ['accuracy']) ?? numberFrom(merged, ['accuracy']) ??
    numberFrom(baseStats, ['accuracy']) ?? numberFrom(baseStats, ['baseAccuracy']) ?? profile.accuracy ??
    numberFrom(baseStats, ['accuracy']);
  return {
    id,
    name: stringValue(group.name) ?? stringValue(definition?.name),
    kind,
    damage: damage ?? {},
    ...(weaponDamage ? { weaponDamage } : {}),
    ...(damageEffectiveness !== undefined ? { damageEffectiveness } : {}),
    baseTime,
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
  const id = stringValue(selected.skillId) ?? '';
  const definitions = skillDefinitions(data);
  const definition = definitions.get(id);
  const weapon = selectedWeaponItems(build, activeWeaponSet).find(([slot]) => slot === 'main-hand')?.[1];
  const characterStats = record(build.baseStats) ?? record(build.stats) ?? {};
  const skill = skillInput(selected, definition, weapon, characterStats);
  const unsupported: string[] = [];
  if (!definition) unsupported.push(`Selected skill ${id || '(missing ID)'} is absent from the loaded skill snapshot.`);
  if (!skill) unsupported.push(`No normalized base damage and action time are available for ${stringValue(selected.name) ?? id}; offence is suppressed.`);
  if(selected.skillPart!==undefined&&selected.skillPart!==1)unsupported.push('Selected skill part is not modeled.')
  const supportIds = Array.isArray(selected.supports)
    ? selected.supports.filter((support): support is string => typeof support === 'string')
    : [];
  for (const supportId of supportIds) {
    const metadata = record(record(selected.supportMetadata)?.[supportId]);
    if (metadata?.enabled === false) continue;
    if (metadata?.verified === false) { unsupported.push(`Support ${supportId} compatibility is unverified; its effects are not calculated.`); continue; }
    if (metadata && (metadata.level !== undefined || metadata.quality !== undefined)) unsupported.push(`Support ${supportId} level and quality are not modeled.`);
    const support = definitions.get(supportId);
    if (!support) {
      unsupported.push(`Support ${supportId} is not present in the loaded gem snapshot.`);
      continue;
    }
    const supportMods = normalizedModifiers(support.modifiers, `support:${supportId}`, unsupported);
    if (!supportMods.length && Array.isArray(support.skillDefinitions)) {
      const sets=record(support.skillDefinitions[0])?.statSets
      const lines=Array.isArray(sets)?record(sets[0])?.staticLines:undefined
      if(Array.isArray(lines)&&lines.length===1){
        const line=stringValue(record(lines[0])?.text)
        if(line&&/^Supported Skills deal [0-9]+% more (?:Attack |Spell )?Damage$/i.test(line))
          supportMods.push(...parsePoe2StatLine(line.slice('Supported Skills deal '.length),'support:'+supportId))
      }
    }
    if (supportMods.length) addSource(sources, `support:${supportId}`, 'skill', supportMods, []);
    else unsupported.push(`Support ${stringValue(support.name) ?? supportId} has no normalized calculation effect.`);
    if (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.includes(id)) {
      unsupported.push(`${stringValue(support.name) ?? supportId} is marked incompatible with ${stringValue(selected.name) ?? id}.`);
    }
  }
  addSource(sources, `skill:${id || 'selected'}`, 'skill', [], unsupported);
  return skill;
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
  for (const [slot, itemValue] of Object.entries(equipment)) {
    const item = record(itemValue);
    if (item) addItemSource(sources, `equipment:${slot}`, item, data);
  }
  for (const [slot, item] of selectedWeaponItems(build, activeWeaponSet)) {
    addItemSource(sources, `weapon-set-${activeWeaponSet}:${slot}`, item, data, activeWeaponSet);
  }
  adaptTree(build, data, sources, warnings, activeWeaponSet);
  const skill = adaptSkills(build, data, sources, warnings, activeWeaponSet);
  const pools = { ...characterPoolValues(build, data, sources), ...suppliedPools };
  if (Object.keys(pools).length === 0) warnings.push('Character base resource values are unavailable; life, mana, Spirit, and defence totals are incomplete.');
  const calculation = record(build.calculation) ?? {};
  const resistancePenalty = numberFrom(calculation, ['resistancePenalty']) ?? numberFrom(build, ['resistancePenalty']);
  const enemy = record(calculation.enemy) ?? {};
  const enemyResistances = record(enemy.resistances) ?? {};
  const enemyInput = {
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
    pools,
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
