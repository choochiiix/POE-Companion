import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, armourReduction, hitChance, playerHitChance, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';
import { poe2ReferenceFixtures } from '../poe2/reference-fixtures.ts';

const allCampaignRewardsAbsent = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;

test('an explicitly always-hitting attack does not require target evasion or accuracy', () => {
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {}, sources: [],
    skill: { id: 'strike', kind: 'attack', baseTime: 1, baseCritChance: 5,
      damage: { physical: { min: 10, max: 20 } },
      mechanicProfile: { definitionId: 'strike', statSetId: 'strike', level: 1,
        actor: 'player', delivery: 'strike', formula: 'weapon', alwaysHits: true,
        hitReasons: [], dpsReasons: [] } },
  });
  assert.equal(result.offence?.chanceToHit, 100);
  assert.equal(result.defences.outgoingChanceToHit.value, 100);
  assert.equal(result.offence?.dps, 15.75);
  assert.equal(result.validity['offence.dps']?.status, 'verified');
});

test('unresolved attributes cannot establish equipment requirements from a subtotal', () => {
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {},
    character: { className: 'Warrior', level: 10, baseAttributes: { strength: 20, dexterity: 10, intelligence: 10 } },
    sources: [
      { id: 'tree', kind: 'passive', modifiers: [],
        unsupportedIssues: [{ effect: 'Unknown strength choice', domains: ['strength'] }] },
      { id: 'belt', kind: 'equipment', modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 10 }] },
    ],
    equipment: [{ sourceId: 'belt', slot: 'belt', requirementsKnown: true, requiredAttributes: { strength: 15 } }],
  });
  assert.equal(result.requirements[0]?.status, 'unknown');
  assert.notEqual(result.validity['resources.life']?.status, 'verified');
});

test('skill attack speed multiplier is independent of increased and more speed', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {}, sources: [],
    skill: { id: 'strike', kind: 'attack' as const, baseTime: 1 / 1.55,
      baseSpeedModifier: -30, damage: { physical: { min: 10, max: 10 } } } };
  const rate = (kind: 'attack' | 'spell', modifiers: Parameters<typeof calculatePoe2>[0]['sources']) =>
    calculatePoe2({ ...input, skill: { ...input.skill, kind }, sources: modifiers }).offence!.rate!;
  assert.ok(Math.abs(rate('attack', []) - 1.55 * 0.7) < 1e-10);
  const source = { id: 'speed', kind: 'passive' as const, modifiers: [
    { id: 'inc', stat: 'attackSpeed' as const, kind: 'INC' as const, value: 20 },
    { id: 'more', stat: 'attackSpeed' as const, kind: 'MORE' as const, value: 10 },
    { id: 'cast', stat: 'castSpeed' as const, kind: 'INC' as const, value: 20 },
  ] };
  assert.ok(Math.abs(rate('attack', [source]) - 1.55 * 0.7 * 1.2 * 1.1) < 1e-10);
  assert.ok(Math.abs(rate('spell', [source]) - 1.55 * 1.2) < 1e-10);
});

test('activation speed rejects invalid factors and permits zero', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {}, sources: [],
    skill: { id: 'strike', kind: 'attack' as const, baseTime: 1, damage: { physical: { min: 1, max: 1 } } } };
  for (const stat of ['attackSpeed', 'castSpeed', 'actionSpeed'] as const) {
    assert.throws(() => calculatePoe2({ ...input, sources: [{ id: 'speed', kind: 'passive',
      modifiers: [{ id: 'flat', stat, kind: 'BASE', value: 20 }] }] }), TypeError);
  }
  for (const baseSpeedModifier of [NaN, Infinity, -Infinity, -101]) {
    assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill, baseSpeedModifier } }), RangeError);
  }
  assert.equal(calculatePoe2({ ...input, skill: { ...input.skill, baseSpeedModifier: -100 } }).offence?.rate, 0);
  for (const kind of ['INC', 'MORE'] as const) {
    const source = { id: 'speed', kind: 'passive' as const, modifiers: [
      { id: 'slow', stat: 'attackSpeed' as const, kind, value: -101 },
    ] };
    assert.throws(() => calculatePoe2({ ...input, sources: [source] }), RangeError);
    assert.equal(calculatePoe2({ ...input, sources: [{ ...source, modifiers: [{ ...source.modifiers[0]!, value: -100 }] }] }).offence?.rate, 0);
  }
});

