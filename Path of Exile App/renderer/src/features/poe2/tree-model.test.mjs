import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { branchAt, branchRadius, fitWheel, focusBranch, layoutTree } from './tree-layout.ts';
import { allocationPath, centerAscendancy, countPoints, rootsFor, indexTree, pruneDisconnected, reachable, validateTreeSnapshot } from './tree-model.ts';

const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('official tree snapshot has complete directed references, coordinates and supported classes', () => {
  const nodes = Object.values(tree.nodes);
  assert.equal(tree.game, 'poe2');
  assert.equal(nodes.filter(node => Number.isFinite(node.x) && Number.isFinite(node.y)).length, 5592);
  assert.equal(nodes.length, 5592);
  assert.equal(tree.classes.length, 12);
  for (const node of nodes) {
    for (const id of node.links) assert.ok(tree.nodes[id], `node ${node.id} points to missing node ${id}`);
  }
});

test('path assistance adds only the shortest connected branch and rejects class restricted starts', () => {
  const indexed = indexTree(tree, 'Warrior');
  const roots = [tree.classStartNodeIds.Warrior];
  assert.equal(indexed.get('3936')?.name, 'Melee Damage');
  assert.deepEqual(allocationPath(indexed, roots, new Set(roots), '3936', () => true), ['3936']);
  const target = [...indexed.values()].find(node => node.links.has(roots[0]) && node.type !== 'classStart');
  assert.ok(target);
  const path = allocationPath(indexed, roots, new Set(roots), target.id, () => true);
  assert.deepEqual(path, [target.id]);
  const wrongStart = [...indexed.values()].find(node => node.type === 'classStart' && !node.classStartIndexes.includes(6));
  const errors = validateTreeSnapshot({
    className: 'Warrior', ascendancy: '', allocatedNodeIds: [wrongStart.id], nodeWeaponSets: {},
    attributeSelections: {}, variantSelections: {}, masterySelections: {}, passivePointBudget: 100,
    ascendancyPointBudget: 8, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
  }, indexed, roots, 6, '');
  assert.ok(errors.some(error => error.includes('outside the selected class')));
  const overBudget = validateTreeSnapshot({
    className: 'Warrior', ascendancy: '', allocatedNodeIds: ['3936'], nodeWeaponSets: {},
    attributeSelections: {}, variantSelections: {}, masterySelections: {}, passivePointBudget: 0,
    ascendancyPointBudget: 8, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
  }, indexed, roots, 6, '');
  assert.ok(overBudget.includes('Passive allocation exceeds its point budget'));
});

test('reachability and point totals account for source-granted weapon points', () => {
  const indexed = indexTree(tree, 'Duelist');
  const manifold = indexed.get('50042');
  assert.equal(manifold?.name, 'Manifold Master');
  assert.equal(manifold?.passivePointsGranted, -6);
  assert.equal(manifold?.weaponPassivePointsGranted, 6);
  const roots = [tree.classStartNodeIds.Duelist, tree.ascendancyStartNodeIds.Duelist1];
  const selected = new Set(roots);
  const connected = reachable(indexed, roots, selected);
  assert.ok(connected.has(roots[0]));
  const snapshot = {
    className: 'Duelist', ascendancy: 'Master at Arms', allocatedNodeIds: [manifold.id], nodeWeaponSets: {},
    attributeSelections: {}, variantSelections: {}, masterySelections: {}, passivePointBudget: 100,
    ascendancyPointBudget: 8, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
  };
  const totals = countPoints(indexed, roots, snapshot, 1);
  assert.equal(totals.passiveBudget, 94);
  assert.equal(totals.weaponSetBudget, 6);
});

test('import validation checks each weapon set has its own connected route', () => {
  const ids = ['0', '1', '2', '3', '4'];
  const map = new Map(ids.map((id, index) => [id, {
    id, name: id, sourceId: id, stats: [], x: index, y: 0, group: '0', orbit: 0, orbitIndex: 0,
    links: new Set([...(index > 0 ? [ids[index - 1]] : []), ...(index < ids.length - 1 ? [ids[index + 1]] : [])]),
    type: index === 0 ? 'classStart' : 'small', classStartIndexes: index === 0 ? [0] : undefined,
    isFree: false, isMastery: false, isGenericAttribute: false, isNotable: false, isKeystone: false,
    isJewelSocket: false, passivePointsGranted: 0, grantedPassivePoints: 0, weaponPassivePointsGranted: 0,
  }]));
  const target = ids.at(-1);
  const broken = {
    className: 'Warrior', ascendancy: '', allocatedNodeIds: ids.slice(1),
    nodeWeaponSets: { [ids[2]]: [2], [target]: [1] }, attributeSelections: {},
    variantSelections: {}, masterySelections: {}, passivePointBudget: 500,
    ascendancyPointBudget: 8, weaponSetPointBudgets: { '1': 1, '2': 1, '3': 0 },
  };
  const errors = validateTreeSnapshot(broken, map, [ids[0]], 0, '');
  assert.ok(errors.some(error => error.includes(`not connected in weapon set 1`)));
  assert.deepEqual([...pruneDisconnected(map, [ids[0]], new Set(ids), broken.nodeWeaponSets)].sort(), ['0','1','2']);
});

