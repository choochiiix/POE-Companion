import { weaponSetsFor } from './weaponSets.ts';
import { validatePoe2CampaignRewardState } from '../../../../calculation-engine/poe2/campaign.ts';
import { poe2VersionManifest } from './patch-review/manifest.generated.ts';
import type { Poe2TreeBuildState } from './tree-types.ts';
import { useSyncExternalStore } from 'react';

type Game = 'poe2';
export type Build = Record<string, unknown>;
export type Props = { build: Build; patch: (changes: Build) => void; active: boolean };

export const poe2BuildStorageKey = 'poe-companion.poe2.build.v1';
export const buildEnvelopeFormat = 'poe-companion-build';
export const buildEnvelopeVersion = 1;
export const buildSchemaVersion = 1;
export const poe2SnapshotVersion: string = poe2VersionManifest.active.snapshotVersion;
export const poe2Patch: string = poe2VersionManifest.active.patch;

export function cacheIdentity(game: Game, version: string, resource: string): string {
  if (game !== 'poe2') throw new TypeError('Only PoE2 resources are supported.');
  if (typeof version !== 'string' || !version || version.length > 100 ||
      typeof resource !== 'string' || !resource || resource.length > 1000) {
    throw new TypeError('A cache identity needs a version and resource key.');
  }
  return `${game}\u0000${version}\u0000${resource}`;
}

const maximumDocumentLength = 1_048_576;
const maximumDepth = 48;
const maximumNodes = 50_000;
const maximumArrayLength = 10_000;
const maximumStringLength = 500_000;
const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor']);
const emptyBuild: Build = Object.freeze({});

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export type BuildEnvelope = {
  format: typeof buildEnvelopeFormat;
  formatVersion: typeof buildEnvelopeVersion;
  game: Game;
  schemaVersion: typeof buildSchemaVersion;
  snapshotVersion?: string;
  patch?: string;
  build: Build;
};

const memoryValues = new Map<string, string>();
let buildSnapshot: Build | undefined;
const buildListeners = new Set<() => void>();

function readRaw(key: string): string | null {
  if (memoryValues.has(key)) return memoryValues.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string): string {
  memoryValues.set(key, value);
  try {
    localStorage.setItem(key, value);
    return '';
  } catch {
    return 'Storage unavailable. Changes last for this session.';
  }
}

function notifyBuild(source: 'local' | 'storage', warning = ''): void {
  buildListeners.forEach(listener => listener());
  if (typeof document !== 'undefined') {
    document.dispatchEvent(
      new CustomEvent('poe-companion:build-change', {
        detail: { game: 'poe2', key: poe2BuildStorageKey, source, warning },
      }),
    );
  }
}

function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== poe2BuildStorageKey) return;
  memoryValues.delete(poe2BuildStorageKey);
  buildSnapshot = undefined;
  notifyBuild('storage');
}

if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);

function safeJsonClone(value: unknown): JsonValue {
  let nodes = 0;

  const clone = (current: unknown, depth: number): JsonValue => {
    nodes += 1;
    if (nodes > maximumNodes) throw new TypeError('Build contains too many values.');
    if (depth > maximumDepth) throw new TypeError('Build data is nested too deeply.');
    if (current === null || typeof current === 'boolean') return current;
    if (typeof current === 'string') {
      if (current.length > maximumStringLength) throw new TypeError('Build text is too long.');
      return current;
    }
    if (typeof current === 'number') {
      if (!Number.isFinite(current)) throw new TypeError('Build numbers must be finite.');
      return current;
    }
    if (Array.isArray(current)) {
      if (current.length > maximumArrayLength) throw new TypeError('Build array is too large.');
      const ownKeys = Reflect.ownKeys(current);
      if (ownKeys.length !== current.length + 1 || ownKeys.some(key => key !== 'length' && !/^\d+$/.test(String(key)))) {
        throw new TypeError('Build arrays must contain only indexed values.');
      }
      const result: JsonValue[] = [];
      for (let index = 0; index < current.length; index += 1) {
        if (!Object.prototype.hasOwnProperty.call(current, index)) throw new TypeError('Build arrays cannot be sparse.');
        result.push(clone(current[index], depth + 1));
      }
      return result;
    }
    if (typeof current !== 'object') throw new TypeError('Build data must contain JSON values only.');

    const prototype = Object.getPrototypeOf(current);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError('Build records must be plain objects.');
    const keys = Reflect.ownKeys(current);
    if (keys.some(key => typeof key !== 'string')) throw new TypeError('Build records cannot contain symbol keys.');
    if (keys.length > maximumArrayLength) throw new TypeError('Build record is too large.');

    const result: { [key: string]: JsonValue } = {};
    const descriptors = Object.getOwnPropertyDescriptors(current);
    for (const key of keys as string[]) {
      if (unsafeKeys.has(key)) throw new TypeError(`Build contains an unsafe field: ${key}.`);
      if (key.length > 256) throw new TypeError('Build field names are too long.');
      const descriptor = descriptors[key];
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new TypeError('Build records cannot contain accessors.');
      }
      if (descriptor.value === undefined) continue;
      Object.defineProperty(result, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value: clone(descriptor.value, depth + 1),
      });
    }
    return result;
  };

  return clone(value, 0);
}

