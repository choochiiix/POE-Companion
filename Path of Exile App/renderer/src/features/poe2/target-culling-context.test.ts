import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTargetCullingChoice, targetCullingChoice, validateNoOtherTargetsContext, validateTargetCullingContext } from './target-culling-context.ts';

test('target culling context preserves all three explicit choices', () => {
  for (const value of [true, false, undefined]) {
    assert.equal(parseTargetCullingChoice(targetCullingChoice(value)), value);
    assert.equal(validateTargetCullingContext(value), value);
    assert.equal(validateNoOtherTargetsContext(value), value);
  }
  for (const value of ['true', 'false', 0, 1, null, {}, 'YES']) {
    assert.equal(validateTargetCullingContext(value), undefined);
    assert.equal(validateNoOtherTargetsContext(value), undefined);
    assert.equal(parseTargetCullingChoice(value), undefined);
  }
});
