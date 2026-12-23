import type { Build } from '../platform.ts';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import { targetGearPlan } from '../target/gear-model.ts';
import { targetGemPlan, configuration, placement } from '../target/gems-model.ts';
import { targetProgression } from '../target/progression-model.ts';
import { progressionPlan, type ProgressionMilestone } from '../intelligence/progression.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { Tool } from '../tools.ts';

export const maxDesks = 45;
export const maxTasks = 160;
export const maxNotes = 14000;
export type SessionTask = { id: string; title: string; detail: string; done: boolean; tool?: Tool; origin?: string };
export type SessionDesk = { buildId: string; buildName: string; notes: string; tasks: SessionTask[] };
export type SessionStore = { schemaVersion: 1; desks: SessionDesk[] };
export type Suggestion = { id: string; title: string; detail: string; tool?: Tool; category: string };

function text(value: unknown, max: number, required = false): value is string {
  return typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0);
}

export function parseSessionStore(raw: string | null, tools: ReadonlySet<string>): SessionStore {
  if (raw === null) return { schemaVersion: 1, desks: [] };
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.schemaVersion !== 1 || !Array.isArray(value.desks) || value.desks.length > maxDesks) throw Error('Invalid session desks.');
  const ids = new Set<string>();
  for (const desk of value.desks) {
    if (!isRecord(desk) || !text(desk.buildId, 512, true) || ids.has(desk.buildId) || !text(desk.buildName, 512) ||
      !text(desk.notes, maxNotes) || !Array.isArray(desk.tasks) || desk.tasks.length > maxTasks) throw Error('Invalid session desk.');
    ids.add(desk.buildId);
    const taskIds = new Set<string>(), seeds = new Set<string>();
    for (const task of desk.tasks) {
      if (!isRecord(task) || !text(task.id, 128, true) || taskIds.has(task.id) || !text(task.title, 300, true) ||
        !text(task.detail, 1500) || typeof task.done !== 'boolean' || task.tool !== undefined && (typeof task.tool !== 'string' || !tools.has(task.tool)) ||
        task.origin !== undefined && (!text(task.origin, 3000, true) || seeds.has(task.origin))) throw Error('Invalid or duplicate session task.');
      taskIds.add(task.id);
      if (typeof task.origin === 'string') seeds.add(task.origin);
    }
  }
  return value as unknown as SessionStore;
}

function setFor(build: Build): 1 | 2 | 3 {
  return build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
}

export function currentSuggestions(build: Build): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const set = setFor(build);
  const group = resolveSelectedSkillGroup(build.poe2Skills, set);
  if (!group) suggestions.push({
    id: 'current:skill:' + set, title: 'Confirm active skill for set ' + set, detail: 'No unique enabled selected skill group is established in this saved weapon set.',
    tool: 'skills', category: 'Skills',
  });
  else if (!Array.isArray(group.supports) || !group.supports.length) {
    suggestions.push({ id: 'current:supports:' + String(group.groupId ?? group.skillId ?? set),
      title: 'Review support links for ' + String(group.name ?? 'selected skill'), detail: 'No support links are saved for this group. Confirm available sockets before adding gems.',
      tool: 'links', category: 'Skills' });
  }
  if (!isRecord(build.equipment)) suggestions.push({
    id: 'current:equipment-profile', title: 'Review equipment profile', detail: 'No saved equipment map is available to identify occupied armour and jewellery slots.', tool: 'character', category: 'Equipment',
  });
  else {
    for (const slot of EQUIPMENT_SLOTS.filter(slot => !slot.weapon)) {
      if (!getEquippedItem(build, slot.key, set)) suggestions.push({
        id: 'current:empty:' + slot.key, title: 'Review empty ' + slot.label + ' slot',
        detail: 'No item is recorded in this slot. Empty equipment can be an intentional build choice.', tool: 'loadout', category: 'Equipment',
      });
    }
  }
  const weaponSets = isRecord(build.weaponSets) && isRecord(build.weaponSets[String(set)]);
  const legacyHand = !weaponSets && isRecord(build.equipment) ? build.equipment['main-hand'] : undefined;
  if (!getEquippedItem(build, 'main-hand', set) && !isRecord(legacyHand)) suggestions.push({
    id: 'current:empty-main:' + set, title: 'Review main hand · set ' + set,
    detail: 'No main-hand item is saved for this set. Confirm whether unarmed is intentional.', tool: 'character', category: 'Equipment',
  });
  return suggestions;
}