function isRecord(value: JsonValue | undefined): value is { [key: string]: JsonValue } {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertOptionalString(build: Build, key: string, maximum: number): void {
  const value = build[key];
  if (value !== undefined && (typeof value !== 'string' || value.length > maximum)) {
    throw new TypeError(`Build field “${key}” must be a string of at most ${maximum} characters.`);
  }
}

function assertOptionalRecord(build: Build, key: string): void {
  const value = build[key] as JsonValue | undefined;
  if (value !== undefined && !isRecord(value)) throw new TypeError(`Build field “${key}” must be an object.`);
}

function assertString(value: JsonValue | undefined, label: string, maximum: number): void {
  if (typeof value !== 'string' || value.length > maximum) throw new TypeError(`${label} must be a string of at most ${maximum} characters.`);
}

function assertInteger(value: JsonValue | undefined, label: string, minimum: number, maximum: number): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new TypeError(`${label} must be an integer from ${minimum} to ${maximum}.`);
  }
}

function assertStringIdArray(
  value: JsonValue | undefined,
  label: string,
  maximumCount: number,
  maximumIdLength = 128,
): asserts value is string[] {
  if (!Array.isArray(value) || value.length > maximumCount ||
      value.some(id => typeof id !== 'string' || id.length < 1 || id.length > maximumIdLength)) {
    throw new TypeError(`${label} must be an array of at most ${maximumCount} string IDs.`);
  }
}

function assertItemModifierLines(value: JsonValue, label: string): void {
  if (!Array.isArray(value) || value.length > 100) throw new TypeError(`${label} must be an array of at most 100 modifier lines.`);
  value.forEach((rawLine, index) => {
    if (!isRecord(rawLine)) throw new TypeError(`${label}[${index}] must be an object.`);
    assertString(rawLine.id, `${label}[${index}].id`, 256);
    assertString(rawLine.text, `${label}[${index}].text`, 2_000);
    if (!Array.isArray(rawLine.stats) || rawLine.stats.length > 100) {
      throw new TypeError(`${label}[${index}].stats must be an array of at most 100 entries.`);
    }
    rawLine.stats.forEach((rawStat, statIndex) => {
      if (!isRecord(rawStat)) throw new TypeError(`${label}[${index}].stats[${statIndex}] must be an object.`);
      assertString(rawStat.id, `${label}[${index}].stats[${statIndex}].id`, 256);
      for (const bound of ['min', 'max'] as const) {
        const value = rawStat[bound];
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
          throw new TypeError(`${label}[${index}].stats[${statIndex}].${bound} must be a finite number or null.`);
        }
      }
    });
  });
}

