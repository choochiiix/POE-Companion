export const pob2Reference = Object.freeze({
  id: 'pob2-native',
  mode: 'native-pob2-lua',
  schemaVersion: 1,
  version: '0.26.0',
  revision: '3d6df1a6600976d50131baa5698e606f31e51db5',
  archiveSha256: '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8',
  snapshot: 'PoE2 1.0.0 Hotfix 9',
} as const);

export const nativeMetrics = {
  Life: ['Life', 'points'], Mana: ['Mana', 'points'], Spirit: ['Spirit', 'points'], SpiritUnreserved: ['Unreserved Spirit', 'points'],
  EnergyShield: ['Energy Shield', 'points'], Armour: ['Armour', 'rating'], Evasion: ['Evasion', 'rating'],
  Str: ['Strength', 'points'], Dex: ['Dexterity', 'points'], Int: ['Intelligence', 'points'],
  FireResist: ['Fire resistance', '%'], ColdResist: ['Cold resistance', '%'],
  LightningResist: ['Lightning resistance', '%'], ChaosResist: ['Chaos resistance', '%'],
  AverageHit: ['Average hit', 'damage'], AverageDamage: ['Average damage', 'damage'],
  Speed: ['Action rate', '/s'], CritChance: ['Critical chance', '%'],
  CritMultiplier: ['Critical multiplier', 'multiplier'], HitChance: ['Hit chance', '%'],
  Accuracy: ['Accuracy', 'rating'], MainHandAccuracy: ['Main hand accuracy', 'rating'],
  MainHandAverageHit: ['Main hand average hit', 'damage'],
  Weapon1PhysicalMin: ['Main hand weapon physical minimum', 'damage'], Weapon1PhysicalMax: ['Main hand weapon physical maximum', 'damage'],
  TotalDPS: ['Selected skill DPS', 'damage/s'],
} as const;

export type NativeMetric = keyof typeof nativeMetrics;
export type NativeMetrics = Readonly<Record<NativeMetric, number | null>>;
export interface NativeRequest {
  readonly schemaVersion: 1;
  readonly requestId: string;
  readonly xml: string;
  readonly skillIndex?: number;
  readonly weaponSet: 1 | 2;
  readonly encounter: { readonly resistancePenalty: number; readonly enemyResistance: number };
  readonly omissions: readonly string[];
}

export interface NativeResponse {
  readonly schemaVersion: 1;
  readonly requestId: string;
  readonly provider: typeof pob2Reference;
  readonly metrics: NativeMetrics;
  readonly warnings: readonly string[];
  readonly omissions: readonly string[];
  readonly coverage: 'partial' | 'mapped';
}

export interface NativeAvailability {
  readonly provider: typeof pob2Reference;
  readonly state: 'provisioned' | 'ready' | 'unavailable' | 'closed';
  readonly available: boolean;
  readonly ready: boolean;
  readonly error: string | null;
}

export interface NativeError {
  readonly provider?: typeof pob2Reference;
  readonly requestId?: string;
  readonly error: string;
}

export const nativeRequestLimit = 4_500_000;
const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const stringList = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 1000 &&
  value.every(entry => typeof entry === 'string' && entry.length <= 2000);

export function isNativeRequest(value: unknown): value is NativeRequest {
  if (!value || typeof value !== 'object') return false;
  const request = value as NativeRequest;
  return request.schemaVersion === 1 && typeof request.requestId === 'string' &&
    /^[\w-]{1,100}$/.test(request.requestId) && typeof request.xml === 'string' &&
    request.xml.length <= 4_000_000 && /<PathOfBuilding2(?:\s|>)/.test(request.xml) &&
    !/<!\s*(?:DOCTYPE|ENTITY)/i.test(request.xml) &&
    (request.weaponSet === 1 || request.weaponSet === 2) &&
    (request.skillIndex === undefined || Number.isInteger(request.skillIndex) && inRange(request.skillIndex, 1, 1000)) &&
    !!request.encounter && inRange(request.encounter.resistancePenalty, -200, 0) &&
    inRange(request.encounter.enemyResistance, -100, 100) && stringList(request.omissions);
}

export function normalizeNativeMetrics(value: unknown): NativeMetrics {
  const metrics = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(nativeMetrics).map(key => [key,
    typeof metrics[key] === 'number' && Number.isFinite(metrics[key]) ? metrics[key] : null,
  ])) as NativeMetrics;
}

export function isNativeResponse(value: unknown, requestId: string): value is NativeResponse {
  if (!value || typeof value !== 'object') return false;
  const response = value as NativeResponse;
  return response.schemaVersion === 1 && response.requestId === requestId &&
    response.provider?.id === pob2Reference.id && response.provider.revision === pob2Reference.revision &&
    response.provider.version === pob2Reference.version && response.provider.archiveSha256 === pob2Reference.archiveSha256 &&
    (response.coverage === 'partial' || response.coverage === 'mapped') &&
    stringList(response.warnings) && stringList(response.omissions) && !!response.metrics &&
    Object.keys(nativeMetrics).every(key => {
      const metric = response.metrics[key as NativeMetric];
      return metric === null || typeof metric === 'number' && Number.isFinite(metric);
    });
}
