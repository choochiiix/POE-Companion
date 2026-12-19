import type {
  Poe2CampaignRewardId,
  Poe2CampaignRewardState,
  Poe2Contribution,
  Poe2CalculationInput,
} from './model.ts';
import { poe2CampaignRewardIds } from './model.ts';

const choicePairs: readonly (readonly [Poe2CampaignRewardId, Poe2CampaignRewardId])[] = [
  ['act4.tawhoa.dexterity', 'act4.tawhoa.lightning-resistance'],
  ['act4.tasalio.intelligence', 'act4.tasalio.cold-resistance'],
  ['act4.ngamahu.strength', 'act4.ngamahu.fire-resistance'],
];

export function validatePoe2CampaignRewardState(value: unknown): asserts value is Poe2CampaignRewardState {
  if (value === undefined) return;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('PoE2 campaign rewards must be an object of explicit reward states.');
  }
  const state = value as Record<string, unknown>;
  for (const [id, status] of Object.entries(state)) {
    if (!(poe2CampaignRewardIds as readonly string[]).includes(id) ||
        (status !== 'present' && status !== 'absent')) {
      throw new TypeError(`Invalid PoE2 campaign reward state: ${id}.`);
    }
  }
  for (const [left, right] of choicePairs) {
    if (state[left] === 'present' && state[right] === 'present') {
      throw new TypeError(`Mutually exclusive PoE2 campaign rewards cannot both be present: ${left}, ${right}.`);
    }
  }
}

function rewardModifier(id: Poe2CampaignRewardId): Poe2Contribution[] {
  const sourceId = `campaign:${id}`;
  const modifier = (stat: Poe2Contribution['stat'], kind: Poe2Contribution['kind'], value: number): Poe2Contribution => ({
    id,
    sourceId,
    stat,
    kind,
    value,
  });
  switch (id) {
    case 'act1.beira.cold-resistance': return [modifier('coldResistance', 'BASE', 10)];
    case 'act1.king-in-mists.spirit': return [modifier('spirit', 'BASE', 30)];
    case 'act1.candlemass.life': return [modifier('life', 'BASE', 20)];
    case 'act2.sisters.lightning-resistance': return [modifier('lightningResistance', 'BASE', 10)];
    case 'act3.blackjaw.fire-resistance': return [modifier('fireResistance', 'BASE', 10)];
    case 'act3.ignagduk.spirit': return [modifier('spirit', 'BASE', 30)];
    case 'act4.hinekora.mana': return [modifier('mana', 'INC', 5)];
    case 'act4.tawhoa.dexterity': return [modifier('dexterity', 'BASE', 5)];
    case 'act4.tawhoa.lightning-resistance': return [modifier('lightningResistance', 'BASE', 5)];
    case 'act4.tasalio.intelligence': return [modifier('intelligence', 'BASE', 5)];
    case 'act4.tasalio.cold-resistance': return [modifier('coldResistance', 'BASE', 5)];
    case 'act4.ngamahu.strength': return [modifier('strength', 'BASE', 5)];
    case 'act4.ngamahu.fire-resistance': return [modifier('fireResistance', 'BASE', 5)];
    case 'act5.mysterious-vial.life': return [modifier('life', 'INC', 5)];
    case 'act5.heart-of-the-blight.spirit': return [modifier('spirit', 'BASE', 40)];
    case 'endgame.vorana.elemental-resistance': return [
      modifier('fireResistance', 'BASE', 5),
      modifier('coldResistance', 'BASE', 5),
      modifier('lightningResistance', 'BASE', 5),
    ];
    case 'endgame.uhtred.spirit': return [modifier('spirit', 'BASE', 10)];
    case 'endgame.medved.life-mana': return [modifier('life', 'INC', 5), modifier('mana', 'INC', 5)];
  }
}

export function campaignRewardContributions(input: Poe2CalculationInput): Poe2Contribution[] {
  const rewards = input.campaignRewards ?? {};
  return poe2CampaignRewardIds.flatMap(id => rewards[id] === 'present' ? rewardModifier(id) : []);
}

function choiceEffectUnknown(
  rewards: Poe2CampaignRewardState,
  effect: Poe2CampaignRewardId,
  alternative: Poe2CampaignRewardId,
): boolean {
  return rewards[effect] === undefined && rewards[alternative] !== 'present';
}

function unknownIds(
  rewards: Poe2CampaignRewardState,
  fixed: readonly Poe2CampaignRewardId[],
  choices: readonly (readonly [Poe2CampaignRewardId, Poe2CampaignRewardId])[] = [],
): string[] {
  return [
    ...fixed.filter(id => rewards[id] === undefined),
    ...choices.filter(([effect, alternative]) => choiceEffectUnknown(rewards, effect, alternative))
      .map(([effect]) => effect),
  ];
}

/** Returns reward IDs that can change a metric and are not explicitly known. */
export function unknownCampaignRewardIds(input: Poe2CalculationInput, metric: string): string[] {
  const rewards = input.campaignRewards ?? {};
  switch (metric) {
    case 'strength': return unknownIds(rewards, [], [['act4.ngamahu.strength', 'act4.ngamahu.fire-resistance']]);
    case 'dexterity': return unknownIds(rewards, [], [['act4.tawhoa.dexterity', 'act4.tawhoa.lightning-resistance']]);
    case 'intelligence': return unknownIds(rewards, [], [['act4.tasalio.intelligence', 'act4.tasalio.cold-resistance']]);
    case 'life': return [
      ...unknownIds(rewards, [
        'act1.candlemass.life', 'act5.mysterious-vial.life', 'endgame.medved.life-mana',
      ]),
      ...(input.pools.life === undefined ? unknownCampaignRewardIds(input, 'strength') : []),
    ];
    case 'mana': return [
      ...unknownIds(rewards, ['act4.hinekora.mana', 'endgame.medved.life-mana']),
      ...(input.pools.mana === undefined ? unknownCampaignRewardIds(input, 'intelligence') : []),
    ];
    case 'spirit': return unknownIds(rewards, [
      'act1.king-in-mists.spirit', 'act3.ignagduk.spirit', 'act5.heart-of-the-blight.spirit', 'endgame.uhtred.spirit',
    ]);
    case 'fireResistance': return unknownIds(rewards, [
      'act3.blackjaw.fire-resistance', 'endgame.vorana.elemental-resistance',
    ], [['act4.ngamahu.fire-resistance', 'act4.ngamahu.strength']]);
    case 'coldResistance': return unknownIds(rewards, [
      'act1.beira.cold-resistance', 'endgame.vorana.elemental-resistance',
    ], [['act4.tasalio.cold-resistance', 'act4.tasalio.intelligence']]);
    case 'lightningResistance': return unknownIds(rewards, [
      'act2.sisters.lightning-resistance', 'endgame.vorana.elemental-resistance',
    ], [['act4.tawhoa.lightning-resistance', 'act4.tawhoa.dexterity']]);
    default: return [];
  }
}

/** Spirit has an authoritative base only when every known capacity reward is resolved. */
export function campaignSpiritStateKnown(input: Poe2CalculationInput): boolean {
  return unknownCampaignRewardIds(input, 'spirit').length === 0;
}
