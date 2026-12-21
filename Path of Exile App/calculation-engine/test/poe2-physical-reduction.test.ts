import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { globalItemStat } from '../poe2/item-stat-mapping.ts';

test('pinned additional physical reduction adds to armour and respects the shared cap', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
    mods: { id: string; stats: { id: string; min: number; max: number }[] }[];
  };
  for (const mod of catalog.mods.filter(row => row.id.startsWith('AdditionalPhysicalDamageReduction'))) {
    const stat = mod.stats[0]!;
    assert.deepEqual(globalItemStat(stat.id), { stats: ['physicalDamageReduction'], kind: 'BASE' });
    for (const value of [stat.min, stat.max]) {
      const result = calculatePoe2({
        version: 1, ruleset: poe2Rules.id, pools: { armour: 1000 },
        incomingHit: { damage: { physical: 100, fire: 100 } },
        sources: [{ id: mod.id, kind: 'equipment', modifiers: [
          { id: 'pdr', stat: 'physicalDamageReduction', kind: 'BASE', value },
        ] }],
      });
      assert.equal(result.incomingHit?.byType.physical.afterDefences, 50 - value);
      assert.equal(result.incomingHit?.byType.fire.afterDefences, 100);
    }
  }
  const capped = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: { armour: 1000 }, incomingHit: { damage: { physical: 100 } },
    sources: [{ id: 'tree', kind: 'passive', modifiers: [
      { id: 'pdr', stat: 'physicalDamageReduction', kind: 'BASE', value: 60 },
    ] }],
  });
  assert.equal(capped.incomingHit?.byType.physical.afterDefences, 10);
});
