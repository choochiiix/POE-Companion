import type { Build } from '../platform.ts';
import { allowedForBuild, ascendancyId, indexTree, reachable, rootsFor, selectedForSet, type IndexedTreeNode } from '../tree-model.ts';
import type { AttributeChoice, Poe2TreeData, WeaponSetId } from '../tree-types.ts';

export type PassiveScope = 'all' | 'active' | WeaponSetId;
export type PassiveStatus = 'missing' | 'extra' | 'overlap' | 'changed';
type PassiveChoice = { label: string; value: string; key: string };

type RecordedTree = {
  className: string;
  ascendancy: string;
  activeSet: WeaponSetId;
  hasAllocationRecord: boolean;
  identityMismatch: boolean;
  allocated: Set<string>;
  nodeWeaponSets: Record<string, WeaponSetId[]>;
  attributes: Record<string, AttributeChoice>;
  variants: Record<string, number>;
  masteries: Record<string, string>;
};

export type PassiveSide = {
  name: string;
  kind: string;
  region: string;
  scope: string;
  stats: string[];
  choices: PassiveChoice[];
  connectedNames: string[];
  issues: string[];
  icon?: string;
  sourceId?: string;
};

export type PassiveTargetRow = {
  id: string;
  name: string;
  kind: string;
  status: PassiveStatus;
  important: boolean;
  ascendancy: boolean;
  current?: PassiveSide;
  target?: PassiveSide;
};

const sets = [1, 2, 3] as const;
const attrChoices: AttributeChoice[] = ['strength', 'dexterity', 'intelligence', 'damage', 'defences', 'costEfficiency'];

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown): string { return typeof value === 'string' ? value : ''; }
function ascent(value: unknown): string { return text(value) === 'None' ? '' : text(value); }
function weaponSet(value: unknown): WeaponSetId { return value === 2 || value === 3 ? value : 1; }
function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((row): row is string => typeof row === 'string') : [];
}

export function isPassiveTreeData(value: unknown): value is Poe2TreeData {
  const tree = record(value);
  return tree.game === 'poe2' && Array.isArray(tree.classes) && !!tree.nodes && typeof tree.nodes === 'object'
    && !Array.isArray(tree.nodes) && !!tree.classNodeOverrides && !!tree.classStartNodeIds && !!tree.ascendancyStartNodeIds;
}

function readTree(build: Build): RecordedTree {
  const tree = record(build.tree);
  const className = text(build.className) || text(tree.className);
  const ascendancy = build.ascendancy === undefined ? ascent(tree.ascendancy) : ascent(build.ascendancy);
  const nodeWeaponSets: Record<string, WeaponSetId[]> = {};
  const attributes: Record<string, AttributeChoice> = {};
  const variants: Record<string, number> = {};
  const masteries: Record<string, string> = {};
  for (const [id, value] of Object.entries(record(tree.nodeWeaponSets))) {
    if (!Array.isArray(value)) continue;
    const valid = sets.filter(set => value.includes(set));
    if (valid.length) nodeWeaponSets[id] = valid;
  }
  for (const [id, value] of Object.entries(record(tree.attributeSelections))) {
    if (attrChoices.includes(value as AttributeChoice)) attributes[id] = value as AttributeChoice;
  }
  for (const [id, value] of Object.entries(record(tree.variantSelections))) {
    if (typeof value === 'number' && Number.isInteger(value)) variants[id] = value;
  }
  for (const [id, value] of Object.entries(record(tree.masterySelections))) {
    if (typeof value === 'string' && value) masteries[id] = value;
  }
  return {
    className, ascendancy, activeSet: weaponSet(build.weaponSet), hasAllocationRecord: Array.isArray(tree.allocatedNodeIds),
    identityMismatch: (typeof tree.className === 'string' && tree.className !== className)
      || (typeof tree.ascendancy === 'string' && ascent(tree.ascendancy) !== ascendancy),
    allocated: new Set(stringList(tree.allocatedNodeIds)), nodeWeaponSets, attributes, variants, masteries,
  };
}

function activeSets(tree: RecordedTree, scope: PassiveScope): readonly WeaponSetId[] {
  return scope === 'all' ? sets : [scope === 'active' ? tree.activeSet : scope];
}

function chosenScope(tree: RecordedTree, id: string): string {
  return tree.nodeWeaponSets[id]?.length ? 'Weapon set ' + tree.nodeWeaponSets[id]!.join(', ') : 'All weapon sets';
}

function category(node?: IndexedTreeNode): string {
  if (!node) return 'Unresolved';
  if (node.isMastery || node.type === 'masteryMarker') return 'Mastery';
  if (node.isKeystone || node.type === 'keystone') return 'Keystone';
  if (node.type === 'variant' || node.isMultipleChoiceVariant) return 'Variant';
  if (node.isNotable || node.type === 'notable') return 'Notable';
  if (node.isJewelSocket || node.type === 'jewelSocket') return 'Jewel socket';
  if (node.type === 'choiceOption' || node.type === 'choiceParent') return 'Choice';
  if (node.isGenericAttribute || node.type === 'attribute') return 'Attribute';
  return 'Small passive';
}

