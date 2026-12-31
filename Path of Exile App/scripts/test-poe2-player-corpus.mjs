import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateLandedHitSurvival } from '../renderer/src/features/poe2/combat-survival.ts';
import { loadPlayerData, playerBuilds, playerReport, read, roundTrip } from './poe2-player-corpus.mjs';
import { evaluateBuild as evaluate, evaluateBuildMetricEligibility as check } from '../renderer/src/features/poe2/evaluation.ts';

const data = loadPlayerData();
const kits = [...playerBuilds(data)];
const get = name => kits.find(row => row.name === name);
const select = (build, choice) => roundTrip({ ...build, poe2Skills: [{ ...build.poe2Skills[0], ...choice }] });
const before = read('calculation-engine/poe2/validation/player-start-3179e492.json');

test('preserve every named starter and every previously eligible first-level metric on edit', () => {
  const after = playerReport(data);
  assert.equal(kits.length, 30);
  for (const stage of ['start', 'levelled', 'manual']) {
    assert.deepEqual(after.counts[stage].map(r => r.eligible), [30, 30, 30, 2, 0], stage);
  }
  assert.deepEqual(after.counts.direct.map(r => r.eligible), [0, 0, 0, 0, 0]);
  assert.deepEqual(Object.keys(after.cases), Object.keys(before.cases));
  for (const [name, row] of Object.entries(after.cases)) {
    const old = before.cases[name];
    assert.equal(row.skillId, old.skillId);
    assert.deepEqual(row.manual.metrics, row.levelled.metrics, name + ' manual budget');
    for (const stage of ['start', 'levelled']) {
      for (const [index, [, status]] of old.start.metrics.entries()) {
        if (status !== 'eligible') continue;
        const id = name + '/' + stage + '/' + after.metrics[index];
        assert.equal(row[stage].metrics[index][1], 'eligible', id);
        assert.equal(row[stage].metrics[index][0], old[stage].metrics[index][0], id);
      }
    }
  }
  const monk = after.cases['Monk/Falling Thunder'];
  assert.deepEqual([monk.start.metrics[0][0], monk.levelled.metrics[0][0]], [42, 54]);
  assert.equal(monk.levelled.legality.passives, 'verified');
});

test('Ice Nova changes with committed inputs, Spark never gains repeat timing', () => {
  for (const name of ['Monk/Ice Nova', 'Sorceress/Ice Nova']) {
    const { start } = get(name);
    const known = { skillInfusion: 'none', nearFrostbolt: false };
    for (const [fields, supported] of [[{},false], [known,true], [{ skillInfusion: 'none' },false], [{ nearFrostbolt: false },false]]) {
      const e = evaluate(select(start, fields), data, 0, 0);
      for (const id of ['offence.averageHit','offence.dps']) assert.equal(check(e,id).status === 'eligible', supported);
      if (supported) assert.ok(Math.abs(e.result.offence.averageHit - (6+8)/2 * 1.12) < 1e-10);
    }
  }
  for (const name of ['Witch/Spark','Sorceress/Spark']) {
    const e = evaluate(get(name).levelled, data, 0, 0);
    assert.equal(check(e,'offence.averageHit').status, 'eligible');
    assert.equal(check(e,'offence.dps').status, 'unknown');
  }
});

test('a pure initial Contagion application is distinct from hit DPS', () => {
  const { start } = get('Witch/Contagion');
  for (const [resistance, rate] of [[0,1.95], [50,.975], [undefined,undefined]]) {
    const e = evaluate(start, data, 0, resistance);
    assert.equal(e.result.offence, null);
    assert.notEqual(check(e, 'offence.dps').status, 'eligible');
    assert.equal(check(e, 'offence.dotPerSecond').status, rate === undefined ? 'unknown' : 'eligible');
    assert.equal(e.result.dot?.perSecond, rate);
    assert.equal(check(e,'resources.life').status,'eligible');
  }
});

