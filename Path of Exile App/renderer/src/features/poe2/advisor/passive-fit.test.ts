import test from 'node:test';
import assert from 'node:assert/strict';
import { passiveFit } from './passive-fit.ts';
import type { Profile } from './types.ts';
import type { TheoryRelation, TreeNode } from '../theory-data.ts';
import type { Poe2TreeData } from '../tree-types.ts';

function node(id:string, name:string, links:string[], extras:Record<string,unknown> = {}) { return { id, sourceId:id, name, stats:['10% increased Fire Damage', '5% reduced Movement Speed'], links, type:'notable', ...extras }; }
const graph = {
  game:'poe2', classes:[{name:'Warrior',treeIndex:0,ascendancies:[]}], ascendancies:{}, classNodeOverrides:{}, classStartNodeIds:{Warrior:'root'}, ascendancyStartNodeIds:{},
  nodes: { root:node('root','Start',['shared'],{type:'classStart',classStartIndexes:[0],isFree:true}), shared:node('shared','Shared',['root','near','weapon']), near:node('near','Alpha nearby',['shared']), weapon:node('weapon','Current weapon passive',['shared','next']), next:node('next','Beta weapon route',['weapon']), other:node('other','Wrong ascendancy',[],{ascendancyId:'Witch1',ascendancyName:'Blood Mage'}) },
} as unknown as Poe2TreeData;
const relation = (targetId:string,sourceId='skill'):TheoryRelation => ({id:targetId,kind:'skill-passive',sourceId,targetId,explanation:'Exact fire scope.',conditions:['Matching fire hit only.'],sourceRefs:[]});
const profile = (weaponSet:1|2 = 2, provenance:'verified'|'unverified'='verified') => ({ skill:{id:'skill'}, group:{weaponSet}, draft:{className:'Warrior',ascendancy:'None',weaponSet,tree:{className:'Warrior',ascendancy:'None',allocatedNodeIds:['shared','weapon'],nodeWeaponSets:{weapon:[2]},passivePointBudget:2,ascendancyPointBudget:0,weaponSetPointBudgets:{1:0,2:2,3:0},pointBudgetProvenance:provenance,attributeSelections:{},variantSelections:{},masterySelections:{}}},blocked:[],unknown:[] }) as unknown as Profile;
const relations = ['near','weapon','next','other','shared'].map(id=>relation(id));
const rows = Object.values(graph.nodes) as unknown as TreeNode[];

test('exact skill relationships respect actual allocated weapon set, legal routes, budgets and drawbacks', () => {
  const input = profile();
  const original = structuredClone(input);
  const result = passiveFit(input, graph, [...relations, relation('root','another-skill')], rows);
  assert.equal(result.find(row=>row.id==='near')?.status,'nearby');
  assert.equal(result.find(row=>row.id==='near')?.cost,1);
  assert.equal(result.find(row=>row.id==='weapon')?.status,'allocated');
  assert.equal(result.find(row=>row.id==='next')?.status,'nearby');
  assert.match(result.find(row=>row.id==='next')?.explanation ?? '',/weapon set 2/);
  assert.equal(result.find(row=>row.id==='other')?.status,'unreachable');
  assert.equal(result.find(row=>row.id==='root'),undefined);
  assert.match(result.find(row=>row.id==='near')?.explanation ?? '',/reduced Movement Speed/);
  assert.ok(result.find(row=>row.id==='near')?.conditions.includes('Matching fire hit only.'));
  assert.deepEqual(input,original);
});

test('another weapon set or unverified budget cannot produce a nearby recommendation', () => {
  const another = passiveFit(profile(1),graph,relations,rows);
  assert.equal(another.find(row=>row.id==='weapon')?.status,'unreachable');
  assert.equal(another.find(row=>row.id==='next')?.status,'unreachable');
  const unknown = passiveFit(profile(2,'unverified'),graph,relations,rows);
  assert.equal(unknown.find(row=>row.id==='near')?.status,'review');
  assert.equal(unknown.find(row=>row.id==='next')?.status,'review');
});
