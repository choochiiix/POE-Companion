import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveFullLifeSupportAlwaysHit } from './phase33-full-life-accuracy.ts';
import { resolveSupportEffect } from './support-effects.ts';
import { supportCompatibility } from './skills-model.ts';

test('Heightened Accuracy II requires explicit full-life state for its hit bypass', () => {
  const data = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const support = data.gems.find((g: { name: string }) => g.name === 'Heightened Accuracy II');
  const attack = data.gems.find((g: { name: string }) => g.name === 'Skewer');
  assert.equal(supportCompatibility(attack, support, data.skillTypes).state, 'eligible');
  const [bypass, accuracy] = support.skillDefinitions[0].statSets[0].staticLines;
  const types = attack.skillDefinitions[0].types;
  assert.equal(resolveFullLifeSupportAlwaysHit(bypass, types, undefined), undefined);
  assert.equal(resolveFullLifeSupportAlwaysHit(bypass, types, true), true);
  assert.equal(resolveFullLifeSupportAlwaysHit(bypass, types, false), false);
  assert.equal(resolveFullLifeSupportAlwaysHit(bypass, ['Minion', ...types], true), undefined);
  assert.equal(resolveFullLifeSupportAlwaysHit({ ...bypass, text: 'Always hit' }, types, true), undefined);
  assert.deepEqual(resolveSupportEffect(accuracy, 'accuracy')?.map(({ stat, kind, value }) => ({ stat, kind, value })),
    [{ stat: 'accuracy', kind: 'MORE', value: 50 }]);
});
