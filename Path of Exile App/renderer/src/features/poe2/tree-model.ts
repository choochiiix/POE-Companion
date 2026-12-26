import { abyssalSkills, arcs, offsets } from './tree-positions.generated.ts';
import type {AttributeChoice, Poe2TreeData, Poe2TreeNode, TreeSnapshot, WeaponSetId} from './tree-types';

export type IndexedTreeNode = Poe2TreeNode & {links: Set<string>; search: string; arcCenters?: Map<string, [number, number]>};

export function indexTree(data: Poe2TreeData, className: string, ids?: ReadonlySet<string>, ascendancy = ''): Map<string, IndexedTreeNode> {
  const overrides = data.classNodeOverrides[className] ?? {};
  const result = new Map<string, IndexedTreeNode>();
  const sources = ids ? Array.from(ids, id => data.nodes[id]) : Object.values(data.nodes);
  for (const source of sources) {
    if (!source || !Array.isArray(source.links)) continue;
    const node = {...source, ...(overrides[source.id] ?? {})} as Poe2TreeNode;
    if (ascendancy === 'Abyssal Lich' && node.ascendancyId === 'Witch3') {
      Object.assign(node, abyssalSkills[node.id], { ascendancyId: 'Witch3b', ascendancyName: ascendancy });
    }
    result.set(node.id, {
      ...node,
      links: new Set(source.links),
      search: [node.id, node.sourceId, node.name, ...node.stats, ...(node.variantEffects ?? []).flatMap(e => e.stats)]
        .join(' ').toLowerCase(),
    } as unknown as IndexedTreeNode);
  }
  return result;
}

export function ascendancyId(data: Poe2TreeData, className: string, name: string): string {
  return data.classes.find(c => c.name === className)?.ascendancies.find(a => a.name === name)?.id ?? '';
}

export function rootsFor(data: Poe2TreeData, className: string, ascendancy: string): string[] {
  const start = data.classStartNodeIds[className];
  const ascId = ascendancyId(data, className, ascendancy);
  const roots = start ? [start] : [];
  const ascStart = ascId ? data.ascendancyStartNodeIds[ascId === 'Witch3b' ? 'Witch3' : ascId] : undefined;
  if (ascStart) roots.push(ascStart);
  return roots;
}

// The source graph lives off-map. Apply the same translation and scale to every
// node, including its start, so directions, branch angles and distances stay proportional.
export function centerAscendancy(nodes: Map<string, IndexedTreeNode>, ascId: string) {
  const offset = offsets[ascId];
  if (!offset) return nodes;
  const branch = [...nodes.values()].filter(node => node.ascendancyId === ascId);
  const start = branch.find(node => node.type === 'ascendancyStart');
  if (!start) return nodes;
  const centerX = start.x + offset[0], centerY = start.y + offset[1];
  const result = new Map(nodes);
  for (const node of branch) {
    const arcCenters = new Map<string, [number, number]>();
    for (const next of node.links) {
      const arc = arcs[[node.id, next].sort().join(':')];
      if (arc) arcCenters.set(next, [(arc[0] - centerX) * .82, (arc[1] - centerY) * .82]);
    }
    result.set(node.id, { ...node, arcCenters, x: (node.x - centerX) * .82, y: (node.y - centerY) * .82 });
  }
  return result;
}

export function isInView(node: Poe2TreeNode, view: string): boolean {
  return view === 'passive' ? !node.ascendancyId : node.ascendancyId === view;
}

export function allowedForBuild(node: Poe2TreeNode, classIndex: number, ascId: string): boolean {
  if (node.type === 'classStart') return node.classStartIndexes?.includes(classIndex) ?? false;
  if (node.ascendancyId) return !!ascId && node.ascendancyId === ascId;
  return true;
}

export function shortestPath(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  target: string,
  allowed: (node: IndexedTreeNode) => boolean,
): string[] | null {
  return shortestPaths(nodes, roots, allowed)(target);
}

/** Resume a breadth-first search for another goal with the same starts and
 * traversal rules. First discovery fixes the predecessor, including tie order. */
