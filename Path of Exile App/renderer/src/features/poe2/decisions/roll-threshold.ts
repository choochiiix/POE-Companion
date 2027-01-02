import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { Poe2EquipmentSlot, Poe2ItemRecord } from '../character-model.ts';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, recoverRollDraft, structuredSnapshot, type ExactDraft, type ItemData } from '../item-editor/item-bridge.ts';
import type { Build } from '../platform.ts';
import type { Encounter, Decision } from './compare.ts';
import { compareItemWithProtection } from './compare.ts';
import { isResistance, type GoalKey, type Goals } from './goals.ts';

export type RollTrial = { value: number; status: Decision['status']; effective: number | null; uncapped?: number; maximum?: number };
export type RollThreshold = {
  key: GoalKey;
  modId: string;
  minimum: number;
  maximum: number;
  threshold?: number;
  before: Decision;
  atThreshold?: Decision;
  adjacentFail?: Decision;
  trials: readonly RollTrial[];
  nonMonotone: boolean;
  capNote?: string;
};

const integerRange = (minimum: number, maximum: number) => {
  if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || minimum > maximum || maximum - minimum > 500)
    return [];
  return Array.from({ length: maximum - minimum + 1 }, (_, index) => minimum + index);
};

function checkFor(decision: Decision, key: GoalKey) {
  return decision.checks.find(row => row.key === key);
}

function exactDraft(data: ItemData, item: Poe2ItemRecord): ExactDraft | undefined {
  const recovered = recoverRollDraft(data, item);
  if (recovered) return recovered;
  if (item.pobReference) return;
  const raw = item as Record<string, unknown>;
  if (raw.rarity !== 'Rare' || typeof raw.baseId !== 'string' || raw.quality !== undefined && raw.quality !== 0 ||
      !Number.isSafeInteger(raw.itemLevel) || !Array.isArray(raw.rawExplicitRolls)) return;
  const modifiers = raw.rawExplicitRolls as ExactDraft['modifiers'];
  if (modifiers.some(row => !row || typeof row.id !== 'string' || !row.values ||
      Object.values(row.values).some(value => !Number.isSafeInteger(value)))) return;
  const draft = createDraft(data, raw.baseId, raw.itemLevel as number);
  const rawImplicit = raw.rawImplicitRolls;
  if (Array.isArray(rawImplicit) && rawImplicit.some(row => !row || typeof row.id !== 'string' || !row.values ||
      Object.values(row.values).some(value => !Number.isSafeInteger(value)))) return;
  return { ...draft, modifiers: structuredClone(modifiers),
    ...(Array.isArray(rawImplicit) ? { implicitRolls: structuredClone(rawImplicit) as ExactDraft['implicitRolls'] } : {}) };
}

/** Enumerate the exact catalog range and reevaluate each legal item through the production decision path. */
export function resistanceRollThreshold(
  build: Build,
  item: Poe2ItemRecord,
  slot: Poe2EquipmentSlot,
  key: GoalKey,
  data: Poe2CalculationData,
  encounter: Encounter,
  goals: Goals,
  protectInteractions: boolean,
): RollThreshold | undefined {
  if (!isResistance(key) || !goals[key] || !data.items || typeof data.items !== 'object') return;
  const draftData: ItemData = {
    catalog: parseCatalog(data.items as Parameters<typeof parseCatalog>[0]),
    uniques: (data.items as { uniques?: ItemData['uniques'] }).uniques,
    augments: Array.isArray((data.augments as { entries?: unknown } | undefined)?.entries)
      ? (data.augments as { entries: ItemData['augments'] }).entries : [],
  };
  const draft = exactDraft(draftData, item);
  if (!draft) return;
  const statId = 'base_' + key + '_damage_resistance_%';
  const candidates = draft.modifiers.flatMap((modifier, index) => {
    const definition = draftData.catalog.mods.find(row => row.id === modifier.id);
    const stat = definition?.stats.find(row => row.id === statId);
    if (!definition || !stat || stat.min === null || stat.max === null || !Number.isSafeInteger(modifier.values[statId])) return [];
    const values = integerRange(Math.min(stat.min, stat.max), Math.max(stat.min, stat.max));
    return values.length ? [{ index, modifier, definition, stat, values }] : [];
  });
  if (candidates.length !== 1) return;
  const [candidate] = candidates;
  const minimum = candidate.stat.min!;
  const maximum = candidate.stat.max!;
  const before = compareItemWithProtection(build, item, slot, data, encounter, goals, protectInteractions);
  const evaluateRoll = (value: number) => {
    const modifiers = draft.modifiers.map((modifier, index) => index === candidate.index
      ? { ...modifier, values: { ...modifier.values, [statId]: value } } : modifier);
    const replacement = structuredSnapshot(draftData, { ...draft, modifiers }).item as Poe2ItemRecord;
    return compareItemWithProtection(build, replacement, slot, data, encounter, goals, protectInteractions);
  };
  const evaluations = candidate.values.map(value => ({ value, decision: evaluateRoll(value) }));
  // The current legal value must reproduce the actual item, including any
  // implicit/augmentation or imported effects that a draft might have lost.
  const original = evaluations.find(row => row.value === candidate.modifier.values[statId]);
  if (!original || original.decision.status !== before.status ||
      JSON.stringify(original.decision.checks) !== JSON.stringify(before.checks) ||
      JSON.stringify(original.decision.reasons) !== JSON.stringify(before.reasons) ||
      evaluations.some(row => row.decision.status === 'unknown')) return;
  const passing = evaluations.filter(row => row.decision.status === 'met' && !row.decision.blocker);
  const first = passing[0];
  const adjacent = first && evaluations.find(row => row.value === first.value - 1);
  const passSeen = first !== undefined;
  const nonMonotone = passSeen && evaluations.some(row => row.value > first.value && row.decision.status !== 'met');
  const check = first ? checkFor(first.decision, key) : undefined;
  const capNote = check?.value !== null && check?.value !== undefined && check.maximum !== undefined &&
      check.uncapped !== undefined && check.uncapped > check.maximum
    ? `Effective ${key} stays at the ${check.maximum}% maximum while the uncapped total is ${check.uncapped}%.`
    : check?.maximum !== undefined && check.value === check.maximum
      ? `Effective ${key} reaches its ${check.maximum}% maximum. More ${key[0]!.toUpperCase() + key.slice(1)} from other sources can raise the uncapped total without raising effective resistance.`
      : undefined;
  return {
    key, modId: candidate.definition.id,
    minimum: Math.min(minimum, maximum), maximum: Math.max(minimum, maximum),
    ...(first && { threshold: first.value, atThreshold: first.decision, adjacentFail: adjacent?.decision }),
    before,
    trials: evaluations.map(({ value, decision }) => {
      const outcome = checkFor(decision, key);
      return { value, status: decision.status, effective: outcome?.value ?? null,
        ...(outcome?.uncapped !== undefined ? { uncapped: outcome.uncapped } : {}),
        ...(outcome?.maximum !== undefined ? { maximum: outcome.maximum } : {}) };
    }),
    nonMonotone,
    ...(capNote && { capNote }),
  };
}
