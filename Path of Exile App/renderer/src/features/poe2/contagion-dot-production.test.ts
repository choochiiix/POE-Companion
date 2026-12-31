import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { contagionWindow } from '../../../../calculation-engine/poe2/contagion-window.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';
import { newCharacter, startOptions } from './studio/model.ts';

const load = (name: string) => JSON.parse(readFileSync(
  new URL('../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const data = {
  tree: load('tree/tree'), items: load('items/items'), skills: load('skills/data'),
  characters: load('character/classes'), augments: load('augments/index'),
};

function contagionBuild() {
  const witch = data.characters.classes.find((row: { name: string }) => row.name === 'Witch');
  assert.ok(witch);
  const options = startOptions(witch, data.skills.gems, data.items);
  const gem = options.skills.find((row: { name: string }) => row.name === 'Contagion');
  assert.ok(gem, 'the pinned Witch start contains Contagion');
  return newCharacter(witch, '', 1, options, gem.id);
}

function heldOutContagionBuild(className: string) {
  const character = data.characters.classes.find((row: { name: string }) => row.name === className);
  assert.ok(character);
  const options = startOptions(character, data.skills.gems, data.items);
  const initial = newCharacter(character, '', 1, options, options.skills[0]?.id ?? '');
  const gem = data.skills.gems.find((row: { name: string }) => row.name === 'Contagion');
  const definition = gem?.skillDefinitions.find((row: { primary?: boolean }) => row.primary);
  const set = definition?.statSets.find((row: { id: string }) => row.id === 'ContagionPlayer');
  assert.ok(gem && definition && set);
  return { ...initial, poe2Skills: [{
    name: gem.name, groupId: 'held-out-contagion', skillId: gem.id, level: 1, quality: 0,
    skillDefinitionId: definition.id, statSetId: set.id,
    skillPart: definition.statSets.indexOf(set) + 1,
    supports: [], selected: true, enabled: true, weaponSet: 1,
  }] };
}

test('a legal selected level-one Contagion produces a pure DoT rate and duration, never a hit', () => {
  const evaluation = evaluateBuild(contagionBuild(), data, 0, 0);
  assert.deepEqual(evaluation.result.dot, {
    skillId: evaluation.context.skillId,
    level: 1,
    quality: 0,
    durationMs: 5000,
    perSecond: 117 / 60,
  });
  assert.equal(evaluation.result.offence, null);
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.dotPerSecond').status, 'eligible');
  assert.equal(evaluation.input.effectWindow?.id, 'ContagionPlayer');
});

test('the legal level-two gem uses its pinned row and requirement', () => {
  const build = contagionBuild();
  const row = (build.poe2Skills as Record<string, unknown>[])[0]!;
  const evaluation = evaluateBuild({ ...build, level: 3, poe2Skills: [{ ...row, level: 2 }] }, data, 0, 0);
  assert.equal(evaluation.legality.skill, 'verified');
  assert.equal(evaluation.result.dot?.level, 2);
  assert.equal(evaluation.result.dot?.perSecond, 169 / 60);
  assert.equal(evaluation.result.dot?.durationMs, 5000);
  assert.equal(evaluation.result.offence, null);
});

test('a gem level above character requirements is rejected and quality remains outside production scope', () => {
  const build = contagionBuild();
  const row = (build.poe2Skills as Record<string, unknown>[])[0]!;
  const tooHigh = evaluateBuild({ ...build, poe2Skills: [{ ...row, level: 2 }] }, data, 0, 0);
  assert.equal(tooHigh.legality.skill, 'illegal');
  assert.notEqual(evaluateBuildMetricEligibility(tooHigh, 'offence.dotPerSecond').status, 'eligible');

  const quality = evaluateBuild({ ...build, poe2Skills: [{ ...row, quality: 1 }] }, data, 0, 0);
  assert.equal(quality.result.dot, undefined);
  assert.notEqual(evaluateBuildMetricEligibility(quality, 'offence.dotPerSecond').status, 'eligible');
  assert.equal(quality.input.effectWindow?.id, 'ContagionPlayer');
});

test('an unknown linked support cannot inherit the unlinked Contagion production result', () => {
  const build = contagionBuild();
  const row = (build.poe2Skills as Record<string, unknown>[])[0]!;
  const evaluation = evaluateBuild({ ...build, poe2Skills: [{ ...row, supports: ['UnknownSupport'] }] }, data, 0, 0);
  assert.equal(evaluation.result.dot, undefined);
  assert.notEqual(evaluateBuildMetricEligibility(evaluation, 'offence.dotPerSecond').status, 'eligible');
  assert.equal(evaluation.input.effectWindow?.id, 'ContagionPlayer');
});

test('a held-out legal Sorceress caster receives the same production component', () => {
  const evaluation = evaluateBuild(heldOutContagionBuild('Sorceress'), data, 0, 0);
  assert.equal(evaluation.legality.skill, 'verified');
  assert.equal(evaluation.result.dot?.skillId, evaluation.context.skillId);
  assert.equal(evaluation.result.dot?.perSecond, 117 / 60);
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.dotPerSecond').status, 'eligible');
});

test('unknown enemy chaos resistance and missing skill selection block only production DoT', () => {
  const build = contagionBuild();
  const noEnemy = evaluateBuild(build, data, 0);
  assert.equal(noEnemy.result.dot, undefined);
  assert.equal(evaluateBuildMetricEligibility(noEnemy, 'offence.dotPerSecond').status, 'unknown');

  const unselected = evaluateBuild({ ...build, poe2Skills: [{
    ...(build.poe2Skills as Record<string, unknown>[])[0], selected: false,
  }] }, data, 0, 0);
  assert.equal(unselected.input.effectWindow, undefined);
  assert.equal(unselected.result.dot, undefined);
  assert.equal(unselected.result.offence, null);
});

test('equal-strength Contagion applications refresh as one half-open effect, including at expiry', () => {
  const evaluation = evaluateBuild(contagionBuild(), data, 0, 0);
  const source = evaluation.input.effectWindow?.source;
  assert.equal(source?.kind, 'debuff');
  if (source?.kind !== 'debuff') return;

  const application = (timeMs: number) => ({ timeMs, actorId: 'player', strength: 1 });
  const overlap = contagionWindow({ perSecond: evaluation.result.dot!.perSecond, durationMs: source.durationMs,
    observationMs: 7000, applications: [application(0), application(2000)],
    refreshPolicy: 'equal-strength-nonstacking', immune: false, interrupted: false });
  assert.equal(overlap?.activeMs, 7000);
  assert.equal(overlap?.damage, (117 / 60) * 7);
  const exactExpiry = contagionWindow({ perSecond: 100, durationMs: 5000, observationMs: 10000,
    applications: [application(0), application(5000)],
    refreshPolicy: 'equal-strength-nonstacking', immune: false, interrupted: false });
  assert.equal(exactExpiry?.activeMs, 10000);
  assert.equal(exactExpiry?.damage, 1000);
  assert.equal(contagionWindow({ perSecond: 100, durationMs: 4000, observationMs: 6000,
    applications: [application(0), application(2000)],
    refreshPolicy: 'equal-strength-nonstacking', immune: false, interrupted: false })?.damage, 600);
  assert.equal(contagionWindow({ perSecond: 100, durationMs: 4000, observationMs: 5000,
    applications: [application(0), application(2000)],
    refreshPolicy: 'equal-strength-nonstacking', immune: false, interrupted: false })?.damage, 500);
  assert.equal(contagionWindow({ perSecond: 100, durationMs: 5000, observationMs: 5000,
    applications: [application(5000)],
    refreshPolicy: 'equal-strength-nonstacking', immune: false, interrupted: false }), undefined);
});

test('unsupported Contagion actor, strength, refresh and encounter states stay unavailable', () => {
  const base = {
    perSecond: 100,
    durationMs: 4000,
    observationMs: 6000,
    applications: [{ timeMs: 0, actorId: 'player', strength: 1 }],
    refreshPolicy: 'equal-strength-nonstacking' as const,
    immune: false,
    interrupted: false,
  };
  assert.equal(contagionWindow({ ...base, applications: [
    ...base.applications, { timeMs: 2000, actorId: 'other-player', strength: 1 },
  ] }), undefined);
  assert.equal(contagionWindow({ ...base, applications: [
    ...base.applications, { timeMs: 2000, actorId: 'player', strength: 0.5 },
  ] }), undefined);
  assert.equal(contagionWindow({ ...base, refreshPolicy: 'unknown' }), undefined);
  assert.equal(contagionWindow({ ...base, immune: true }), undefined);
  assert.equal(contagionWindow({ ...base, targetDeathMs: 3000 }), undefined);
  assert.equal(contagionWindow({ ...base, interrupted: true }), undefined);
  assert.equal(contagionWindow({ ...base, applications: [null] as never }), undefined);
});