function assertPoe2Item(value: JsonValue, label: string): void {
  if (!isRecord(value)) throw new TypeError(`${label} must be an item object or null.`);
  for (const key of ['itemId', 'baseId', 'name', 'baseType', 'itemClass', 'rarity'] as const) {
    assertString(value[key], `${label}.${key}`, 256);
    if (value[key] === '') throw new TypeError(`${label}.${key} cannot be empty.`);
  }
  if (!isRecord(value.requirements)) throw new TypeError(`${label}.requirements must be an object.`);
  assertInteger(value.requirements.level, `${label}.requirements.level`, 0, 100);
  for (const attribute of ['strength', 'dexterity', 'intelligence'] as const) {
    assertInteger(value.requirements[attribute], `${label}.requirements.${attribute}`, 0, 1_000);
  }
  for (const key of ['implicit', 'explicit', 'modifiers'] as const) assertItemModifierLines(value[key], `${label}.${key}`);
  assertStringIdArray(value.tags, `${label}.tags`, 100);
  assertInteger(value.level, `${label}.level`, 0, 100);
  if (value.itemLevel !== undefined) assertInteger(value.itemLevel, `${label}.itemLevel`, 0, 100);
  if (!isRecord(value.baseStats) || Object.values(value.baseStats).some(stat =>
    typeof stat !== 'string' && (typeof stat !== 'number' || !Number.isFinite(stat)))) {
    throw new TypeError(`${label}.baseStats must contain only finite numbers or strings.`);
  }
  if (value.allowedSlots !== undefined) assertStringIdArray(value.allowedSlots, `${label}.allowedSlots`, 10);
}

export function validateEquipmentItem(value: unknown): void {
  assertPoe2Item(safeJsonClone(value), 'Vault item');
}

function assertEquipmentSlice(value: JsonValue | undefined, key: 'equipment' | 'weaponSets'): void {
  if (value === undefined) return;
  if (!isRecord(value)) throw new TypeError(`Build field “${key}” must be an object.`);

  if (key === 'equipment') {
    const validSlots = new Set(['helmet', 'body-armour', 'gloves', 'boots', 'belt', 'amulet', 'ring-one', 'ring-two', 'ring-three']);
    for (const [slot, item] of Object.entries(value)) {
      if (!validSlots.has(slot)) throw new TypeError(`Build equipment has an unknown nonweapon slot “${slot}”.`);
      if (item !== null) assertPoe2Item(item, `Build field “equipment.${slot}”`);
    }
    return;
  }

  for (const [setId, row] of Object.entries(value)) {
    if (!['1', '2', '3'].includes(setId) || !isRecord(row)) {
      throw new TypeError('Build weaponSets must be weapon set maps for sets 1, 2, or 3.');
    }
    for (const [slot, item] of Object.entries(row)) {
      if (slot !== 'main-hand' && slot !== 'off-hand') throw new TypeError(`Build weapon set ${setId} has an unknown slot “${slot}”.`);
      if (item !== null) assertPoe2Item(item, `Build field “weaponSets.${setId}.${slot}”`);
    }
  }
}

function assertTreeMaps(tree: Record<string, JsonValue>, label: string): void {
  if (tree.nodeWeaponSets !== undefined) {
    if (!isRecord(tree.nodeWeaponSets) || Object.keys(tree.nodeWeaponSets).length > 5592) {
      throw new TypeError(`${label}.nodeWeaponSets must be an object with at most 5592 nodes.`);
    }
    for (const [nodeId, sets] of Object.entries(tree.nodeWeaponSets)) {
      if (nodeId.length > 128 || !Array.isArray(sets) || sets.length > 3 ||
          sets.some(set => ![1, 2, 3].includes(Number(set)) || !Number.isInteger(set)) ||
          new Set(sets).size !== sets.length) {
        throw new TypeError(`${label}.nodeWeaponSets contains an invalid node or weapon-set list.`);
      }
    }
  }
  if (tree.variantSelections !== undefined) {
    if (!isRecord(tree.variantSelections) || Object.keys(tree.variantSelections).length > 5592) {
      throw new TypeError(`${label}.variantSelections must be an object with at most 5592 nodes.`);
    }
    for (const [nodeId, effectId] of Object.entries(tree.variantSelections)) {
      if (nodeId.length > 128 || typeof effectId !== 'number' || !Number.isInteger(effectId) || effectId < 0 || effectId > 100_000) {
        throw new TypeError(`${label}.variantSelections contains an invalid node or effect ID.`);
      }
    }
  }
  if (tree.masterySelections !== undefined) {
    if (!isRecord(tree.masterySelections) || Object.keys(tree.masterySelections).length > 5592) {
      throw new TypeError(`${label}.masterySelections must be an object with at most 5592 nodes.`);
    }
    for (const [nodeId, masteryId] of Object.entries(tree.masterySelections)) {
      if (nodeId.length > 128 || typeof masteryId !== 'string' || masteryId.length > 128) {
        throw new TypeError(`${label}.masterySelections contains an invalid node or mastery ID.`);
      }
    }
  }
  if (tree.attributeSelections !== undefined) {
    if (!isRecord(tree.attributeSelections) || Object.keys(tree.attributeSelections).length > 5592) {
      throw new TypeError(`${label}.attributeSelections must be an object with at most 5592 nodes.`);
    }
    for (const [nodeId, attribute] of Object.entries(tree.attributeSelections)) {
      if (nodeId.length > 128 || !['strength', 'dexterity', 'intelligence', 'damage', 'defences', 'costEfficiency'].includes(String(attribute))) {
        throw new TypeError(`${label}.attributeSelections contains an invalid node or attribute choice.`);
      }
    }
  }
  if (tree.weaponSetPointBudgets !== undefined) {
    if (!isRecord(tree.weaponSetPointBudgets) ||
        Object.keys(tree.weaponSetPointBudgets).some(key => !['1', '2', '3'].includes(key))) {
      throw new TypeError(`${label}.weaponSetPointBudgets must contain weapon sets 1 through 3 only.`);
    }
    for (const [setId, budget] of Object.entries(tree.weaponSetPointBudgets)) {
      assertInteger(budget, `${label}.weaponSetPointBudgets.${setId}`, 0, 500);
    }
  }
}

