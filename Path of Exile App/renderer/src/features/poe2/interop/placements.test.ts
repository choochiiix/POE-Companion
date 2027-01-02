import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild } from '../evaluation.ts';
import { placementReview } from './placements.ts';
import { encounterConditions } from './encounter.ts';

const read = (name: string) => JSON.parse(readFileSync('renderer/public/poe2/' + name + '.json', 'utf8'));
const data = { tree: read('tree/tree'), characters: read('character/classes') };
const rune = { kind: 'rune', slot: 'Gloves Rune #1', name: 'Greater Glacial Rune' };
const build = {
  className: 'Monk', ascendancy: 'Martial Artist', level: 89,
  tree: { allocatedNodeIds: ['39552', '39595'] },
  equipment: { gloves: { itemClass: 'Gloves', requirements: { dexterity: 89 } } },
  pobSource: { placements: [rune], referenceStats: [{ name: 'Life', value: 99999 }] },
};

test('ascendancy assignments survive reload but only contribute while their prerequisite is present', () => {
  const saved = JSON.stringify(build);
  const active = evaluateBuild(JSON.parse(saved), data).input;
  const contribution = (input: typeof active) => input.sources.find(row => row.id === 'passive:39552:Gloves Rune #1');
  assert.deepEqual(contribution(active)?.modifiers.map(m => [m.stat, m.value]), [['coldResistance',18]]);
  assert.deepEqual(active.equipment?.find(row => row.slot === 'gloves')?.requiredAttributes, {});
  const removed = evaluateBuild({ ...build, tree: { allocatedNodeIds: [] } }, data).input;
  assert.equal(contribution(removed), undefined);
  assert.equal(removed.equipment?.find(row => row.slot === 'gloves')?.requiredAttributes?.dexterity, 89);
  assert.deepEqual(evaluateBuild({ ...build, pobSource: { placements: [rune] } }, data).input, active);
  assert.equal(JSON.stringify(build), saved);
});

test('duplicate or unknown rune assignments do not stack', () => {
  for (const placements of [[rune,rune], [{ ...rune, slot: 'Gloves Rune #2' }], [{ ...rune, name: 'Unknown' }]]) {
    assert.ok(placementReview({ ...build, pobSource: { placements } }, data.tree).every(row => !row.effects.length));
  }
});

test('explicit encounter conditions preserve false and never infer charge counts or chill magnitude', () => {
  const referenceInputs = ['conditionEnemyChilled','conditionEnemyBleeding','usePowerCharges','conditionEnemyIgnited']
    .map((name,i) => ({ name, attributes: { boolean: i ? 'true' : 'false' } }));
  assert.deepEqual(encounterConditions({ referenceInputs }), {
    targetChilled: false, enemyBleeding: true, enemyIgnited: true,
  });
  assert.equal(encounterConditions({ referenceInputs: [...referenceInputs, referenceInputs[0]] }).targetChilled, undefined);
});