function masteryEffect(node: IndexedTreeNode, id: string): Record<string, unknown> {
  const source = node as unknown as Record<string, unknown>;
  const effects = source.masteryEffects ?? source.masteries;
  if (Array.isArray(effects)) return record(effects.find(row => record(row).id === id));
  return record(record(effects)[id]);
}

function describeNode(tree: RecordedTree, node: IndexedTreeNode | undefined, id: string, connectedNames: string[]): PassiveSide {
  const scope = chosenScope(tree, id);
  const choices: PassiveChoice[] = [{ label: 'Allocation scope', value: scope, key: scope }];
  const stats = node?.stats.slice() ?? [];
  const issues: string[] = [];
  if (!node) issues.push('The saved node ID has no record in this pinned tree snapshot.');
  if (node?.isGenericAttribute || node?.type === 'attribute' || tree.attributes[id]) {
    const selected = tree.attributes[id];
    choices.push({ label: 'Attribute choice', key: selected ?? '', value: selected ?? 'No recorded choice' });
  }
  if (node?.type === 'variant' || node?.isMultipleChoiceVariant || tree.variants[id] !== undefined) {
    const selected = tree.variants[id];
    const effect = node?.variantEffects?.find(row => row.effectId === selected);
    choices.push({
      label: 'Variant effect', key: String(selected ?? ''),
      value: effect ? [effect.skillName, ...effect.stats].filter(Boolean).join(' · ') || 'Effect ' + selected :
        selected === undefined ? 'No recorded choice' : 'Unresolved effect ' + selected,
    });
    if (effect) stats.push(...effect.stats);
    else if (selected !== undefined) issues.push('This recorded variant has no matching source effect.');
  }
  if (node?.isMastery || tree.masteries[id] !== undefined) {
    const selected = tree.masteries[id];
    const effect = selected && node ? masteryEffect(node, selected) : {};
    const effectStats = stringList(effect.stats ?? effect.effects);
    choices.push({
      label: 'Mastery selection', key: selected ?? '',
      value: selected ? text(effect.name) || effectStats.join(' · ') || 'Effect ID ' + selected : 'No recorded selection',
    });
    stats.push(...effectStats);
    if (selected && !Object.keys(effect).length) issues.push('The mastery choice is recorded, but its exact effect is unavailable in the pinned tree data.');
    if (node?.type === 'masteryMarker') issues.push('This is a mastery marker, not a normal spendable passive node.');
  }
  return {
    name: node?.name || id,
    kind: category(node),
    region: node?.ascendancyName ? node.ascendancyName : node?.ascendancyId ?? 'Regular passive tree',
    scope, stats: [...new Set(stats)], choices, connectedNames, issues,
    icon: node?.icon, sourceId: node?.sourceId,
  };
}

type GraphSlice = {
  selected: Set<string>;
  records: Set<string>;
  paths: Set<string>;
  neighbours: Map<string, Set<string>>;
  unresolved: string[];
  disconnected: string[];
  outsideClass: string[];
};

function graphSlice(data: Poe2TreeData, tree: RecordedTree, nodes: Map<string, IndexedTreeNode>, scope: PassiveScope): GraphSlice {
  const roots = rootsFor(data, tree.className, tree.ascendancy);
  const rootSet = new Set(roots);
  const selected = new Set<string>();
  const paths = new Set<string>();
  const neighbours = new Map<string, Set<string>>();
  const disconnected = new Set<string>();
  const outsideClass = new Set<string>();
  const cls = data.classes.find(row => row.name === tree.className);
  const ascId = ascendancyId(data, tree.className, tree.ascendancy);
  for (const set of activeSets(tree, scope)) {
    const active = new Set([...tree.allocated].filter(id => selectedForSet(id, tree.allocated, tree.nodeWeaponSets, set)));
    const reached = reachable(nodes, roots, active);
    for (const id of active) {
      selected.add(id);
      const node = nodes.get(id);
      if (!node || node.type === 'masteryMarker') continue;
      if (!reached.has(id)) disconnected.add(id);
      if (!cls || !allowedForBuild(node, cls.treeIndex, ascId)) outsideClass.add(id);
    }
    const vertices = new Set([...active, ...roots]);
    for (const id of vertices) {
      const node = nodes.get(id);
      if (!node || node.type === 'masteryMarker') continue;
      for (const next of node.links) {
        const neighbour = nodes.get(next);
        if (!vertices.has(next) || !neighbour || neighbour.type === 'masteryMarker') continue;
        paths.add(JSON.stringify([id, next].sort()));
        const adjacent = neighbours.get(id) ?? new Set<string>();
        adjacent.add(next);
        neighbours.set(id, adjacent);
      }
    }
  }
  const records = new Set([...selected, ...Object.keys(tree.masteries).filter(id =>
    activeSets(tree, scope).some(set => !tree.nodeWeaponSets[id]?.length || tree.nodeWeaponSets[id]!.includes(set)))]);
  for (const id of rootSet) records.delete(id);
  for (const id of records) {
    const node = nodes.get(id);
    if (node?.type === 'classStart' || node?.type === 'ascendancyStart') records.delete(id);
  }
  return {
    selected, records, paths, neighbours, unresolved: [...records].filter(id => !nodes.has(id)),
    disconnected: [...disconnected], outsideClass: [...outsideClass],
  };
}

