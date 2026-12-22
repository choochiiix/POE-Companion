import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveConditionalHitSupport } from './phase33-conditional-hit-support.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const line = (name: string) => {
  const gem = catalog.gems.find((entry: { name: string }) => entry.name === name);
  const set = gem.skillDefinitions[0].statSets[0];
  return [...set.staticLines, ...set.levels[0].statLines].find((line: { sourceIds: string[] }) => line.sourceIds.some(id => /vs_isolated_enemies|above_90%_maximum_mana|per_elemental_ailment_on_target/.test(id)));
};

test('isolated hit and mana threshold use explicit encounter state', () => {
  const isolated = line("Vorana's Siege");
  assert.equal(resolveConditionalHitSupport(isolated, 'a', ['Attack'], {}), undefined);
  assert.equal(resolveConditionalHitSupport(isolated, 'a', ['Attack'], { enemyIsolated: true })?.[0]?.value, 25);
  assert.deepEqual(resolveConditionalHitSupport(isolated, 'a', ['Attack'], { enemyIsolated: false }), []);
  const zenith = line('Zenith I');
  assert.deepEqual(resolveConditionalHitSupport(zenith, 'a', ['Spell'], { currentMana: 90, maximumMana: 100 }), []);
  assert.equal(resolveConditionalHitSupport(zenith, 'a', ['Spell'], { currentMana: 91, maximumMana: 100 })?.[0]?.value, 30);
  assert.equal(resolveConditionalHitSupport(zenith, 'a', ['Spell'], {}), undefined);
});

test('unrelated source lines remain unresolved', () => {
  assert.equal(resolveConditionalHitSupport(line('Elemental Confluence'), 'a', ['Attack'], {}), undefined);
});