function assertTreeSnapshot(value: JsonValue, label: string): void {
  if (!isRecord(value)) throw new TypeError(`${label} must be an object.`);
  const tree = value;
  if (tree.schemaVersion !== undefined && tree.schemaVersion !== 1) throw new TypeError(`${label}.schemaVersion must be 1.`);
  if (tree.className !== undefined) assertString(tree.className, `${label}.className`, 128);
  if (tree.ascendancy !== undefined) assertString(tree.ascendancy, `${label}.ascendancy`, 128);
  if (tree.allocatedNodeIds !== undefined) {
    assertStringIdArray(tree.allocatedNodeIds, `${label}.allocatedNodeIds`, 5592);
    if (new Set(tree.allocatedNodeIds).size !== tree.allocatedNodeIds.length) throw new TypeError(`${label}.allocatedNodeIds cannot contain duplicates.`);
  }
  if (tree.allocationMode !== undefined) assertInteger(tree.allocationMode, `${label}.allocationMode`, 0, 3);
  if (tree.passivePointBudget !== undefined) assertInteger(tree.passivePointBudget, `${label}.passivePointBudget`, 0, 500);
  if (tree.ascendancyPointBudget !== undefined) assertInteger(tree.ascendancyPointBudget, `${label}.ascendancyPointBudget`, 0, 500);
  if (tree.pointBudgetProvenance !== undefined && !['verified', 'manual', 'unverified'].includes(String(tree.pointBudgetProvenance))) throw new TypeError(`${label}.pointBudgetProvenance is invalid.`);
  assertTreeMaps(tree, label);
}

function validateTreeSlice(value: JsonValue): void {
  assertTreeSnapshot(value, 'Build field “tree”');
  const tree = value as Record<string, JsonValue>;
  if (tree.savedStates === undefined) return;
  if (!isRecord(tree.savedStates) || Object.keys(tree.savedStates).length > 100) {
    throw new TypeError('Build field “tree.savedStates” must be an object with at most 100 states.');
  }
  for (const [identity, state] of Object.entries(tree.savedStates)) {
    if (identity.length > 256 || !isRecord(state)) throw new TypeError('Build field “tree.savedStates” contains an invalid identity or state.');
    if (!isRecord(state.nodeWeaponSets) || !isRecord(state.variantSelections) || !isRecord(state.weaponSetPointBudgets)) {
      throw new TypeError(`tree.savedStates.${identity} is missing an allocation map.`);
    }
    for (const key of ['className', 'ascendancy'] as const) assertString(state[key], `tree.savedStates.${identity}.${key}`, 128);
    assertStringIdArray(state.allocatedNodeIds, `tree.savedStates.${identity}.allocatedNodeIds`, 5592);
    if (new Set(state.allocatedNodeIds).size !== state.allocatedNodeIds.length) {
      throw new TypeError(`tree.savedStates.${identity}.allocatedNodeIds cannot contain duplicates.`);
    }
    assertInteger(state.passivePointBudget, `tree.savedStates.${identity}.passivePointBudget`, 0, 500);
    assertInteger(state.ascendancyPointBudget, `tree.savedStates.${identity}.ascendancyPointBudget`, 0, 500);
    assertTreeMaps(state, `tree.savedStates.${identity}`);
  }
}

