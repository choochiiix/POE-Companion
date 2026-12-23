import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultOption, reviewNoteTrial, selectableGem, sourceOptions } from './to-trial-model.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { Build } from '../platform.ts';

function fixture<T>(path: string): T {
  return JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path + '.json', import.meta.url), 'utf8')) as T;
}
const skills = fixture<SkillsSnapshot>('skills/data');
const data = { skills, items: fixture('items/items'), characters: fixture('character/classes'), tree: fixture('tree/tree'), augments: fixture('augments/index') };
const arc = skills.gems.find(row => row.name === 'Arc' && row.kind === 'active' && row.selectable)!;
const grant = arc.skillDefinitions.find(row => row.primary)!;
const efficiency = skills.gems.find(row => row.name === 'Efficiency I')!;
const base: Build = { className: 'Sorceress', level: 80, weaponSet: 1, equipment: {}, tree: { allocatedNodeIds: [] },
  poe2Skills: [{ groupId: 'arc', name: 'Arc', skillId: arc.id, level: 2, quality: 0, weaponSet: 1, selected: true,
    skillDefinitionId: grant.id, statSetId: grant.statSets[0].id, skillPart: 1, supports: [] }] };
test('note trial selects only exact part and canonical link while preserving the original build', () => {
  const option = defaultOption(base, { ...arc });
  assert.ok(option);
  assert.equal(sourceOptions({ ...arc }).some(row => row.key === option), true);
  const result = reviewNoteTrial(base, arc.id, option, [efficiency.id], data, { penalty: 0, enemy: 0 });
  assert.deepEqual(result.blocked, []);
  assert.ok(result.proposal);
  assert.deepEqual(result.accepted, ['Efficiency I']);
  assert.deepEqual((base.poe2Skills as { supports: string[] }[])[0].supports, []);
  assert.deepEqual((result.proposal!.poe2Skills as { supports: string[] }[])[0].supports, [efficiency.id]);
});
test('missing, mismatched and granted records fail closed; no implicit part is assumed', () => {
  const option = defaultOption(base, { ...arc });
  assert.equal(reviewNoteTrial(base, arc.id, '', [efficiency.id], data, { penalty: 0, enemy: 0 }).proposal, undefined);
  assert.equal(reviewNoteTrial(base, arc.id, option, ['missing'], data, { penalty: 0, enemy: 0 }).proposal, undefined);
  assert.equal(reviewNoteTrial(base, efficiency.id, option, [], data, { penalty: 0, enemy: 0 }).proposal, undefined);
  assert.equal(selectableGem({ ...arc, itemClass: 'Item Granted Skill' } as SkillRecord, 'active'), false);
});
