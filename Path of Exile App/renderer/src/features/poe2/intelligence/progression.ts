import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';
import type { SkillGem } from '../skills-types.ts';
import { summarizeMilestoneTransitions, type MilestoneSnapshot } from './milestone-transition.ts';

export type ProgressionMilestone = MilestoneSnapshot & { notes: string; done: string[] };
export type ProgressionTask = { id: string; title: string; detail: string };

export function progressionCapture(build: Build) {
  const gear = EQUIPMENT_SLOTS.flatMap(slot => (slot.weapon ? [1, 2, 3] as const : [1] as const).flatMap(set => {
    const item = getEquippedItem(build, slot.key, set);
    return item ? [{ label: `${slot.label}${slot.weapon ? ` · Set ${set}` : ''}`, item }] : [];
  }));
  const tree = isRecord(build.tree) && Array.isArray(build.tree.allocatedNodeIds) ? build.tree.allocatedNodeIds : null;
  const gems = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : null;
  return { gear, passiveCount: tree?.length ?? null, gems,
    level: typeof build.level === 'number' && Number.isInteger(build.level) && build.level >= 1 && build.level <= 100 ? build.level : null };
}

export function progressionRequirements(milestone: ProgressionMilestone) {
  const { gear } = progressionCapture(milestone.build);
  return gear.map(({ label, item }) => {
    const requirements = isRecord(item.requirements) ? item.requirements : {};
    const values = ['level', 'strength', 'dexterity', 'intelligence'].flatMap(key => {
      const value = requirements[key];
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? [{ key, value }] : [];
    });
    return { label, name: String(item.name ?? item.baseId ?? item.itemId ?? item.id), values,
      aboveTarget: values.some(row => row.key === 'level' && row.value > milestone.level) };
  });
}

export function progressionPlan(milestones: readonly ProgressionMilestone[]) {
  const transitions = summarizeMilestoneTransitions(milestones);
  return milestones.map((milestone, index) => {
    const transition = transitions[index - 1];
    const capture = progressionCapture(milestone.build);
    const previous = milestones[index - 1];
    const taskId = (category: string) => `progression:${category}:${(previous?.id ?? 'start').slice(0, 180)}`;
    const tasks: ProgressionTask[] = [
      { id: taskId(`level-${milestone.level}`), title: `Reach level ${milestone.level}`, detail: capture.level === null ? 'Captured level unavailable.' : `Snapshot was captured at level ${capture.level}.` },
      { id: taskId('gear'), title: 'Prepare equipment', detail: transition ? `${transition.equipment.changes.length} captured slot changes. Check item requirements before equipping.` : `${capture.gear.length} occupied equipment slots in the snapshot.` },
      { id: taskId('tree'), title: 'Allocate planned passives', detail: transition?.tree.comparable ? `${transition.tree.added.length} additions, ${transition.tree.removed.length} removals, ${transition.tree.weaponSets.length + transition.tree.choices.length} allocation or option changes.` : `${capture.passiveCount ?? 'Unknown'} captured allocations. Verify path and available points.` },
      { id: taskId('gems'), title: 'Prepare gems and supports', detail: transition?.skills.comparable ? `${transition.skills.changed.length} modified groups, ${transition.skills.unmatchedAfter.length} incoming and ${transition.skills.unmatchedBefore.length} outgoing unmatched groups.` : `${capture.gems?.length ?? 'Unknown'} captured groups. Verify requirements and sockets.` },
      { id: taskId(`requirements-${milestone.level}`), title: 'Review requirements in game', detail: 'Check item and gem levels, attributes, Spirit, passive points and weapon compatibility.' },
    ];
    if (milestone.notes.trim()) tasks.push({ id: taskId('notes'), title: 'Complete milestone goals', detail: milestone.notes });
    // Preserve the archive's original Reviewed marker as the final manual sign-off.
    tasks.push({ id: 'Reviewed', title: 'Review milestone', detail: 'Confirm this snapshot matches the intended progression stage.' });
    const completed = tasks.filter(task => milestone.done.includes(task.id)).length;
    return { milestone, capture, transition, tasks, completed, requirements: progressionRequirements(milestone) };
  });
}

export function nextProgressionTask(plan: ReturnType<typeof progressionPlan>) {
  for (const stage of plan) {
    const task = stage.tasks.find(row => !stage.milestone.done.includes(row.id));
    if (task) return { milestone: stage.milestone, task };
  }
  return null;
}

export function gemRequirement(row: Record<string, unknown>, gems: Map<string, SkillGem>) {
  const gem = gems.get(String(row.skillId));
  const definitions = gem?.skillDefinitions ?? [];
  const definition = typeof row.skillDefinitionId === 'string' ? definitions.find(def => def.id === row.skillDefinitionId) : definitions.length === 1 ? definitions[0] : undefined;
  const sets = definition?.statSets ?? [];
  const statSet = typeof row.statSetId === 'string' ? sets.find(set => set.id === row.statSetId) : sets.length === 1 ? sets[0] : undefined;
  const requiredLevel = statSet?.levels.find(level => level.level === row.level)?.requiredLevel;
  return typeof requiredLevel === 'number' && Number.isFinite(requiredLevel) && requiredLevel > 0 ? requiredLevel : null;
}
