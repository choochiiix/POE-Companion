import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveSkillSelection } from './skills-selection.ts';
import type { SkillGem, SkillsSnapshot } from './skills-types.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8')) as SkillsSnapshot;
const gem = (name: string): SkillGem => {
  const found = catalog.gems.find(row => row.name === name);
  assert.ok(found, name);
  return found;
};

test('pinned single-grant gems resolve absent and nil selections without assuming array identity', () => {
  for (const name of ['Siphoning Strike', 'Quarterstaff Strike', 'Tempest Bell']) {
    const active = gem(name);
    const expected = { state: 'resolved', grantId: active.grantIds[0], definitionId: active.skillDefinitions[0].id };
    assert.deepEqual(resolveSkillSelection(active, { variant: null, grant: null }), expected);
    assert.deepEqual(resolveSkillSelection(active, { variant: 'nil', grant: 'nil' }), expected);
    assert.deepEqual(resolveSkillSelection(active, { variant: active.card!.variantId!, grant: active.grantIds[0] }), expected);
  }
});

test('multi-grant selection requires evidence and checks variant against the card grant', () => {
  const active = gem('Wind Dancer');
  assert.equal(resolveSkillSelection(active, { variant: null, grant: null }).state, 'unverified');
  assert.equal(resolveSkillSelection(active, { variant: 'nil', grant: 'nil' }).state, 'unverified');
  const [primary, triggered] = active.grantIds;
  assert.deepEqual(resolveSkillSelection(active, { variant: active.card!.variantId!, grant: primary }),
    { state: 'resolved', grantId: primary, definitionId: 'wind_dancer' });
  assert.deepEqual(resolveSkillSelection(active, { variant: null, grant: triggered }),
    { state: 'resolved', grantId: triggered, definitionId: 'triggered_wind_dancer' });
  assert.equal(resolveSkillSelection(active, { variant: active.card!.variantId!, grant: triggered }).state, 'unverified');
  assert.equal(resolveSkillSelection(active, { variant: 'future', grant: primary }).state, 'unverified');
  assert.equal(resolveSkillSelection(active, { variant: null, grant: 'future' }).state, 'unverified');
  assert.equal(resolveSkillSelection({ ...active, skillDefinitions: [] }, { variant: null, grant: primary }).state, 'unverified');
});