test('structured issues preserve independent capacity and resistance metrics', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { spirit: 100, armour: 1000 },
    campaignRewards: allCampaignRewardsAbsent, incomingHit: { damage: { fire: 100 } },
    sources: [{ id: 'test', kind: 'passive', modifiers: [], unsupportedIssues: [
      { effect: 'Conditional reservation multiplier', domains: ['reservation'] },
      { effect: 'Conditional maximum fire resistance', domains: ['fireResistance'] },
    ] }],
  });
  assert.equal(result.validity['reservation.capacity']?.status, 'verified');
  assert.equal(result.validity['reservation.remaining']?.status, 'unsupported');
  assert.equal(result.validity['resistances.fire']?.status, 'unsupported');
  assert.equal(result.validity['resistances.cold']?.status, 'verified');
  assert.equal(result.validity['incomingHit.afterDefences']?.status, 'unsupported');
});

test('unknown damage taken effects block mitigation and unknown scopes fail closed', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: { armour: 1000, spirit: 100 },
    campaignRewards: allCampaignRewardsAbsent, incomingHit: { damage: { physical: 100 } } };
  const taken = calculatePoe2({ ...input, sources: [{ id: 'test', kind: 'passive', modifiers: [],
    unsupported: ['Conditional Damage from Hits taken as Chaos Damage'] }] });
  assert.equal(taken.validity['incomingHit.afterDefences']?.status, 'unsupported');
  const unknown = calculatePoe2({ ...input, sources: [{ id: 'test', kind: 'passive', modifiers: [],
    unsupportedIssues: [{ effect: 'Unknown mechanic', domains: [] }] }] });
  assert.equal(unknown.validity['resources.armour']?.status, 'unsupported');
  assert.equal(unknown.validity['reservation.capacity']?.status, 'unsupported');
  const mixed = calculatePoe2({ ...input, sources: [{ id: 'test', kind: 'passive', modifiers: [],
    unsupported: ['Opaque unrecognized effect'],
    unsupportedIssues: [{ effect: 'Known fire resistance effect', domains: ['fireResistance'] }] }] });
  assert.equal(mixed.validity['resources.armour']?.status, 'unsupported');
  assert.equal(mixed.validity['reservation.capacity']?.status, 'unsupported');
});

test('added damage ranges and actor-specific modifiers apply to their selected hit only', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
    sources: [{ id: 'passive:damage', kind: 'passive' as const, modifiers: [
      { id: 'attack-flat', stat: 'fireDamage' as const, kind: 'BASE' as const, value: 0,
        skillKind: 'attack' as const, damageRange: { min: 10, max: 20 } },
      { id: 'spell-flat', stat: 'fireDamage' as const, kind: 'BASE' as const, value: 5, skillKind: 'spell' as const },
      { id: 'attack-inc', stat: 'damage' as const, kind: 'INC' as const, value: 20, skillKind: 'attack' as const },
    ] }],
    skill: { id: 'attack', kind: 'attack' as const, baseTime: 1, damage: {},
      weaponDamage: { fire: { min: 100, max: 100 } }, damageEffectiveness: 0.5 },
  };
  const attack = calculatePoe2(input).offence!;
  assert.equal(attack.damage.fire.min, 66);
  assert.equal(attack.damage.fire.max, 72);
  const spell = calculatePoe2({ ...input, skill: { id: 'spell', kind: 'spell', baseTime: 1,
    damageEffectiveness: 1, damage: { fire: { min: 100, max: 100 } } } }).offence!;
  assert.equal(spell.damage.fire.min, 105);
  assert.equal(spell.damage.fire.max, 105);
});

