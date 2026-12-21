import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';

test('Traveller’s Wisdom replaces a selected attribute with damage or defences', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const input = { tree: { allocatedNodeIds: ['46454', '722'], attributeSelections: { '722': 'defences' } } };
  const adapted = adaptPoe2Build(input, { tree });
  const source = adapted.sources.find(row => row.id === 'passive:722')!;
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.kind, mod.value]), [
    ['armour', 'INC', 5], ['evasion', 'INC', 5], ['energyShield', 'INC', 5],
  ]);
  const damage = adaptPoe2Build({
    tree: { ...input.tree, attributeSelections: { '722': 'damage' } },
  }, { tree }).sources.find(row => row.id === 'passive:722')!;
  assert.deepEqual(damage.modifiers.map(mod => [mod.stat, mod.kind, mod.value]), [['damage', 'INC', 5]]);
  const cost = adaptPoe2Build({
    tree: { ...input.tree, attributeSelections: { '722': 'costEfficiency' } },
  }, { tree });
  const costSource = cost.sources.find(row => row.id === 'passive:722')!;
  assert.equal(costSource.modifiers.length, 0);
  assert.ok(costSource.unsupportedIssues?.some(issue => issue.domains.includes('cost')));
  assert.equal(cost.sources.find(row => row.id === 'passive:46454')?.unsupported, undefined);
  const locked = adaptPoe2Build({
    tree: { ...input.tree, allocatedNodeIds: ['722'] },
  }, { tree }).sources.find(row => row.id === 'passive:722')!;
  assert.equal(locked.modifiers.length, 0);
  assert.ok(locked.unsupportedIssues?.length);
});
