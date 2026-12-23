import { adorned } from './cultivation.generated.ts';
import { validateItem, type ApplyResult, type Engine, type Item, type Rng } from './engine.ts';

export { adorned };
export const vaalCultivationOrb = 'Metadata/Items/Currency/CurrencyIncursionMutateUnique';
export const cultivationGap = 'Only a corrupted The Adorned with its original modifier is mapped. Other Unique replacement pools are unverified.';
export const cultivationNote = 'One original modifier. The ten documented Adorned effects and their integer ranges are sampled uniformly. Game odds are unknown.';

type Mutation = (typeof adorned.pool)[number];
export interface CultivationState {
  readonly sourceId: typeof vaalCultivationOrb;
  readonly removed: { readonly id: typeof adorned.original.id; readonly value: number };
  readonly added: { readonly id: Mutation['id']; readonly value: number };
}

function format(row: Mutation | typeof adorned.original, roll: number): string {
  const text = row.text.replace('(' + row.min + '-' + row.max + ')', String(roll));
  if (roll < 0 && text.includes('% increased'))
    return text.replace(roll + '% increased', -roll + '% reduced');
  return text.replace('+-', '-');
}

function matchesInput(item: Item): boolean {
  return item.base.id === adorned.baseId && item.base.itemClass === 'Jewel' &&
    item.special?.uniqueId === adorned.uniqueId && !!item.special.corrupted && !item.special.destroyed &&
    !item.special.mirrored && !item.special.putrefied && !item.special.sanctified &&
    !item.special.hinekoraLock && !item.special.uniqueRecipe && !item.special.chanceOutcome &&
    item.rarity === 'unique' && !item.modifiers.length && !item.sockets.length &&
    !item.corruption && !item.pending && !item.forgemark && !item.quality;
}

function sourceValue(item: Item): number | undefined {
  const text = item.special?.uniqueModifiers?.join(' ') ?? '';
  const value = Number.parseInt(text, 10);
  return value >= adorned.original.min && value <= adorned.original.max &&
    text === format(adorned.original, value) ? value : undefined;
}

export function canCultivate(item: Item): string | null {
  if (item.rarity !== 'unique') return 'Vaal Cultivation Orb requires a Unique item.';
  if (item.cultivation) return 'This modifier was already cultivated. A second replacement is unverified.';
  return matchesInput(item) && sourceValue(item) !== undefined ? null : cultivationGap;
}

export function validateCultivation(item: Item): string | null {
  const state = item.cultivation;
  const problem = 'Invalid cultivated Unique, replacement source, range or rendered modifier.';
  if (!state || !matchesInput(item) || state.sourceId !== vaalCultivationOrb ||
      Object.keys(state).some(k => !['sourceId','removed','added'].includes(k)) ||
      !state.added || !state.removed || state.removed.id !== adorned.original.id ||
      [state.added,state.removed].some(roll => !Number.isSafeInteger(roll.value) ||
        Object.keys(roll).some(k => k !== 'id' && k !== 'value')) ||
      state.removed.value < adorned.original.min || state.removed.value > adorned.original.max) return problem;
  const def = adorned.pool.find(m => m.id === state.added.id);
  const lines = item.special?.uniqueModifiers;
  return def && state.added.value >= def.min && state.added.value <= def.max &&
    lines?.length === 1 && lines[0] === format(def, state.added.value) ? null : problem;
}

export function cultivate(engine: Engine, item: Item, rng: Rng): ApplyResult {
  const problem = validateItem(engine, item) ?? canCultivate(item);
  if (problem) return { ok:false, reason:problem };
  const mod = adorned.pool[Math.floor(rng.next() * adorned.pool.length)]!;
  const value = mod.min + Math.floor(rng.next() * (mod.max - mod.min + 1));
  const output: Item = {
    ...item,
    special: { ...item.special, uniqueModifiers: [format(mod, value)] },
    cultivation: {
      sourceId: vaalCultivationOrb,
      removed: { id: adorned.original.id, value: sourceValue(item)! },
      added: { id: mod.id, value },
    },
  };
  const invalid = validateItem(engine, output);
  return invalid ? { ok:false, reason:invalid } : { ok:true, item:output };
}
