import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTemplate,noteTemplates,type TemplateEntry } from './templates.ts';
import { tagsOf,usedLinks } from './indexing.ts';
import { validateNote } from './storage.ts';
import type { Sources } from '../canvas/types.ts';
import type { SkillRecord } from '../theory-data.ts';

const skill = (id:string,kind:'active'|'support') => ({id,name:'Same name',kind,skillDefinitions:[]} as unknown as SkillRecord);
const data:Sources = {issues:[],skills:{gems:[skill('skill','active'),skill('support','support')]},catalog:{uniques:[{id:'ring-u',name:'Same name'}],bases:[{id:'helm-b',name:'Helmet base'}]},tree:{nodes:{keystone:{id:'keystone',name:'Same name',type:'keystone'},other:{id:'other',name:'Other set',type:'notable'}}}};
const entry:TemplateEntry={id:'variant-a',name:'Current [Build]',build:{level:30,className:'Warrior',weaponSet:1,poe2Skills:[{skillId:'skill',selected:true,weaponSet:1,level:4,supports:['support']}],equipment:{'ring-one':{itemId:'ring-u',name:'Unique ring'},helmet:{itemId:'custom',baseId:'helm-b',name:'Rare helmet'}},tree:{allocatedNodeIds:['keystone','other'],nodeWeaponSets:{other:[2]}}}};
const target:TemplateEntry={id:'checkpoint:variant-b:cp',name:'Target',build:{...entry.build,level:60}};

function makeNote(id:typeof noteTemplates[number]['id'], source = data) {
 const draft=makeTemplate(id,entry,source,target);
 return validateNote({id:'note',title:draft.title,body:draft.body,links:draft.links,created:0,updated:0,starred:false,buildId:draft.buildId});
}

test('templates keep exact positional catalog identities, deduplicate aliases and only use active-set passive references',()=>{
 const note=makeNote('journal');
 const links=usedLinks(note);
 assert.deepEqual(new Set(links.map(link=>link.sourceId)),new Set(['variant-a','skill','support','ring-u','helm-b','keystone']));
 assert.equal(new Set(links.map(link=>link.alias)).size,links.length);
 assert.equal(links.find(link=>link.sourceId==='ring-u')?.kind,'unique');
 assert.equal(links.find(link=>link.sourceId==='helm-b')?.kind,'base');
 assert.deepEqual(tagsOf(note),['build-journal','progression']);
 assert.match(note.body,/- \[x\] Link current saved build/);
 assert.match(note.body,/- \[ \] Verify requirements/);
});

test('all templates produce valid notes and target-dependent templates link the actual checkpoint',()=>{
 for(const template of noteTemplates){const note=makeNote(template.id);assert.equal(note.buildId,'variant-a');assert.ok(usedLinks(note).some(link=>link.sourceId==='variant-a'));assert.ok(tagsOf(note).length>=2);}
 for(const id of ['milestone','experiment','craft'] as const){const note=makeNote(id);assert.ok(usedLinks(note).some(link=>link.sourceId==='checkpoint:variant-b:cp'));}
});

test('missing catalogs yield captured text instead of invented source refs',()=>{
 const note=makeNote('journal',{issues:['offline']});
 assert.deepEqual(usedLinks(note).map(link=>link.sourceId),['variant-a']);
 assert.match(note.body,/local gem reference unavailable/);
 assert.match(note.body,/local item reference unavailable/);
});
