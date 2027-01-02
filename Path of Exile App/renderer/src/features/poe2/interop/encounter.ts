import { normalizeSupportCombatContext, type SupportCombatContext } from '../support-combat-context.ts';
/** Recognized PoB configuration values remain inert until explicitly applied. */
export type ImportedEncounter = {
  resistancePenalty?: number;
  enemyFireResist?: number;
  enemyColdResist?: number;
  enemyLightningResist?: number;
  enemyChaosResist?: number;
  referenceInputs?: Array<{ name: string; attributes: Record<string, string> }>;
};
export const encounterKeys = ['resistancePenalty', 'enemyFireResist', 'enemyColdResist', 'enemyLightningResist', 'enemyChaosResist'] as const;
export function validEncounterValue(key: typeof encounterKeys[number], value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) &&
    (key === 'resistancePenalty' ? value >= -200 && value <= 0 : value >= -100 && value <= 100);
}
export function commonEncounter(value: ImportedEncounter): {penalty: number; enemy: number} | null {
  const penalty = value.resistancePenalty;
  const channels = [value.enemyFireResist, value.enemyColdResist, value.enemyLightningResist, value.enemyChaosResist];
  if (!validEncounterValue('resistancePenalty', penalty) || channels.some(n => !validEncounterValue('enemyFireResist', n)) || !channels.every(n => n === channels[0])) return null;
  return { penalty, enemy: channels[0]! };
}

/** Only exact boolean conditions with an existing Lab control can be applied. */
export function encounterConditions(value?: ImportedEncounter) {
  const result: { enemyBleeding?: boolean; enemyIgnited?: boolean; targetChilled?: boolean } = {};
  const inputs = value?.referenceInputs;
  if (!Array.isArray(inputs)) return result;
  for (const [name, key] of [
    ['conditionEnemyBleeding', 'enemyBleeding'],
    ['conditionEnemyIgnited', 'enemyIgnited'],
    ['conditionEnemyChilled', 'targetChilled'],
  ] as const) {
    const matches = inputs.filter(input => input?.name === name);
    const raw = matches.length === 1 ? matches[0].attributes?.boolean : undefined;
    if (raw === 'true' || raw === 'false') result[key] = raw === 'true';
  }
  return result;
}

const inputLabels = new Map([
  ['conditionCritRecently', 'Critical hit recently'],
  ['conditionEnemyBleeding', 'Enemy bleeding'],
  ['conditionEnemyIgnited', 'Enemy ignited'],
  ['conditionEnemyChilled', 'Enemy chilled'],
  ['multiplierNearbyEnemies', 'Nearby enemies'],
  ['multiplierNearbyRareOrUniqueEnemies', 'Nearby rare or unique enemies'],
  ['usePowerCharges', 'Use Power Charges'],
  ['windDancerStacks', 'Wind Dancer stacks'],
  ['DisableEHPGainOnBlock', 'Disable effective health gain on Block'],
]);

export function encounterReview(value?: ImportedEncounter, windActive = false) {
  const inputs = value?.referenceInputs;
  if (!Array.isArray(inputs)) return [];
  const records = inputs.filter(row => typeof row?.name === 'string' && row.attributes);
  const count = (name: string) => {
    const matches = records.filter(row => row.name === name);
    const raw = matches[0]?.attributes.number;
    if (matches.length !== 1 || typeof raw !== 'string' || !/^\d+$/.test(raw)) return;
    const n = Number(raw);
    return Number.isSafeInteger(n) ? n : undefined;
  };
  const nearby = count('multiplierNearbyEnemies');
  const rare = count('multiplierNearbyRareOrUniqueEnemies');
  const mapped = new Set(['conditionEnemyBleeding', 'conditionEnemyChilled', 'conditionEnemyIgnited']);
  return records.map(({ name, attributes }) => {
    const label = inputLabels.get(name) ?? name;
    const isCount = name.startsWith('multiplierNearby') || name === 'windDancerStacks';
    const boolean = attributes.boolean === 'true' ? 'On' : attributes.boolean === 'false' ? 'Off' : undefined;
    const display = isCount ? count(name) : boolean;
    let status = 'Reference only';
    if (records.filter(row => row.name === name).length > 1) status = 'Duplicate input';
    else if (!inputLabels.has(name)) status = 'Unknown input';
    else if (display === undefined) status = 'Invalid value';
    else if (name.startsWith('multiplierNearby') && nearby !== undefined && rare !== undefined && rare > nearby)
      status = 'Rare or unique enemies exceed the total';
    else if (name === 'multiplierNearbyRareOrUniqueEnemies' && nearby === undefined)
      status = 'Requires a valid nearby enemy total';
    else if (name === 'conditionCritRecently') status = 'Available to apply';
    else if (mapped.has(name)) status = 'Available to apply';
    else if (name === 'usePowerCharges') status = 'Scenario preference only. Charge count unspecified';
    else if (name.startsWith('multiplierNearby')) status = 'Scenario context only';
    else if (name === 'windDancerStacks') status = !windActive ? 'Inactive without Wind Dancer' : Number(display) > 3 ? 'Above the stage limit' : 'Available to apply';
    return { name, label, display: display ?? 'Unavailable', status };
  });
}

export function hasWindDancer(groups: unknown, set: unknown) {
  return Array.isArray(groups) && groups.filter(group =>
    group?.skillId === 'Metadata/Items/Gem/SkillGemWindDancer' && group.enabled !== false &&
    (group.weaponSet ?? 1) === (set ?? 1) && (group.skillPart ?? 1) === 1).length === 1;
}

export function encounterScenario(value?: ImportedEncounter, windActive = false): SupportCombatContext {
  const context: SupportCombatContext = encounterConditions(value);
  for (const {name,display,status} of encounterReview(value, windActive)) {
    if (status === 'Duplicate input') continue;
    if (name === 'conditionCritRecently' || name === 'usePowerCharges') {
      if (display === 'On' || display === 'Off')
        context[name === 'conditionCritRecently' ? 'critRecently' : 'usePowerCharges'] = display === 'On';
    }
    if (typeof display !== 'number') continue;
    if (name === 'multiplierNearbyEnemies') context.nearbyEnemies = display;
    if (name === 'multiplierNearbyRareOrUniqueEnemies') context.nearbyRareOrUniqueEnemies = display;
    if (name === 'windDancerStacks' && windActive) context.windDancerStacks = display;
  }
  return normalizeSupportCombatContext(context);
}
