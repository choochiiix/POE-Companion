import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { activeProfile } from './profile.ts';
import { finalSequenceCheck, inspectSequenceChoice, replaySequence, sequenceSuggestions, type SequencePick } from './sequence-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { Preference } from './recommend.ts';

function fixture<T>(path: string): T { return JSON.parse(readFileSync(new URL(`../../../../public/poe2/${path}.json`, import.meta.url), 'utf8')) as T; }
const skills = fixture<SkillsSnapshot>('skills/data');
const data = { skills, items: fixture('items/items'), tree: fixture('tree/tree'), characters: fixture('character/classes'), augments: fixture('augments/index') };
const supports = skills.gems.filter(row => row.kind === 'support').map(row => ({ ...row }));
const skill = skills.gems.find(row => row.name === 'Arc' && row.kind === 'active' && row.selectable)!;
const definition = skill.skillDefinitions.find(row => row.primary)!;
const group: SkillGroupSave = { groupId:'arc', name:'Arc', skillId:skill.id, skillDefinitionId:definition.id, statSetId:definition.statSets[0].id, skillPart:1, level:2,quality:0,weaponSet:1,selected:true,supports:[] };
const other: SkillGroupSave = { groupId:'other', name:'Other set', skillId:skill.id, level:1,quality:0,weaponSet:2,selected:true,supports:[] };
const build = { className:'Sorceress',level:80,weaponSet:1,equipment:{},tree:{allocatedNodeIds:[]},poe2Skills:[group,other] };
const profile = activeProfile({...skill},group,build);
const encounter = { penalty:0, enemy:0 };
const preference: Preference = { goal:'balanced',tier:5,includeSpecial:false };

test('two chosen source links re-evaluate in scratch and stage only the complete verified package', () => {
  const initial = JSON.stringify(build);
  const first = sequenceSuggestions(profile,supports,skills.skillTypes,encounter,preference).find(idea => !!inspectSequenceChoice(profile,idea,data,encounter).proposal)!;
  assert.ok(first);
  const picks: SequencePick[] = [{ supportId:first.support.id, preference }];
  const step = replaySequence(profile,picks,data,supports,skills.skillTypes,encounter);
  assert.equal(step.steps.length,1);
  assert.equal(finalSequenceCheck(profile,step,2,data,encounter),undefined);
  const second = sequenceSuggestions(step.profile,supports,skills.skillTypes,encounter,preference).find(idea => !!inspectSequenceChoice(step.profile,idea,data,encounter).proposal)!;
  assert.ok(second);
  picks.push({ supportId:second.support.id,preference });
  const sequence = replaySequence(profile,picks,data,supports,skills.skillTypes,encounter);
  assert.equal(sequence.steps.length,2);
  assert.deepEqual(sequence.blocked,[]); assert.deepEqual(sequence.unknown,[]);
  const final = finalSequenceCheck(profile,sequence,2,data,encounter)!;
  assert.ok(final.proposal);
  assert.deepEqual((final.proposal!.poe2Skills as SkillGroupSave[])[0].supports,[first.support.id,second.support.id]);
  assert.deepEqual((final.proposal!.poe2Skills as SkillGroupSave[])[1],other);
  assert.equal(JSON.stringify(build),initial);
  assert.ok(final.costs.every(line=>!/DPS|damage/i.test(line)));
  const invalid = replaySequence(profile,[picks[0],{...picks[1],replaceId:first.support.id}],data,supports,skills.skillTypes,encounter);
  assert.ok(invalid.blocked.length);
  assert.equal(finalSequenceCheck(profile,invalid,2,data,encounter),undefined);
});