test('all 18 campaign choices propagate exactly once through a saved level-two Monk', () => {
  const { levelled } = get('Monk/Falling Thunder');
  // Exact integer deltas. 54 Life and 60 Mana, rounded separately. Both
  // Strength and Intelligence give 2 per point in their respective pool.
  const deltas = {
    'act1.beira.cold-resistance': { cold: 10 },
    'act1.king-in-mists.spirit': { spirit: 30, remaining: 30 },
    'act1.candlemass.life': { life: 20 },
    'act2.sisters.lightning-resistance': { lightning: 10 },
    'act3.blackjaw.fire-resistance': { fire: 10 },
    'act3.ignagduk.spirit': { spirit: 30, remaining: 30 },
    'act4.hinekora.mana': { mana: 3 },
    'act4.tawhoa.dexterity': { dexterity: 5 },
    'act4.tawhoa.lightning-resistance': { lightning: 5 },
    'act4.tasalio.intelligence': { intelligence: 5, mana: 10 },
    'act4.tasalio.cold-resistance': { cold: 5 },
    'act4.ngamahu.strength': { strength: 5, life: 10 },
    'act4.ngamahu.fire-resistance': { fire: 5 },
    'act5.mysterious-vial.life': { life: 3 },
    'act5.heart-of-the-blight.spirit': { spirit: 40, remaining: 40 },
    'endgame.vorana.elemental-resistance': { fire: 5, cold: 5, lightning: 5 },
    'endgame.uhtred.spirit': { spirit: 10, remaining: 10 },
    'endgame.medved.life-mana': { life: 3, mana: 3 },
  };
  const values = ({ result: r }) => ({
    life: r.resources.life.value, mana: r.resources.mana.value, spirit: r.resources.spirit.value,
    remaining: r.reservation.remaining.value, fire: r.resistances.fire.effective,
    cold: r.resistances.cold.effective, lightning: r.resistances.lightning.effective,
    strength: r.attributes.strength.value, intelligence: r.attributes.intelligence.value,
    dexterity: r.attributes.dexterity.value,
  });
  const previous = values(evaluate(levelled, data, 0, 0));
  assert.equal(previous.life, 54);
  assert.equal(previous.mana, 60);
  assert.deepEqual(Object.keys(deltas).sort(), Object.keys(levelled.calculation.campaignRewards).sort());
  for (const [id, delta] of Object.entries(deltas)) {
    const draft = structuredClone(levelled);
    draft.calculation.campaignRewards[id] = 'present';
    const e = evaluate(roundTrip(draft), data, 0, 0);
    assert.equal(e.legality.passives, 'verified', id);
    assert.equal(e.context.progression.budgets.passive.earnedLowerBound, 1, id);
    for (const [stat, value] of Object.entries(values(e))) {
      assert.equal(typeof value, 'number');
      assert.equal(value, previous[stat] + (delta[stat] ?? 0), id + '/' + stat);
    }
    draft.calculation.campaignRewards[id] = 'absent';
    assert.deepEqual(values(evaluate(roundTrip(draft), data, 0, 0)), previous);
  }
});

test('all named starter boundaries follow level and reward evidence, with one eligible pure debuff', () => {
  // The ten pinned classes start with these Strength values. None of the thirty
  // kits grants Armour or physical mitigation. Death is at exactly zero Life.
  const strength = { Witch: 7, Ranger: 7, Duelist: 11, Shadow: 7, Warrior: 15,
    Sorceress: 7, Huntress: 7, Mercenary: 11, Monk: 7, Druid: 11 };
  for (const { name, start, levelled, manual, direct } of kits) {
    const assumed = roundTrip({ ...direct, calculation: { ...direct.calculation,
      campaignRewards: start.calculation.campaignRewards } });
    for (const [stage, build] of Object.entries({ start, levelled, manual, direct, assumed })) {
      const key = name + '/' + stage;
      const e = evaluate(build, data, 0, 0);
      const lethal = 16 + 12 * build.level + 2 * strength[build.className];
      const hit = evaluateLandedHitSurvival(e, { physical: lethal });
      if (stage === 'direct') {
        assert.equal(hit.boundary, null, key);
        assert.equal(hit.survives, null, key);
        continue;
      }
      assert.equal(e.result.resources.armour.value, 0, key);
      assert.equal(hit.survives, false, key);
      assert.equal(hit.lifeRemaining, 0, key);
      assert.equal(hit.boundary?.firstLethalIntegerHit, lethal, key);
      assert.equal(hit.boundary?.largestSurvivableIntegerHit, lethal - 1, key);
      assert.equal(hit.boundary?.takenBelow, lethal - 1, key);
      assert.equal(hit.boundary?.takenAt, lethal, key);
      assert.equal(check(e, 'offence.dotPerSecond').status === 'eligible', name === 'Witch/Contagion', key);
      assert.deepEqual(['resources.life', 'resistances.cold', 'reservation.remaining'].map(id =>
        check(e, id).status), ['eligible', 'eligible', 'eligible'], key);
    }
  }
});
