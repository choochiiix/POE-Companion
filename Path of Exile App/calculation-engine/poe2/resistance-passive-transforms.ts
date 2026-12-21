import type { Poe2Modifier } from './model.ts';

export type ResistancePassiveTransform =
  | 'fireGrantsColdLightningHalf'
  | 'chaosDoubled'
  | 'maximumFireGrantsColdLightning';

const markerStats = {
  fireGrantsColdLightningHalf: 'fireResistanceGrantsColdLightningHalf',
  chaosDoubled: 'chaosResistanceDoubled',
  maximumFireGrantsColdLightning: 'maximumFireGrantsColdLightning',
} as const;

export const resistanceTransformStats = Object.values(markerStats);

export function mapResistancePassiveLine(text: string, id: string): Poe2Modifier[] | undefined {
  const transform = resistancePassiveTransform(text);
  return transform ? [{ id, stat: markerStats[transform], kind: 'BASE', value: 1 }] : undefined;
}

export function resistanceTransformsFromModifiers(modifiers: readonly Poe2Modifier[]): ResistancePassiveTransform[] {
  return (Object.keys(markerStats) as ResistancePassiveTransform[])
    .filter(transform => modifiers.some(mod => mod.stat === markerStats[transform]));
}

/** Match complete source clauses. These flags modify the aggregated modifier list.
 * PoB2 v0.26.0 ModParser.lua (MaxResConvertTo, ResConvertTo, DOUBLED)
 * and CalcDefence.lua:860-905 define the conversion and doubling stages.
 */
export function resistancePassiveTransform(text: string): ResistancePassiveTransform | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  if (/^Modifiers to Fire Resistance also grant Cold and Lightning Resistance at 50% of their value$/i.test(line)) {
    return 'fireGrantsColdLightningHalf';
  }
  if (/^Chaos Resistance is doubled$/i.test(line)) return 'chaosDoubled';
  if (/^Modifiers to Maximum Fire Resistance also grant Maximum Cold and Lightning Resistance$/i.test(line)) {
    return 'maximumFireGrantsColdLightning';
  }
  return undefined;
}

/** Run once on the original global modifier list before resistance evaluation.
 * The character's intrinsic base and campaign penalty remain outside this list.
 * isSpecificFireModifier distinguishes FireResist from ElementalResist in
 * PoB2's source database. Expanded all-elemental modifiers must not be copied.
 * Copy each modifier's conditions and operation. Maximum-resistance conversion
 * copies BASE only, matching PoB2. Doubling is a single MORE multiplier.
 */
export function transformResistanceModifiers(
  modifiers: readonly Poe2Modifier[],
  flags: readonly ResistancePassiveTransform[],
  isSpecificFireModifier: (modifier: Poe2Modifier) => boolean,
): Poe2Modifier[] {
  const active = new Set(flags);
  const result = [...modifiers];
  for (const mod of modifiers) {
    if (mod.scope === 'local') continue;
    if (active.has('fireGrantsColdLightningHalf') && mod.stat === 'fireResistance' &&
        isSpecificFireModifier(mod)) {
      for (const element of ['cold', 'lightning'] as const) {
        result.push({ ...mod, id: `${mod.id}:fire-resistance-to-${element}`,
          stat: `${element}Resistance`, value: mod.value * 0.5 });
      }
    }
    if (active.has('maximumFireGrantsColdLightning') &&
        mod.stat === 'fireMaximumResistance' && mod.kind === 'BASE' && isSpecificFireModifier(mod)) {
      for (const element of ['cold', 'lightning'] as const) {
        result.push({ ...mod, id: `${mod.id}:maximum-fire-resistance-to-${element}`,
          stat: `${element}MaximumResistance` });
      }
    }
  }
  if (active.has('chaosDoubled')) {
    result.push({ id: 'passive:chaos-resistance-doubled', stat: 'chaosResistance', kind: 'MORE', value: 100 });
  }
  return result;
}
