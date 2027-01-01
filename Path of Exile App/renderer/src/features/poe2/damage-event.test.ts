import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

const load = (path: string) => JSON.parse(readFileSync(new URL('../../../public/poe2/' + path + '.json', import.meta.url), 'utf8'));
const data = { characters: load('character/classes'), tree: load('tree/tree'), items: load('items/items'), skills: load('skills/data') };
const gem = (name: string) => data.skills.gems.find((row: { name: string }) => row.name === name);
const reference = JSON.parse(readFileSync(new URL(
  '../../../../calculation-engine/poe2/validation/reference-driven/phase33-armour-breaker-inputs.json',
  import.meta.url), 'utf8')).fixtures[0].companionBuild;
const siegeReference = JSON.parse(readFileSync(new URL(
  '../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json',
  import.meta.url), 'utf8')).fixtures[0].companionBuild;

test('selected Armour Breaker event keeps its first hit separate from the later break', () => {
  const evaluation = evaluateBuild(reference, data, 0, 0, undefined, { evasion: 0, distanceMeters: 2 });
  const offence = evaluation.result.offence!;
  assert.equal(evaluation.input.skill?.name, 'Armour Breaker');
  assert.equal(evaluation.input.weaponSet, 1);
  assert.equal(evaluation.context.skillPart, 1);
  assert.equal(offence.averageHit, 4.2);
  assert.equal(offence.damage.physical.min, 3);
  assert.equal(offence.damage.physical.max, 5);
  assert.equal(evaluation.input.armourBreak?.base, 3);
  assert.equal(evaluation.input.armourBreak?.unrounded, 3);
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.averageHit').status, 'eligible');

  const quality = structuredClone(reference);
  quality.poe2Skills[0].quality = 20;
  const qualityEvaluation = evaluateBuild(quality, data, 0, 0, undefined, { evasion: 0, distanceMeters: 2 });
  assert.equal(qualityEvaluation.input.armourBreak?.unrounded, 3.6);
  assert.equal(qualityEvaluation.result.offence?.averageHit, offence.averageHit,
    'post-hit quality break must not scale the hit that applies it');
});

test('Siege Cascade preserves bolt and explosion rows and only resolves a known immobilisation state', () => {
  const siege = gem('Siege Cascade');
  const definitions = siege.skillDefinitions.find((row: { id: string }) => row.id === 'siege_cascade');
  const crossbow = data.items.bases.find((row: { id: string }) => row.id.endsWith('/FourCrossbow1'));
  const base = structuredClone(siegeReference);
  const run = (part: number, immobilised?: boolean) => {
    const build = structuredClone(base);
    build.poe2Skills = [{ groupId: 'selected', skillId: siege.id, skillDefinitionId: definitions.id,
      statSetId: definitions.statSets[part].id, level: 1, quality: 20, supports: [], selected: true,
      enabled: true, weaponSet: 1, skillPart: part + 1 }];
    const mainHand = build.weaponSets['1']['main-hand'];
    Object.assign(mainHand, { itemId: crossbow.id, baseId: crossbow.id, baseType: crossbow.baseType,
      itemClass: crossbow.itemClass, name: crossbow.name, requirements: crossbow.requirements,
      rarity: 'Normal', explicit: [] });
    return evaluateBuild(build, data, 0, 0, undefined, {
      evasion: 0, distanceMeters: 2,
      ...(immobilised === undefined ? {} : { supportCombat: { enemyImmobilised: immobilised } }),
    });
  };
  const boltOpen = run(0, false), boltImmobilised = run(0, true), boltUnknown = run(0);
  const explosionOpen = run(1, false), explosionImmobilised = run(1, true);
  assert.ok(Math.abs(boltOpen.result.offence!.averageHit - 3.15) < 1e-9);
  assert.ok(Math.abs(boltImmobilised.result.offence!.averageHit - 8.925) < 1e-9);
  assert.ok(Math.abs(explosionOpen.result.offence!.averageHit - 13.65) < 1e-9);
  assert.ok(Math.abs(explosionImmobilised.result.offence!.averageHit - 32.55) < 1e-9);
  assert.equal(evaluateBuildMetricEligibility(boltUnknown, 'offence.averageHit').status, 'unknown');
  assert.equal(evaluateBuildMetricEligibility(boltOpen, 'offence.averageHit').status, 'eligible');
  assert.equal(evaluateBuildMetricEligibility(boltOpen, 'offence.dps').status, 'unknown',
    'a selected hit does not prove sustained damage');
  assert.ok(boltOpen.result.offence!.damage.physical.max > boltOpen.result.offence!.damage.physical.min);
  assert.ok(explosionOpen.result.offence!.damage.physical.max > explosionOpen.result.offence!.damage.physical.min);
});

test('Shattering Spite reports conserved typed conversion; disabling its selected gem removes the event', () => {
  const spite = gem('Shattering Spite');
  const definition = spite.skillDefinitions[0];
  const build = structuredClone(reference);
  build.poe2Skills = [{ groupId: 'selected', skillId: spite.id, skillDefinitionId: definition.id,
    statSetId: definition.statSets[0].id, level: 1, quality: 0, supports: [], selected: true,
    enabled: true, weaponSet: 1, skillPart: 1 }];
  const evaluation = evaluateBuild(build, data, 0, 0, undefined, { evasion: 0, distanceMeters: 2 });
  assert.deepEqual(evaluation.input.skill?.intrinsicPhysicalSplits, [
    { destination: 'fire', percent: 40 }, { destination: 'lightning', percent: 40 },
  ]);
  const damage = evaluation.result.offence!.damage;
  assert.deepEqual([damage.physical.min, damage.physical.max, damage.fire.min, damage.fire.max,
    damage.lightning.min, damage.lightning.max], [2, 3, 3, 5, 3, 5]);
  assert.equal(damage.physical.min + damage.fire.min + damage.lightning.min, 8);
  assert.equal(damage.physical.max + damage.fire.max + damage.lightning.max, 13);
  assert.equal(evaluation.result.offence?.rawAverageHit, 10.5);

  build.poe2Skills[0].enabled = false;
  const disabled = evaluateBuild(build, data, 0, 0, undefined, { evasion: 0, distanceMeters: 2 });
  assert.equal(disabled.result.offence, null);
  assert.notEqual(evaluateBuildMetricEligibility(disabled, 'offence.averageHit').status, 'eligible');
});

test('enabled and disabled supports follow the selected link state in the production event', () => {
  const support = gem('Fire Attunement');
  const build = structuredClone(reference);
  const group = build.poe2Skills.find((row: { selected?: boolean }) => row.selected);
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: 1, quality: 0, enabled: true } };
  const enabled = evaluateBuild(build, data, 0, 0, undefined, { evasion: 0, distanceMeters: 2 });
  assert.equal(enabled.input.skill?.verifiedSupportIds?.includes(support.id), true);
  assert.ok(enabled.result.offence!.damage.fire.average > 0);

  group.supportMetadata[support.id].enabled = false;
  const disabled = evaluateBuild(build, data, 0, 0, undefined, { evasion: 0, distanceMeters: 2 });
  assert.equal(disabled.input.skill?.verifiedSupportIds?.includes(support.id), false);
  assert.equal(disabled.result.offence?.damage.fire.average, 0);
});
