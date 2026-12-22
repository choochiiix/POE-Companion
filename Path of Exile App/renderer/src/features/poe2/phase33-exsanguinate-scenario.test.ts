import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { reviewedIsolatedExsanguinate } from './phase33-exsanguinate-scenario.ts';
const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const definition = catalog.gems.find((g: { name: string }) => g.name === 'Exsanguinate').skillDefinitions[0];
const selected = definition.statSets[0];
test('isolated Exsanguinate uses its initial physical hit at exact source levels', () => {
  for (const level of selected.levels) {
    assert.equal(reviewedIsolatedExsanguinate(definition, selected, level, true), true);
    assert.equal(reviewedIsolatedExsanguinate(definition, selected, level, false), false);
    assert.equal(reviewedIsolatedExsanguinate(definition, selected, level, undefined), false);
  }
});
test('unreviewed source and quality changes cannot establish isolated damage', () => {
  const level = selected.levels[0];
  assert.equal(reviewedIsolatedExsanguinate(definition, selected, { level: 999 }, true), false);
  assert.equal(reviewedIsolatedExsanguinate({ ...definition, types: [...definition.types, 'Channel'] }, selected, level, true), false);
  assert.equal(reviewedIsolatedExsanguinate(definition, { ...selected, qualityLines: [
    { sourceIds: ['unknown_damage'] },
  ] }, level, true), false);
});
