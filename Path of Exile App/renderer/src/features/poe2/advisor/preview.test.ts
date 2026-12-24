import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recommend, shortlist } from './recommend.ts';
import { checkProposal } from './preview.ts';
import { activeProfile } from './profile.ts';
import { checkLink } from './links.ts';
import { newCharacter, startOptions } from '../studio/model.ts';
import type { Poe2CharacterData } from '../character-model.ts';
import type { ItemCatalogData } from '../items-types.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';

function fixture<T>(path: string): T {
  return JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path + '.json', import.meta.url), 'utf8')) as T;
}
const skills = fixture<SkillsSnapshot>('skills/data');
const items = fixture<ItemCatalogData>('items/items');
const characters = fixture<Poe2CharacterData>('character/classes');
const data = { skills, items, characters, tree: fixture('tree/tree'), augments: fixture('augments/index') };
const source = characters.classes.find(row=>row.name==='Sorceress')!;
const options = startOptions(source, skills.gems, items);
const skill = options.skills.find(row=>row.name==='Spark')!;
const base = newCharacter(source, '', 50, options, skill.id);
const group = (base.poe2Skills as SkillGroupSave[])[0];
const profile = activeProfile({...skill}, group, base);
const supports = skills.gems.filter(row=>row.kind==='support').map(row=>({...row}));
const candidate = supports.map(row=>checkLink(profile,row,supports,skills.skillTypes))
  .find(row=>row.state==='eligible'&&row.next)!;
const encounter = { penalty: 0, enemy: 0 };

test('advisor preview substitutes only the exact group and retains baseline', () => {
  assert.ok(candidate.next);
  const unrelated = { skillId: 'unknown-other-set', groupId: 'other', weaponSet: 2 as const, selected: true };
  const scratch = { ...base, poe2Skills: [group, unrelated] };
  const exact = activeProfile({...skill}, group, scratch);
  const check = checkProposal(exact, candidate.next!, data, encounter);
  assert.deepEqual(check.blocked, []);
  assert.ok(check.proposal);
  assert.deepEqual((check.proposal!.poe2Skills as SkillGroupSave[])[1], unrelated);
  assert.deepEqual((check.proposal!.poe2Skills as SkillGroupSave[])[0].supports, candidate.next!.supports);
  assert.deepEqual((base.poe2Skills as SkillGroupSave[])[0].supports, []);
  assert.ok(check.costs.every(line=>!/damage|DPS/i.test(line)));
});

test('mismatched group and duplicate sockets block scratch handoff', () => {
  assert.equal(checkProposal(profile,{...candidate.next!,groupId:'other'},data,encounter).proposal,undefined);
  const id = candidate.next!.supports![0];
  const duplicate = checkProposal(profile,{...candidate.next!,supports:[id,id]},data,encounter);
  assert.ok(duplicate.blocked.some(reason=>/duplicate/i.test(reason)));
  assert.equal(duplicate.proposal,undefined);
  const stale = activeProfile({...skill},{...group,name:'Changed context'},base);
  assert.equal(checkProposal(stale,candidate.next!,data,encounter).proposal,undefined);
});

test('verified flat mana preview uses the selected source setup and fails closed when external evidence is missing', () => {
  const arc = skills.gems.find(row=>row.name==='Arc'&&row.kind==='active'&&row.selectable)!;
  const definition=arc.skillDefinitions.find(row=>row.primary)!;
  const selected: SkillGroupSave={groupId:'arc',name:'Arc',skillId:arc.id,level:2,quality:0,weaponSet:1,selected:true,
    skillDefinitionId:definition.id,statSetId:definition.statSets[0].id,skillPart:1,supports:[]};
  const draft={className:'Sorceress',level:80,weaponSet:1,equipment:{},tree:{allocatedNodeIds:[]},poe2Skills:[selected]};
  const source=activeProfile({...arc},selected,draft);
  const efficiency=skills.gems.find(row=>row.name==='Efficiency I')!;
  const link=checkLink(source,{...efficiency},supports,skills.skillTypes);
  assert.ok(link.next);
  assert.ok(checkProposal(source,link.next!,data,encounter).costs.includes('Verified upfront Mana per activation: 9 → 7 (-2).'));
  const {tree,...withoutTree}=draft;
  const limited=checkProposal(activeProfile({...arc},selected,withoutTree),link.next!,data,encounter);
  assert.ok(limited.costs.includes('Verified upfront Mana cost is unavailable for this linked setup.'));
  assert.ok(!limited.costs.some(value=>value.includes(' → ')));
});

test('Spark recommendations distinguish speed, resource savings, coverage and real drawbacks', () => {
  const { ideas } = recommend(profile, supports, skills.skillTypes, encounter);
  const choices = shortlist(ideas, { goal: 'balanced', tier: 5, includeSpecial: false });
  const pick = (name: string) => {
    const choice = choices.find(row => row.support.name === name);
    assert.ok(choice, name);
    return choice;
  };
  assert.equal(pick('Rapid Casting II').focus.goal, 'speed');
  assert.equal(pick('Efficiency I').state, 'fit');
  assert.deepEqual(pick('Efficiency I').tradeoffs, []);
  assert.match(pick('Elemental Focus').tradeoffs.join(' '), /cannot inflict Elemental Ailments/i);
  assert.equal(pick('Multishot I').focus.goal, 'clear');
  assert.match(pick('Multishot I').tradeoffs.join(' '), /less Damage/);
  assert.notEqual(pick('Cold Attunement').state, 'fit');
  const early = shortlist(ideas, { goal: 'damage', tier: 1, includeSpecial: false });
  assert.ok(early.every(row => row.support.craftingLevel === 1 && row.focus.goal === 'damage'));
  assert.ok(!early.some(row => row.support.name === 'Multishot I'));
  assert.deepEqual(group.supports, []);
});