test('added damage with unknown effectiveness leaves offence unavailable', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    sources: [{ id: 'passive:added', kind: 'passive', modifiers: [
      { id: 'flat', stat: 'fireDamage', kind: 'BASE', value: 5, skillKind: 'spell' },
    ] }], skill: { id: 'spell', kind: 'spell', baseTime: 1, damage: { fire: { min: 10, max: 20 } } },
  });
  assert.equal(result.offence, null);
  assert.ok(result.diagnostics.some(row => row.effect.includes('Added damage effectiveness')));
});

test('rejects malformed added damage and non-offensive actor scopes', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {} };
  assert.throws(() => calculatePoe2({ ...input, sources: [{ id: 'test', kind: 'passive',
    modifiers: [{ id: 'bad', stat: 'fireDamage', kind: 'BASE', value: 0, damageRange: { min: 20, max: 10 } }] }] }), /damage range/);
  assert.throws(() => calculatePoe2({ ...input, sources: [{ id: 'test', kind: 'passive',
    modifiers: [{ id: 'bad', stat: 'life', kind: 'BASE', value: 10, skillKind: 'attack' }] }] }), /skill-kind scope/);
});

test('unresolved attribute effects propagate through derived metrics', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: { life: 100, mana: 100, spirit: 100 },
    character: { level: 10, baseAttributes: { strength: 10, dexterity: 10, intelligence: 10 } },
    campaignRewards: allCampaignRewardsAbsent, enemy: { evasion: 100 },
    sources: [{ id: 'passive:test', kind: 'passive' as const, modifiers: [],
      unsupported: ['Conditional Dexterity', 'Conditional Strength', 'Conditional Intelligence'] }],
    skill: { id: 'attack', kind: 'attack' as const, baseTime: 1, baseCritChance: 5,
      damage: { physical: { min: 10, max: 10 } } },
  };
  const result = calculatePoe2(input);
  for (const id of ['attributes.dexterity', 'attributes.strength', 'attributes.intelligence',
    'defences.playerAccuracy', 'defences.outgoingChanceToHit', 'offence.averageHit', 'offence.dps']) {
    assert.equal(result.validity[id]?.status, 'unsupported', id);
  }
  const spell = calculatePoe2({ ...input, skill: { ...input.skill, kind: 'spell' } });
  assert.notEqual(spell.validity['offence.dps']?.status, 'unsupported');
});

test('mitigation and Spirit uncertainties propagate only to dependent metrics', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { armour: 1000, spirit: 100 }, resistances: { fire: 50 },
    campaignRewards: allCampaignRewardsAbsent, incomingHit: { damage: { physical: 100 } },
    sources: [{ id: 'passive:test', kind: 'passive', modifiers: [],
      unsupported: ['Conditional Armour', 'Conditional Spirit'] }],
  });
  assert.equal(result.validity['incomingHit.afterDefences']?.status, 'unsupported');
  assert.equal(result.validity['reservation.capacity']?.status, 'unsupported');
  assert.equal(result.validity['resistances.fire']?.status, 'verified');
  const fire = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { armour: 1000 },
    incomingHit: { damage: { fire: 100 } }, sources: [{ id: 'passive:test', kind: 'passive',
      modifiers: [], unsupported: ['Conditional Armour'] }],
  });
  assert.notEqual(fire.validity['incomingHit.afterDefences']?.status, 'unsupported');
});

test('illegal attribute and maximum resistance sources propagate to dependent metrics', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { armour: 0 }, character: { level: 1, baseAttributes: { strength: 10, dexterity: 10, intelligence: 10 } },
    campaignRewards: allCampaignRewardsAbsent, enemy: { evasion: 100 },
    incomingHit: { damage: { fire: 100 } },
    skill: { id: 'attack', kind: 'attack', baseTime: 1, baseCritChance: 5, damage: { physical: { min: 10, max: 10 } } },
    sources: [{ id: 'equipment:helmet', kind: 'equipment', modifiers: [
      { id: 'dex', stat: 'dexterity', kind: 'BASE', value: 10 },
      { id: 'max', stat: 'fireMaximumResistance', kind: 'BASE', value: 5 },
    ] }],
    equipment: [{ sourceId: 'equipment:helmet', slot: 'helmet', requirementsKnown: true,
      requiredLevel: 10, allowedSlots: ['helmet'] }],
  });
  for (const id of ['attributes.dexterity', 'defences.playerAccuracy', 'offence.dps',
    'resistances.fire', 'incomingHit.afterDefences']) assert.equal(result.validity[id]?.status, 'illegal', id);
  assert.equal(result.validity['resistances.cold']?.status, 'verified');
});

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

