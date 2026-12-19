import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, isPoe2MetricAuthoritative, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState, Poe2CalculationInput } from '../poe2/model.ts';

const allRewardsAbsent = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;

function characterInput(className: string, level: number, baseAttributes: { strength: number; dexterity: number; intelligence: number }): Poe2CalculationInput {
  return {
    version: 1,
    ruleset: poe2Rules.id,
    sources: [],
    pools: {},
    character: { className, level, baseAttributes, baseLife: 16, baseMana: 30 },
    campaignRewards: allRewardsAbsent,
  };
}

test('controlled Ranger and Warrior progression matches explicit level 1, 2, 80 and 100 arithmetic', () => {
  const cases = [
    { className: 'Ranger', attributes: { strength: 7, dexterity: 15, intelligence: 7 }, levels: [
      [1, 42, 48, 96], [2, 54, 52, 102], [80, 990, 364, 570], [100, 1230, 444, 690],
    ] },
    { className: 'Warrior', attributes: { strength: 15, dexterity: 7, intelligence: 7 }, levels: [
      [1, 58, 48, 48], [2, 70, 52, 54], [80, 1006, 364, 522], [100, 1246, 444, 642],
    ] },
  ] as const;
  for (const item of cases) for (const [level, life, mana, accuracy] of item.levels) {
    const result = calculatePoe2(characterInput(item.className, level, item.attributes));
    assert.equal(result.resources.life.value, life, `${item.className} level ${level} Life`);
    assert.equal(result.resources.mana.value, mana, `${item.className} level ${level} Mana`);
    assert.equal(result.defences.playerAccuracy.value, accuracy, `${item.className} level ${level} Accuracy`);
    assert.equal(isPoe2MetricAuthoritative(result, 'resources.life'), true);
    assert.equal(isPoe2MetricAuthoritative(result, 'resources.mana'), true);
  }
});

test('explicit campaign choices apply before dependent progression and preserve contribution identities', () => {
  const input = characterInput('Ranger', 1, { strength: 7, dexterity: 15, intelligence: 7 });
  const campaignRewards: Poe2CampaignRewardState = {
    ...allRewardsAbsent,
    'act1.candlemass.life': 'present',
    'act4.ngamahu.strength': 'present',
    'act4.ngamahu.fire-resistance': 'absent',
    'act4.hinekora.mana': 'present',
    'act4.tasalio.intelligence': 'present',
    'act4.tasalio.cold-resistance': 'absent',
    'act4.tawhoa.dexterity': 'present',
    'act4.tawhoa.lightning-resistance': 'absent',
    'act5.mysterious-vial.life': 'present',
  };
  const result = calculatePoe2({ ...input, campaignRewards });
  assert.equal(result.attributes.strength.value, 12);
  assert.equal(result.attributes.dexterity.value, 20);
  assert.equal(result.resources.life.value, 76);
  assert.equal(result.resources.mana.value, 61);
  assert.ok(result.resources.life.breakdown?.contributions.some(row => row.sourceId === 'campaign:act1.candlemass.life'));
  assert.equal(isPoe2MetricAuthoritative(result, 'attributes.strength'), true);
});

test('unknown reward states retain a known subtotal but block authoritative Life and Spirit feasibility', () => {
  const input = characterInput('Ranger', 1, { strength: 7, dexterity: 15, intelligence: 7 });
  const result = calculatePoe2({ ...input, campaignRewards: {}, reservationGroups: [{
    sourceId: 'group:herald', skillId: 'herald', level: 1, weaponSet: 1,
    enabled: true, persistent: true, baseSpirit: 40,
  }] });
  assert.equal(result.resources.life.value, 42);
  assert.equal(result.validity['resources.life']?.status, 'conditional');
  assert.equal(isPoe2MetricAuthoritative(result, 'resources.life'), false);
  assert.equal(result.resources.spirit.value, null);
  assert.equal(result.reservation.remaining.value, null);
  assert.equal(result.reservation.overReserved, null);
  assert.equal(result.validity['reservation.remaining']?.status, 'unavailable');
});

