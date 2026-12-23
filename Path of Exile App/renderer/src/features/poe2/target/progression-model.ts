import type { Build } from '../platform.ts';
import { isRecord } from '../character-model.ts';
import { campaignActs, campaignRewards, choiceState, readRewards, rewardEffect, rewardProgress, rewardStatus, type CampaignReward, type ChoiceState } from '../campaign/campaign-planner.ts';
import type { Poe2CampaignRewardState } from '../../../../../calculation-engine/poe2/model.ts';

export type ProgressionAction = 'matched' | 'acquire' | 'verify' | 'choice' | 'review';
export type TargetRewardRow = { reward: CampaignReward; current: string; target: string; action: ProgressionAction; instruction: string };

function identity(build: Build) {
  const tree = isRecord(build.tree) ? build.tree : {};
  const rawClass = build.className ?? tree.className;
  const rawAscendancy = build.ascendancy ?? tree.ascendancy;
  return { level: typeof build.level === 'number' && Number.isInteger(build.level) && build.level >= 1 && build.level <= 100 ? build.level : null,
    className: typeof rawClass === 'string' && rawClass.trim() ? rawClass : null,
    ascendancy: typeof rawAscendancy === 'string' ? rawAscendancy.trim() && rawAscendancy !== 'None' ? rawAscendancy : 'None' : null };
}

function choiceLabel(state: ChoiceState, reward: Extract<CampaignReward, { kind:'choice' }>): string {
  switch (state) {
    case 'attribute': return rewardEffect(reward.attribute);
    case 'resistance': return rewardEffect(reward.resistance);
    case 'absent': return 'Neither acquired';
    case 'attribute-absent': return 'Attribute absent · resistance unknown';
    case 'resistance-absent': return 'Resistance absent · attribute unknown';
    case 'unknown': return 'Unknown';
  }
}

function compareReward(reward: CampaignReward, current: Poe2CampaignRewardState, target: Poe2CampaignRewardState): TargetRewardRow {
  const a = rewardStatus(current, reward), b = rewardStatus(target, reward);
  let currentText = a === 'present' && reward.kind === 'fixed' ? rewardEffect(reward.id) : a === 'absent' ? 'Absent' : 'Unknown';
  let targetText = b === 'present' && reward.kind === 'fixed' ? rewardEffect(reward.id) : b === 'absent' ? 'Absent' : 'Unknown';
  if (reward.kind === 'choice') {
    const currentChoice = choiceState(current, reward), targetChoice = choiceState(target, reward);
    currentText = choiceLabel(currentChoice, reward);
    targetText = choiceLabel(targetChoice, reward);
    if (a === 'present' && b === 'present' && currentChoice !== targetChoice) return { reward, current: currentText, target: targetText, action: 'choice', instruction: 'Different recorded selections. Review whether the target choice can be reached.' };
  }
  if (b === 'present' && a === 'absent') return { reward, current: currentText, target: targetText, action: 'acquire', instruction: 'Target reward is present and current reward is recorded absent.' };
  if (b === 'present' && a === 'unknown') return { reward, current: currentText, target: targetText, action: 'verify', instruction: 'Confirm the current reward or selected choice in game.' };
  if (b === 'unknown') return { reward, current: currentText, target: targetText, action: 'verify', instruction: 'Target state needs confirmation before planning a reward change.' };
  if (b === 'absent' && a === 'unknown') return { reward, current: currentText, target: targetText, action: 'verify', instruction: 'Current reward is unresolved. Confirm its state against the target.' };
  if (b === 'absent' && a === 'present') return { reward, current: currentText, target: targetText, action: 'review', instruction: 'Recorded target and current reward states conflict. Review the intended target.' };
  return { reward, current: currentText, target: targetText, action: 'matched', instruction: 'Recorded reward states agree.' };
}

export function targetProgression(current: Build, target: Build) {
  const before = identity(current), after = identity(target);
  const currentRewards = readRewards(current), targetRewards = readRewards(target);
  const acts = campaignActs.map(act => {
    const rows = campaignRewards.filter(reward => reward.act === act.id);
    const rewards = rows.map(reward => compareReward(reward, currentRewards, targetRewards));
    return { ...act, rewards, current: rewardProgress(currentRewards, rows), target: rewardProgress(targetRewards, rows), outstanding: rewards.filter(row => row.action !== 'matched').length };
  });
  const rows = acts.flatMap(act => act.rewards);
  const next = acts.flatMap(act => act.rewards.filter(row => row.action !== 'matched').map(row => ({ act: act.title, ...row }))).find(row => row.action === 'acquire' || row.action === 'choice') ?? acts.flatMap(act => act.rewards.filter(row => row.action !== 'matched').map(row => ({ act: act.title, ...row })))[0] ?? null;
  return { before, after, levelDelta: before.level === null || after.level === null ? null : after.level - before.level,
    acts, next, toAcquire: rows.filter(row => row.action === 'acquire').length, verify: rows.filter(row => row.action === 'verify').length, choices: rows.filter(row => row.action === 'choice').length, review: rows.filter(row => row.action === 'review').length, matched: rows.filter(row => row.action === 'matched').length };
}
