import { EQUIPMENT_SLOTS, availableEquipmentSlots, getEquippedItem, isRecord, itemStableId } from '../character-model.ts';
import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import { gemRequirement, progressionPlan, type ProgressionMilestone } from '../intelligence/progression.ts';
import { targetGearPlan } from '../target/gear-model.ts';
import type { ItemData, VaultEntry } from '../item-vault/model.ts';
import { targetGemPlan, configuration, placement } from '../target/gems-model.ts';
import { compareTargetPassives, isPassiveTreeData } from '../target/passives-model.ts';
import { agendaNote } from '../notes/agenda-model.ts';
import { inlineTokens, type Inline } from '../notes/reader-model.ts';
import type { GuideData } from '../guide/types.ts';
import type { Note } from '../notes/types.ts';
import type { Build } from '../platform.ts';
import type { Tool } from '../tools.ts';

export type SpotlightAction = {
  id: string; title: string; detail: string; tool: Tool; category: string;
  icon?: string | null; artKind?: 'item' | 'skill' | 'support' | 'portrait';
  noteId?: string;
  targetView?: 'Equipment' | 'Gems' | 'Passives';
  vaultEntryId?: string;
  gemKey?: string;
  passiveId?: string;
};

type Target = { name: string; build: Build };

function setFor(build: Build): 1 | 2 | 3 {
  return build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
}

function validLevel(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
}

function legacyHand(build: Build, set: number) {
  if (isRecord(build.weaponSets) && isRecord(build.weaponSets[String(set)])) return undefined;
  return isRecord(build.equipment) && isRecord(build.equipment['main-hand']) ? build.equipment['main-hand'] : undefined;
}

function installedAction(build: Build, data: GuideData): SpotlightAction | undefined {
  const set = setFor(build);
  const available = new Set(availableEquipmentSlots(build));
  const level = validLevel(build.level) ? build.level : undefined;
  const items = [...data.items.bases, ...data.items.uniques];
  const equipped = EQUIPMENT_SLOTS.filter(slot => available.has(slot.key)).flatMap(slot => {
    const value = getEquippedItem(build, slot.key, set) ?? (slot.key === 'main-hand' ? legacyHand(build, set) : undefined);
    return value ? [{ slot, value }] : [];
  });
  if (level !== undefined) for (const { slot, value } of equipped) {
    const item = items.find(item => item.id === itemStableId(value)) ?? items.find(item => item.id === value.baseId);
    const recorded = isRecord(value.requirements) ? value.requirements.level : undefined;
    const required = typeof recorded === 'number' ? recorded : item?.requirements.level;
    if (typeof required === 'number' && Number.isInteger(required) && required > level) {
      return { id: 'equipment-level', title: 'Review ' + String(value.name ?? item?.name ?? slot.label),
        detail: 'Saved ' + slot.label.toLowerCase() + ' requires level ' + required + '; current saved level is ' + level + '.',
        tool: 'character', category: 'Equipment requirement', icon: item?.icon, artKind: 'item' };
    }
  }
  const group = resolveSelectedSkillGroup(build.poe2Skills, set);
  const gem = data.skills.gems.find(row => row.id === group?.skillId && row.kind === 'active');
  if (group && gem) {
    const required = gemRequirement(group, new Map(data.skills.gems.map(row => [row.id, row])));
    if (level !== undefined && required !== null && required > level) return {
      id: 'skill-level', title: 'Review ' + gem.name + ' level', detail: 'The selected gem requires character level ' + required +
        '; the build is saved at level ' + level + '.', tool: 'skills', category: 'Gem requirement', icon: gem.icon, artKind: 'skill',
    };
    const weapon = gem.card?.weapons;
    if (weapon && !/Unarmed|Shield|The Unborn Lich/i.test(weapon) && !getEquippedItem(build, 'main-hand', set) && !legacyHand(build, set)) return {
      id: 'weapon-missing', title: 'Choose a weapon for ' + gem.name,
      detail: 'Source requires ' + weapon + '. No main-hand item is recorded for active set ' + set + '.',
      tool: 'character', category: 'Weapon setup', icon: gem.icon, artKind: 'skill',
    };
    const supports = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : undefined;
    if (supports && !supports.length && gem.recommendedSupportIds.length) return {
      id: 'supports', title: 'Prepare ' + gem.name + ' support links', detail: 'No supports are saved for this group. The source includes recommended supports; confirm unlocked sockets.',
      tool: 'links', category: 'Skill setup', icon: gem.icon, artKind: 'skill',
    };
    if (supports?.length && isRecord(group.supportMetadata)) {
      const slots = supports.flatMap(id => {
        const metadata = (group.supportMetadata as Record<string, unknown>)[id];
        return isRecord(metadata) && Number.isInteger(metadata.socket) && Number(metadata.socket) >= 1 && Number(metadata.socket) <= 5
          ? [Number(metadata.socket)] : [];
      });
      const blank = Array.from({ length: Math.max(0, ...slots) }, (_, index) => index + 1).find(slot => !slots.includes(slot));
      if (blank !== undefined && slots.length === supports.length) return {
        id: 'socket-gap', title: 'Review an empty planned socket', detail: gem.name + ' has no saved link at socket ' + blank +
          ' before an explicitly assigned higher socket. Confirm unlocked sockets in game.',
        tool: 'links', category: 'Skill setup', icon: gem.icon, artKind: 'skill',
      };
    }
  }
}