export function shortestPaths(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  allowed: (node: IndexedTreeNode) => boolean,
) {
  const queue = [...roots];
  const previous = new Map<string, string | null>(queue.map(id => [id, null]));
  let cursor = 0;
  return (target: string): string[] | null => {
    while (cursor < queue.length && !previous.has(target)) {
      const id = queue[cursor++];
      for (const next of nodes.get(id)?.links ?? []) {
        const node = nodes.get(next);
        if (node && !previous.has(next) && allowed(node)) {
          previous.set(next, id);
          queue.push(next);
        }
      }
    }
    if (!previous.has(target)) return null;
    const path: string[] = [];
    for (let at: string | null = target; at !== null; at = previous.get(at) ?? null) path.push(at);
    return path.reverse();
  };
}

export function reachable(nodes: Map<string, IndexedTreeNode>, roots: string[], selected: Set<string>) {
  const seen = new Set(roots);
  const queue = [...roots];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const node = nodes.get(queue[cursor]);
    for (const id of node?.links ?? []) {
      if (selected.has(id) && !seen.has(id) && nodes.get(id)?.type !== 'masteryMarker') {
        seen.add(id);
        queue.push(id);
      }
    }
  }
  return seen;
}

export function pruneDisconnected(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  selected: Set<string>,
  nodeWeaponSets: Record<string, WeaponSetId[]>,
) {
  const keep = new Set(selected);
  let changed = true;
  while (changed) {
    changed = false;
    for (const set of [1, 2, 3] as const) {
      const active = new Set([...keep].filter(id => !nodeWeaponSets[id]?.length || nodeWeaponSets[id].includes(set)));
      const connected = reachable(nodes, roots, active);
      for (const id of active) {
        if (!roots.includes(id) && !connected.has(id)) {
          keep.delete(id);
          delete nodeWeaponSets[id];
          changed = true;
        }
      }
    }
  }
  return keep;
}

export function defaultAttribute(node: Poe2TreeNode): AttributeChoice {
  const text = `${node.sourceId} ${node.name}`.toLowerCase();
  if (text.includes('dexterity')) return 'dexterity';
  if (text.includes('intelligence')) return 'intelligence';
  return 'strength';
}

export function selectedForSet(
  id: string,
  allocated: Set<string>,
  nodeWeaponSets: Record<string, WeaponSetId[]>,
  weaponSet: WeaponSetId,
) {
  return allocated.has(id) && (!nodeWeaponSets[id]?.length || nodeWeaponSets[id].includes(weaponSet));
}

export function countPoints(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  snapshot: TreeSnapshot,
  activeSet: WeaponSetId,
) {
  const rootSet = new Set(roots);
  let passive = 0, ascendancy = 0, weapon1 = 0, weapon2 = 0, weapon3 = 0;
  let passiveGranted = 0, weaponGranted = 0;
  for (const id of snapshot.allocatedNodeIds) {
    if (rootSet.has(id)) continue;
    const node = nodes.get(id);
    if (!node || node.type === 'masteryMarker' || node.isFree) continue;
    if (node.ascendancyId) ascendancy++;
    else if (snapshot.nodeWeaponSets[id]?.length) {
      if (snapshot.nodeWeaponSets[id].includes(1)) weapon1++;
      if (snapshot.nodeWeaponSets[id].includes(2)) weapon2++;
      if (snapshot.nodeWeaponSets[id].includes(3)) weapon3++;
    } else passive++;
    passiveGranted += Number(node.passivePointsGranted ?? 0) + Number(node.grantedPassivePoints ?? 0);
    weaponGranted += Number(node.weaponPassivePointsGranted ?? 0);
  }
  return {
    passive,
    ascendancy,
    weapon1,
    weapon2,
    weapon3,
    passiveBudget: Math.max(0, snapshot.passivePointBudget + passiveGranted),
    ascendancyBudget: Math.max(0, snapshot.ascendancyPointBudget),
    weaponSetBudget: Math.max(0, snapshot.weaponSetPointBudgets[String(activeSet) as '1' | '2' | '3'] + weaponGranted),
  };
}

export function allocationPath(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  selected: Set<string>,
  target: string,
  allowed: (node: IndexedTreeNode) => boolean,
): string[] | null {
  const starts = [...selected].filter(id => id === target || nodes.has(id));
  const path = shortestPath(nodes, starts.length ? starts : roots, target, allowed);
  return path?.filter(id => !selected.has(id)) ?? null;
}

