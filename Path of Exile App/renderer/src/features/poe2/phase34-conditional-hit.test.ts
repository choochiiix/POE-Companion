import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hitRules, readHitTerm, resolveConditionalHits } from '../../../../calculation-engine/poe2/conditional-hit.ts';
import { stackModifiers } from '../../../../calculation-engine/poe2/modifiers.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

const load = (path: string) => JSON.parse(readFileSync(new URL('../../../public/poe2/' + path + '.json', import.meta.url), 'utf8'));
const data = { characters: load('character/classes'), tree: load('tree/tree'), items: load('items/items'), skills: load('skills/data') };
const { calculation } = JSON.parse(readFileSync(new URL(
  '../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json',
  import.meta.url), 'utf8')).fixtures[0].companionBuild;
const gem = (name: string) => data.skills.gems.find((row: { name: string }) => row.name === name);
const siege = gem('Siege Cascade');
const sets = siege.skillDefinitions.find((d: { id: string }) => d.id === 'siege_cascade').statSets;
const source = sets[0].staticLines[2];
const [stat, flag] = source.sourceIds;

test('one immobilised MORE group, exact display tuple, bounded fixed point and duplicate controls', () => {
  function hit(lines: unknown[], condition?: boolean) {
    const result = resolveConditionalHits('selected', 'impact', 0, { enemyImmobilised: condition }, { static: lines });
    if (result.issues.length) return result.issues;
    return stackModifiers(1000, result.modifiers.map(m => ({ ...m, sourceId: 'impact' })), () => true).value;
  }
  assert.equal(hit([source], false), 1000);
  assert.equal(hit([source], true), 2000);
  assert.match(String(hit([source])), /Enemy immobilised/);
  assert.match(String(hit([source, source], true)), /Duplicate/);
  assert.equal(hit([{ ...source, valuesById: { [stat]: 35, [flag]: 1 } }], true), 1350);
  for (const bad of [{ [stat]: 50, [flag]: 0 }, { [stat]: NaN, [flag]: 1 }, { [stat]: -1, [flag]: 1 }])
    assert.equal(readHitTerm({ ...source, valuesById: bad }, 'static'), undefined);
  assert.equal(hit([{ ...source, sourceIds: [flag] }], true), 1000);
  assert.equal(hit(sets[0].staticLines.slice(0, 2), true), 1000);
});

test('Repulsion shockwave additional quality and all catalogued conditional terms use the selected component', () => {
  const wave = gem('Repulsion').skillDefinitions.find((d: { id: string }) => d.id === 'repulsion_shockwave').statSets[0];
  const result = resolveConditionalHits('repulsion', wave.id, 17, { enemyImmobilised: true },
    { 'alternate-quality': wave.alternateQualityLines });
  assert.equal(result.modifiers[0]?.value, 17);
  assert.equal(result.modifiers[0]?.hitTrace?.component, wave.id);
  const seen = new Set();
  for (const gem of data.skills.gems.filter((g: { gemType: string }) => g.gemType === 'active'))
    for (const def of gem.skillDefinitions ?? []) for (const set of def.statSets ?? [])
      for (const [section, rows] of [['static', set.staticLines], ['quality', set.qualityLines],
        ['alternate-quality', set.alternateQualityLines]] as const) for (const row of rows ?? []) {
        const term = readHitTerm(row, section);
        if (!term) continue;
        seen.add(term.rule.stat);
        const out = resolveConditionalHits(gem.id, set.id, 3, { [term.rule.condition]: true }, { [section]: [row] });
        assert.equal(out.modifiers[0]?.value, section === 'static' ? term.raw : Math.floor(term.raw * 0.003));
      }
  assert.equal(seen.size, hitRules.length);
});

test('real crossbow hit, quality and encounter states reach canonical eligibility without inferring DPS', () => {
  const base = data.items.bases.find((row: {id: string}) => row.id.endsWith('/FourCrossbow1'));
  for (const [part, expected] of [[0, [3.15, 7.35, 8.925]], [1, [13.65, 26.775, 32.55]]] as const) {
    function run(quality: number, enemyImmobilised?: boolean) {
      const build = { className: 'Warrior', level: 1, weaponSet: 1, calculation, equipment: {},
        tree: { className: 'Warrior', allocatedNodeIds: ['47175'], passivePointBudget: 0,
          ascendancyPointBudget: 0, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 }, pointBudgetProvenance: 'verified' },
        weaponSets: { '1': { 'main-hand': { itemId: base.id, baseId: base.id, baseType: base.baseType,
          name: base.name, itemClass: base.itemClass, rarity: 'Normal', requirements: base.requirements, explicit: [] } } },
        poe2Skills: [{ groupId: 'selected', skillId: siege.id, skillDefinitionId: 'siege_cascade',
          statSetId: sets[part].id, level: 1, quality, supports: [], selected: true, enabled: true, weaponSet: 1 }] };
      return { build, evaluation: evaluateBuild(build, data, 0, 0, undefined,
        { evasion: 0, distanceMeters: 2, supportCombat: { enemyImmobilised } }) };
    }
    const a = run(20, false), b = run(20, true), unknown = run(20);
    for (const [i, { evaluation }] of [a, run(0, true), b].entries()) {
      const eligibility = evaluateBuildMetricEligibility(evaluation, 'offence.averageHit');
      assert.equal(eligibility.status, 'eligible', eligibility.reasons.join(' '));
      assert.ok(Math.abs(evaluation.result.offence!.averageHit - expected[i]!) < 1e-9,
        String(evaluation.result.offence!.averageHit));
      assert.notEqual(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status, 'eligible');
    }
    assert.equal(evaluateBuildMetricEligibility(unknown.evaluation, 'offence.averageHit').status, 'unknown');
    assert.equal(evaluateBuildMetricEligibility(unknown.evaluation, 'resources.life').status, 'eligible');
    assert.equal(comparisonGate(a.build, b.build, a.evaluation, b.evaluation).canCompare, false);
  }
});
