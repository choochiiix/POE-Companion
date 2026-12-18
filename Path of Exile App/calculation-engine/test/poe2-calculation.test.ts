import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, armourReduction, hitChance, poe2Rules } from '../poe2/index.ts';
import { poe2ReferenceFixtures } from '../poe2/reference-fixtures.ts';

test('PoE2 reference fixtures reproduce their executable expected values', () => {
  for (const fixture of poe2ReferenceFixtures) {
    const result = calculatePoe2(fixture.input);
    if (fixture.expected.armourReduction !== undefined) {
      assert.equal(result.incomingHit?.byType.physical.raw, 100, fixture.id);
      assert.equal(armourReduction(1000, 100), fixture.expected.armourReduction, fixture.id);
      assert.equal(result.incomingHit?.byType.physical.afterDefences, 50, fixture.id);
    }
    if (fixture.expected.fireResistance !== undefined) {
      assert.equal(result.resistances.fire.effective, fixture.expected.fireResistance, fixture.id);
    }
    if (fixture.expected.dps !== undefined) assert.equal(result.offence?.dps, fixture.expected.dps, fixture.id);
  }
});

test('PoE2 rules stay separate from PoE1 armour assumptions and cap at 90%', () => {
  assert.equal(poe2Rules.id, 'poe2-1.0.0-hotfix9-subset-v1');
  assert.ok(Math.abs(armourReduction(5000, 1000) - 33.33333333333333) < 1e-12);
  assert.equal(armourReduction(90000, 1000), 90);
});

test('attack chance uses PoE2 accuracy/evasion inputs and clamps the result', () => {
  assert.equal(hitChance(0, 100), 100);
  assert.equal(hitChance(1000, 1000), 96);
  assert.equal(hitChance(100000, 1), 5);
});

test('enemy resistance affects offence independently from player resistance', () => {
  const result = calculatePoe2({
    version: 1,
    ruleset: poe2Rules.id,
    sources: [],
    pools: { life: 100 },
    resistances: { fire: 75 },
    enemy: { resistances: { fire: 50 } },
    skill: { id: 'fire-hit', kind: 'spell', baseTime: 1, damage: { fire: { min: 100, max: 100 } } },
  });
  assert.equal(result.offence?.averageHit, 50);
});

test('physical hit results stay unavailable when armour input is missing', () => {
  const input = {
    version: 1 as const,
    ruleset: poe2Rules.id,
    sources: [],
    pools: { life: 100 },
    incomingHit: { damage: { physical: 100 } },
  };
  const result = calculatePoe2(input);
  assert.equal(result.incomingHit?.raw, 100);
  assert.equal(result.incomingHit?.byType.physical.afterDefences, null);
  assert.equal(result.incomingHit?.afterDefences, null);
  assert.deepEqual(input.incomingHit?.damage, { physical: 100 });
});

test('zero physical damage is known even when armour input is missing', () => {
  const result = calculatePoe2({
    version: 1,
    ruleset: poe2Rules.id,
    sources: [],
    pools: {},
    incomingHit: { damage: { physical: 0 } },
  });
  assert.equal(result.incomingHit?.byType.physical.afterDefences, 0);
  assert.equal(result.incomingHit?.afterDefences, 0);
});

test('crit multiplier modifiers add percentage points to the configured multiplier', () => {
  const result = calculatePoe2({
    version: 1,
    ruleset: poe2Rules.id,
    sources: [{ id: 'tree', kind: 'passive', modifiers: [
      { id: 'crit-multi', stat: 'critMultiplier', kind: 'BASE', value: 50 },
    ] }],
    pools: {},
    skill: {
      id: 'crit-test', kind: 'spell', baseTime: 1, baseCritChance: 50, critMultiplier: 2,
      damage: { fire: { min: 100, max: 100 } },
    },
  });
  assert.equal(result.offence?.averageHit, 175);
});

test('unknown effects remain visible and mark the PoE2 result partial', () => {
  const result = calculatePoe2({
    version: 1,
    ruleset: poe2Rules.id,
    sources: [{ id: 'unique:test', kind: 'equipment', modifiers: [], unsupported: ['damage conversion'] }],
    pools: { life: 100 },
  });
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.diagnostics, [{ sourceId: 'unique:test', effect: 'damage conversion' }]);
});

test('rejects invalid values, unsupported stats, bad weapon sets and duplicate IDs', () => {
  const base = {
    version: 1 as const,
    ruleset: poe2Rules.id,
    sources: [],
    pools: { life: 100 },
  };
  assert.throws(() => calculatePoe2({ ...base, pools: { life: Number.NaN } }));
  assert.throws(() => calculatePoe2({ ...base, weaponSet: 4 }));
  assert.throws(() => calculatePoe2({ ...base, sources: [{ id: 'tree', kind: 'passive', modifiers: [
    { id: 'unknown', stat: 'unsupported' as never, kind: 'BASE', value: 1 },
  ] }] }));
  assert.throws(() => calculatePoe2({ ...base, sources: [{ id: 'tree', kind: 'passive', modifiers: [
    { id: 'duplicate', stat: 'life', kind: 'BASE', value: 1 },
    { id: 'duplicate', stat: 'mana', kind: 'BASE', value: 1 },
  ] }] }));
});
