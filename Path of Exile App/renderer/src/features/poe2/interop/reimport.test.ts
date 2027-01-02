import test from 'node:test';
import assert from 'node:assert/strict';
import { reimportPlan, changedComparisonFields } from './reimport.ts';

test('a re-import keeps local equipment edits and removals and accepts untouched slot changes', () => {
  const original = { equipment: { helmet: { life: 1 }, gloves: {}, boots: { speed: 1 } },
    weaponSets: { 1: { 'main-hand': { damage: 1 } } }, pobSource: { xml: ['old'] } };
  const local = { ...original, equipment: { helmet: { life: 2 }, boots: { speed: 1 } },
    weaponSets: { 1: { 'main-hand': { damage: 2 } } } };
  const incoming = { ...original, equipment: { helmet: { life: 3 }, gloves: {}, boots: { speed: 2 } },
    pobSource: { xml: ['new'] } };
  const result = reimportPlan(original, local, incoming);
  assert.deepEqual(result.conflicts, ['equipment / helmet']);
  assert.deepEqual(result.build.equipment, { helmet: { life: 2 }, boots: { speed: 2 } });
  assert.deepEqual(result.build.weaponSets, local.weaponSets);
  const selected = result.selectIncoming(['equipment / helmet']);
  assert.deepEqual(selected.equipment, { helmet: { life: 3 }, boots: { speed: 2 } });
  assert.deepEqual(result.selectIncoming(['equipment / helmet', 'equipment / gloves']).equipment, incoming.equipment);
  assert.deepEqual(selected.weaponSets, local.weaponSets);
  assert.deepEqual(result.selectIncoming([]), result.build);
  assert.deepEqual(result.build.pobSource, incoming.pobSource);
  assert.deepEqual(reimportPlan(incoming, result.build, incoming).build, result.build);
  assert.equal(original.equipment.helmet.life, 1);
});

test('a changed skill list remains one conflict and never duplicates repeated groups', () => {
  const rows = (level: number) => ({ poe2Skills: [{ skillId: 'a', level }, { skillId: 'a', level }] });
  const result = reimportPlan(rows(1), rows(2), rows(3));
  assert.deepEqual(result.conflicts, ['poe2Skills']);
  assert.deepEqual(result.build, rows(2));
});

test('comparison detects local changes and ignores key order and imported totals', () => {
  const a = { level: 45, equipment: { belt: {}, helmet: {} }, pobSource: { referenceStats: [] } };
  const b = { level: 45, equipment: { helmet: {}, belt: {} }, pobSource: { referenceStats: [100] } };
  assert.deepEqual(changedComparisonFields(a,b), []);
  assert.deepEqual(changedComparisonFields(a,{ ...b, level: 46 }), ['level']);
});
