import type {
  Poe2Attribute,
  Poe2CalculationInput,
  Poe2Contribution,
  Poe2Metric,
  Poe2Pool,
} from './model.ts';
import { stackModifiers } from './modifiers.ts';
import { deriveBaseLife, deriveBaseMana, poe2Rules } from './rules.ts';
import { campaignRewardContributions, campaignSpiritStateKnown } from './campaign.ts';

export interface Poe2ProgressionResult {
  readonly attributes: Readonly<Record<Poe2Attribute, Poe2Metric>>;
  readonly resourceBases: Partial<Record<Poe2Pool, number>>;
  readonly resourceComponents: Partial<Record<'life' | 'mana', readonly {
    readonly id: string;
    readonly label: string;
    readonly value: number;
    readonly unit: string;
  }[]>>;
}

const attributes: readonly Poe2Attribute[] = ['strength', 'dexterity', 'intelligence'];

/** Stage A: resolve base attributes, then derive class/level resources. */
export function resolveProgression(
  input: Poe2CalculationInput,
  modifiers: readonly Poe2Contribution[],
): Poe2ProgressionResult {
  const character = input.character;
  const inherentMultiplier = modifiers.some(modifier => modifier.stat === 'doubledInherentAttributeBonuses') ? 2 : 1;
  const lifePerStrength = modifiers.some(modifier => modifier.stat === 'halvedLifeFromStrength')
    ? poe2Rules.lifePerStrength / 2 : poe2Rules.lifePerStrength;
  const resolvedAttributes = Object.fromEntries(attributes.map(attribute => {
    const base = character?.baseAttributes?.[attribute];
    if (base === undefined) {
      return [attribute, { value: null, reason: `No base ${attribute} value was supplied.` }];
    }
    const raw = stackModifiers(base, modifiers, modifier => modifier.stat === attribute,
      'progression.attributes.effects');
    const value = Math.max(0, Math.round(raw.value));
    const components = [
      { id: 'class-base', label: 'Class/source base', value: base, unit: 'points' },
      ...raw.contributions.filter(modifier => modifier.kind === 'BASE').map(modifier => ({
        id: `${modifier.sourceId}:${modifier.id}`, label: modifier.id, value: modifier.value, unit: 'points',
      })),
      { id: 'increased', label: 'Net increased/reduced', value: raw.increased, unit: '%' },
      { id: 'more', label: 'Combined more/less factor', value: raw.more, unit: '×' },
    ];
    const breakdown = { ...raw, value, ruleId: 'progression.attributes.effects', components };
    return [attribute, { value, breakdown }];
  })) as Record<Poe2Attribute, Poe2Metric>;

  const resourceBases: Partial<Record<Poe2Pool, number>> = {};
  const resourceComponents: Poe2ProgressionResult['resourceComponents'] = {};
  for (const pool of ['life', 'mana'] as const) {
    const explicit = input.pools[pool];
    if (explicit !== undefined) {
      resourceBases[pool] = explicit;
      resourceComponents[pool] = [{ id: 'explicit-base', label: 'Explicit caller-supplied base', value: explicit, unit: 'points' }];
      continue;
    }
    const level = character?.level;
    const base = pool === 'life' ? character?.baseLife : character?.baseMana;
    const attribute = pool === 'life' ? 'strength' : 'intelligence';
    const attributeValue = resolvedAttributes[attribute].value;
    if (level === undefined || base === undefined || attributeValue === null) continue;
    const perLevel = pool === 'life' ? poe2Rules.lifePerLevel : poe2Rules.manaPerLevel;
    const perAttribute = (pool === 'life' ? lifePerStrength : poe2Rules.manaPerIntelligence) * inherentMultiplier;
    const levelContribution = perLevel * level;
    const attributeContribution = perAttribute * attributeValue;
    const baseTotal = pool === 'life'
      ? deriveBaseLife(base, level, attributeValue)
      : deriveBaseMana(base, level, attributeValue);
    const total = baseTotal + (perAttribute -
      (pool === 'life' ? poe2Rules.lifePerStrength : poe2Rules.manaPerIntelligence)) * attributeValue;
    resourceBases[pool] = Math.round(total);
    resourceComponents[pool] = [
      { id: 'class-base', label: 'Pinned class base', value: base, unit: 'points' },
      { id: 'level', label: `Level ${level} × ${perLevel}`, value: levelContribution, unit: 'points' },
      { id: attribute, label: `${attributeValue} ${attribute} × ${perAttribute}`, value: attributeContribution, unit: 'points' },
    ];
  }

  if (input.pools.spirit !== undefined) resourceBases.spirit = input.pools.spirit;
  else if (character?.baseSpirit !== undefined) resourceBases.spirit = character.baseSpirit;
  else if (campaignRewardContributions(input).some(modifier => modifier.stat === 'spirit') ||
      campaignSpiritStateKnown(input)) resourceBases.spirit = 0;
  if (input.pools.evasion !== undefined) resourceBases.evasion = input.pools.evasion;
  else if (character) resourceBases.evasion = poe2Rules.playerBaseEvasion;
  // These bases are zero only after a released class record was resolved; a
  // fallback identity with no class data must not turn missing inputs into zero.
  for (const pool of ['armour', 'energyShield', 'ward'] as const) {
    if (input.pools[pool] !== undefined) resourceBases[pool] = input.pools[pool];
    else if (character?.baseLife !== undefined && character.baseMana !== undefined) resourceBases[pool] = 0;
  }

  return { attributes: resolvedAttributes, resourceBases, resourceComponents };
}
