import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCardSnapshot, safeCardArtwork } from './build-card-model.ts';

test('card artwork only accepts local bundled image paths', () => {
  assert.equal(safeCardArtwork('/poe2/items/art/item.webp'), '/poe2/items/art/item.webp');
  for (const value of ['https://example.com/card.png', '//example.com/a.png', '/poe2/items/art/../private.png',
    '/poe2/items/art/a.png?key=secret', '/poe2/items/art/%2e%2e/a.png', '/poe2/character/data.json']) {
    assert.equal(safeCardArtwork(value), null);
  }
});

test('build snapshot includes canonical stats and active weapon set without unrelated build fields', () => {
  const build = { className: 'Warrior', level: 10, weaponSet: 2,
    weaponSets: { '1': { 'main-hand': { name: 'Wrong set' } }, '2': { 'main-hand': { name: 'Chosen weapon' } } },
    privateData: 'not for export' };
  const data = { characters: { classes: [{ name: 'Warrior', ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 } }] } };
  const snapshot = buildCardSnapshot(build, data, { enemy: 0, penalty: -60 });
  assert.equal(snapshot.level, '10');
  assert.equal(snapshot.set, 2);
  assert.deepEqual(snapshot.gear, [{ slot: 'Main Hand', name: 'Chosen weapon', url: null }]);
  assert.equal(snapshot.penalty, '-60%');
  assert.ok(!JSON.stringify(snapshot).includes('not for export'));
});
