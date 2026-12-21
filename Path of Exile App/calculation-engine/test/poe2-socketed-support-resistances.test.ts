import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countSocketedSupports, mapSocketedSupportResistance } from '../poe2/socketed-support-resistances.ts';

test('counts enabled support sockets across groups and can restrict a weapon set', () => {
  const gems = [
    { id: 'r', kind: 'support', color: 'r' }, { id: 'g', kind: 'support', color: 'g' },
    { id: 'b', kind: 'support', color: 'b' }, { id: 'w', kind: 'support', color: 'w' },
  ];
  const groups = [
    { weaponSet: 1, supports: ['r', 'g', 'w'] },
    { weaponSet: 2, supports: ['r', 'b'], supportMetadata: { b: { enabled: false } } },
    { enabled: false, supports: ['missing'] },
  ];
  assert.deepEqual(countSocketedSupports(groups, gems).counts, { r: 2, g: 1, b: 0 });
  assert.deepEqual(countSocketedSupports(groups, gems, 1).counts, { r: 1, g: 1, b: 0 });
  assert.equal(countSocketedSupports([{ supports: ['missing'] }], gems).counts, null);
});

test('pinned maximum resistance clauses use complete groups and all three thresholds', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const counts = { r: 5, g: 6, b: 4 };
  const lines: string[] = tree.nodes['36728'].stats;
  assert.deepEqual(lines.map(line => mapSocketedSupportResistance(line, 'n', counts)?.[0]),
    ['coldMaximumResistance', 'fireMaximumResistance', 'lightningMaximumResistance']
      .map(stat => ({ id: 'n', stat, kind: 'BASE', value: stat === 'lightningMaximumResistance' ? 2 : 1 })));
  const threshold = tree.nodes['32151'].stats[0];
  assert.deepEqual(mapSocketedSupportResistance(threshold, 'n', counts), []);
  assert.equal(mapSocketedSupportResistance(threshold, 'n', { ...counts, b: 5 })?.length, 3);
  assert.equal(mapSocketedSupportResistance(threshold, 'n', null), undefined);
});
