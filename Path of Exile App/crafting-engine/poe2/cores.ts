import { AUGMENT_RULES } from './augment-rules.ts';
import { canonicalAugment, type AugmentRule } from './augments.ts';
import { getAugmentSpecialRule } from './augment-special.ts';
import type { ApplyResult, Augment, Item, Rng } from './engine.ts';

export const destabiliser = 'Metadata/Items/Currency/CurrencyIncursionModifySoulCore';
export const soulCores = Object.freeze(Object.values(AUGMENT_RULES).filter(r => r.coreTier !== undefined));
const theses = soulCores.filter(r => r.coreTier === 0);
export function coreProblem(item: Item, selected: unknown): string | null {
  if (item.pending || item.forgemark) return 'Finish the pending Workshop choice first.';
  const source = typeof selected === 'string' ? canonicalAugment(selected) : undefined;
  if (source?.coreTier === undefined) return 'Select a separate, unsocketed Soul Core.';
  if (!source.coreTier) return 'No tiered replacement group is verified for an Ancient Thesis.';
  if (theses.length !== 4 || !soulCores.some(r => r.coreTier === source.coreTier && r.id !== source.id))
    return 'This core has no verified same-tier or Ancient Thesis outcomes.';
  return null;
}
function output(r: AugmentRule): Augment {
  // An unsocketed result has no active bonuses until applied to a real target.
  return { id: r.id, name: r.name, icon: r.icon, effects: [],
    ...(r.level && { level: r.level }), ...(r.limit && { limit: r.limit }),
    ...(getAugmentSpecialRule(r.id)?.socketBound && { socketBound: true }) };
}
export function destabiliseCore(item: Item, selection: unknown, rng: Rng): ApplyResult {
  const issue = coreProblem(item, selection);
  if (issue) return { ok: false, reason: issue };
  const source = canonicalAugment(selection as string)!;
  const choice = Math.floor(rng.next() * 4);
  if (choice === 0)
    return { ok: true, item, secondaryAugments: [output(source), output(source)], outcome: 'success' };
  if (choice === 3) return { ok: true, item, secondaryAugments: [], outcome: 'failure' };
  const pool = choice === 1 ? soulCores.filter(r => r.coreTier === source.coreTier && r.id !== source.id) : theses;
  const rolled = pool[Math.floor(rng.next() * pool.length)]!;
  return { ok: true, item, secondaryAugments: [output(rolled)], outcome: 'success' };
}
