import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rankSkillLevels } from './rank-skill-level.ts';
const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../../' + path, import.meta.url), 'utf8'));
const data = { tree: read('renderer/public/poe2/tree/tree.json'), items: read('renderer/public/poe2/items/items.json'),
  skills: read('renderer/public/poe2/skills/data.json'), characters: read('renderer/public/poe2/character/classes.json') };
const fixtures = read('calculation-engine/poe2/validation/reference-driven/phase32-reference-inputs.json').fixtures;
const fixture = (id: string) => structuredClone(fixtures.find((row: { id: string }) => row.id === id).companionBuild);
const skewer = () => fixture('real-attack-skewer-level-one-at-level-three');
const siphon = () => fixture('real-spell-power-siphon-level-one-at-level-three');

test('Skewer ranks verified levels and rejects unmet requirements without numeric values', () => {
  const build = skewer(), copy = structuredClone(build);
  const rows = rankSkillLevels(build, data, 2);
  const ranked = rows.filter(row => row.status === 'ranked');
  assert.equal(ranked.length, 2);
  if (ranked[0].status === 'ranked' && ranked[1].status === 'ranked') {
    assert.ok(Math.abs(ranked[0].dps - 3.5743561875) < 1e-9);
    assert.ok(Math.abs(ranked[1].dps - 3.0977753625) < 1e-9);
  }
  const denied = rows.find(row => row.increase === 2)!;
  assert.ok(!('dps' in denied) && !('delta' in denied) && !('rank' in denied));
  if (denied.status === 'denied') assert.match(denied.reasons.join(' '), /requirement/i);
  assert.deepEqual(build, copy);
  assert.equal(rows.find(row => row.increase === 2)?.status, 'denied');
});

test('Power Siphon requires explicit culling context', () => {
  const build = siphon();
  const rows = rankSkillLevels(build, data, 1, { enemyContext: { targetInCullingRange: true } });
  const a = rows.find(row => row.increase === 0)!; const b = rows.find(row => row.increase === 1)!;
  if (a.status === 'ranked' && b.status === 'ranked') {
    assert.ok(Math.abs(a.dps - 6.571428571428571) < 1e-9);
    assert.ok(Math.abs(b.dps - 9.035714285714285) < 1e-9);
  }
  assert.ok(rows.every(row => row.status === 'ranked'));
  assert.ok(rankSkillLevels(build, data, 1).every(row => row.status === 'denied'));
});

test('budget and ambiguous groups are bounded', () => {
  assert.throws(() => rankSkillLevels(skewer(), data, 4));
  assert.equal(rankSkillLevels(skewer(), data, 0).length, 1);
  const build = skewer(); build.poe2Skills.push({ ...build.poe2Skills[0], groupId: 'duplicate' });
  assert.ok(rankSkillLevels(build, data, 1).every(row => row.status === 'denied'));
});


test('inactive selected copy stays untouched and missing catalog levels fail closed', () => {
  const build = skewer();
  build.poe2Skills.push({ ...build.poe2Skills[0], weaponSet: 2, groupId: 'inactive', level: 1 });
  const copy = structuredClone(build);
  const rows = rankSkillLevels(build, data, 1);
  assert.equal(rows.filter(row => row.status === 'ranked').length, 2);
  assert.deepEqual(build, copy);
  const missing = structuredClone(data);
  const gem = missing.skills.gems.find((row: { id: string }) => row.id === build.poe2Skills[0].skillId);
  gem.skillDefinitions[0].statSets[0].levels = gem.skillDefinitions[0].statSets[0].levels.filter((row: { level: number }) => row.level !== 2);
  const result = rankSkillLevels(build, missing, 1).find(row => row.increase === 1)!;
  assert.equal(result.status, 'denied');
  assert.ok(!('dps' in result));
  gem.maxLevel = 1;
  assert.equal(rankSkillLevels(build, missing, 1).find(row => row.increase === 1)?.status, 'denied');
});


test('unsupported identities and incomplete context are denied', () => {
  const missing = skewer(); delete missing.tree;
  assert.ok(rankSkillLevels(missing, data, 1).every(row => row.status === 'denied'));
  const unknown = structuredClone(data);
  unknown.skills.gems = [];
  assert.ok(rankSkillLevels(skewer(), unknown, 1).every(row => row.status === 'denied'));
  const unsupported = structuredClone(data);
  const gem = unsupported.skills.gems.find((row: { id: string }) => row.id === skewer().poe2Skills[0].skillId);
  gem.selectable = false;
  assert.ok(rankSkillLevels(skewer(), unsupported, 1).every(row => row.status === 'denied'));
  for (const budget of [-1, 1.5, NaN]) assert.throws(() => rankSkillLevels(skewer(), data, budget));
});

test('explicit stat-set identity can resolve part two and rejects a conflicting part', () => {
  const catalog = structuredClone(data);
  const build = skewer();
  const gem = catalog.skills.gems.find((row: { id: string }) => row.id === build.poe2Skills[0].skillId);
  const sets = gem.skillDefinitions[0].statSets;
  sets.unshift({ ...structuredClone(sets[0]), id: 'synthetic-first-set' });
  const group = build.poe2Skills[0];
  group.statSetId = sets[1].id;
  delete group.skillPart;
  const onlyId = rankSkillLevels(build, catalog, 1);
  const both = structuredClone(build); both.poe2Skills[0].skillPart = 2;
  const bothResult = rankSkillLevels(both, catalog, 1);
  assert.equal(onlyId.filter(row => row.status === 'ranked').length, 2);
  assert.deepEqual(onlyId, bothResult);
  const conflict = structuredClone(both); conflict.poe2Skills[0].skillPart = 1;
  assert.ok(rankSkillLevels(conflict, catalog, 1).every(row => row.status === 'denied' && !('dps' in row) && !('delta' in row)));
});

test('explicit invalid weapon sets fail closed; legacy and active set two stay valid', () => {
  for (const invalid of [{ ...skewer(), weaponSet: 4 }, (() => { const b = skewer(); b.poe2Skills[0].weaponSet = '2'; return b; })()]) {
    assert.ok(rankSkillLevels(invalid, data, 1).every(row => row.status === 'denied' && !('dps' in row) && !('delta' in row)));
  }
  const legacy = skewer(); delete legacy.weaponSet; delete legacy.poe2Skills[0].weaponSet;
  assert.equal(rankSkillLevels(legacy, data, 1).filter(row => row.status === 'ranked').length, 2);
  const second = skewer(); second.weaponSet = 2; second.weaponSets['2'] = structuredClone(second.weaponSets['1']);
  second.poe2Skills[0].weaponSet = 2;
  second.poe2Skills.push({ ...second.poe2Skills[0], weaponSet: 1, groupId: 'inactive-copy' });
  const original = structuredClone(second);
  assert.equal(rankSkillLevels(second, data, 1).filter(row => row.status === 'ranked').length, 2);
  assert.deepEqual(second, original);
});
