import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';

const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const build = { tree: { allocatedNodeIds: ['1887', '5049', '17077'] } };

test('pinned passive movement effects follow explicit calculation state', () => {
  const moving = adaptPoe2Build({ ...build, calculation: { movementState: 'moving' } }, { tree });
  const stationary = adaptPoe2Build({ ...build, calculation: { movementState: 'stationary' } }, { tree });
  const unknown = adaptPoe2Build(build, { tree });
  assert.ok(moving.conditions?.includes('moving'));
  assert.ok(stationary.conditions?.includes('stationary'));
  const modifiers = (input: typeof moving, id: string) =>
    input.sources.find(source => source.id === 'passive:' + id)?.modifiers.map(mod => [mod.stat, mod.value]);
  assert.deepEqual(modifiers(moving, '1887'), []);
  assert.deepEqual(modifiers(moving, '5049'), [['evasion', 20]]);
  assert.deepEqual(modifiers(moving, '17077'), [['attackDamage', 12]]);
  assert.deepEqual(modifiers(stationary, '1887'), [['armour', 30]]);
  assert.deepEqual(modifiers(stationary, '5049'), []);
  assert.deepEqual(modifiers(stationary, '17077'), []);
  assert.deepEqual(modifiers(unknown, '17077'), []);
  assert.ok(unknown.sources.find(source => source.id === 'passive:17077')?.unsupported?.length ||
    unknown.sources.find(source => source.id === 'passive:17077')?.unsupportedIssues?.length);
});
