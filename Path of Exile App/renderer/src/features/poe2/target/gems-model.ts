import { createShoppingSheet, type ShoppingAssignment, type ShoppingGroup } from '../link-studio/ShoppingModel.ts';
import { gemRequirement } from '../intelligence/progression.ts';
import { supportSockets } from '../skills-model.ts';
import type { PoE2SkillGroup, SkillGem } from '../skills-types.ts';

export type GemCopy = ShoppingAssignment & {
  key: string;
  groupKey: string;
  groupId?: string;
  groupSkillId?: string;
  role: 'main' | 'support' | 'socketed';
  socket?: number;
  ordinal: number;
  sourceStatus: string;
  requiredLevel?: number | null;
};

export type GemAction = 'ready' | 'move' | 'upgrade' | 'acquire' | 'review';
export type TargetGemRow = { target: GemCopy; current?: GemCopy; action: GemAction; moves: boolean; reason: string };

function groupRecords(saved: unknown) {
  return Array.isArray(saved) ? saved.filter((value): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value)) : [];
}

function fixedConfiguration(assignment: ShoppingAssignment) {
  const gem = assignment.gem;
  return {
    ...assignment,
    level: assignment.level ?? (gem?.maxLevel === 1 ? 1 : undefined),
    quality: assignment.quality ?? (gem && (!gem.qualityApplicable || gem.maxQuality === 0) ? 0 : undefined),
  };
}

function copies(saved: unknown, groups: ShoppingGroup[], gems: SkillGem[]) {
  const records = groupRecords(saved);
  const byId = new Map(gems.map(gem => [gem.id, gem]));
  return groups.flatMap((group, index): GemCopy[] => {
    const source = records[index] ?? {};
    const groupId = typeof source.groupId === 'string' ? source.groupId : undefined;
    const groupSkillId = typeof source.skillId === 'string' ? source.skillId : undefined;
    const rawSupports = group.supports.map(support => support.id);
    const metadata = source.supportMetadata as PoE2SkillGroup['supportMetadata'] | undefined;
    const sockets = supportSockets(rawSupports, metadata);
    const taken = new Set<number>();
    const result: GemCopy[] = [];
    function add(assignment: ShoppingAssignment, role: GemCopy['role'], ordinal: number, socket?: number) {
      const fixed = fixedConfiguration(assignment);
      result.push({
        ...fixed, role, ordinal, socket, groupId, groupSkillId,
        key: JSON.stringify([group.key, role, ordinal, assignment.id, fixed.level, fixed.quality, assignment.active, socket, assignment.set]),
        groupKey: group.key,
        sourceStatus: assignment.status,
        ...(role === 'main' && { requiredLevel: gemRequirement(source, byId) }),
      });
    }
    if (group.skill) add(group.skill, 'main', 0);
    group.supports.forEach((support, ordinal) => {
      const slot = ordinal < 5 ? sockets.findIndex((id, socketIndex) => id === support.id && !taken.has(socketIndex)) : -1;
      if (slot >= 0) taken.add(slot);
      add(support, 'support', ordinal, slot >= 0 ? slot + 1 : undefined);
    });
    const embedded = Array.isArray(source.socketedSkillIds) ? source.socketedSkillIds.filter((id): id is string => typeof id === 'string') : [];
    embedded.forEach((id, ordinal) => {
      const gem = byId.get(id);
      add({
        id, name: gem?.name ?? id, gem, kind: 'skill', group: group.name, set: group.set,
        active: group.active, status: gem ? 'Socketed skill · level and quality not saved here' : 'Missing source record',
      }, 'socketed', ordinal, ordinal + 1);
    });
    return result;
  });
}

export function samePlacement(current: GemCopy, target: GemCopy) {
  const sameGroup = current.groupId && target.groupId ? current.groupId === target.groupId :
    current.group === target.group && current.groupSkillId === target.groupSkillId;
  return sameGroup && current.set === target.set && current.role === target.role && current.socket === target.socket &&
    current.active === target.active &&
    (target.role !== 'support' || target.socket !== undefined || current.ordinal === target.ordinal);
}

function known(copy: GemCopy) {
  return copy.level !== undefined && copy.quality !== undefined;
}

function exact(current: GemCopy, target: GemCopy) {
  return known(current) && known(target) && current.level === target.level && current.quality === target.quality;
}

function canUpgrade(current: GemCopy, target: GemCopy) {
  return known(current) && known(target) && current.level! <= target.level! && current.quality! <= target.quality!;
}

function validSource(copy: GemCopy) {
  return copy.gem?.selectable === true &&
    (copy.kind === 'support' ? copy.gem.kind === 'support' : copy.gem.kind === 'active');
}

