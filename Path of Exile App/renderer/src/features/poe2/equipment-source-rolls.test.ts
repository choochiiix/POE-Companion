import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolvePoe2Item } from '../../../../calculation-engine/poe2/equipment.ts';
import { globalItemStat } from '../../../../calculation-engine/poe2/item-stat-mapping.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';

test('structured projectile speed item rolls reach bow damage conversion once', () => {
  const catalog = JSON.parse(readFileSync(
    new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8',
  ));
  const affix = catalog.mods.find((row: { id: string }) => row.id === 'ProjectileSpeed2');
  const stat = affix.stats[0];
  assert.deepEqual(globalItemStat(stat.id), { stats: ['projectileSpeed'], kind: 'INC' });
  const adapted = adaptPoe2Build({ weaponSets: { '1': { 'off-hand': {
    itemClass: 'Quiver', explicitMods: [{ id: affix.id, text: affix.text,
      stats: [{ id: stat.id, value: 20 }] }],
  } } } });
  const source = adapted.sources.find(row => row.id === 'weapon-set-1:off-hand')!;
  assert.deepEqual(source.modifiers.filter(mod => mod.stat === 'projectileSpeed')
    .map(mod => mod.value), [20]);
});

test('pinned sceptre spirit and mana affix keeps local and global rolls separate', () => {
  const catalog = JSON.parse(readFileSync(
    new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8',
  ));
  const base = catalog.bases.find((row: { name: string }) => row.name === 'Rattling Sceptre');
  const affix = catalog.mods.find((row: { id: string }) => row.id === 'LocalIncreasedSpiritAndMana1');
  assert.equal(base.baseStats.spirit, 100);
  assert.ok(base.modPool.includes(affix.id));
  for (const endpoint of ['min', 'max'] as const) {
    const stats: { id: string; value: number }[] = affix.stats.map((stat: { id: string; min: number; max: number }) =>
      ({ id: stat.id, value: stat[endpoint] }));
    const item = resolvePoe2Item({
      sourceId: 'sceptre', slot: 'main-hand', baseStats: base.baseStats,
      explicit: [{ id: affix.id, text: affix.text, stats: stats.filter(stat => stat.id.startsWith('local_')) }],
    });
    assert.equal(item.properties.spirit, 100 + stats[0].value);
    assert.deepEqual(globalItemStat(stats[1].id), { stats: ['mana'], kind: 'BASE' });
    assert.ok(stats[1].value > 0);
    assert.deepEqual(item.diagnostics, []);
    const adapted = adaptPoe2Build({ weaponSets: { '1': { 'main-hand': {
      baseId: base.id, itemClass: 'Sceptre', spirit: 100,
      explicitMods: [{ id: affix.id, text: affix.text, stats }],
    } } } });
    const source = adapted.sources.find(row => row.id === 'weapon-set-1:main-hand')!;
    assert.equal(source.unsupported, undefined);
    assert.equal(source.modifiers.filter(mod => mod.stat === 'spirit' && mod.kind === 'BASE')
      .reduce((sum, mod) => sum + mod.value, 0), 100 + stats[0].value);
    assert.equal(source.modifiers.filter(mod => mod.stat === 'mana' && mod.kind === 'BASE')
      .reduce((sum, mod) => sum + mod.value, 0), stats[1].value);
  }
});