function validateKnownFields(build: Build): void {
  if (build.pobSource && typeof build.pobSource === 'object' && !Array.isArray(build.pobSource)) {
    const source = build.pobSource as Record<string, unknown>;
    if (source.report !== undefined) {
      if (!source.report || typeof source.report !== 'object' || Array.isArray(source.report)) throw new TypeError('Invalid mapping report.');
      const report = source.report as Record<string, unknown>;
      if (!Array.isArray(report.issues) || report.issues.length > 5000 || !report.counts || typeof report.counts !== 'object' || Array.isArray(report.counts) || Object.keys(report.counts).length > 20) throw new TypeError('Invalid mapping report.');
      for (const issue of report.issues) {
        if (!issue || typeof issue !== 'object' || Array.isArray(issue)) throw new TypeError('Invalid mapping issue.');
        const row = issue as Record<string, unknown>;
        if (!['mapped','preserved','unsupported','invalid'].includes(String(row.status)) || typeof row.domain !== 'string' || row.domain.length > 128 || typeof row.path !== 'string' || row.path.length > 512 || typeof row.message !== 'string' || row.message.length > 2000 || (row.sourceId !== undefined && (typeof row.sourceId !== 'string' || row.sourceId.length > 256)) || (row.affectsCalculation !== undefined && typeof row.affectsCalculation !== 'boolean')) throw new TypeError('Invalid mapping issue.');
      }
      for (const count of Object.values(report.counts)) {
        if (!count || typeof count !== 'object' || Array.isArray(count)) throw new TypeError('Invalid mapping count.');
        const row = count as Record<string, unknown>;
        if (!Number.isInteger(row.mapped) || !Number.isInteger(row.total) || Number(row.mapped) < 0 || Number(row.total) < Number(row.mapped) || Number(row.total) > 10000) throw new TypeError('Invalid mapping count.');
      }
    }
  }
  if (build.importedEncounter !== undefined) {
    const encounter = build.importedEncounter;
    if (!encounter || typeof encounter !== 'object' || Array.isArray(encounter)) throw new TypeError('Imported encounter must be an object.');
    for (const [key, value] of Object.entries(encounter)) {
      const allowed = ['resistancePenalty', 'enemyFireResist', 'enemyColdResist', 'enemyLightningResist', 'enemyChaosResist'];
      if (key === 'referenceInputs') {
        if (!Array.isArray(value) || value.length > 1000 || value.some(row => !row || typeof row !== 'object' || Array.isArray(row) || typeof row.name !== 'string' || row.name.length > 256 || !row.attributes || typeof row.attributes !== 'object' || Array.isArray(row.attributes) || Object.keys(row.attributes).length > 32 || Object.entries(row.attributes).some(([name, raw]) => name.length > 64 || typeof raw !== 'string' || raw.length > 1000))) throw new TypeError('Invalid reference-only encounter inputs.');
        continue;
      }
      if (!allowed.includes(key) || typeof value !== 'number' || !Number.isFinite(value) || value < (key === 'resistancePenalty' ? -200 : -100) || value > (key === 'resistancePenalty' ? 0 : 100)) throw new TypeError('Invalid imported encounter value.');
    }
  }
  assertOptionalString(build, 'className', 80);
  assertOptionalString(build, 'ascendancy', 120);
  assertOptionalString(build, 'selectedItemId', 256);

  if (build.level !== undefined && (!Number.isInteger(build.level) || Number(build.level) < 1 || Number(build.level) > 100)) {
    throw new TypeError('Build field “level” must be an integer from 1 to 100.');
  }
  if (build.weaponSet !== undefined && (!Number.isInteger(build.weaponSet) || ![1, 2, 3].includes(Number(build.weaponSet)))) {
    throw new TypeError('Build field “weaponSet” must be 1, 2, or 3.');
  }

  assertEquipmentSlice(build.equipment as JsonValue | undefined, 'equipment');
  assertEquipmentSlice(build.weaponSets as JsonValue | undefined, 'weaponSets');
  if (build.tree !== undefined) validateTreeSlice(build.tree as JsonValue);
  if (build.calculation !== undefined) {
    assertOptionalRecord(build, 'calculation');
    const calculation = build.calculation as Record<string, unknown>;
    if (calculation.studioFreshStart !== undefined && typeof calculation.studioFreshStart !== 'boolean')
      throw new TypeError('Fresh start evidence must be a boolean.');
    if (calculation.resistancePenalty !== undefined &&
        (typeof calculation.resistancePenalty !== 'number' || !Number.isFinite(calculation.resistancePenalty) || calculation.resistancePenalty < -200 || calculation.resistancePenalty > 0)) {
      throw new TypeError('Build field “calculation.resistancePenalty” must be from -200 to 0.');
    }
    validatePoe2CampaignRewardState(calculation.campaignRewards);
  }

  if (build.poe2Skills !== undefined) {
    if (!Array.isArray(build.poe2Skills) || build.poe2Skills.length > 100) {
      throw new TypeError('Build field “poe2Skills” must be an array of at most 100 rows.');
    }
    build.poe2Skills.forEach((rawSkill, index) => {
      if (!rawSkill || typeof rawSkill !== 'object' || Array.isArray(rawSkill)) {
        throw new TypeError(`Build skill row ${index + 1} must be an object.`);
      }
      const skill = rawSkill as Record<string, unknown>;
      if (typeof skill.skillId !== 'string' || skill.skillId.length < 1 || skill.skillId.length > 256) {
        throw new TypeError(`Build skill row ${index + 1} needs a valid skillId.`);
      }
      for (const key of ['groupId', 'name'] as const) {
        if (skill[key] !== undefined && (typeof skill[key] !== 'string' || skill[key].length > 256)) {
          throw new TypeError(`Build skill row ${index + 1} has an invalid ${key}.`);
        }
      }
      if (skill.selected !== undefined && typeof skill.selected !== 'boolean') {
        throw new TypeError(`Build skill row ${index + 1} has an invalid selected state.`);
      }
      if (skill.enabled !== undefined && typeof skill.enabled !== 'boolean') throw new TypeError(`Build skill row ${index + 1} has an invalid enabled state.`);
      if (skill.skillPart !== undefined && (!Number.isInteger(skill.skillPart) || Number(skill.skillPart) < 1 || Number(skill.skillPart) > 100)) throw new TypeError(`Build skill row ${index + 1} has an invalid skill part.`);
      for (const key of ['skillDefinitionId', 'statSetId'] as const) {
        if (skill[key] !== undefined && (typeof skill[key] !== 'string' || skill[key].length < 1 || skill[key].length > 256)) {
          throw new TypeError(`Build skill row ${index + 1} has an invalid ${key}.`);
        }
      }
      if (skill.supportMetadata !== undefined) {
        if (!skill.supportMetadata || typeof skill.supportMetadata !== 'object' || Array.isArray(skill.supportMetadata) || Object.keys(skill.supportMetadata).length > 12) throw new TypeError(`Build skill row ${index + 1} has invalid support metadata.`);
        for (const [id, metadata] of Object.entries(skill.supportMetadata)) {
          if (id.length < 1 || id.length > 256 || !isRecord(metadata) || Object.keys(metadata).some(key => !['level', 'quality', 'enabled', 'verified', 'statSetId', 'socket'].includes(key))) throw new TypeError(`Build skill row ${index + 1} has invalid support metadata.`);
          if (metadata.socket !== undefined && (!Number.isInteger(metadata.socket) || Number(metadata.socket) < 1 || Number(metadata.socket) > 5)) throw new TypeError('Invalid support socket.');
          if (metadata.enabled !== undefined && typeof metadata.enabled !== 'boolean') throw new TypeError('Invalid support enabled state.');
          if (metadata.verified !== undefined && typeof metadata.verified !== 'boolean') throw new TypeError('Invalid support verification state.');
          if (metadata.statSetId !== undefined && (typeof metadata.statSetId !== 'string' || metadata.statSetId.length < 1 || metadata.statSetId.length > 256)) throw new TypeError('Invalid support stat set ID.');
          if (metadata.level !== undefined && (!Number.isInteger(metadata.level) || Number(metadata.level) < 1 || Number(metadata.level) > 100)) throw new TypeError('Invalid support level.');
          if (metadata.quality !== undefined && (!Number.isInteger(metadata.quality) || Number(metadata.quality) < 0 || Number(metadata.quality) > 100)) throw new TypeError('Invalid support quality.');
        }
      }
      if (skill.weaponSet !== undefined && (!Number.isInteger(skill.weaponSet) || ![1, 2, 3].includes(Number(skill.weaponSet)))) {
        throw new TypeError(`Build skill row ${index + 1} has an invalid weapon set.`);
      }
      if (skill.level !== undefined && (!Number.isInteger(skill.level) || Number(skill.level) < 1 || Number(skill.level) > 100)) {
        throw new TypeError(`Build skill row ${index + 1} has an invalid level.`);
      }
      if (skill.quality !== undefined && (!Number.isInteger(skill.quality) || Number(skill.quality) < 0 || Number(skill.quality) > 100)) {
        throw new TypeError(`Build skill row ${index + 1} has invalid quality.`);
      }
      if (skill.supports !== undefined &&
        (!Array.isArray(skill.supports) || skill.supports.length > 12 || skill.supports.some(id => typeof id !== 'string' || id.length < 1 || id.length > 256))) {
        throw new TypeError(`Build skill row ${index + 1} supports must be an array of IDs.`);
      }
    });
  }
}

