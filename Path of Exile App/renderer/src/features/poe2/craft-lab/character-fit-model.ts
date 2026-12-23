import type { Catalog, Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { handoffReason } from '../../../../../crafting-engine/poe2/manual-item.ts';
import { prepareRecipe, type SavedRecipe } from '../../../../../crafting-engine/poe2/recipe.ts';
import type { RecipeSimulation, RecipeTrial } from '../../../../../crafting-engine/poe2/recipe-simulation.ts';
import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/model.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import { equipmentPatch, getEquippedItem, isRecord, type Poe2EquipmentSlot } from '../character-model.ts';
import { craftedSnapshot, type ItemData } from '../item-editor/item-bridge.ts';
import { validateBuild, validateEquipmentItem, type Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';

export const MAX_FIT_SAMPLES = 40;
export const FIT_METRICS = [
  { id: 'resources.life', label: 'Maximum Life', unit: '' },
  { id: 'resistances.fire', label: 'Effective Fire resistance', unit: '%' },
  { id: 'resistances.cold', label: 'Effective Cold resistance', unit: '%' },
  { id: 'resistances.lightning', label: 'Effective Lightning resistance', unit: '%' },
  { id: 'resistances.chaos', label: 'Effective Chaos resistance', unit: '%' },
  { id: 'resources.armour', label: 'Armour rating', unit: '' },
  { id: 'resources.evasion', label: 'Evasion rating', unit: '' },
  { id: 'resources.energyShield', label: 'Energy Shield', unit: '' },
] as const;
export type FitMetric = typeof FIT_METRICS[number]['id'];
export type FitEncounter = { penalty: number; enemy: number } & NonNullable<Parameters<typeof evaluateBuild>[5]>;
export type FitCrossing = 'Crossed upward' | 'Still met' | 'Fell below' | 'Still below';
export type FitExclusion = 'Recipe stop' | 'Replay mismatch' | 'Item handoff' | 'Slot mismatch' | 'Metric gate' | 'Evaluation failed';
type Compared = {
  readonly status: 'compared'; readonly index: number; readonly seed: number; readonly itemName: string;
  readonly value: number; readonly delta: number; readonly crossing: FitCrossing;
};
type Excluded = {
  readonly status: 'excluded'; readonly index: number; readonly seed: number;
  readonly exclusion: FitExclusion; readonly reasons: readonly string[];
};
export type FitRow = Compared | Excluded;

export interface FitRequest {
  catalog: Catalog;
  itemData: ItemData;
  recipe: SavedRecipe;
  result: RecipeSimulation;
  build: Build;
  data: Poe2CalculationData;
  encounter: FitEncounter;
  slot: Poe2EquipmentSlot;
  metric: FitMetric;
  goal: number;
  count: number;
}

export function metricValue(result: Poe2CalculationResult, metric: FitMetric): number | null {
  let value: number | null;
  switch (metric) {
    case 'resources.life': value = result.resources.life.value; break;
    case 'resources.armour': value = result.resources.armour.value; break;
    case 'resources.evasion': value = result.resources.evasion.value; break;
    case 'resources.energyShield': value = result.resources.energyShield.value; break;
    case 'resistances.fire': value = result.resistances.fire.effective; break;
    case 'resistances.cold': value = result.resistances.cold.effective; break;
    case 'resistances.lightning': value = result.resistances.lightning.effective; break;
    case 'resistances.chaos': value = result.resistances.chaos.effective; break;
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Choose a bounded, evenly spaced subset of the recorded trial order,
 * independent of target success or item quality. Never pick only good rolls. */
export function fitTrialIndices(total: number, count: number): number[] {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(count) || count < 1 || count > MAX_FIT_SAMPLES)
    throw Error('Choose between 1 and 40 recorded trials.');
  const size = Math.min(total, count);
  return Array.from({ length: size }, (_, index) => Math.floor((index + .5) * total / size));
}

export function crossing(before: number, after: number, goal: number): FitCrossing {
  return before >= goal ? after >= goal ? 'Still met' : 'Fell below' : after >= goal ? 'Crossed upward' : 'Still below';
}

function sameSpend(left: Readonly<Record<string, number>>, right: Readonly<Record<string, number>>) {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => left[key] === right[key]);
}

function reason(error: unknown) { return error instanceof Error ? error.message : String(error); }
function permittedSlot(item: Item, slot: Poe2EquipmentSlot) { return item.base.allowedSlots.includes(slot); }

export function prepareCharacterFit(request: FitRequest) {
  const { catalog, itemData, recipe, result, build, data, encounter, slot, metric, goal } = request;
  if (!FIT_METRICS.some(row => row.id === metric) || !Number.isFinite(goal) ||
      metric.startsWith('resources.') && goal < 0) throw Error('Choose a valid registered character metric and goal.');
  if (!Number.isFinite(encounter.penalty) || encounter.penalty < -200 || encounter.penalty > 0 ||
      !Number.isFinite(encounter.enemy)) throw Error('The active encounter is outside the supported penalty or resistance range.');
  const indices = fitTrialIndices(result.trials.length, request.count);
  if (!indices.length) throw Error('There are no recorded recipe trials to evaluate.');
  const base = validateBuild(build);
  const activeSet = Number(base.weaponSet ?? 1);
  if (!(activeSet === 1 || activeSet === 2 || activeSet === 3) || !weaponSetsFor(base).includes(activeSet))
    throw Error('The active weapon set is unavailable for this character.');
  const before = evaluateBuild(base, data, encounter.penalty, encounter.enemy, undefined, encounter);
  const baselineEligibility = evaluateBuildMetricEligibility(before, metric);
  const baseline = metricValue(before.result, metric);
  if (baselineEligibility.status !== 'eligible' || baseline === null)
    throw Error('Baseline outside the verified metric scope. ' + baselineEligibility.reasons.join(' '));
  const replay = prepareRecipe(catalog, recipe);
  const compare = (trial: RecipeTrial, index: number): FitRow => {
    const excluded = (exclusion: FitExclusion, reasons: readonly string[]): Excluded =>
      ({ status: 'excluded', index, seed: trial.seed, exclusion, reasons });
    if (trial.stop) return excluded('Recipe stop', [trial.stop.kind + ' · ' + trial.stop.reason]);
    let run: ReturnType<typeof replay>;
    try {
      run = replay(trial.seed);
    } catch (error) { return excluded('Replay mismatch', [reason(error)]); }
    const spent = recipe.version === 2 ? run.session.spentById : Object.fromEntries(
      Object.entries(run.session.spent).filter((entry): entry is [string, number] => entry[1] !== undefined));
    if (run.stop || !sameSpend(spent, trial.spent))
      return excluded('Replay mismatch', [run.stop?.reason ?? 'Recorded currency spending differs from the exact seed replay.']);
    const item = run.session.item;
    const block = handoffReason(item);
    if (block || item.rarity === 'unique') return excluded('Item handoff', [block ?? 'Unique Workshop outcomes cannot be transferred as exact crafted equipment.']);
    if (!permittedSlot(item, slot)) return excluded('Slot mismatch', ['The resulting base does not support this equipment destination.']);
    const calculationBases = isRecord(data.items) && Array.isArray(data.items.bases) ? data.items.bases.filter(isRecord) : [];
    const canonical = calculationBases.filter(base => base.id === item.base.id);
    if (canonical.length !== 1 || canonical[0]!.itemClass !== item.base.itemClass ||
        !Array.isArray(canonical[0]!.allowedSlots) || !canonical[0]!.allowedSlots.includes(slot))
      return excluded('Slot mismatch', ['The calculation catalog does not verify this exact base and slot association.']);
    try {
      const snapshot = craftedSnapshot(itemData, item);
      if (snapshot.status !== 'structured' || !snapshot.raw) return excluded('Item handoff',
        snapshot.warnings.length ? snapshot.warnings : ['The receiving item model cannot preserve these exact rolls.']);
      // Retain the same validated payload used for saved crafted items. Give
      // each hypothetical replacement a distinct local instance identity.
      const candidate = { ...snapshot.item, itemId: 'poe2-crafted-fit-' + index + '-' + trial.seed };
      validateEquipmentItem(candidate);
      const next = validateBuild({ ...base, ...equipmentPatch(base, slot, activeSet, candidate) });
      const equipped = getEquippedItem(next, slot, activeSet);
      if (!equipped || equipped.itemId !== candidate.itemId || equipped.baseId !== item.base.id)
        return excluded('Slot mismatch', ['The candidate replacement could not be verified in the selected slot.']);
      const after = evaluateBuild(next, data, encounter.penalty, encounter.enemy, undefined, encounter);
      const eligibility = evaluateBuildMetricEligibility(after, metric);
      if (eligibility.status !== 'eligible') return excluded('Metric gate', eligibility.reasons);
      if (!comparisonGate(base, next, before, after).canCompareMetric(metric))
        return excluded('Metric gate', ['Character, equipment set or encounter context differs from the eligible baseline.']);
      const value = metricValue(after.result, metric);
      if (value === null || !Number.isFinite(value - baseline)) return excluded('Metric gate', ['Candidate value or delta is unavailable.']);
      return {
        status: 'compared', index, seed: trial.seed, itemName: String(snapshot.item.name ?? item.base.name),
        value, delta: value - baseline, crossing: crossing(baseline, value, goal),
      };
    } catch (error) { return excluded('Evaluation failed', [reason(error)]); }
  };
  return { baseline, activeSet: activeSet as 1 | 2 | 3, indices, sample: (index: number) => {
    const trial = result.trials[index];
    if (!trial) throw Error('Recorded trial index unavailable.');
    return compare(trial, index);
  } };
}

export function summarizeFit(rows: readonly FitRow[]) {
  const comparable = rows.filter((row): row is Compared => row.status === 'compared');
  const excluded = rows.filter((row): row is Excluded => row.status === 'excluded');
  const counts = { 'Crossed upward': 0, 'Still met': 0, 'Fell below': 0, 'Still below': 0 };
  for (const row of comparable) counts[row.crossing]++;
  const reasons = new Map<FitExclusion, number>();
  for (const row of excluded) reasons.set(row.exclusion, (reasons.get(row.exclusion) ?? 0) + 1);
  const sorted = [...comparable].sort((a, b) => b.value - a.value || a.index - b.index);
  return {
    comparable, excluded, counts, reasons: [...reasons],
    highest: sorted[0], lowest: sorted.at(-1),
  };
}