function matchPhase(targets: GemCopy[], owned: GemCopy[], matches: Map<string, GemCopy>, used: Set<string>, compatible: (current: GemCopy, target: GemCopy) => boolean) {
  // Augmenting paths prevent one flexible target assignment from taking the only
  // remaining eligible current copy needed by another target.
  const candidateTargets = targets.filter(target => !matches.has(target.key));
  const candidateOwned = owned.filter(copy => !used.has(copy.key));
  const assigned = new Map<string, GemCopy>();
  const candidates = new Map(candidateTargets.map(target => [target.key, candidateOwned
    .filter(copy => copy.id === target.id && copy.kind === target.kind && compatible(copy, target))
    .sort((a, b) => Number(Boolean(samePlacement(b, target))) - Number(Boolean(samePlacement(a, target))))]));
  function allocate(target: GemCopy, visited: Set<string>): boolean {
    const options = candidates.get(target.key) ?? [];
    const free = options.find(copy => !visited.has(copy.key) && !assigned.has(copy.key));
    if (free) {
      assigned.set(free.key, target);
      return true;
    }
    for (const copy of options) {
      if (visited.has(copy.key)) continue;
      visited.add(copy.key);
      const displaced = assigned.get(copy.key);
      if (!displaced || allocate(displaced, visited)) {
        assigned.set(copy.key, target);
        return true;
      }
    }
    return false;
  }
  // Exact same-placement links survive before allowing equivalent moves.
  for (const target of candidateTargets) allocate(target, new Set());
  for (const [key, target] of assigned) {
    const copy = candidateOwned.find(value => value.key === key)!;
    used.add(key);
    matches.set(target.key, copy);
  }
}

export function targetGemPlan(currentSaved: unknown, targetSaved: unknown, gems: SkillGem[], skillTypes: string[]) {
  const currentSheet = createShoppingSheet(currentSaved, gems, skillTypes);
  const targetSheet = createShoppingSheet(targetSaved, gems, skillTypes);
  const currentCopies = copies(currentSaved, currentSheet.groups, gems);
  const targetCopies = copies(targetSaved, targetSheet.groups, gems);
  const matches = new Map<string, GemCopy>();
  const used = new Set<string>();
  const validTargets = targetCopies.filter(validSource);
  matchPhase(validTargets, currentCopies, matches, used, (current, target) => exact(current, target) && Boolean(samePlacement(current, target)));
  matchPhase(validTargets, currentCopies, matches, used, exact);
  matchPhase(validTargets, currentCopies, matches, used, canUpgrade);
  matchPhase(validTargets, currentCopies, matches, used, () => true);
  const rows: TargetGemRow[] = targetCopies.map(target => {
    const current = matches.get(target.key);
    const moves = current ? !samePlacement(current, target) : false;
    if (!validSource(target)) return { target, action: 'review', moves, reason: 'Source gem unavailable or not selectable; verify the saved assignment.' };
    if (target.gem && ((target.level !== undefined && target.gem.maxLevel != null && target.level > target.gem.maxLevel) ||
      (target.quality !== undefined && target.quality > target.gem.maxQuality))) {
      return { target, current, action: 'review', moves, reason: 'Saved target exceeds a pinned source level or quality cap. Review the exact configuration.' };
    }
    if (!current) return { target, action: 'acquire', moves, reason: 'No unallocated matching gem identity exists in the current saved assignments.' };
    if (exact(current, target)) return {
      target, current, moves, action: moves ? 'move' : 'ready',
      reason: moves ? 'Matching saved copy; change its group, weapon set, socket or enabled state.' : 'Matching saved configuration and placement.',
    };
    if (canUpgrade(current, target)) return {
      target, current, moves, action: 'upgrade',
      reason: 'Current saved level or quality is below target; obtain the requested configuration.',
    };
    return {
      target, current, moves, action: 'review',
      reason: known(current) && known(target) ? 'Current configuration exceeds the target in at least one field. Review the exact requested values.' : 'One or more saved level or quality values are unspecified.',
    };
  });
  return { rows, targetSheet, unallocated: currentCopies.filter(copy => !used.has(copy.key)) };
}

export function configuration(copy: GemCopy) {
  return `L${copy.level ?? '?'} · Q${copy.quality === undefined ? '?' : copy.quality + '%'}`;
}

export function placement(copy: GemCopy) {
  return `Set ${copy.set} · ${copy.group} · ${copy.role === 'main' ? 'Active gem' : copy.role === 'socketed' ? 'Socketed skill ' + (copy.socket ?? '?') : copy.socket ? 'Support socket ' + copy.socket : 'Additional link ' + (copy.ordinal + 1)}`;
}

export function gemChecklist(rows: TargetGemRow[], checked: Set<string>) {
  return ['Target gem checklist — saved assignments', ...rows.map(row =>
    `${checked.has(row.target.key) ? '[x]' : '[ ]'} ${row.action.toUpperCase()} ${row.target.name} · ${configuration(row.target)} · ${placement(row.target)}${row.current ? ' ← ' + configuration(row.current) + ' / ' + placement(row.current) : ''}`
  )].join('\n');
}