export function validateBuild(value: unknown): Build {
  const cloned = safeJsonClone(value);
  if (!isRecord(cloned)) throw new TypeError('Build must be a JSON object.');
  const build = cloned as Build;
  validateKnownFields(build);
  const encoded = JSON.stringify(build);
  if (encoded.length > maximumDocumentLength) throw new TypeError('Build is larger than the 1 MiB limit.');
  return deepFreeze(build);
}

function deepFreeze<T>(value: T): T {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value as Record<string, unknown>).forEach(deepFreeze);
  return Object.freeze(value);
}

export function readBuildSnapshot(): Build {
  if (buildSnapshot) return buildSnapshot;
  let build = emptyBuild;
  const raw = readRaw(poe2BuildStorageKey);
  if (raw !== null) {
    try {
      build = validateBuild(JSON.parse(raw));
    } catch {
      build = emptyBuild;
    }
  }
  buildSnapshot = build;
  return build;
}

function subscribeBuild(listener: () => void): () => void {
  buildListeners.add(listener);
  return () => buildListeners.delete(listener);
}

export function replaceBuild(build: Build, game: Game = 'poe2'): string {
  if (game !== 'poe2') throw new TypeError('Only PoE2 builds are supported.');
  const checked = validateBuild(build);
  const encoded = JSON.stringify(checked);
  if (encoded.length > maximumDocumentLength) throw new TypeError('Build is larger than the 1 MiB limit.');
  buildSnapshot = checked;
  const warning = writeRaw(poe2BuildStorageKey, encoded);
  notifyBuild('local', warning);
  return warning;
}

