// Reproduce three source questions separately from legality and sustained damage.
import assert from 'node:assert/strict';
import test from 'node:test';
import { actionLimits, evaluateActionLimit } from '../calculation-engine/poe2/action-limits.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { timedActionFacts, timedActionIntervalMs } from '../renderer/src/features/poe2/timed-action-facts.ts';
import { loadPlayerData, read, roundTrip } from './poe2-player-corpus.mjs';

const data = loadPlayerData();
const inventory = read('calculation-engine/poe2/validation/phase34-inventory.json');
const gear = read('renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');

function source(family, setId) {
  const row = inventory.families.find(row => row.id === family);
  const [gemId, definitionId, id, index, levels] = row.members.find(m => m[2] === setId);
  const gem = data.skills.gems.find(g => g.id === gemId);
  const definition = gem.skillDefinitions.find(d => d.id === definitionId);
  const set = definition.statSets.find(s => s.id === id);
  const lines = row.section === 'static' ? set.staticLines : set.alternateQualityLines;
  const line = lines[index];
  assert.deepEqual(line.sourceIds, row.ids);
  assert.deepEqual(set.levels.map(r => r.level), levels);
  return { gem, set, definitionId, value: line.valuesById[row.ids[0]] };
}

// An explicit negative build, not a claim of a legal rotation. The selected
// gear is deliberately unchanged, including its original weapon and requirements.
function excluded({ gem, set, definitionId }, quality = 0) {
  const draft = structuredClone(gear);
  const group = draft.poe2Skills[0];
  if (gem.kind === 'support') {
    group.supports = [gem.id];
    group.supportMetadata = { [gem.id]: { level: 1, quality, enabled: true, verified: true } };
  } else {
    Object.assign(group, { name: gem.name, skillId: gem.id, skillDefinitionId: definitionId,
      statSetId: set.id, level: 1, quality, skillPart: 1, supports: [], supportMetadata: {} });
  }
  const e = evaluateBuild(roundTrip(draft), data, -30, 0);
  assert.notEqual(evaluateBuildMetricEligibility(e, 'offence.dps').status, 'eligible');
  assert.equal(timedActionFacts(e).status, 'blocked');
  assert.equal(e.result.resources.life.value, 3068);
}

test('Thunderous Leap · an action floor alone cannot time consecutive landings', () => {
  const leap = source('e4579f29343a2a8e1700102b', 'ThunderousLeapPlayer');
  assert.equal(leap.value, 700);
  for (const level of leap.set.levels) {
    const term = actionLimits(leap.set, level).find(t => t.id === 'skill_minimum_use_time_ms');
    assert.deepEqual([699, 700, 701].map(ms => evaluateActionLimit(term, ms).ms), [700, 700, 701]);
  }
  excluded(leap);
});

test('Uhtred and Second Wind · a use count is insufficient to infer repeated recharge', () => {
  const extra = source('0c97e251821eb497371df4ad', 'SupportUhtredsConstellation');
  assert.equal(extra.value, 2);
  for (const set of ['SupportUhtredsConstellation', 'SupportSecondWindPlayer']) {
    const recovery = source('02f6ac09dd8d990ea6a946de', set);
    assert.equal(recovery.value, -50);
    assert.equal(timedActionIntervalMs(2, [{ seconds: 4, storedUses: set === 'SupportSecondWindPlayer' ? 2 : 3 }]), undefined);
    excluded(recovery);
  }
});

test('Ravenous Swarm · native alternate-quality sum reaches zero then becomes negative', () => {
  const swarm = source('d14acc0d22409b9bfd361746', 'RavenousSwarmPlayer');
  const stat = 'base_cooldown_modifiable_repeat_interval_ms';
  const base = swarm.set.staticLines.find(line => line.sourceIds.includes(stat)).valuesById[stat];
  assert.equal(base, 500);
  assert.equal(swarm.value, -100000);
  const qualities = [0, 4, 5, 20];
  // Arithmetic counterexample only. The alternate line is not a runtime interval.
  assert.deepEqual(qualities.map(q => base + q * swarm.value / 1000), [500, 100, 0, -1500]);
  for (const quality of qualities) excluded(swarm, quality);
});
