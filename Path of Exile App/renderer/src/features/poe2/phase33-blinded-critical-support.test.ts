import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveBlindedSupportCritical } from './phase33-blinded-critical-support.ts';

const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const lines = gems.find((gem: { name: string }) => gem.name === 'Blindside').skillDefinitions[0].statSets[0].staticLines;
test('pinned Blindside applies separate critical bonus and chance only against blinded targets', () => {
  const resolve = (line: unknown, blinded: boolean | undefined) =>
    resolveBlindedSupportCritical(line as Parameters<typeof resolveBlindedSupportCritical>[0], 'blindside', ['Spell', 'Hit'], blinded);
  assert.deepEqual(resolve(lines[1], true), [{ id: 'blindside', stat: 'critMultiplier', kind: 'MORE', value: 15 }]);
  assert.deepEqual(resolve(lines[2], true), [{ id: 'blindside', stat: 'critChance', kind: 'MORE', value: 15 }]);
  assert.deepEqual(resolve(lines[1], false), []);
  assert.equal(resolve(lines[1], undefined), undefined);
  assert.equal(resolve({ ...lines[1], text: lines[1].text + ' while moving' }, true), undefined);
  assert.equal(resolveBlindedSupportCritical(lines[1], 'test', ['Minion', 'Hit'], true), undefined);
});