/** The Character editor and the planner switch the same class-specific tree. */
export function mergePoe2Build(previous: Build, changes: Build): Build {
  const next = { ...previous, ...changes };
  const tree = previous.tree as Poe2TreeBuildState | undefined;
  const className = String(next.className ?? 'Warrior');
  const ascendancy = String(next.ascendancy ?? '');
  if (tree?.schemaVersion === 1 && !changes.tree &&
      (tree.className !== className || (tree.ascendancy === 'None' ? '' : tree.ascendancy) !== ascendancy)) {
    const { savedStates, schemaVersion, allocationMode, ...snapshot } = tree;
    // The tree editor uses the empty string for no ascendancy. Older
    // Studio snapshots use 'None'. Preserve both saved representations.
    const priorAscendancy = tree.ascendancy === 'None' ? '' : tree.ascendancy;
    const saved = { ...savedStates, [tree.className + '|' + priorAscendancy]: snapshot };
    const restored = saved[className + '|' + ascendancy] ??
      (!ascendancy ? saved[className + '|None'] : undefined) ?? {
      className, ascendancy, allocatedNodeIds: [], nodeWeaponSets: {}, attributeSelections: {},
      masterySelections: {}, variantSelections: {}, weaponSetPointBudgets: {1: 0, 2: 0, 3: 0},
      passivePointBudget: Math.max(0, Number(next.level ?? 1) - 1), ascendancyPointBudget: 0,
    };
    next.tree = { ...restored, savedStates: saved, schemaVersion, allocationMode: 0 };
  }
  if (next.weaponSet === 3 && !weaponSetsFor(next).includes(3)) next.weaponSet = 1;
  return next;
}

function patchBuild(changes: Build): void {
  replaceBuild(mergePoe2Build(readBuildSnapshot(), validateBuild(changes)));
}

