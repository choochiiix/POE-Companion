import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { reviewedMeleeImpact } from './phase33-melee-rules.ts';

test('Thunderous Leap requires the pinned single impact and reviewed effects', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
    .find((skill: { id: string }) => skill.id === 'thunderous_leap');
  assert.ok(definition);
  const selected = definition.statSets[0];
  const level = selected.levels[0];
  assert.equal(reviewedMeleeImpact(definition, selected, level, true), true);
  assert.equal(reviewedMeleeImpact(definition, selected, level, false), false);
  assert.equal(reviewedMeleeImpact({ ...definition, types: [...definition.types, 'Channel'] }, selected, level, true), false);
  assert.equal(reviewedMeleeImpact(definition, { ...selected, staticLines: [...selected.staticLines,
    { sourceIds: ['unknown_damage'] }] }, level, true), false);
});


import { reviewedSeparateMeleeImpact } from './phase33-melee-rules.ts';

test('separate melee impacts retain their selected source set', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const [id, setId] of [
    ['earthquake', 'EarthquakePlayer'],
    ['vaulting_impact', 'VaultingImpactPlayer'],
    ['rolling_slam', 'RollingSlamFirstSlamPlayer'],
  ]) {
    const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
      .find((skill: { id: string }) => skill.id === id);
    assert.ok(definition, id);
    const selected = definition.statSets.find((set: { id: string }) => set.id === setId);
    assert.ok(selected, setId);
    for (const level of selected.levels) {
      assert.equal(reviewedSeparateMeleeImpact(definition, selected, level, true), true, id);
      assert.equal(reviewedSeparateMeleeImpact(definition, selected, level, false), false);
      assert.equal(reviewedSeparateMeleeImpact(definition, definition.statSets.find(
        (set: { id: string }) => set.id !== setId), level, true), false);
    }
  }
});

import { reviewedLeapSlam } from './phase33-melee-rules.ts';
test('Leap Slam is a single weapon landing with distance-dependent timing', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
    .find((skill: { id: string }) => skill.id === 'leap_slam');
  assert.ok(definition);
  const selected = definition.statSets[0];
  for (const level of selected.levels) {
    assert.equal(reviewedLeapSlam(definition, selected, level, true), true);
    assert.equal(reviewedLeapSlam(definition, selected, level, false), false);
  }
});

import { reviewedCullingStrike } from './phase33-melee-rules.ts';
test('culling strikes retain the initial hit and reject additional unreviewed effects', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const id of ['killing_palm', 'cull_the_weak']) {
    const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
      .find((skill: { id: string }) => skill.id === id);
    assert.ok(definition);
    const selected = definition.statSets[0];
    for (const level of selected.levels) {
      assert.equal(reviewedCullingStrike(definition, selected, level, true), true, id);
      assert.equal(reviewedCullingStrike(definition, selected, level, false), false);
    }
  }
});

import { reviewedComboOpening } from './phase33-melee-rules.ts';
test('combo openings use only the initial source strike', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const id of ['ice_strike', 'primal_strikes', 'tempest_flurry']) {
    const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
      .find((skill: { id: string }) => skill.id === id);
    assert.ok(definition);
    const selected = definition.statSets[0];
    for (const level of selected.levels) {
      assert.equal(reviewedComboOpening(definition, selected, level, true), true, id);
      assert.equal(reviewedComboOpening(definition, definition.statSets[1], level, true), false);
    }
  }
});

import { reviewedChayulaStrike } from './phase33-melee-rules.ts';
test('Hand of Chayula models the single strike independently of socketed effects', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
    .find((skill: { id: string }) => skill.id === 'hand_of_chayula');
  assert.ok(definition);
  const selected = definition.statSets[0];
  for (const level of selected.levels) {
    assert.equal(reviewedChayulaStrike(definition, selected, level, true), true);
    assert.equal(reviewedChayulaStrike(definition, selected, level, false), false);
  }
});

import { reviewedTriggeredStrike } from './phase33-melee-rules.ts';
test('triggered melee strikes retain only the primary source hit', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const id of ['boneshatter', 'crushing_fear', 'vipers_bite', 'viper_strike']) {
    const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
      .find((skill: { id: string }) => skill.id === id);
    assert.ok(definition);
    const selected = definition.statSets[0];
    for (const level of selected.levels) {
      assert.equal(reviewedTriggeredStrike(definition, selected, level, true), true, id);
      assert.equal(reviewedTriggeredStrike(definition, selected, level, false), false);
      assert.equal(reviewedTriggeredStrike(definition, definition.statSets[1], level, true), false);
    }
  }
});

import { reviewedRepeatedStrike } from './phase33-melee-rules.ts';
test('Whirling Assault exposes a per-strike hit without assuming repetition count', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const definition = data.gems.flatMap((gem: { skillDefinitions?: unknown[] }) => gem.skillDefinitions ?? [])
    .find((skill: { id: string }) => skill.id === 'whirling_assault');
  assert.ok(definition);
  const selected = definition.statSets[0];
  for (const level of selected.levels) {
    assert.equal(reviewedRepeatedStrike(definition, selected, level, true), true);
    assert.equal(reviewedRepeatedStrike(definition, selected, level, false), false);
  }
});
