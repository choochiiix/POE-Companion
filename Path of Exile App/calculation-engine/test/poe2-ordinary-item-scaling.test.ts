import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mapOrdinaryItemScaling } from '../poe2/ordinary-item-scaling.ts';

test('maps pinned item scaling to the resolved body armour rating', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const nodes = Object.values(tree.nodes as Record<string, { name: string; stats?: string[] }>);
  const spirit = nodes.find(node => node.name === 'Lead me through Grace...')!;
  const lines = spirit.stats!.map(line => mapOrdinaryItemScaling(line, 'n')).filter(Boolean);
  assert.deepEqual(lines, [
    [{ id: 'n', stat: 'spirit', kind: 'BASE', value: 1,
      perEquippedDefence: { itemClass: 'Body Armour', divisor: 8, pools: ['energyShield'] } }],
    [{ id: 'n', stat: 'spirit', kind: 'BASE', value: 1,
      perEquippedDefence: { itemClass: 'Body Armour', divisor: 20, pools: ['evasion'] } }],
  ]);
  const blood = nodes.find(node => node.name === 'Crimson Power')!;
  assert.deepEqual(mapOrdinaryItemScaling(blood.stats![0]!, 'n'), [{
    id: 'n', stat: 'life', kind: 'BASE', value: 1,
    perEquippedDefence: { itemClass: 'Body Armour', divisor: 1, pools: ['energyShield'], percent: 100 },
  }]);
});

test('preserves percentage semantics and rejects incomplete clauses', () => {
  assert.equal(mapOrdinaryItemScaling('Gain additional maximum Life equal to 25% of the Item Energy Shield on Equipped Body Armour', 'n')
    ?.[0]?.perEquippedDefence?.percent, 25);
  for (const line of [
    '+1 to Spirit for every 0 Item Energy Shield on Equipped Body Armour',
    '+1 to Spirit for every 8 Item Energy Shield on Equipped Body Armour while moving',
    'Gain additional maximum Life equal to 100% of the Item Energy Shield on Equipped Helmet',
  ]) assert.equal(mapOrdinaryItemScaling(line, 'n'), undefined);
});
