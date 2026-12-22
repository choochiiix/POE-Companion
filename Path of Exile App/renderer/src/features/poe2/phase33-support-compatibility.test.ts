import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectedSupportCompatibility } from './phase33-support-compatibility.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);

test('already-present added types do not change a selected grant', () => {
  const active = gem('Boneshatter');
  const support = gem('Armour Break');
  const grant = active.skillDefinitions[0];
  assert.ok(grant.types.includes('GeneratesCharges'));
  assert.equal(selectedSupportCompatibility(active, support, catalog.skillTypes, grant.id).state, 'eligible');
  assert.deepEqual(support.skillDefinitions[0].supportRules.addedTypes, ['GeneratesCharges']);
});

test('new added types remain unverified', () => {
  const active = gem('Boneshatter');
  const support = gem('Armour Break');
  const changed = { ...active, skillDefinitions: active.skillDefinitions.map((grant: { types: string[] }) =>
    ({ ...grant, types: grant.types.filter(type => type !== 'GeneratesCharges') })) };
  assert.equal(selectedSupportCompatibility(changed, support, catalog.skillTypes,
    changed.skillDefinitions[0].id).state, 'unverified');
});

import { singleSupportApplicability } from './phase33-support-compatibility.ts';

test('single ordinary support exposes added types for downstream checks', () => {
  const active = gem('Fireball');
  const support = gem('Cold Exposure');
  const grant = active.skillDefinitions[0];
  const result = singleSupportApplicability(active, support, catalog.skillTypes, grant.id, 1);
  assert.equal(result.compatibility.state, 'eligible');
  assert.ok(result.effectiveTypes?.includes('Duration'));
  assert.equal(singleSupportApplicability(active, support, catalog.skillTypes, grant.id, 2)
    .effectiveTypes, undefined);
});

test('triggering supports remain unresolved', () => {
  const active = gem('Fireball');
  const support = gem('Cast on Critical');
  assert.ok(support);
  const result = singleSupportApplicability(active, support, catalog.skillTypes,
    active.skillDefinitions[0].id, 1);
  assert.equal(result.effectiveTypes, undefined);
});



import { groupSupportApplicability } from './phase33-support-compatibility.ts';

test('independent ordinary supports retain group type union in either order', () => {
  const active = gem('Fireball');
  const supports = [gem('Cold Exposure'), gem('Frozen Vortex')];
  const id = active.skillDefinitions[0].id;
  for (const links of [supports, [...supports].reverse()]) {
    const result = groupSupportApplicability(active, links, catalog.skillTypes, id);
    assert.equal(result.state, 'eligible');
    for (const type of ['Duration', 'Area', 'DamageOverTime'])
      assert.ok(result.effectiveTypes?.includes(type));
  }
  assert.ok(!active.skillDefinitions[0].types.includes('Duration'));
});

test('one link cannot establish another link requirement or its own requirement', () => {
  const active = gem('Fireball');
  const support = gem('Cold Exposure');
  const dependent = { ...support, id: 'dependent', skillDefinitions: support.skillDefinitions.map(
    (definition: { supportRules: object }) => ({ ...definition, supportRules: {
      ...definition.supportRules, allowedTypes: ['Duration'], addedTypes: null,
    } })) };
  const id = active.skillDefinitions[0].id;
  assert.equal(groupSupportApplicability(active, [support, dependent], catalog.skillTypes, id).state, 'unverified');
  const self = { ...dependent, skillDefinitions: dependent.skillDefinitions.map(
    (definition: { supportRules: object }) => ({ ...definition, supportRules: {
      ...definition.supportRules, addedTypes: ['Duration'],
    } })) };
  assert.equal(groupSupportApplicability(active, [self], catalog.skillTypes, id).state, 'ineligible');
});


test('support markers cannot satisfy their own requirements or leak to unrelated links', () => {
  const active = gem('Fireball');
  const source = gem('Cold Exposure');
  const id = active.skillDefinitions[0].id;
  const withRules = (name: string, rules: object) => ({
    ...source, id: name, skillDefinitions: source.skillDefinitions.map(
      (definition: { id: string; supportRules: object }) => ({ ...definition, id: name,
        supportRules: { ...definition.supportRules, ...rules } })),
  });
  const marker = 'SupportedByTest';
  const producer = withRules('producer', { addedTypes: [marker], excludedTypes: [marker] });
  const dependent = withRules('dependent', { allowedTypes: [marker], addedTypes: null });
  assert.equal(groupSupportApplicability(active, [producer], catalog.skillTypes, id).state, 'eligible');
  assert.equal(groupSupportApplicability(active, [producer, dependent], catalog.skillTypes, id).state, 'unverified');
  const self = withRules('self', { allowedTypes: [marker], addedTypes: [marker] });
  assert.equal(groupSupportApplicability(active, [self], catalog.skillTypes, id).state, 'ineligible');
});
