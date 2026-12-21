import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deferredResourceMechanic } from '../poe2/deferred-resource-mechanics.ts';

test('pinned charge, duration and resource lines retain distinct domains', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats?: string[] }>;
  };
  const lines = Object.values(tree.nodes).flatMap(node => node.stats ?? []);
  for (const [text, family] of [
    ['# to Maximum [Charges|Power Charges]', 'charge'],
    ['[Offering] Skills have 1% increased Duration', 'duration'],
    ['Regenerate 1% of your maximum [Rage] per second', 'rage'],
    ['[Herald] Skills have 1% increased Area of Effect', 'area'],
  ] as const) {
    assert.ok(deferredResourceMechanic(text), text);
    assert.equal(deferredResourceMechanic(text)?.family, family);
  }
  assert.ok(lines.some(line => deferredResourceMechanic(line)?.family === 'charge'));
  assert.ok(lines.some(line => deferredResourceMechanic(line)?.family === 'duration'));
});

test('ordinary effects and unknown sibling clauses remain unclassified', () => {
  assert.equal(deferredResourceMechanic('20% increased maximum Life'), undefined);
  assert.equal(deferredResourceMechanic('5 to Maximum [Charges|Power Charges]\n20% increased Damage'), undefined);
  assert.equal(deferredResourceMechanic('10% increased Movement Speed and Damage'), undefined);
  assert.equal(deferredResourceMechanic('-5 to Maximum Power Charges'), undefined);
  assert.equal(deferredResourceMechanic('-10% increased Movement Speed while Dual Wielding'), undefined);
  assert.equal(deferredResourceMechanic('+5 to Maximum Power Charges')?.family, 'charge');
});
