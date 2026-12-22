import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isDeferredSupportChildDefinition } from './phase33-support-child-actor.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));

test('support granted triggered and proxy children are separated from parent support rules', () => {
  const supports = catalog.gems.filter((gem: { gemType?: string; selectable?: boolean }) =>
    gem.gemType === 'support' && gem.selectable);
  const childSupportIds = supports.filter((gem: { skillDefinitions?: unknown[] }) =>
    gem.skillDefinitions?.some(isDeferredSupportChildDefinition)).map((gem: { id: string }) => gem.id);
  assert.equal(childSupportIds.length, 79);
  const catalysing = supports.find((gem: { name: string }) => gem.name === 'Catalysing Elements');
  assert.ok(catalysing.skillDefinitions.some(isDeferredSupportChildDefinition));
  assert.equal(isDeferredSupportChildDefinition(catalysing.skillDefinitions[0]), false,
    'the parent support effect still participates in support resolution');
  assert.equal(isDeferredSupportChildDefinition({ types: ['Spell', 'Triggered'] }), false);
  assert.equal(isDeferredSupportChildDefinition({ types: ['SkillGrantedBySupport'], supportRules: {} }), false);
});
