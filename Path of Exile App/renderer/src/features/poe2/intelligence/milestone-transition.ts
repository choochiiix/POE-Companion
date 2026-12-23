import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, itemStableId } from '../character-model.ts';
import type { Poe2EquipmentSlot, Poe2ItemRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';

export type MilestoneSnapshot = { id: string; name: string; level: number; build: Build };
type Change = { field: string; before: unknown; after: unknown };
type Group = { index: number; set: 1 | 2 | 3; row: Record<string, unknown>; id?: string; identity?: string };

// Sorting keys avoids treating object insertion order as a change. Array order remains meaningful.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (isRecord(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function same(a: unknown, b: unknown): boolean { return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b)); }
function copy(value: unknown): unknown { return value === undefined ? undefined : structuredClone(value); }
function fields(a: Record<string, unknown>, b: Record<string, unknown>, names: readonly string[]): Change[] {
  return names.filter(key => !same(a[key], b[key])).map(field => ({ field, before: copy(a[field]), after: copy(b[field]) }));
}
function validLevel(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100 ? value : null;
}
function capturedLevel(build: Build): number | null {
  return validLevel(build.level);
}

export type MilestoneLevelCheck =
  | { status: 'unknown'; levels: null }
  | { status: 'below' | 'at' | 'above'; levels: number };

function levelCheck(target: number | null, captured: number | null): MilestoneLevelCheck {
  if (target === null || captured === null) return { status: 'unknown', levels: null };
  const difference = captured - target;
  return { status: difference < 0 ? 'below' : difference > 0 ? 'above' : 'at', levels: Math.abs(difference) };
}
function treeIdentity(build: Build): { tree: Record<string, unknown>; identity: string } | null {
  const tree = build.tree;
  if (!isRecord(tree) || typeof tree.className !== 'string' || !tree.className || typeof tree.ascendancy !== 'string' ||
      !Array.isArray(tree.allocatedNodeIds) || !tree.allocatedNodeIds.every(id => typeof id === 'string')) return null;
  const asc = (value: string) => value === 'None' ? '' : value;
  if (typeof build.className === 'string' && build.className !== tree.className) return null;
  if (typeof build.ascendancy === 'string' && asc(build.ascendancy) !== asc(tree.ascendancy)) return null;
  return { tree, identity: JSON.stringify([tree.className, asc(tree.ascendancy)]) };
}
function treeDiff(before: Build, after: Build) {
  const a = treeIdentity(before), b = treeIdentity(after);
  if (!a || !b) return { comparable: false as const, reason: 'A captured tree or its class, ascendancy, or allocations is missing or inconsistent.' };
  if (a.identity !== b.identity) return { comparable: false as const, reason: 'Captured tree class or ascendancy differs.' };
  const left = new Set(a.tree.allocatedNodeIds as string[]), right = new Set(b.tree.allocatedNodeIds as string[]);
  const retained = [...left].filter(id => right.has(id)).sort();
  // Milestone builds do not capture a tree export version or source identity.
  const limitations: string[] = ['Passive diff is source-unverified: milestone snapshots do not capture tree source or version.'];
  const setsA = a.tree.nodeWeaponSets, setsB = b.tree.nodeWeaponSets;
  const weaponSets = isRecord(setsA) && isRecord(setsB) ? retained.flatMap(id => {
    const normalize = (sets: Record<string, unknown>) => Array.isArray(sets[id]) ? [...sets[id] as unknown[]].sort() : [];
    const x = normalize(setsA), y = normalize(setsB);
    return same(x, y) ? [] : [{ id, before: x, after: y }];
  }) : (limitations.push('Weapon-set allocation maps are missing.'), []);
  const choices = ['attributeSelections', 'variantSelections', 'masterySelections'].flatMap(kind => {
    const x = a.tree[kind], y = b.tree[kind];
    if (!isRecord(x) || !isRecord(y)) { limitations.push(`${kind} is missing.`); return []; }
    return retained.flatMap(id => same(x[id], y[id]) ? [] : [{ id, kind, before: copy(x[id]), after: copy(y[id]) }]);
  });
  return { comparable: true as const, source: 'unverified' as const, added: [...right].filter(id => !left.has(id)).sort(),
    removed: [...left].filter(id => !right.has(id)).sort(), weaponSets, choices, limitations };
}

type EquipmentChange = { slot: Poe2EquipmentSlot; weaponSet: 1 | 2 | 3 | null; kind: 'added' | 'removed' | 'replaced' | 'modified';
  beforeId: string | null; afterId: string | null; changedFields: string[] };
function equipmentDiff(before: Build, after: Build) {
  const changes: EquipmentChange[] = [], limitations: string[] = [];
  for (const slot of EQUIPMENT_SLOTS) {
    const key = slot.weapon ? 'weaponSets' : 'equipment';
    if (!isRecord(before[key]) || !isRecord(after[key])) {
      const text = `Captured ${key} is missing on one or both sides.`;
      if (!limitations.includes(text)) limitations.push(text);
      continue;
    }
    for (const set of (slot.weapon ? [1, 2, 3] as const : [1] as const)) {
      const a = getEquippedItem(before, slot.key, set), b = getEquippedItem(after, slot.key, set);
      if (!a && !b) continue;
      const aId = a ? itemStableId(a) : null, bId = b ? itemStableId(b) : null;
      const instanceId = (item: Poe2ItemRecord) => typeof item.pobItemId === 'string' ? item.pobItemId : undefined;
      const replaced = !!a && !!b && (aId !== bId || (instanceId(a) !== undefined && instanceId(b) !== undefined && instanceId(a) !== instanceId(b)));
      const changedFields = a && b && !replaced ? fields(a, b, [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()).map(change => change.field) : [];
      if (!a || !b || replaced || changedFields.length) changes.push({ slot: slot.key, weaponSet: slot.weapon ? set : null,
        kind: !a ? 'added' : !b ? 'removed' : replaced ? 'replaced' : 'modified', beforeId: aId, afterId: bId, changedFields });
    }
  }
  limitations.push('Matching item IDs identify a source/base; without distinct instance IDs, a modified item may be a replacement of the same base.');
  return { changes, limitations };
}

function groups(build: Build): Group[] | null {
  if (!Array.isArray(build.poe2Skills)) return null;
  return build.poe2Skills.flatMap((row, index) => {
    if (!isRecord(row)) return [];
    const set = row.weaponSet === 2 || row.weaponSet === 3 ? row.weaponSet : 1;
    const id = typeof row.groupId === 'string' && row.groupId.trim() ? row.groupId : undefined;
    const identity = typeof row.skillId === 'string' && row.skillId ? JSON.stringify([set, row.skillId,
      row.skillDefinitionId ?? null, row.statSetId ?? null, row.skillPart ?? null]) : undefined;
    return [{ index, set, row, id, identity }];
  });
}
function skillDiff(before: Build, after: Build) {
  const a = groups(before), b = groups(after);
  if (!a || !b) return { comparable: false as const, reason: 'Captured skill groups are missing on one or both sides.' };
  const usedA = new Set<number>(), usedB = new Set<number>();
  const pairs: Array<{ a: Group; b: Group; matchedBy: 'groupId' | 'legacyIdentity' }> = [];
  for (const left of a) {
    if (!left.id) continue;
    const aa = a.filter(g => g.id === left.id && g.set === left.set);
    const bb = b.filter(g => g.id === left.id && g.set === left.set);
    if (aa.length === 1 && bb.length === 1) { pairs.push({ a: left, b: bb[0], matchedBy: 'groupId' }); usedA.add(left.index); usedB.add(bb[0].index); }
  }
  for (const left of a.filter(g => !usedA.has(g.index) && g.identity)) {
    const aa = a.filter(g => !usedA.has(g.index) && g.identity === left.identity);
    const bb = b.filter(g => !usedB.has(g.index) && g.identity === left.identity);
    if (aa.length === 1 && bb.length === 1 && (!left.id || !bb[0].id)) {
      pairs.push({ a: left, b: bb[0], matchedBy: 'legacyIdentity' }); usedA.add(left.index); usedB.add(bb[0].index);
    }
  }
  const changed = pairs.map(pair => ({ beforeIndex: pair.a.index, afterIndex: pair.b.index, set: pair.a.set,
    groupId: pair.a.id ?? pair.b.id ?? null, matchedBy: pair.matchedBy,
    changes: fields(pair.a.row, pair.b.row, ['skillId', 'skillDefinitionId', 'statSetId', 'skillPart', 'level', 'quality', 'enabled', 'supports', 'supportMetadata'])
  })).filter(pair => pair.changes.length);
  const unmatched = (rows: Group[], used: Set<number>) => rows.filter(g => !used.has(g.index)).map(g => ({ index: g.index, set: g.set, groupId: g.id ?? null, skillId: typeof g.row.skillId === 'string' ? g.row.skillId : null }));
  return { comparable: true as const, changed, unmatchedBefore: unmatched(a, usedA), unmatchedAfter: unmatched(b, usedB),
    limitations: ['Unmatched groups may be additions, removals, moves between sets, or ambiguous legacy identities.'] };
}

/** Compare adjacent saved milestones in their stored order; never evaluates or mutates builds. */
export function summarizeMilestoneTransitions(milestones: readonly MilestoneSnapshot[]) {
  return milestones.slice(1).map((to, index) => {
    const from = milestones[index];
    const a = capturedLevel(from.build), b = capturedLevel(to.build);
    const numeric = a === null || b === null ? { comparable: false, reason: 'Captured build level is missing or invalid.' }
      : a !== b ? { comparable: false, reason: 'Captured build levels differ; numeric comparison is unavailable.' }
      : { comparable: true, reason: 'Same captured level; metric comparisons still require the existing evaluator gates.' };
    const fromTarget = validLevel(from.level), toTarget = validLevel(to.level);
    const levelPlan = {
      targetDelta: fromTarget === null || toTarget === null ? null : toTarget - fromTarget,
      from: levelCheck(fromTarget, a),
      to: levelCheck(toTarget, b),
    };
    return { from: { id: from.id, name: from.name, targetLevel: from.level, capturedLevel: a },
      to: { id: to.id, name: to.name, targetLevel: to.level, capturedLevel: b }, levelPlan, numeric,
      tree: treeDiff(from.build, to.build), equipment: equipmentDiff(from.build, to.build), skills: skillDiff(from.build, to.build) };
  });
}
