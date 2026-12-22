import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCloseCombat } from './phase33-close-combat-rules.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));

test('pinned Close Combat tiers follow the reference distance ramp', () => {
  for (const [name, bonus] of [['Close Combat I', 20], ['Close Combat II', 30]] as const) {
    const gem = catalog.gems.find((entry: { name: string }) => entry.name === name);
    const set = gem.skillDefinitions[0].statSets[0];
    const line = [...set.staticLines, ...set.levels[0].statLines][0];
    for (const [distance, factor] of [[0, 1], [1, 1], [2.25, 0.5], [3.5, 0], [9, 0]]) {
      const mods = resolveCloseCombat(line, 'close', ['Attack', 'Hit'], distance);
      assert.equal(mods?.[0]?.value, bonus * factor);
      assert.equal(mods?.[0]?.stat, 'attackDamage');
    }
    assert.equal(resolveCloseCombat(line, 'close', ['Attack', 'Hit'], undefined), undefined);
    assert.equal(resolveCloseCombat({ ...line, text: 'different' }, 'close', ['Attack', 'Hit'], 1), undefined);
    assert.equal(resolveCloseCombat(line, 'close', ['Spell', 'Hit'], 1), undefined);
  }
});
