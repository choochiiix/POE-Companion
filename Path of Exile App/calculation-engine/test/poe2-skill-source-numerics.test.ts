import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('generated skill critical chance uses selected source stat set units', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const raw = read('../../data-sources/poe2/skills/raw/skills.json');
  const catalog = read('../../renderer/public/poe2/skills/data.json');
  const gem = catalog.gems.find((entry: { name: string }) => entry.name === 'Ice Nova');
  const definition = gem.skillDefinitions.find((entry: { id: string }) => entry.id === 'ice_nova');
  const source = raw.IceNovaPlayer.stat_sets[0];
  assert.equal(source.static.crit_chance, 1200);
  assert.equal(definition.statSets[0].levels[0].baseCritChance, source.static.crit_chance / 100);
  assert.equal(definition.castTimeMs, raw.IceNovaPlayer.cast_time);
});