export function useBuild(): Props {
  const build = useSyncExternalStore(subscribeBuild, readBuildSnapshot, () => emptyBuild);
  return { build, patch: patchBuild, active: true };
}

export function validateBuildEnvelope(
  raw: string | unknown,
  expectedGame: Game = 'poe2',
  expectedSnapshotVersion = poe2SnapshotVersion,
): BuildEnvelope {
  if (expectedGame !== 'poe2') throw new TypeError('Only PoE2 build files are supported.');
  if (typeof expectedSnapshotVersion !== 'string' || expectedSnapshotVersion.length < 1 || expectedSnapshotVersion.length > 100) {
    throw new TypeError('Expected snapshot version must contain between 1 and 100 characters.');
  }
  const safe = inspectBuildEnvelope(raw);
  if (safe.snapshotVersion !== expectedSnapshotVersion) {
    throw new TypeError(`This PoE 2 build targets ${String(safe.snapshotVersion ?? 'an unknown snapshot')}; the active snapshot is ${expectedSnapshotVersion}.`);
  }
  if (safe.patch !== poe2Patch) throw new TypeError(`This PoE 2 build targets ${String(safe.patch ?? 'an unknown patch')}; the active patch is ${poe2Patch}.`);
  return safe;
}

/** Read-only inspection still enforces the native envelope, size, shape and save validation. */
export function inspectBuildEnvelope(raw: string | unknown): BuildEnvelope {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > maximumDocumentLength) throw new TypeError('Build file is larger than the 1 MiB limit.');
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new TypeError('Build file is not valid JSON.');
    }
  }

  const safe = safeJsonClone(parsed);
  if (!isRecord(safe)) throw new TypeError('Build file must contain an envelope object.');
  if (JSON.stringify(safe).length > maximumDocumentLength) throw new TypeError('Build file is larger than the 1 MiB limit.');
  if (safe.format !== buildEnvelopeFormat) throw new TypeError('Unrecognized build file format.');
  if (safe.formatVersion !== buildEnvelopeVersion) throw new TypeError('Unsupported build envelope version.');
  if (safe.game !== 'poe2') throw new TypeError('Only PoE2 build files are supported.');
  if (safe.schemaVersion !== buildSchemaVersion) throw new TypeError('Unsupported build schema version.');
  if (typeof safe.snapshotVersion !== 'string' || !safe.snapshotVersion.trim() || safe.snapshotVersion.length > 100) {
    throw new TypeError('Build file has an invalid snapshot version.');
  }
  if (typeof safe.patch !== 'string' || !safe.patch.trim() || safe.patch.length > 100) {
    throw new TypeError('Build file has an invalid patch label.');
  }

  const build = validateBuild(safe.build);
  return {
    format: buildEnvelopeFormat,
    formatVersion: buildEnvelopeVersion,
    game: safe.game,
    schemaVersion: buildSchemaVersion,
    ...(typeof safe.snapshotVersion === 'string' ? { snapshotVersion: safe.snapshotVersion } : {}),
    ...(typeof safe.patch === 'string' ? { patch: safe.patch } : {}),
    build,
  };
}

export function importBuild(
  raw: string | unknown,
  expectedGame: Game = 'poe2',
  expectedSnapshotVersion = poe2SnapshotVersion,
): Build {
  return validateBuildEnvelope(raw, expectedGame, expectedSnapshotVersion).build;
}

export function exportBuild(
  build: Build,
  game: Game = 'poe2',
  snapshotVersion = poe2SnapshotVersion,
): string {
  if (game !== 'poe2') throw new TypeError('Only PoE2 builds are supported.');
  if (typeof snapshotVersion !== 'string' || !snapshotVersion || snapshotVersion.length > 100) {
    throw new TypeError('A verified PoE 2 snapshot version is required to export this build.');
  }
  const envelope: BuildEnvelope = {
    format: buildEnvelopeFormat,
    formatVersion: buildEnvelopeVersion,
    game,
    schemaVersion: buildSchemaVersion,
    snapshotVersion,
    patch: poe2Patch,
    build: validateBuild(build),
  };
  const encoded = JSON.stringify(envelope, null, 2);
  if (encoded.length > maximumDocumentLength) throw new TypeError('Build file is larger than the 1 MiB limit.');
  return encoded;
}