/** Manifold Master is shared. Its directly linked, free Weapon Masteries
 * are the one exception to shared ascendancy allocation. These are ordinary
 * notable records in the pinned tree, distinct from mastery markers. */
export function isWeaponMastery(node: IndexedTreeNode | undefined) {
  return node?.isFree === true && node.type === 'notable' &&
    node.ascendancyId === 'Duelist1' && node.links.has('50042') &&
    node.name.startsWith('Weapon Mastery: ');
}

export function validateTreeSnapshot(
  snapshot: TreeSnapshot,
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  classIndex: number,
  ascId: string,
): string[] {
  const errors: string[] = [];
  const selected = new Set(snapshot.allocatedNodeIds);
  const permitted = (node: IndexedTreeNode) => allowedForBuild(node, classIndex, ascId);
  for (const id of selected) {
    const node = nodes.get(id);
    if (!node) errors.push(`Unknown node ${id}`);
    else if (!permitted(node)) errors.push(`Node ${id} is outside the selected class or ascendancy`);
  }
  const connected = reachable(nodes, roots, selected);
  const variantsByParent = new Map<string, string>();
  for (const id of selected) {
    if (!roots.includes(id) && nodes.get(id)?.type !== 'masteryMarker' && !connected.has(id)) {
      errors.push(`Node ${id} is disconnected from the selected start`);
    }
    const node = nodes.get(id);
    if (node?.type === 'choiceOption' && node.multipleChoiceParent) {
      const previous = variantsByParent.get(node.multipleChoiceParent);
      if (previous) errors.push(`Choice parent ${node.multipleChoiceParent} has more than one selected option`);
      variantsByParent.set(node.multipleChoiceParent, id);
    }
  }
  if (snapshot.nodeWeaponSets['50042']?.length) errors.push('Ascendancy nodes cannot be weapon-set assigned');
  const masteries = new Map<number, string>();
  for (const id of selected) {
    if (!isWeaponMastery(nodes.get(id))) continue;
    if (!selected.has('50042')) errors.push('A free Weapon Mastery requires Manifold Master');
    // A prior save without explicit assignment applies its choice to all sets.
    const sets = snapshot.nodeWeaponSets[id];
    for (const set of sets?.length ? sets : [1, 2, 3]) {
      const other = masteries.get(set);
      if (other && other !== id) {
        errors.push(`Manifold Master allows one free Weapon Mastery on weapon set ${set}. ${nodes.get(other)?.name} conflicts with ${nodes.get(id)?.name}.`);
      }
      masteries.set(set, id);
    }
  }
  for (const [id, sets] of Object.entries(snapshot.nodeWeaponSets)) {
    const node = nodes.get(id);
    if (!selected.has(id)) errors.push(`Weapon-set assignment ${id} has no allocated node`);
    if (!node) errors.push(`Unknown weapon-set node ${id}`);
    else if ((node.ascendancyId && !isWeaponMastery(node)) || node.type === 'classStart') errors.push(`Node ${id} cannot be assigned to a weapon set`);
    if (sets.includes(3) && !selected.has('50042')) errors.push('Weapon set 3 requires Manifold Master');
  }
  const totals = countPoints(nodes, roots, snapshot, 1);
  if (totals.passive > totals.passiveBudget) errors.push('Passive allocation exceeds its point budget');
  if (totals.ascendancy > totals.ascendancyBudget) errors.push('Ascendancy allocation exceeds its point budget');
  for (const set of [1, 2, 3] as const) {
    const count = totals[`weapon${set}`];
    const budget = Math.max(0, snapshot.weaponSetPointBudgets[String(set) as '1' | '2' | '3']);
    if (count > budget) errors.push(`Weapon set ${set} allocation exceeds its point budget`);
    const setNodes = new Set(snapshot.allocatedNodeIds.filter(id => {
      const assignments = snapshot.nodeWeaponSets[id];
      return !assignments?.length || assignments.includes(set);
    }));
    const setReachable = reachable(nodes, roots, setNodes);
    for (const id of setNodes) {
      if (!roots.includes(id) && !setReachable.has(id)) {
        errors.push(`Node ${id} is not connected in weapon set ${set}`);
      }
    }
  }
  return errors;
}
