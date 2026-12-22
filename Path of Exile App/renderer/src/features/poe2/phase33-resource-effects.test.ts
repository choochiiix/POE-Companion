import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { isPostHitRageLoss } from './phase33-resource-effects.ts';

test('only the pinned all-Rage critical-hit loss is classified as post-hit', () => {
  const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const line = catalog.gems.find((gem: { name: string }) => gem.name === 'Prototype Seventeen')
    .skillDefinitions[0].statSets[0].staticLines[1];
  assert.equal(isPostHitRageLoss(line), true);
  assert.equal(isPostHitRageLoss({ ...line, text: line.text + ' on use' }), false);
  assert.equal(isPostHitRageLoss({ ...line, valuesById: { [line.sourceIds[0]]: 50 } }), false);
  assert.equal(isPostHitRageLoss({ ...line, sourceIds: [...line.sourceIds, 'other'] }), false);
});
