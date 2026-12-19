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
