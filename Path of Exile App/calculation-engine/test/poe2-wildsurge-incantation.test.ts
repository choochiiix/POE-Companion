import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapWildsurgeIncantation } from '../poe2/wildsurge-incantation.ts';

test('Wildsurge matches either Storm or Plant spells and preserves deferred siblings', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats: string[] }>;
  };
  const text = tree.nodes['49363']!.stats[0]!;
  for (const type of ['Storm', 'Plant']) {
    const result = mapWildsurgeIncantation(text, 'wildsurge', { skillId: 'skill', kind: 'spell', skillTypes: [type] });
    assert.deepEqual(result?.modifiers, [{ id: 'wildsurge', stat: 'damage', kind: 'MORE', value: 50,
      scope: 'global', skillId: 'skill', skillKind: 'spell' }]);
    assert.deepEqual(result?.issues.map(issue => issue.domains), [['cost'], ['duration']]);
  }
  assert.deepEqual(mapWildsurgeIncantation(text, 'x', { skillId: 'skill', kind: 'attack', skillTypes: ['Storm'] })?.modifiers, []);
  assert.deepEqual(mapWildsurgeIncantation(text, 'x', { skillId: 'skill', kind: 'spell', skillTypes: ['Fire'] })?.modifiers, []);
  assert.deepEqual(mapWildsurgeIncantation(text, 'x', undefined)?.issues[0]?.domains, ['offence', 'cost', 'duration']);
});

test('unknown sibling changes remain unclassified', () => {
  assert.equal(mapWildsurgeIncantation('Storm and Plant Spells: deal 50% more damage', 'x', undefined), undefined);
});
