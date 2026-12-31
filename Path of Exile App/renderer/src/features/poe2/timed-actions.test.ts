import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateTimedActionWindow } from '../../../../calculation-engine/poe2/action-window.ts';
import { rechargeTerm } from '../../../../calculation-engine/poe2/delivery.ts';
import { evaluateBuild } from './evaluation.ts';
import { newCharacter, startOptions } from './studio/model.ts';
import { timedActionFacts, timedActionIntervalMs } from './timed-action-facts.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = {
  characters: read('../../../public/poe2/character/classes.json'),
  tree: read('../../../public/poe2/tree/tree.json'),
  items: read('../../../public/poe2/items/items.json'),
  skills: read('../../../public/poe2/skills/data.json'),
  augments: read('../../../public/poe2/augments/index.json'),
};

function buildWithSkill(name: string) {
  const source = data.characters.classes.find((row: { name: string }) => row.name === 'Witch');
  const gem = data.skills.gems.find((row: { name: string }) => row.name === name);
  assert.ok(source && gem);
  const options = startOptions(source, data.skills.gems, data.items);
  const build = structuredClone(newCharacter(source, '', 1, options, options.skills[0]!.id));
  const group = (build.poe2Skills as Record<string, unknown>[])[0]!;
  const definition = gem.skillDefinitions.find((row: { id: string }) => row.id === 'ice_nova') ??
    gem.skillDefinitions.find((row: { primary?: boolean }) => row.primary) ?? gem.skillDefinitions[0]!;
  const statSet = definition.statSets.find((row: { id: string }) => row.id === 'IceNovaPlayer') ?? definition.statSets[0]!;
  Object.assign(group, { skillId: gem.id, name: gem.name, level: 1, quality: 0,
    skillDefinitionId: definition.id, statSetId: statSet.id,
    skillPart: definition.statSets.indexOf(statSet) + 1, supports: [], selected: true, weaponSet: 1,
    ...(name === 'Ice Nova' ? { skillInfusion: 'none', nearFrostbolt: false } : {}) });
  return build;
}

test('real Ice Nova facts produce a resource-limited action window input through evaluateBuild', () => {
  const evaluation = evaluateBuild(buildWithSkill('Ice Nova'), data, 0, 0);
  const facts = timedActionFacts(evaluation);
  assert.equal(facts.status, 'ready', JSON.stringify({ legality: evaluation.legality,
    validity: evaluation.result.validity, context: evaluation.context, facts }));
  if (facts.status !== 'ready') return;
  assert.equal(facts.skillName, 'Ice Nova');
  assert.ok(facts.intervalMs > 0);
  assert.equal(facts.manaCost, evaluation.result.skillManaCost.value);
  assert.equal(facts.hitsPerUse, 1);
  // One in-range target is the reviewed scenario. An additional contact,
  // even on an otherwise valid evaluation, requires a different delivery rule.
  const offence = evaluation.result.offence!;
  const added = { ...evaluation, result: { ...evaluation.result, offence: {
    ...offence, delivery: { hitsPerUse: 2, averageHit: offence.averageHit,
      damagePerUse: offence.averageHit * 2, usesPerSecond: 1, scenarioDps: offence.averageHit * 2 },
  } } };
  assert.equal(timedActionFacts(added).status, 'blocked');
  assert.ok(facts.damagePerAction > 0);
  assert.ok(facts.manaCapacity > facts.manaCost);
  const window = evaluateTimedActionWindow({ windowMs: facts.intervalMs * 4,
    intervalMs: facts.intervalMs, releaseDelayMs: facts.releaseDelayMs,
    manaCapacity: facts.manaCapacity, startingMana: facts.manaCapacity, manaPerSecond: 0,
    manaCost: facts.manaCost, damagePerAction: facts.damagePerAction,
    actor: 'player', target: 'one target', action: facts.skillName, part: '1',
    cause: 'production Ice Nova evaluation' });
  assert.ok(window);
  assert.equal(window.paidUses, 4);
  assert.equal(window.completedUses, 3);
  assert.equal(window.unfinishedUses, 1);
  assert.equal(window.damage, facts.damagePerAction * 3);
});

test('real Animus Exchange one-use cooldown retains its 33 ms tick rule', () => {
  const gem = data.skills.gems.find((row: { name: string }) => row.name === 'Animus Exchange');
  const set = gem.skillDefinitions[0].statSets[0];
  const row = set.levels.find((entry: { level: number }) => entry.level === 1);
  const term = rechargeTerm(set.qualityLines[0], row, 0);
  assert.equal(row.cooldownMs, 4000);
  assert.equal(row.storedUses, 1);
  assert.equal(term?.storedUses, 1);
  assert.ok(Math.abs((term?.seconds ?? 0) - Math.ceil(4 / 0.033) * 0.033) < 1e-12);
  assert.ok(Math.abs(((term ? timedActionIntervalMs(5, [term]) : undefined) ?? 0) - 4026) < 1e-9);
  assert.equal(term ? timedActionIntervalMs(5, [{ ...term, storedUses: 2 }]) : 1, undefined);
});

test('Spark cannot enter the resource window while its delivery or repeat gate is unresolved', () => {
  const evaluation = evaluateBuild(buildWithSkill('Spark'), data, 0, 0);
  const facts = timedActionFacts(evaluation);
  assert.equal(facts.status, 'blocked');
  if (facts.status === 'blocked') assert.ok(facts.reasons.length > 0);
});
