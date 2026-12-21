import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parsePassiveGemLevelLine, resolvePassiveGemLevels } from '../poe2/passive-gem-levels.ts';

test('pinned passive gem levels match actual gem tags and active allocation set', () => {
  const treeData = JSON.parse(readFileSync(
    new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8',
  ));
  const tree = {
    allocatedNodeIds: ['19955', '63074', '63659', '19955'],
    nodeWeaponSets: { '63074': [2] },
  };
  const common = { treeData, tree, className: 'Witch', weaponSet: 1 };
  const cold = resolvePassiveGemLevels({ ...common, gemTags: ['cold', 'spell'] });
  assert.equal(cold.bonus, 1);
  assert.equal(cold.known, true);
  assert.deepEqual(cold.handled.map(effect => effect.nodeId), ['19955', '63659']);
  assert.equal(resolvePassiveGemLevels({ ...common, weaponSet: 2, gemTags: ['chaos'] }).bonus, 1);
  assert.equal(resolvePassiveGemLevels({ ...common, gemTags: ['trap'] }).bonus, 1);
  assert.equal(resolvePassiveGemLevels({ ...common, gemTags: ['fire'] }).bonus, 0);
  assert.equal(resolvePassiveGemLevels(common).known, false);
});

test('class overrides and exact direct lines control passive gem levels', () => {
  const treeData = {
    nodes: { a: { stats: ['+1 to Level of all [Cold] Skills', '+1 to Limit'] } },
    classNodeOverrides: { Witch: { a: { stats: ['+2 to Level of all [Chaos] Skills'] } } },
  };
  const common = { treeData, tree: { allocatedNodeIds: ['a'] }, weaponSet: 1, gemTags: ['chaos'] };
  assert.equal(resolvePassiveGemLevels({ ...common, className: 'Witch' }).bonus, 2);
  assert.equal(resolvePassiveGemLevels({ ...common, className: 'Ranger' }).bonus, 0);
  assert.equal(parsePassiveGemLevelLine('+1 to Level of all [Cold] Skills while moving'), undefined);
});
