import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveAdditionalProjectiles } from './phase33-projectile-count-support.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
test('Multishot and Hyrri count lines resolve only for supported projectile types', () => {
  for (const name of ['Multishot I', 'Multishot II', "Hyrri's Draw"]) {
    const gem = catalog.gems.find((entry: { name: string }) => entry.name === name);
    const set = gem.skillDefinitions[0].statSets[0];
    const line = [...set.staticLines, ...set.levels[0].statLines].find(
      (entry: { sourceIds: string[] }) => entry.sourceIds.includes('number_of_additional_projectiles'));
    assert.equal(resolveAdditionalProjectiles(line, ['Attack', 'Projectile']), 2);
    assert.equal(resolveAdditionalProjectiles(line, ['ProjectileNumber']), 2);
    assert.equal(resolveAdditionalProjectiles(line, ['Projectile', 'ProjectilesNumberModifiersNotApplied']), undefined);
    assert.equal(resolveAdditionalProjectiles(line, ['Spell']), undefined);
    assert.equal(resolveAdditionalProjectiles({ ...line, text: 'changed' }, ['Projectile']), undefined);
  }
});
