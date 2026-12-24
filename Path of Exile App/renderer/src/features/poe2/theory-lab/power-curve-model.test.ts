import test from 'node:test';
import assert from 'node:assert/strict';
import { currentCurvePart, curveParts, sourceCurves, stageLevel } from './power-curve-model.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillStatSet } from '../skills-types.ts';

const set: SkillStatSet = { id: 'part', label: 'Part', qualityLines: [], alternateQualityLines: [], levels: [
  { level: 1, requiredLevel: 3, costs: { Mana: 5 }, valuesById: {}, statLines: [
    { text: 'Deals 1 to 10 Lightning Damage', sourceIds: ['min', 'max'], values: [1, 10] },
  ] },
  { level: 2, requiredLevel: 5, costs: { Mana: 6 }, valuesById: {}, statLines: [] },
  { level: 3, requiredLevel: 7, costs: { Mana: 7 }, valuesById: {}, statLines: [
    { text: 'Deals 2 to 12 Lightning Damage', sourceIds: ['min', 'max'], values: [2, 12] },
  ] },
] };
const skill = { id: 'spark', name: 'Spark', maxLevel: 40, skillDefinitions: [{
  id: 'grant', primary: true, statSets: [set, { ...set, id: 'other' }],
}] } as SkillRecord;
test('source curves preserve actual range values and missing rows without interpolation', () => {
  const curves = sourceCurves(set);
  const range = curves.find(curve => curve.channels.length === 2)!;
  assert.deepEqual(range.points.map(row => row.values), [[1, 10], [null, null], [2, 12]]);
  assert.deepEqual(curves.find(curve => curve.id === 'cost:Mana')?.points.map(row => row.values), [[5], [6], [7]]);
  assert.deepEqual(curves.find(curve => curve.id === 'required-level')?.points.map(row => row.values), [[3], [5], [7]]);
});
test('multi-part grants require explicit identity and stage only a known level while preserving links and settings', () => {
  const group = { groupId: 'main', skillId: 'spark', level: 1, quality: 20, supports: ['support'], supportMetadata: { support: { socket: 4 } }, frenzyCharges: 3 };
  assert.equal(currentCurvePart(skill, group), undefined);
  const chosen = curveParts(skill)[0];
  const draft = { poe2Skills: [group, { groupId: 'other', level: 4 }] };
  const result = stageLevel(draft, group, chosen, 3, 40)!;
  assert.deepEqual(result.poe2Skills, [{ ...group, level: 3, skillDefinitionId: 'grant', statSetId: 'part', skillPart: 1 }, draft.poe2Skills[1]]);
  assert.equal(stageLevel(draft, group, chosen, 4, 40), undefined);
  assert.equal(group.level, 1);
});
