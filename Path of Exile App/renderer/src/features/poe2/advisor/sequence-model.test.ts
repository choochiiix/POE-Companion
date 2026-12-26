import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { activeProfile } from './profile.ts';
import { finalSequenceCheck, inspectSequenceChoice, replaySequence, sequenceBaseline, sequenceSuggestions, type SequencePick } from './sequence-model.ts';
import { materializePlan } from '../discovery/plan-model.ts';
import { prepareSkill } from './setup.ts';
import { conceptPieces } from './concept-advice-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { Preference } from './recommend.ts';
import type { ItemRecord, Poe2ReferenceData, SkillRecord } from '../theory-data.ts';

function fixture<T>(path: string): T { return JSON.parse(readFileSync(new URL(`../../../../public/poe2/${path}.json`, import.meta.url), 'utf8')) as T; }
const skills = fixture<SkillsSnapshot & NonNullable<Poe2ReferenceData['skills']>>('skills/data');
const data = { skills, items: fixture('items/items'), tree: fixture<Poe2ReferenceData['tree']>('tree/tree'), characters: fixture('character/classes'), augments: fixture('augments/index') };
const supports = skills.gems.filter(row => row.kind === 'support').map(row => ({ ...row }));
const skill = skills.gems.find(row => row.name === 'Arc' && row.kind === 'active' && row.selectable)!;
const definition = skill.skillDefinitions.find(row => row.primary)!;
const group: SkillGroupSave = { groupId:'arc', name:'Arc', skillId:skill.id, skillDefinitionId:definition.id, statSetId:definition.statSets[0].id, skillPart:1, level:2,quality:0,weaponSet:1,selected:true,supports:[] };
const other: SkillGroupSave = { groupId:'other', name:'Other set', skillId:skill.id, level:1,quality:0,weaponSet:2,selected:true,supports:[] };
const build = { className:'Sorceress',level:80,weaponSet:1,equipment:{},tree:{allocatedNodeIds:[]},poe2Skills:[group,other] };
const profile = activeProfile({...skill},group,build);
const encounter = { penalty:0, enemy:0 };
const preference: Preference = { goal:'balanced',tier:5,includeSpecial:false };

test('sequence suggestions preserve the explicit direct-Lightning or Chaos multi-ailment intent',()=>{
  const lightningArrow=skills.gems.find(row=>row.name==='Lightning Arrow'&&row.kind==='active') as SkillRecord;
  const items=(data.items as {uniques:ItemRecord[]}).uniques;
  const item=(name:string)=>items.find(row=>row.name===name)!;
  const voltaxic=item('Voltaxic Rift'),yoke=item('Yoke of Suffering'),beyond=item('Beyond Reach'),otherBow=item('Widowhail');
  const reference:Poe2ReferenceData={skills,catalog:{uniques:items},tree:data.tree,issues:[]};
  const plan=materializePlan({},reference,[voltaxic.id,yoke.id,beyond.id]);
  assert.ok(plan.candidate);
  const groups=prepareSkill([],lightningArrow,1)!;
  const draft={...plan.candidate!,weaponSet:1,poe2Skills:groups};
  const arrowProfile=activeProfile(lightningArrow,groups[0]!,draft);
  const pieces=conceptPieces(draft,reference,[voltaxic.id,yoke.id,beyond.id]);
  const directPlan=materializePlan({},reference,[otherBow.id,yoke.id]);
  assert.ok(directPlan.candidate);
  const directDraft={...directPlan.candidate!,weaponSet:1,poe2Skills:groups};
  const directProfile=activeProfile(lightningArrow,groups[0]!,directDraft);
  const directPieces=conceptPieces(directDraft,reference,[otherBow.id,yoke.id]);
  const direct={goal:'direct-lightning' as const,pieces:directPieces};
  const chaos={goal:'chaos-ailments' as const,pieces};
  const broad={goal:'balanced' as const,tier:5,includeSpecial:true};
  const directRows=sequenceSuggestions(directProfile,supports,skills.skillTypes,encounter,broad,undefined,direct);
  const chaosRows=sequenceSuggestions(arrowProfile,supports,skills.skillTypes,encounter,broad,undefined,chaos);
  const directFocus=directRows.find(row=>row.support.name==='Elemental Focus');
  const chaosFocus=chaosRows.find(row=>row.support.name==='Elemental Focus');
  const chaosEnabler=chaosRows.find(row=>row.support.name==="Xoph's Pyre");
  assert.ok(directFocus);assert.notEqual(directFocus.state,'conflict');
  assert.ok(chaosFocus);assert.equal(chaosFocus.state,'conflict');
  assert.ok(chaosEnabler);assert.match(chaosEnabler.benefits.map(fact=>fact.line).join(' '),/Contributes to Flammability and Ignite Magnitudes/);
  assert.ok(directRows.find(row=>row.support.name==='Elemental Focus')?.link.next);
});

test('concept exclusions are hard sequence conflicts and concept changes invalidate scratch context',()=>{
  const concept={goal:'damage' as const,pieces:[{id:'piece',name:'Pinned route',kind:'passive' as const,lines:['First exact clause']}],
    constraints:{exclude:[] as string[]}};
  const base=sequenceBaseline(profile,concept,encounter);
  assert.notEqual(base,sequenceBaseline(profile,{...concept,goal:'control'},encounter));
  assert.notEqual(base,sequenceBaseline(profile,{...concept,pieces:[{...concept.pieces[0]!,lines:['Changed exact clause']}]},encounter));
  assert.notEqual(base,sequenceBaseline(profile,concept,{...encounter,enemy:25}));
  const focus=supports.find(row=>row.name==='Elemental Focus')!;
  const excluded={...concept,constraints:{exclude:['support:'+focus.id]}};
  const rows=sequenceSuggestions(profile,supports,skills.skillTypes,encounter,{...preference,includeSpecial:true},undefined,excluded);
  const row=rows.find(candidate=>candidate.support.id===focus.id);
  assert.ok(row);assert.equal(row.state,'conflict');assert.match(row.blocked.join(' '),/Excluded from this concept/);
});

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

test('a zero additional socket budget allows replacing an existing link but rejects additions', () => {
  const first = sequenceSuggestions(profile, supports, skills.skillTypes, encounter, preference)
    .find(idea => !!inspectSequenceChoice(profile, idea, data, encounter).proposal)!;
  assert.ok(first);
  const step = replaySequence(profile, [{ supportId: first.support.id, preference }], data, supports, skills.skillTypes, encounter);
  assert.equal(step.steps.length, 1);
  const limits = { constraints: { sockets: 0 } };
  const rows = (replaceId?: string) => sequenceSuggestions(step.profile, supports, skills.skillTypes, encounter, preference, replaceId, limits);
  const alternative = rows(first.support.id).find(idea => !!inspectSequenceChoice(step.profile, idea, data, encounter).proposal);
  assert.ok(alternative);
  assert.deepEqual(alternative.link.next?.supports, [alternative.support.id]);
  const extra = rows().find(idea => idea.support.id === alternative.support.id);
  assert.equal(extra?.state, 'conflict');
  assert.match(extra?.blocked.join(' ') ?? '', /no support sockets/);
});