export function goalSuggestions(current: Build, target: Build, goalId: string, skills?: SkillsSnapshot, milestone = false): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const prefix = (milestone ? 'milestone' : 'target') + ':' + goalId + ':';
  const targetTool: Tool = milestone ? 'roadmap' : 'target';
  if (typeof current.level === 'number' && typeof target.level === 'number' && target.level > current.level) suggestions.push({
    id: prefix + 'level:' + target.level, title: 'Reach level ' + target.level, detail: 'Current saved level ' + current.level + '.',
    tool: targetTool, category: 'Progression',
  });
  const gear = targetGearPlan(current, target, []);
  for (const row of gear.rows) if (!row.matched && row.target) {
    const name = String(row.target.name ?? row.target.baseType ?? row.target.itemId ?? 'target item');
    suggestions.push({ id: prefix + 'gear:' + row.key, title: 'Prepare ' + name,
      detail: row.label + (row.set ? ' · Set ' + row.set : '') + ' · Current: ' + String(row.current?.name ?? 'empty') +
        (row.lockedSet ? ' · Requires set unlock' : '') + '. Verify exact target item and requirements.',
      tool: 'loadout', category: 'Equipment' });
  }
  if (skills) {
    const plan = targetGemPlan(current.poe2Skills, target.poe2Skills, skills.gems, skills.skillTypes ?? []);
    for (const row of plan.rows.filter(row => row.action !== 'ready' && row.target.active)) {
      const verb = row.action === 'acquire' ? 'Acquire' : row.action === 'upgrade' ? 'Improve' : row.action === 'move' ? 'Reassign' : 'Review';
      suggestions.push({ id: prefix + 'gem:' + row.target.key, title: verb + ' ' + row.target.name,
        detail: configuration(row.target) + ' · ' + placement(row.target) + '. ' + row.reason, tool: 'links', category: 'Skills' });
    }
  } else if (Array.isArray(target.poe2Skills) && target.poe2Skills.length) suggestions.push({
    id: prefix + 'gems-overview', title: 'Compare target gem assignments', detail: 'Pinned gem data is unavailable. Review the target groups in the build comparison.',
    tool: targetTool, category: 'Skills',
  });
  const currentNodes = isRecord(current.tree) ? current.tree.allocatedNodeIds : undefined;
  const targetNodes = isRecord(target.tree) ? target.tree.allocatedNodeIds : undefined;
  if (Array.isArray(currentNodes) && Array.isArray(targetNodes)) {
    const known = new Set(currentNodes);
    const missing = targetNodes.filter(id => !known.has(id));
    if (missing.length) suggestions.push({ id: prefix + 'passives', title: 'Plan ' + missing.length + ' missing target passives',
      detail: 'Recorded target allocations are missing from the current tree; verify path and point budget.',
      tool: milestone ? 'tree' : 'targetTree', category: 'Passives' });
  }
  const progression = targetProgression(current, target);
  for (const act of progression.acts) for (const row of act.rewards) if (row.action === 'acquire' || row.action === 'choice') {
    suggestions.push({ id: prefix + 'reward:' + row.reward.title, title: (row.action === 'acquire' ? 'Acquire ' : 'Review choice: ') + row.reward.title,
      detail: act.title + ' · Target: ' + row.target + '. ' + row.instruction, tool: 'campaign', category: 'Campaign' });
  }
  return suggestions;
}

export function milestoneSuggestions(milestones: ProgressionMilestone[], id: string): Suggestion[] {
  const stage = progressionPlan(milestones).find(value => value.milestone.id === id);
  if (!stage) return [];
  return stage.tasks.filter(task => !stage.milestone.done.includes(task.id)).map(task => ({
    id: 'milestone:' + id + ':' + task.id,
    title: task.title, detail: task.detail,
    tool: task.id.includes(':gear:') ? 'loadout' : task.id.includes(':gems:') ? 'links' : task.id.includes(':tree:') ? 'tree' : 'roadmap',
    category: 'Milestone',
  }));
}

export function addSuggestions(tasks: SessionTask[], suggestions: Suggestion[], createId: () => string) {
  const origins = new Set(tasks.map(task => task.origin));
  const added = suggestions.filter(suggestion => {
    if (origins.has(suggestion.id)) return false;
    origins.add(suggestion.id); return true;
  }).slice(0, Math.max(0, maxTasks - tasks.length)).map(suggestion => ({
    id: createId(), title: suggestion.title.slice(0, 300), detail: suggestion.detail.slice(0, 1500),
    done: false, tool: suggestion.tool, origin: suggestion.id,
  }));
  return [...tasks, ...added];
}

export function moveTask(tasks: SessionTask[], id: string, direction: -1 | 1) {
  const index = tasks.findIndex(task => task.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= tasks.length) return tasks;
  const ordered = [...tasks];
  [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
  return ordered;
}

export function sessionText(desk: SessionDesk) {
  return ['Play session — ' + desk.buildName, ...desk.tasks.map(task =>
    '[' + (task.done ? 'x' : ' ') + '] ' + task.title + (task.detail ? '\n    ' + task.detail : '')),
    '', 'Session notes', desk.notes].join('\n');
}