test('verified Spirit rewards derive capacity and enabled persistent reservations without a precomputed total', () => {
  const input = characterInput('Witch', 20, { strength: 7, dexterity: 7, intelligence: 15 });
  const campaignRewards: Poe2CampaignRewardState = {
    ...allRewardsAbsent,
    'act1.king-in-mists.spirit': 'present',
    'act5.heart-of-the-blight.spirit': 'present',
  };
  const result = calculatePoe2({ ...input, campaignRewards, reservationGroups: [{
    sourceId: 'group:herald', skillId: 'herald', level: 10, weaponSet: 1,
    enabled: true, persistent: true, baseSpirit: 45,
  }, {
    sourceId: 'group:disabled', skillId: 'other', level: 10, weaponSet: 1,
    enabled: false, persistent: true, baseSpirit: 30,
  }] });
  assert.equal(result.resources.spirit.value, 70);
  assert.equal(result.reservation.capacity.value, 70);
  assert.equal(result.reservation.used.value, 45);
  assert.equal(result.reservation.remaining.value, 25);
  assert.equal(result.reservation.overReserved, false);
  assert.deepEqual(result.reservation.groups.map(group => group.sourceId), ['group:herald']);
  assert.equal(isPoe2MetricAuthoritative(result, 'reservation.remaining'), true);
});

test('campaign reward validation rejects conflicting mutually exclusive tattoo choices', () => {
  const input = characterInput('Ranger', 1, { strength: 7, dexterity: 15, intelligence: 7 });
  assert.throws(() => calculatePoe2({ ...input, campaignRewards: {
    'act4.tawhoa.dexterity': 'present',
    'act4.tawhoa.lightning-resistance': 'present',
  } }), /Mutually exclusive/);
});

test('an alternative reward only resolves a choice when it is explicitly present', () => {
  const input = characterInput('Ranger', 1, { strength: 7, dexterity: 15, intelligence: 7 });
  const onlyStrengthAbsentRewards: Poe2CampaignRewardState = {
    ...allRewardsAbsent, 'act4.ngamahu.strength': 'absent',
  };
  delete (onlyStrengthAbsentRewards as Partial<Record<typeof poe2CampaignRewardIds[number], 'present' | 'absent'>>)[
    'act4.ngamahu.fire-resistance'];
  const onlyStrengthAbsent = calculatePoe2({ ...input, campaignRewards: {
    ...onlyStrengthAbsentRewards,
  } });
  assert.equal(isPoe2MetricAuthoritative(onlyStrengthAbsent, 'attributes.strength'), true);
  assert.equal(isPoe2MetricAuthoritative(onlyStrengthAbsent, 'resistances.fire'), false);

  const fireChosen = calculatePoe2({ ...input, campaignRewards: {
    ...allRewardsAbsent, 'act4.ngamahu.strength': 'absent', 'act4.ngamahu.fire-resistance': 'present',
  } });
  assert.equal(isPoe2MetricAuthoritative(fireChosen, 'attributes.strength'), true);
  assert.equal(isPoe2MetricAuthoritative(fireChosen, 'resistances.fire'), true);
});

test('incoming elemental hit trust includes unresolved campaign resistance rewards', () => {
  const input: Poe2CalculationInput = {
    version: 1, ruleset: poe2Rules.id, sources: [], pools: {},
    incomingHit: { damage: { fire: 100 } },
  };
  const result = calculatePoe2(input);
  assert.equal(result.incomingHit?.afterDefences, 100);
  assert.equal(result.validity['incomingHit.afterDefences']?.status, 'conditional');
});

test('repeated calculations are stable and do not mutate normalized campaign input', () => {
  const input = characterInput('Ranger', 5, { strength: 7, dexterity: 15, intelligence: 7 });
  const frozen = Object.freeze({ ...input, sources: Object.freeze([]), pools: Object.freeze({}),
    campaignRewards: Object.freeze({ ...allRewardsAbsent }) });
  const before = JSON.stringify(frozen);
  const first = calculatePoe2(frozen);
  const second = calculatePoe2(frozen);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(frozen), before);
});
