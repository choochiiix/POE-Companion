import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mapAddedDamageStats, mapLocalAddedDamageStats } from '../poe2/added-damage-mapping.ts';
import { resolvePoe2Item } from '../poe2/equipment.ts';

test('maps complete global, spell and attack endpoints independently', () => {
  const result = mapAddedDamageStats([
    { id: 'spell_minimum_added_fire_damage', value: 4 },
    { id: 'spell_maximum_added_fire_damage', value: 9 },
    { id: 'attack_minimum_added_cold_damage', value: 2 },
    { id: 'attack_maximum_added_cold_damage', value: 5 },
    { id: 'global_minimum_added_chaos_damage', value: 3 },
    { id: 'global_maximum_added_chaos_damage', value: 6 },
  ], 'item');
  assert.deepEqual(result.consumed, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(result.modifiers.map(m => [m.stat, m.skillKind, m.damageRange]), [
    ['fireDamage', 'spell', { min: 4, max: 9 }],
    ['coldDamage', 'attack', { min: 2, max: 5 }],
    ['chaosDamage', undefined, { min: 3, max: 6 }],
  ]);
});

test('incomplete, conditional and ambiguous pairs remain unresolved', () => {
  const result = mapAddedDamageStats([
    { id: 'spell_minimum_added_fire_damage', value: 4 },
    { id: 'spell_minimum_added_fire_damage', value: 5 },
    { id: 'spell_maximum_added_fire_damage', value: 9 },
    { id: 'attack_minimum_added_cold_damage_per_power_charge', value: 1 },
    { id: 'global_minimum_added_chaos_damage', value: 7 },
    { id: 'global_maximum_added_chaos_damage', value: 6 },
  ], 'item');
  assert.deepEqual(result, { modifiers: [], consumed: [] });
});

test('pinned local chaos affix endpoints retain independent rolls', () => {
  const mods = JSON.parse(readFileSync(new URL('../../data-sources/poe2/items/raw/mods.json', import.meta.url), 'utf8'));
  const stats = mods.LocalAddedChaosDamage1.stats as { id: string; min: number; max: number }[];
  assert.deepEqual(stats.map(s => [s.id, s.min, s.max]), [
    ['local_minimum_added_chaos_damage', 56, 87],
    ['local_maximum_added_chaos_damage', 105, 160],
  ]);
  const rolled = stats.map(s => ({ id: s.id, value: s.min }));
  assert.deepEqual(mapLocalAddedDamageStats(rolled), {
    ranges: { chaos: { min: 56, max: 105 } }, consumed: [0, 1],
  });
  assert.deepEqual(mapLocalAddedDamageStats([...rolled, rolled[0]!]), { ranges: {}, consumed: [] });
  // This raw affix has zero spawn weight. Apply its endpoints to a separately
  // sourced weapon base to verify the local rule without claiming a legal roll.
  const items = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'));
  const base = items.bases.find((entry: { availability: string; tags: string[]; baseStats: Record<string, number> }) =>
    entry.availability === 'released' && !entry.tags.includes('not_for_sale') && (entry.baseStats.physical_damage_min ?? 0) > 0);
  assert.ok(base);
  const item = resolvePoe2Item({ sourceId: base.id, slot: 'main-hand',
    baseStats: { physicalDamageMin: base.baseStats.physical_damage_min, physicalDamageMax: base.baseStats.physical_damage_max },
    explicit: [{ id: 'LocalAddedChaosDamage1', text: '', stats: rolled }] });
  assert.deepEqual(item.damage.chaos, { min: 56, max: 105 });
  assert.deepEqual(item.diagnostics, []);
});

test('local ranges require matching unconditional endpoints for each damage type', () => {
  for (const type of ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const) {
    const stats = [
      { id: `local_minimum_added_${type}_damage`, value: 2 },
      { id: `local_maximum_added_${type}_damage`, value: 7 },
    ];
    assert.deepEqual(mapLocalAddedDamageStats(stats).ranges[type], { min: 2, max: 7 });
    assert.deepEqual(mapLocalAddedDamageStats(stats.slice(0, 1)).consumed, []);
  }
});