function targetAction(build: Build, target: Target, data: GuideData, vault: VaultEntry[], itemData?: ItemData): SpotlightAction | undefined {
  // Compare exact locally recorded allocations; never assume path or point feasibility.
  if (isPassiveTreeData(data.tree) && isRecord(build.tree) && isRecord(target.build.tree) &&
    Array.isArray(build.tree.allocatedNodeIds) && Array.isArray(target.build.tree.allocatedNodeIds) &&
    build.className === target.build.className && build.ascendancy === target.build.ascendancy) {
    const plan = compareTargetPassives(build, target.build, data.tree, 'active');
    const important = plan.rows.filter(row => row.status === 'missing' && ['Notable','Keystone'].includes(row.kind) && row.target && !row.target.issues.length);
    if (plan.sameIdentity && important.length) return {
      id: 'target-passives', title: 'Plan a route to ' + important[0].name,
      detail: important.length + ' target ' + (important.length === 1 ? 'notable / keystone is' : 'notables / keystones are') +
        ' missing from the recorded active set. Goal: ' + target.name + '.', tool: 'target', category: 'Target build', artKind: 'portrait',
      targetView: 'Passives', passiveId: important[0].id,
    };
  }
  if (Array.isArray(target.build.poe2Skills) && target.build.poe2Skills.length) {
    const plan = targetGemPlan(build.poe2Skills, target.build.poe2Skills, data.skills.gems, data.skills.skillTypes ?? []);
    const missing = plan.rows.filter(row => row.target.active && (row.action === 'acquire' || row.action === 'upgrade'));
    if (missing.length) {
      const first = missing[0];
      const requiredLevel = first.target.requiredLevel;
      const levelHint = requiredLevel ? validLevel(build.level) && requiredLevel > build.level
        ? ` Requires character level ${requiredLevel}; the current character is level ${build.level}.`
        : ` Character level requirement: ${requiredLevel}.` : '';
      return {
      id: 'target-gem', title: (missing[0].action === 'acquire' ? 'Prepare ' : 'Improve ') + missing[0].target.name,
      detail: configuration(missing[0].target) + ' · ' + placement(missing[0].target) +
        (missing.length > 1 ? ' · ' + missing.length + ' target gem assignments outstanding.' : '.') + levelHint,
      category: 'Target build', tool: 'target', icon: missing[0].target.gem?.icon, artKind: missing[0].target.kind,
      targetView: 'Gems', gemKey: missing[0].target.key,
      };
    }
  }
  const gear = targetGearPlan(build, target.build, vault, itemData).rows.find(row => !row.matched && !!row.target);
  if (gear?.target) {
    const source = data.items.uniques.find(item => item.id === itemStableId(gear.target)) ??
      data.items.bases.find(item => item.id === (gear.target?.baseId ?? itemStableId(gear.target)));
    return {
      id: 'target-gear', title: 'Prepare target ' + gear.label.toLowerCase(),
      detail: String(gear.target.name ?? source?.name ?? 'Saved target item') + (gear.set ? ' · Set ' + gear.set : '') +
        (gear.assigned ? ' · Exact Vault copy: ' + gear.assigned.label : ' · No exact Vault copy assigned') +
        ' differs from the current recorded equipment. Goal: ' + target.name + '.',
      tool: 'target', category: 'Target build', icon: source?.icon, artKind: 'item',
      targetView: 'Equipment', vaultEntryId: gear.assigned?.id,
    };
  }
  if (validLevel(build.level) && validLevel(target.build.level) && build.level < target.build.level) return {
    id: 'target-level', title: 'Reach level ' + target.build.level,
    detail: 'Current saved level ' + build.level + ' · Goal: ' + target.name + '.', tool: 'projection', category: 'Target build', artKind: 'portrait',
  };
}

function plainTask(tokens: Inline[]): string {
  return tokens.map(token => token.kind === 'strong' || token.kind === 'em' || token.kind === 'strike'
    ? plainTask(token.children) : token.kind === 'tag' ? '#' + token.text : token.text).join('');
}

function checklistAction(build: Build, buildId: string, milestones: ProgressionMilestone[], notes: Note[]): SpotlightAction | undefined {
  const related = notes.filter(note => note.buildId === buildId).sort((a,b) => b.updated - a.updated);
  for (const note of related) {
    const agenda = agendaNote(note);
    const pending = agenda.tasks.find(task => !task.done && !!task.text.trim());
    if (pending) return { id: 'note-task', title: plainTask(inlineTokens(pending.text)).slice(0, 140),
      detail: note.title + ' · ' + (agenda.tasks.length - agenda.done) + ' unchecked tasks.', tool: 'notes', category: 'Build journal', noteId: note.id };
  }
  for (const stage of progressionPlan(milestones)) {
    if (stage.milestone.done.includes('Reviewed')) continue;
    const task = stage.tasks.find(task => !stage.milestone.done.includes(task.id) && task.id !== 'Reviewed' &&
      (!task.title.startsWith('Reach level') || !validLevel(build.level) || build.level < stage.milestone.level));
    if (task) return { id: 'milestone-task', title: task.title, detail: stage.milestone.name + ' · ' + task.detail,
      tool: 'roadmap', category: 'Milestone checklist', artKind: 'portrait' };
  }
}

export function spotlightActions(build: Build, buildId: string, data: GuideData, target: Target | undefined,
  milestones: ProgressionMilestone[], notes: Note[], vault: VaultEntry[] = [], itemData?: ItemData): SpotlightAction[] {
  if (!Object.keys(build).length) return [];
  const installed = installedAction(build, data);
  let goal: SpotlightAction | undefined;
  if (target) {
    try { goal = targetAction(build, target, data, vault, itemData); }
    catch { /* No recommendation when exact target data cannot be compared. */ }
  }
  const checklist = checklistAction(build, buildId, milestones, notes);
  return [installed, goal, checklist].filter((value): value is SpotlightAction => !!value);
}
