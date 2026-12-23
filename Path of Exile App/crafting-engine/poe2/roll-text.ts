import type { ModRecord } from './engine.ts';

type RollTextMod = Pick<ModRecord, 'id' | 'stats' | 'text' | 'name'>;

const rangePattern = /\((-?\d+(?:\.\d+)?)[–—-](-?\d+(?:\.\d+)?)\)/g;

// The pinned PoE2 1.0.0 Hotfix 9 snapshot has null `text` for these records.
// Current PoE2DB/client data (including the 1.0.0C description fix for the
// coin modifiers) supplies the exact English templates below. Keep this
// override narrow and keyed by immutable source modifier ID.
const clientText: Readonly<Record<string, string>> = Object.freeze({
  AssassinCoinForceofWill1: '(8—10)% increased Effect of Arcane Surge on you per ten percent missing Mana',
  AssassinCoinPriceofPower1: 'Spells which do not already consume Power Charges consume a Power Charge if able to deal (10—15)% more Damage',
  AssassinCoinVarashtasIntuition1: '(30—50)% of Elemental Damage is taken from Mana before Life',
  HeistNPCIncreasedFlaskChargesGained1: '(11—15)% increased Flask Charges gained',
  HeistNPCIncreasedFlaskChargesGained2__: '(16—20)% increased Flask Charges gained',
  HeistNPCIncreasedFlaskChargesGained3: '(21—25)% increased Flask Charges gained',
  HeistNPCIncreasedFlaskChargesGained4: '(26—30)% increased Flask Charges gained',
});

// These modifiers have a variable implementation stat which the game does not
// include in its visible text. Their visible templates are still exact.
const hiddenDisplayStats: Readonly<Record<string, readonly string[]>> = Object.freeze({
  MapMonsterArmoured1: ['map_monsters_additional_strength_ratio_%_for_armour'],
  MapMonsterEvasive1: ['map_monsters_additional_dexterity_ratio_%_for_evasion'],
});

function displayTemplate(mod: RollTextMod): string {
  return clientText[mod.id] ?? mod.text ?? mod.name ?? mod.id;
}

function textNumber(value: number, precision: number): string {
  if (!Number.isFinite(value)) throw new Error('Cannot format a non-finite modifier roll.');
  const rounded = Number(value.toFixed(precision));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function presentationTransforms(stat: ModRecord['stats'][number], text: string): readonly {
  readonly label: string;
  readonly apply: (value: number) => number;
}[] {
  const rows: { label: string; apply: (value: number) => number }[] = [
    { label: 'identity', apply: value => value },
  ];
  if (stat.min !== null && stat.max !== null && stat.min < 0 && stat.max < 0)
    rows.push({ label: 'negative magnitude', apply: value => -value });
  if (stat.id.includes('_per_minute') && /\bper second\b/i.test(text))
    rows.push({ label: 'per minute to per second', apply: value => value / 60 });
  if (stat.id.includes('permyriad') && /%/.test(text))
    rows.push({ label: 'permyriad to percent', apply: value => value / 100 });
  if (stat.id === 'map_player_dodge_roll_base_travel_distance')
    rows.push({ label: 'decimetres to metres', apply: value => value / 10 });
  if (stat.id === 'heist_contract_lockdown_timer_+%_halved')
    rows.push({ label: 'halved timer', apply: value => Math.floor(value / 2) });
  return rows;
}

type Candidate = { readonly statIndex: number; readonly statId: string; readonly transform: (value: number) => number };

function candidatesForRange(
  mod: RollTextMod,
  rangeMin: number,
  rangeMax: number,
  precision: number,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const [statIndex, stat] of mod.stats.entries()) {
    if (stat.min === null || stat.max === null) continue;
    for (const { apply } of presentationTransforms(stat, displayTemplate(mod))) {
      if (textNumber(apply(stat.min), precision) === textNumber(rangeMin, precision) &&
          textNumber(apply(stat.max), precision) === textNumber(rangeMax, precision)) {
        candidates.push({ statIndex, statId: stat.id, transform: apply });
      }
    }
  }
  // A stat can match through more than one rule only when those rules render
  // the same endpoints; keep one candidate per stat id in that case.
  const distinct = new Map<string, Candidate>();
  for (const candidate of candidates) distinct.set(candidate.statId, candidate);
  return [...distinct.values()].sort((a, b) => a.statIndex - b.statIndex);
}

/** Format exact saved roll values without changing the raw values stored by the engine. */
export function formatRolledModifierText(
  mod: RollTextMod,
  values?: Readonly<Record<string, number>>,
): string {
  return formatWithValidation(mod, values, false);
}