test('unresolved Evasion effects propagate to incoming hit and evade validity', () => {
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {},
    character: { level: 10 }, enemy: { accuracy: 100 },
    sources: [{ id: 'equipment:boots', kind: 'equipment', modifiers: [],
      unsupported: ['Conditional increased Evasion Rating'] }],
  });
  for (const id of ['resources.evasion', 'defences.playerEvasion',
    'defences.incomingChanceToHit', 'defences.chanceToEvadeIncomingHit']) {
    assert.equal(result.validity[id]?.status, 'unsupported', id);
  }
});

test('unmet equipment requirements propagate to its maximum resistance contribution', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    character: { className: 'Warrior', level: 1 }, campaignRewards: allCampaignRewardsAbsent,
    sources: [{ id: 'equipment:helmet', kind: 'equipment', modifiers: [
      { id: 'max-fire', stat: 'fireMaximumResistance', kind: 'BASE', value: 5 },
    ] }], equipment: [{ sourceId: 'equipment:helmet', slot: 'helmet', requirementsKnown: true,
      requiredLevel: 10, allowedSlots: ['helmet'] }],
  });
  assert.equal(result.requirements[0]?.status, 'unmet');
  assert.equal(result.validity['resistances.fire']?.status, 'illegal');
  assert.equal(result.validity['resistances.cold']?.status, 'verified');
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

test('critical damage bonus scales the bonus before expected damage without early rounding', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    sources: [{ id: 'amulet', kind: 'equipment', modifiers: [
      { id: 'bonus', stat: 'critMultiplier', kind: 'INC', value: 10 },
    ] }],
    skill: { id: 'hit', kind: 'spell', baseTime: 0.7, baseCritChance: 15,
      damage: { physical: { min: 3, max: 5 } } },
  });
  assert.ok(Math.abs(result.offence!.criticalMultiplier! - 2.1) < 1e-12);
  assert.ok(Math.abs(result.offence!.averageHit - 4.66) < 1e-12);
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
  assert.equal(result.defences.playerAccuracy.value, 96);
  assert.equal(result.defences.playerEvasion.value, 107);
  assert.equal(result.defences.incomingChanceToHit.value, playerHitChance(107, 100));
  assert.equal(result.defences.chanceToEvadeIncomingHit.value, 100 - playerHitChance(107, 100)!);
});

test('Spirit reservation preserves selected group and support identity', () => {
  const input = {
    version: 1 as const, ruleset: poe2Rules.id, sources: [], pools: { spirit: 50 },
    campaignRewards: allCampaignRewardsAbsent,
    reservationGroups: [{
      sourceId: 'group:a', skillId: 'a', statSetId: 'secondary', partId: 'part',
      level: 10, weaponSet: 1, enabled: true, persistent: true, baseSpirit: 20,
      supports: [{ id: 'support:a', sourceId: 'socket:1', level: 2, addedSpirit: 5 }],
    }],
  };
  const result = calculatePoe2(input);
  assert.equal(result.reservation.used.value, 25);
  assert.equal(result.reservation.groups[0]?.statSetId, 'secondary');
  assert.equal(result.reservation.groups[0]?.partId, 'part');
  assert.equal(result.reservation.groups[0]?.supports?.[0]?.level, 2);
  assert.throws(() => calculatePoe2({
    ...input, reservationGroups: [...input.reservationGroups, ...input.reservationGroups],
  }), /Duplicate PoE2 reservation source/);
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
