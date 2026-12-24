import { changedRewardIds, readRewards } from '../campaign/campaign-planner.ts';
import type { progressionPlan } from './progression.ts';

type Stage = ReturnType<typeof progressionPlan>[number];

/** Playback follows the archived order, including equal or decreasing target levels. */
export function journeyStep(index: number, length: number, direction: -1 | 1) {
  const next = index + direction;
  return Number.isInteger(index) && next >= 0 && next < length ? next : null;
}

export function journeySummary(stage: Stage, previous?: Stage) {
  if (!previous || !stage.transition) return null;
  const { tree, equipment, skills } = stage.transition;
  const currentLevel = stage.capture.level;
  const previousLevel = previous.capture.level;
  const level = currentLevel === null || previousLevel === null ? null : currentLevel - previousLevel;
  let campaign: number | null = null;
  try { campaign = changedRewardIds(readRewards(previous.milestone.build), readRewards(stage.milestone.build)).length; }
  catch { /* Keep invalid reward inputs unresolved. */ }
  return {
    level,
    targetLevel: stage.transition.levelPlan.targetDelta,
    gear: equipment.changes.length,
    gearPartial: equipment.limitations.some(reason => reason.includes('missing')),
    passives: tree.comparable ? { added: tree.added.length, removed: tree.removed.length, changes: tree.weaponSets.length + tree.choices.length } : null,
    gems: skills.comparable ? { changed: skills.changed.length, incoming: skills.unmatchedAfter.length, outgoing: skills.unmatchedBefore.length } : null,
    campaign,
  };
}
