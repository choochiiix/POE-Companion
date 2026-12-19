import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, armourReduction, hitChance, playerHitChance, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';
import { poe2ReferenceFixtures } from '../poe2/reference-fixtures.ts';

const allCampaignRewardsAbsent = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;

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
  assert.equal(poe2Rules.id, 'poe2-1.0.0-hotfix9-subset-v2');
  assert.ok(Math.abs(armourReduction(5000, 1000) - 33.33333333333333) < 1e-12);
  assert.equal(armourReduction(90000, 1000), 90);
});

test('attack chance uses PoE2 accuracy/evasion inputs and clamps the result', () => {
  assert.equal(hitChance(0, 100), 100);
  assert.equal(hitChance(1000, 1000), 96);
  assert.equal(hitChance(100000, 1), 5);
});

test('player Evasion has a level-independent base and uses the player-specific hit formula', () => {
  assert.equal(playerHitChance(0, 100), 100);
  assert.equal(playerHitChance(100, 100), 81);
  assert.ok(Math.abs((playerHitChance(100, 0) ?? 0) - 5) < 1e-12);
  assert.equal(playerHitChance(0, 0), null);
  const atLevel1 = calculatePoe2({ version: 1, ruleset: poe2Rules.id, sources: [], pools: {},
    character: { level: 1, baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 } },
    enemy: { accuracy: 100 },
  });
  const atLevel100 = calculatePoe2({ version: 1, ruleset: poe2Rules.id, sources: [], pools: {},
    character: { level: 100, baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 } },
    enemy: { accuracy: 100 },
  });
  assert.equal(atLevel1.resources.evasion.value, 7);
  assert.equal(atLevel100.resources.evasion.value, 7);
  assert.equal(atLevel1.defences.incomingChanceToHit.value, playerHitChance(7, 100));
  assert.equal(atLevel1.defences.chanceToEvadeIncomingHit.value,
    100 - playerHitChance(7, 100)!);
  assert.equal(atLevel1.defences.outgoingChanceToHit.value, null);
  const zeroPair = calculatePoe2({ version: 1, ruleset: poe2Rules.id, sources: [], pools: { evasion: 0 },
    character: { level: 1 }, enemy: { accuracy: 0 },
  });
  assert.equal(zeroPair.defences.incomingChanceToHit.value, null);
  assert.ok(zeroPair.defences.incomingChanceToHit.reason?.includes('both zero'));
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

test('progression, attributes, requirements, accuracy, and evasion share one resolved source set', () => {
  const result = calculatePoe2({
    version: 1,
    ruleset: poe2Rules.id,
    character: {
      className: 'Warrior', level: 10,
      baseAttributes: { strength: 15, dexterity: 7, intelligence: 7 }, baseLife: 16, baseMana: 30,
    },
    sources: [
      { id: 'equipment:belt', kind: 'equipment', modifiers: [
        { id: 'strength', stat: 'strength', kind: 'BASE', value: 15 },
      ] },
      { id: 'equipment:boots', kind: 'equipment', modifiers: [
        { id: 'evasion', stat: 'evasion', kind: 'BASE', value: 100 },
      ] },
    ],
    pools: {},
    equipment: [{ sourceId: 'equipment:helmet', slot: 'helmet', requirementsKnown: true,
      requiredLevel: 5, requiredAttributes: { strength: 30 }, allowedSlots: ['helmet'] }],
    enemy: { accuracy: 100, evasion: 100, distanceMeters: 2 },
  });
  assert.equal(result.attributes.strength.value, 30);
  assert.equal(result.resources.life.value, 196);
  assert.equal(result.resources.mana.value, 84);
  assert.equal(result.requirements[0]?.status, 'met');
  assert.equal(result.defences.playerAccuracy.value, 102);
  assert.equal(result.defences.playerEvasion.value, 107);
  assert.equal(result.defences.incomingChanceToHit.value, playerHitChance(107, 100));
  assert.equal(result.defences.chanceToEvadeIncomingHit.value, 100 - playerHitChance(107, 100)!);
});

test('Spirit reservation covers every enabled persistent group in the active weapon set', () => {
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, sources: [], pools: { spirit: 50 }, weaponSet: 1,
    campaignRewards: allCampaignRewardsAbsent,
    reservationGroups: [
      { sourceId: 'group:a', skillId: 'a', level: 10, weaponSet: 1, enabled: true, persistent: true, baseSpirit: 30 },
      { sourceId: 'group:b', skillId: 'b', level: 10, weaponSet: 1, enabled: true, persistent: true, baseSpirit: 30 },
      { sourceId: 'group:c', skillId: 'c', level: 10, weaponSet: 2, enabled: true, persistent: true, baseSpirit: 5 },
      { sourceId: 'group:d', skillId: 'd', level: 10, weaponSet: 1, enabled: false, persistent: true, baseSpirit: 5 },
    ],
  });
  assert.equal(result.reservation.knownUsed, 60);
  assert.equal(result.reservation.used.value, 60);
  assert.equal(result.reservation.remaining.value, -10);
  assert.equal(result.reservation.overReserved, true);
  assert.deepEqual(result.reservation.groups.map(group => group.sourceId), ['group:a', 'group:b']);
});

test('unknown offence context is explicitly diagnosed instead of being comparable', () => {
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, sources: [], pools: {},
    skill: { id: 'fireball', kind: 'spell', baseTime: 1, damage: { fire: { min: 10, max: 20 } } },
  });
  assert.equal(result.status, 'partial');
  assert.ok(result.diagnostics.some(row => row.effect.includes('Enemy fire resistance is unavailable')));
  assert.ok(result.diagnostics.some(row => row.effect.includes('Base critical chance is unavailable')));
});

test('unknown effects remain visible and mark the PoE2 result partial', () => {
  const result = calculatePoe2({
    version: 1,
    ruleset: poe2Rules.id,
    sources: [{ id: 'unique:test', kind: 'equipment', modifiers: [], unsupported: ['damage conversion'] }],
    pools: { life: 100 },
    campaignRewards: allCampaignRewardsAbsent,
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
