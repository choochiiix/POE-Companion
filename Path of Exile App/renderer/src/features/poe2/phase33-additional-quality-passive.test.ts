import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';

const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const characters = { game: 'poe2', classes: [{
  name: 'Mercenary', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 7, dexterity: 12, intelligence: 7 },
}] };

test('Advanced Thaumaturgy allocation fails closed while additional quality is unmapped', () => {
  assert.equal(tree.nodes['14429'].name, 'Advanced Thaumaturgy');
  const input = adaptPoe2Build({ className: 'Mercenary', level: 10,
    tree: { allocatedNodeIds: ['14429'] } }, { tree, skills, characters });
  const source = input.sources.find(row => row.id === 'passive:14429');
  assert.ok(source?.unsupportedIssues?.some(issue =>
    issue.domains.length === 0 && issue.effect.includes('Advanced Thaumaturgy')));
  const result = calculatePoe2(input);
  assert.ok(result.validity['resources.life']?.reasons.some(reason => reason.includes('Advanced Thaumaturgy')));
});

test('unallocated or inactive weapon-set nodes do not introduce the issue', () => {
  for (const treeState of [
    { allocatedNodeIds: [] },
    { allocatedNodeIds: ['14429'], nodeWeaponSets: { '14429': [2] } },
  ]) {
    const input = adaptPoe2Build({ className: 'Mercenary', level: 10, weaponSet: 1, tree: treeState },
      { tree, skills, characters });
    assert.equal(input.sources.some(row => row.id === 'passive:14429'), false);
  }
});
