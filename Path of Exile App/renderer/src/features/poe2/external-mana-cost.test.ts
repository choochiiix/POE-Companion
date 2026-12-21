import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyExternalManaCostEffects } from './external-mana-cost.ts';

const build = { equipment: { 'body-armour': { id: 'body' }, 'main-hand': { id: 'weapon' } },
  tree: { allocatedNodeIds: ['1', '2'], nodeWeaponSets: { '2': [2] } } };
const items = { bases: [{ id: 'body' }, { id: 'weapon' }] };
const sources = [
  { id: 'equipment:body-armour', kind: 'equipment' as const, equipmentBaseClass: 'Body Armour', modifiers: [] },
  { id: 'weapon-set-1:main-hand', kind: 'equipment' as const, equipmentBaseClass: 'Wand', modifiers: [] },
  { id: 'passive:1', kind: 'passive' as const, modifiers: [] },
];
test('requires complete adapted source coverage for selected weapon set', () => {
  assert.equal(verifyExternalManaCostEffects(build, { sources }, items), true);
  assert.equal(verifyExternalManaCostEffects(build, { sources: sources.slice(1) }, items), false);
  assert.equal(verifyExternalManaCostEffects(build, { sources, weaponSet: 2 }, items), false);
  assert.equal(verifyExternalManaCostEffects({ equipment: {} }, { sources: [] }), false);
});
test('cost and unclassified diagnostics block neutrality', () => {
  const withIssue = (issue: { effect: string; domains: readonly ('cost' | 'offence')[] }) => ({
    sources: [...sources.slice(0, 2), { ...sources[2]!, unsupportedIssues: [issue] }],
  });
  assert.equal(verifyExternalManaCostEffects(build, withIssue({ effect: 'Cost efficiency', domains: ['cost'] }), items), false);
  assert.equal(verifyExternalManaCostEffects(build, withIssue({ effect: 'Unknown', domains: [] }), items), false);
  assert.equal(verifyExternalManaCostEffects(build, withIssue({ effect: 'Damage only', domains: ['offence'] }), items), true);
  assert.equal(verifyExternalManaCostEffects(build, {
    sources: [...sources.slice(0, 2), { ...sources[2]!, unsupported: ['Unknown'] }],
  }, items), false);
});

test('persistent effects with unknown scope prevent verification', () => {
  assert.equal(verifyExternalManaCostEffects(build, {
    sources: [...sources, { id: 'persistent-effects:a', kind: 'skill', modifiers: [],
      unsupportedIssues: [{ effect: 'Unknown aura', domains: [] }] }],
  }, items), false);
});

