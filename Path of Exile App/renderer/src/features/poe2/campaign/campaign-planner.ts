import { campaignRewardContributions, validatePoe2CampaignRewardState } from '../../../../../calculation-engine/poe2/campaign.ts';
import { poe2CampaignRewardIds } from '../../../../../calculation-engine/poe2/model.ts';
import type { Poe2CalculationInput, Poe2CampaignRewardId, Poe2CampaignRewardState } from '../../../../../calculation-engine/poe2/model.ts';
import { isRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';

export type CampaignAct = 'act1' | 'act2' | 'act3' | 'act4' | 'act5' | 'endgame';
export type RewardState = 'present' | 'absent' | 'unknown';
export type ChoiceState = 'attribute' | 'resistance' | 'absent' | 'unknown' | 'attribute-absent' | 'resistance-absent';
export type FixedReward = { kind: 'fixed'; title: string; id: Poe2CampaignRewardId; act: CampaignAct };
export type ChoiceReward = { kind: 'choice'; title: string; attribute: Poe2CampaignRewardId; resistance: Poe2CampaignRewardId; act: CampaignAct };
export type CampaignReward = FixedReward | ChoiceReward;

export const campaignActs: readonly { id: CampaignAct; title: string; short: string }[] = [
  { id: 'act1', title: 'Act 1', short: 'I' }, { id: 'act2', title: 'Act 2', short: 'II' },
  { id: 'act3', title: 'Act 3', short: 'III' }, { id: 'act4', title: 'Act 4', short: 'IV' },
  { id: 'act5', title: 'Act 5', short: 'V' }, { id: 'endgame', title: 'Endgame', short: 'E' },
];

function fixed(id: Poe2CampaignRewardId, title: string): FixedReward {
  return { kind: 'fixed', id, title, act: id.split('.')[0] as CampaignAct };
}

export const campaignRewards: readonly CampaignReward[] = [
  fixed('act1.beira.cold-resistance', 'Beira'), fixed('act1.king-in-mists.spirit', 'King in the Mists'),
  fixed('act1.candlemass.life', 'Candlemass'), fixed('act2.sisters.lightning-resistance', 'Sisters of Garukhan'),
  fixed('act3.blackjaw.fire-resistance', 'Blackjaw'), fixed('act3.ignagduk.spirit', 'Ignagduk'),
  fixed('act4.hinekora.mana', 'Eye of Hinekora · Silent Hall'),
  { kind: 'choice', title: 'Tawhoa', act: 'act4', attribute: 'act4.tawhoa.dexterity', resistance: 'act4.tawhoa.lightning-resistance' },
  { kind: 'choice', title: 'Tasalio', act: 'act4', attribute: 'act4.tasalio.intelligence', resistance: 'act4.tasalio.cold-resistance' },
  { kind: 'choice', title: 'Ngamahu', act: 'act4', attribute: 'act4.ngamahu.strength', resistance: 'act4.ngamahu.fire-resistance' },
  fixed('act5.mysterious-vial.life', 'Molten Shrine · Mysterious Vial'), fixed('act5.heart-of-the-blight.spirit', 'Heart of the Blight'),
  fixed('endgame.vorana.elemental-resistance', 'Vorana'), fixed('endgame.uhtred.spirit', 'Uhtred'),
  fixed('endgame.medved.life-mana', 'Medved'),
];

const statNames: Record<string, string> = {
  life: 'maximum Life', mana: 'maximum Mana', spirit: 'Spirit', strength: 'Strength', dexterity: 'Dexterity', intelligence: 'Intelligence',
  fireResistance: 'Fire Resistance', coldResistance: 'Cold Resistance', lightningResistance: 'Lightning Resistance',
};

/** Display pinned reward contributions exactly as provided by the calculation engine. */
export function rewardEffect(id: Poe2CampaignRewardId): string {
  const input: Poe2CalculationInput = { version: 1, ruleset: 'poe2', sources: [], pools: {}, campaignRewards: { [id]: 'present' } };
  return campaignRewardContributions(input).map(row => `+${row.value}${row.kind === 'INC' || row.stat.endsWith('Resistance') ? '%' : ''} ${statNames[row.stat] ?? row.stat}`).join(' · ');
}

export function readRewards(build: Build): Poe2CampaignRewardState {
  const calculation = isRecord(build.calculation) ? build.calculation : {};
  const rewards = calculation.campaignRewards;
  validatePoe2CampaignRewardState(rewards);
  return { ...(rewards ?? {}) };
}

export function buildWithRewards(build: Build, rewards: Poe2CampaignRewardState): Build {
  validatePoe2CampaignRewardState(rewards);
  const calculation = isRecord(build.calculation) ? { ...build.calculation } : {};
  if (Object.keys(rewards).length) calculation.campaignRewards = { ...rewards };
  else delete calculation.campaignRewards;
  return { ...build, calculation };
}

export function choiceState(state: Poe2CampaignRewardState, row: ChoiceReward): ChoiceState {
  if (state[row.attribute] === 'present') return 'attribute';
  if (state[row.resistance] === 'present') return 'resistance';
  if (state[row.attribute] === 'absent' && state[row.resistance] === 'absent') return 'absent';
  if (state[row.attribute] === 'absent') return 'attribute-absent';
  if (state[row.resistance] === 'absent') return 'resistance-absent';
  return 'unknown';
}

export function setRewardState(state: Poe2CampaignRewardState, reward: FixedReward, value: RewardState): Poe2CampaignRewardState {
  const next = { ...state };
  if (value === 'unknown') delete next[reward.id];
  else next[reward.id] = value;
  validatePoe2CampaignRewardState(next);
  return next;
}

export function setChoiceState(state: Poe2CampaignRewardState, row: ChoiceReward, value: ChoiceState): Poe2CampaignRewardState {
  const next = { ...state };
  delete next[row.attribute];
  delete next[row.resistance];
  if (value === 'attribute' || value === 'resistance') {
    next[row.attribute] = value === 'attribute' ? 'present' : 'absent';
    next[row.resistance] = value === 'resistance' ? 'present' : 'absent';
  }
  if (value === 'absent' || value === 'attribute-absent') next[row.attribute] = 'absent';
  if (value === 'absent' || value === 'resistance-absent') next[row.resistance] = 'absent';
  validatePoe2CampaignRewardState(next);
  return next;
}

export function rewardStatus(state: Poe2CampaignRewardState, row: CampaignReward): RewardState {
  if (row.kind === 'fixed') return state[row.id] ?? 'unknown';
  const choice = choiceState(state, row);
  return choice === 'attribute' || choice === 'resistance' ? 'present' : choice === 'absent' ? 'absent' : 'unknown';
}

export function rewardProgress(state: Poe2CampaignRewardState, rows: readonly CampaignReward[] = campaignRewards) {
  const statuses = rows.map(row => rewardStatus(state, row));
  return { total: rows.length, present: statuses.filter(value => value === 'present').length,
    absent: statuses.filter(value => value === 'absent').length, unknown: statuses.filter(value => value === 'unknown').length };
}

export function changedRewardIds(before: Poe2CampaignRewardState, after: Poe2CampaignRewardState) {
  return poe2CampaignRewardIds.filter(id => before[id] !== after[id]);
}
