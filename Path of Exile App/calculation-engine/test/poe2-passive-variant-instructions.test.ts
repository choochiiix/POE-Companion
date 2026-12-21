import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isPassiveVariantInstruction } from '../poe2/passive-variant-instructions.ts';

test('only known variant selection instructions are treated as UI text', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  for (const id of ['635', '30726']) {
    assert.equal(isPassiveVariantInstruction(tree.nodes[id].stats[0], tree.nodes[id]), true);
    assert.equal(isPassiveVariantInstruction(tree.nodes[id].stats[0], { ...tree.nodes[id], variantEffects: [] }), false);
  }
  assert.equal(isPassiveVariantInstruction('Select a clever trick learned in your youth and gain Life', tree.nodes['30726']), false);
});
