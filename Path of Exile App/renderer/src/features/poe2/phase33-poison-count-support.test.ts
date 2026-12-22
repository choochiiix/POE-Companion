import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolvePoisonCountSupportDamage as resolve } from './phase33-poison-count-support.ts';

const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const line = gems.find((gem: { name: string }) => gem.name === "Arakaali's Lust")
  .skillDefinitions[0].statSets[0].staticLines[0];
test('pinned poison-count hit modifier caps its total at 40%', () => {
  assert.deepEqual(resolve(line, 'lust', 0, true), []);
  assert.deepEqual(resolve(line, 'lust', 3, true), [{ id: 'lust', stat: 'damage', kind: 'MORE', value: 24 }]);
  assert.deepEqual(resolve(line, 'lust', 20, true), [{ id: 'lust', stat: 'damage', kind: 'MORE', value: 40 }]);
  assert.equal(resolve(line, 'lust', undefined, true), undefined);
  assert.equal(resolve(line, 'lust', 3, false), undefined);
  assert.equal(resolve(line, 'lust', -1, true), undefined);
  assert.equal(resolve(line, 'lust', 1.5, true), undefined);
  assert.equal(resolve({ ...line, text: line.text.replace('40%', '50%') }, 'lust', 3, true), undefined);
});

import { resolveStationarySupportDamage } from './phase33-poison-count-support.ts';
test('Dauntless enforces its usage condition and floors quarter-second counts', () => {
  const lines = gems.find((gem: { name: string }) => gem.name === 'Dauntless')
    .skillDefinitions[0].statSets[0].staticLines;
  assert.equal(resolveStationarySupportDamage(lines[0], 'd', 1499, true), undefined);
  assert.deepEqual(resolveStationarySupportDamage(lines[0], 'd', 1500, true), []);
  assert.deepEqual(resolveStationarySupportDamage(lines[1], 'd', 1749, true),
    [{ id: 'd', stat: 'damage', kind: 'MORE', value: 18 }]);
  assert.deepEqual(resolveStationarySupportDamage(lines[1], 'd', 9999, true),
    [{ id: 'd', stat: 'damage', kind: 'MORE', value: 45 }]);
  assert.equal(resolveStationarySupportDamage(lines[1], 'd', undefined, true), undefined);
});
