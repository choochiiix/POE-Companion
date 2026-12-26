import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interactions } from './interactions.ts';
import { weaponSetsFor } from './weaponSets.ts';
import { supportAssessment } from './skills-model.ts';

function read(path) {
  return JSON.parse(readFileSync(new URL('../../../public/poe2/' + path, import.meta.url)));
}
const {gems, skillTypes} = read('skills/data.json');
const {uniques} = read('items/items.json');
const nodes = Object.values(read('tree/tree.json').nodes);
const fireball = gems.find(gem => gem.name === 'Fireball');
const gloves = uniques.find(item => item.name === "Doedre's Tenure");

test('Fireball and Doedre’s Tenure have a two-way, conditional spell damage link', () => {
  const forward = interactions(gems, uniques, nodes, fireball.id);
  const reverse = interactions(gems, uniques, nodes, undefined, gloves.id);
  const link = forward.find(row => row.targetId === gloves.id);
  assert.ok(link.conditions.length);
  assert.match(link.explanation, /increased Spell Damage/);
  assert.ok(reverse.some(row => row.targetId === fireball.id));
  assert.ok(forward.some(row => row.kind === 'skill-passive' && /increased Fire Damage/.test(row.explanation)));
  assert.ok(forward.every(row => row.sourceRefs.length === 2));
  const support = gems.find(gem => gem.name === 'Controlled Destruction');
  assert.equal(supportAssessment(fireball, support, skillTypes).state, 'recommended');
});

test('keywords, a conditional line or a different damage component cannot establish a link', () => {
  const unrelated = ['Fireball', '15% increased Spell Damage when on Low Life', '20% increased Cold Damage'];
  const item = {...gloves, explicit: unrelated.map(text => ({text}))};
  assert.deepEqual(interactions([fireball], [item], [], fireball.id), []);
});

test('set three requires the matching Duelist ascendancy and allocated Manifold Master', () => {
  const grant = nodes.find(node => node.id === '50042');
  assert.match(grant.stats.join(' '), /additional.*Weapon/i);
  const build = {className:'Duelist', ascendancy:'Master at Arms', tree:{allocatedNodeIds:[grant.id]}};
  assert.deepEqual(weaponSetsFor(build), [1,2,3]);
  assert.deepEqual(weaponSetsFor({...build, className:'Warrior'}), [1,2]);
  assert.deepEqual(weaponSetsFor({...build, tree:{}}), [1,2]);
});

test('passive map adds exact small-node matches without changing the summary', () => {
  const summary = interactions([fireball], [], nodes, fireball.id);
  const tree = interactions([fireball], [], nodes, fireball.id, undefined, 'tree');
  const ids = new Set(tree.map(row => row.targetId));
  assert.ok(summary.every(row => ids.has(row.targetId)));
  assert.ok(tree.some(row => row.kind === 'skill-ascendancy'));
  const extra = tree.filter(row => !summary.some(other => other.id === row.id));
  assert.ok(extra.some(row => row.explanation.includes('increased Fire Damage')));
  assert.ok(extra.every(row => nodes.find(node => node.id === row.targetId)?.type === 'small'));
  assert.ok(!tree.some(row => row.explanation.includes('increased Melee Damage')));
});