/** Validate source bounds before displaying quality or Sanctification scaling. */
export function formatEffectiveModifierText(
  mod: RollTextMod,
  effectiveValues: Readonly<Record<string, number>>,
  originalValues: Readonly<Record<string, number>>,
): string {
  if (formatWithValidation(mod, originalValues, false).startsWith('Unresolved · '))
    return unresolvedText(mod, originalValues);
  const statIds = new Set(mod.stats.map(stat => stat.id));
  const exactKeys = (values: Readonly<Record<string, number>>) =>
    Object.keys(values).length === statIds.size && Object.keys(values).every(id => statIds.has(id));
  if (!exactKeys(originalValues) || !exactKeys(effectiveValues) ||
      Object.values(effectiveValues).some(value => !Number.isSafeInteger(value)))
    return unresolvedText(mod, effectiveValues);
  const fixed = mod.stats.filter(s => s.min === s.max && originalValues[s.id] !== effectiveValues[s.id]);
  if (!fixed.length) return formatWithValidation(mod, effectiveValues, true);
  // Fixed stats have no parenthesised range in the template. Change a printed
  // number only if exactly one fixed stat and literal map to each other.
  const text = displayTemplate(mod);
  const tokens = [...text.matchAll(/\((-?\d+(?:\.\d+)?)[–—-](-?\d+(?:\.\d+)?)\)|-?\d+(?:\.\d+)?/g)]
    .filter(match => !match[0].startsWith('('));
  const changes = [];
  for (const stat of fixed) {
    const matches = tokens.flatMap(m => {
      const precision = (m[0].split('.')[1] ?? '').length;
      const candidates = candidatesForRange(mod, +m[0], +m[0], precision);
      const candidate = candidates[0];
      if (candidates.length !== 1 || candidate?.statId !== stat.id) return [];
      const value = textNumber(candidate.transform(effectiveValues[stat.id]!), precision);
      return [{ at: m.index!, length: m[0].length, value }];
    });
    if (matches.length !== 1) return unresolvedText(mod, effectiveValues);
    changes.push(matches[0]!);
  }
  let scaled = text;
  for (const m of changes.sort((a, b) => b.at - a.at))
    scaled = scaled.slice(0, m.at) + m.value + scaled.slice(m.at + m.length);
  return formatWithValidation(mod, effectiveValues, true, scaled);
}

export const formatSanctifiedModifierText = formatEffectiveModifierText;

function unresolvedText(mod: RollTextMod, values?: Readonly<Record<string, number>>): string {
  return 'Unresolved · ' + mod.id + ' · ' +
    Object.entries(values ?? {}).map(([key, value]) => key + ' = ' + value).join(' / ');
}

function formatWithValidation(
  mod: RollTextMod,
  values: Readonly<Record<string, number>> | undefined,
  allowScaledValues: boolean,
  text = displayTemplate(mod),
): string {
  if (!values || !Object.keys(values).length) return text;
  const unresolved = () => unresolvedText(mod, values);

  for (const stat of mod.stats) {
    const value = values[stat.id];
    if (value === undefined || !Number.isSafeInteger(value)) return unresolved();
    if (stat.min === null || stat.max === null || (!allowScaledValues &&
        (value < Math.min(stat.min, stat.max) || value > Math.max(stat.min, stat.max))))
      return unresolved();
  }

  const ranges = [...text.matchAll(rangePattern)];
  const hidden = new Set(hiddenDisplayStats[mod.id] ?? []);
  if (!ranges.length) return mod.stats.some(stat => stat.min !== stat.max && !hidden.has(stat.id)) ? unresolved() : text;

  const groups = new Map<string, { indexes: number[]; candidates: Candidate[] }>();
  for (const [index, match] of ranges.entries()) {
    const rangeMin = Number(match[1]);
    const rangeMax = Number(match[2]);
    const precision = Math.max((match[1]!.split('.')[1] ?? '').length, (match[2]!.split('.')[1] ?? '').length);
    const key = `${rangeMin}\u0000${rangeMax}\u0000${precision}`;
    let group = groups.get(key);
    if (!group) {
      group = { indexes: [], candidates: candidatesForRange(mod, rangeMin, rangeMax, precision) };
      groups.set(key, group);
    }
    group.indexes.push(index);
  }

  const replacements = new Map<number, string>();
  const used = new Set<string>();
  for (const group of groups.values()) {
    if (!group.candidates.length || group.indexes.length % group.candidates.length !== 0) return unresolved();
    for (const [offset, index] of group.indexes.entries()) {
      const candidate = group.candidates[offset % group.candidates.length]!;
      const value = values[candidate.statId];
      if (value === undefined) return unresolved();
      const match = ranges[index]!;
      const precision = Math.max((match[1]!.split('.')[1] ?? '').length, (match[2]!.split('.')[1] ?? '').length);
      replacements.set(index, textNumber(candidate.transform(value), precision));
      used.add(candidate.statId);
    }
  }

  if (mod.stats.some(stat => stat.min !== stat.max && !used.has(stat.id) && !hidden.has(stat.id))) return unresolved();
  let output = '';
  let cursor = 0;
  for (const [index, match] of ranges.entries()) {
    output += text.slice(cursor, match.index) + replacements.get(index)!;
    cursor = match.index! + match[0].length;
  }
  return output + text.slice(cursor);
}