export function compareTargetPassives(currentBuild: Build, targetBuild: Build, data: Poe2TreeData, scope: PassiveScope = 'all') {
  const current = readTree(currentBuild), target = readTree(targetBuild);
  const currentNodes = indexTree(data, current.className, undefined, current.ascendancy);
  const targetNodes = indexTree(data, target.className, undefined, target.ascendancy);
  const a = graphSlice(data, current, currentNodes, scope), b = graphSlice(data, target, targetNodes, scope);
  const names = (slice: GraphSlice, nodes: Map<string, IndexedTreeNode>, id: string) =>
    [...(slice.neighbours.get(id) ?? [])].map(other => nodes.get(other)?.name || other).sort();
  const counts: Record<PassiveStatus, number> = { missing: 0, extra: 0, overlap: 0, changed: 0 };
  const rows: PassiveTargetRow[] = [];
  for (const id of new Set([...a.records, ...b.records])) {
    const before = a.records.has(id) ? describeNode(current, currentNodes.get(id), id, names(a, currentNodes, id)) : undefined;
    const after = b.records.has(id) ? describeNode(target, targetNodes.get(id), id, names(b, targetNodes, id)) : undefined;
    const selected = after ?? before!;
    const choiceKey = (side: PassiveSide) => JSON.stringify([side.choices.map(row => [row.label, row.key]), side.name, side.region, side.stats, side.sourceId]);
    const status = !before ? 'missing' : !after ? 'extra' : choiceKey(before) === choiceKey(after) ? 'overlap' : 'changed';
    counts[status]++;
    const kind = selected.kind;
    rows.push({
      id, name: selected.name, kind, status,
      important: ['Notable', 'Keystone', 'Mastery', 'Variant', 'Jewel socket', 'Choice', 'Unresolved'].includes(kind),
      ascendancy: !!(currentNodes.get(id)?.ascendancyId || targetNodes.get(id)?.ascendancyId),
      current: before, target: after,
    });
  }
  const sameClass = current.className === target.className && !!current.className;
  const sameIdentity = sameClass && current.ascendancy === target.ascendancy;
  const warnings = [
    !sameIdentity && 'Class or ascendancy differs. Shared saved IDs are compared with each build’s own source overrides; a direct route may be unavailable.',
    current.identityMismatch && 'Current build identity does not match its saved tree identity.',
    target.identityMismatch && 'Target build identity does not match its saved tree identity.',
    !current.hasAllocationRecord && 'Current build has no recorded passive allocation. The comparison treats its saved ID list as empty.',
    !target.hasAllocationRecord && 'Target build has no recorded passive allocation. The comparison treats its saved ID list as empty.',
    a.unresolved.length > 0 && 'Current source records unavailable: ' + a.unresolved.length + '.',
    b.unresolved.length > 0 && 'Target source records unavailable: ' + b.unresolved.length + '.',
    (a.disconnected.length > 0 || b.disconnected.length > 0) && 'Saved nodes disconnected from a recorded root in one or more inspected sets: current ' + a.disconnected.length + ', target ' + b.disconnected.length + '.',
    (a.outsideClass.length > 0 || b.outsideClass.length > 0) && 'Nodes outside recorded class/ascendancy permissions: current ' + a.outsideClass.length + ', target ' + b.outsideClass.length + '.',
  ].filter((warning): warning is string => typeof warning === 'string');
  const pathRows = [...new Set([...a.paths, ...b.paths])].map(path => {
    const [first, second] = JSON.parse(path) as [string, string];
    const names = (nodes: Map<string, IndexedTreeNode>) => [nodes.get(first)?.name || first, nodes.get(second)?.name || second];
    const currentNames = a.paths.has(path) ? names(currentNodes) : undefined;
    const targetNames = b.paths.has(path) ? names(targetNodes) : undefined;
    return { id: path, status: !currentNames ? 'missing' as const : !targetNames ? 'extra' as const : 'overlap' as const,
      current: currentNames, target: targetNames };
  });
  return {
    current, target, sameIdentity, rows, counts, warnings, pathRows,
    paths: {
      missing: [...b.paths].filter(path => !a.paths.has(path)).length,
      extra: [...a.paths].filter(path => !b.paths.has(path)).length,
      overlap: [...a.paths].filter(path => b.paths.has(path)).length,
      current: a.paths.size, target: b.paths.size,
    },
  };
}