test('all 27 ascendancies retain their official geometry inside the passive tree portrait', () => {
  const raw = JSON.parse(readFileSync(new URL('../../../../data-sources/poe2/tree/source-1.0.0/data.json', import.meta.url)));
  let checked = 0;
  for (const cls of tree.classes) for (const asc of cls.ascendancies) {
    const source = raw.classes.find(c => c.name === cls.name).ascendancies.find(a => a.id === asc.id);
    const nodes = indexTree(tree, cls.name, undefined, asc.name);
    const [base, root] = rootsFor(tree, cls.name, asc.name);
    const centered = centerAscendancy(nodes, asc.id);
    assert.equal(centered.get(base), nodes.get(base));
    assert.equal(centered.get(root).ascendancyId, asc.id);
    const branch = [...centered.values()].filter(n => n.ascendancyId === asc.id);
    assert.ok(branch.length >= 16);
    for (const node of branch) {
      const original = tree.nodes[node.id];
      assert.ok(Math.hypot(node.x, node.y) < 1180, asc.name);
      assert.ok(Math.abs(node.x - (original.x - tree.nodes[root].x - source.offsetX) * .82) < .001);
      assert.ok(Math.abs(node.y - (original.y - tree.nodes[root].y - source.offsetY) * .82) < .001);
      assert.deepEqual([...node.links], original.links);
      for (const edge of raw.nodes[node.id].connections ?? []) {
        if (Number.isFinite(edge.orbitX)) assert.ok(node.arcCenters.has(String(edge.to)));
      }
    }
    if (asc.id === 'Witch3b') {
      assert.equal(centered.get('2516').name, 'Steward of Kulemak');
      assert.equal(tree.nodes['2516'].name, 'Price of Power');
    }
    checked++;
  }
  assert.equal(checked, 27);
});

test('portrait rows keep separate circles, aligned hit targets and the original graph', () => {
  const source = indexTree(tree, 'Warrior');
  const {nodes, branches} = layoutTree(source, tree.ascendancies);
  assert.equal(branches.length, 26);
  for (const branch of branches) {
    for (const other of branches) {
      if (branch !== other) assert.ok(Math.hypot(branch.x-other.x, branch.y-other.y) > 2*branchRadius);
    }
    assert.ok(Math.hypot(branch.x, branch.y) > 13000 + branchRadius);
    const members = [...nodes.values()].filter(n => n.ascendancyId === branch.id);
    assert.ok(members.length);
    for (const member of members) {
      assert.ok(Math.hypot(member.x-branch.x, member.y-branch.y) < branchRadius);
      assert.deepEqual(member.links, source.get(member.id).links);
    }
    for (const view of [{clientWidth: 345,clientHeight: 320}, {clientWidth: 1200,clientHeight: 720}]) {
      const overview = fitWheel(view);
      const x = overview.x + branch.x*overview.scale, y = overview.y + branch.y*overview.scale;
      const r = branchRadius*overview.scale;
      assert.ok(x > r && x + r < view.clientWidth && y > r && y + r < view.clientHeight);
      assert.equal(branchAt(branches, overview, x, y), branch);
      const focus = focusBranch(view, branch);
      assert.ok(Math.abs(focus.x + branch.x * focus.scale - view.clientWidth/2) < .01);
      assert.ok(Math.abs(focus.y + branch.y * focus.scale - view.clientHeight/2) < .01);
      assert.equal(branchAt(branches, focus, view.clientWidth/2, view.clientHeight/2), undefined);
    }
  }
  const restricted = layoutTree(source, tree.ascendancies, new Set(['Warrior1','Monk3']));
  assert.deepEqual(restricted.branches.map(b => b.id).sort(), ['Monk3','Warrior1']);
  for (const node of source.values()) if (!node.ascendancyId) assert.equal(nodes.get(node.id), node);
});
