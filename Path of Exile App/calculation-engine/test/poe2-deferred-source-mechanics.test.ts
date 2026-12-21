import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deferredSourceMechanicDomains } from '../poe2/deferred-source-mechanics.ts';

test('pinned separate actor and trigger effects retain their dependencies', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats: string[] }>;
  };
  for (const [id, index, domains] of [
    ['11230', 0, ['offence', 'cost']], ['17646', 0, ['offence']],
    ['19288', 0, ['evasion', 'mitigation']], ['19644', 0, ['offence']],
    ['19644', 1, ['minion']], ['20511', 0, ['offence']],
    ['23557', 0, ['minion']], ['27417', 0, ['offence']],
    ['30395', 0, ['offence']], ['30996', 0, ['mitigation', 'cost', 'movement']],
    ['33420', 0, ['offence', 'cost']],
  ] as const) assert.deepEqual(deferredSourceMechanicDomains(tree.nodes[id]!.stats[index]!), domains, id);
});

test('unselected options and ordinary item bonuses remain unresolved', () => {
  assert.equal(deferredSourceMechanicDomains('Select a clever trick learned in your youth'), undefined);
  assert.equal(deferredSourceMechanicDomains('50% increased maximum Life'), undefined);
  assert.equal(deferredSourceMechanicDomains('100% increased Effect of bonuses gained from Socketed Jewel')?.includes('life'), true);
});

test('selected pinned granted skills and socketed jewel effects are gated', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { variantEffects: { stats: string[] }[]; stats: string[] }>;
  };
  for (const id of ['635', '30726']) {
    assert.equal(deferredSourceMechanicDomains(tree.nodes[id]!.stats[0]!), undefined);
    for (const variant of tree.nodes[id]!.variantEffects) {
      assert.ok(deferredSourceMechanicDomains(variant.stats[0]!)?.includes('offence'));
    }
  }
  const socket = tree.nodes['17788']!.stats;
  assert.deepEqual(deferredSourceMechanicDomains(socket[0]!), ['utility']);
  const domains = deferredSourceMechanicDomains(socket[1]!);
  for (const domain of ['strength', 'life', 'mana', 'spirit', 'armour', 'resistance', 'offence', 'accuracy'] as const)
    assert.ok(domains?.includes(domain), domain);
  assert.deepEqual(deferredSourceMechanicDomains(socket[2]!), ['cost']);
});
