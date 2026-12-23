import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareTreeSnapshots, mechanicSources, mechanicReferenceTerms, mechanics, recommendTreePaths, sharedMechanicSources, shortestMechanicTrail } from './mechanics-model.ts';

const snap=(ids)=>({className:'Warrior',ascendancy:'',allocatedNodeIds:ids,nodeWeaponSets:{},attributeSelections:{},variantSelections:{},masterySelections:{},passivePointBudget:6,ascendancyPointBudget:0,weaponSetPointBudgets:{'1':0,'2':0,'3':0}});
const fixture={game:'poe2',version:'test',sourceCommit:'',retrievedOn:'',bounds:{minX:0,minY:0,maxX:0,maxY:0},classNodeOverrides:{},classes:[{name:'Warrior',treeIndex:0,startNodeId:'root',baseAttributes:{strength:0,dexterity:0,intelligence:0},ascendancies:[]}],ascendancies:{},classStartNodeIds:{Warrior:'root'},ascendancyStartNodeIds:{},groups:{},nodes:{root:{id:'root',name:'Start',stats:[],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:['travel'],type:'classStart',classStartIndexes:[0]},travel:{id:'travel',name:'Travel',stats:['+5 Strength'],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:['root','target'],type:'small'},target:{id:'target',name:'Fire notable',stats:['Ignite deals damage'],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:['travel'],type:'notable',isNotable:true},disconnected:{id:'disconnected',stats:[],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:[],type:'notable'}}};

test('mechanic graph preserves edge direction and conditions; text matches remain candidates',()=>{
 const freeze=mechanics.find(row=>row.id==='freeze');
 assert.deepEqual([freeze.edges[0].from,freeze.edges[0].to,freeze.edges[0].kind],['cold-hit','freeze','generates']);
 assert.ok(freeze.edges[0].condition);
 const sources=mechanicSources(freeze,[
  {id:'name-only',type:'skill',name:'Freeze Nova',detail:'cold'},
  {id:'gem1',type:'skill',name:'Cold Nova',detail:'Inflicts [Freeze] on enemies'},
  {id:'false',type:'item',name:'Other',detail:'A chillingly lovely weapon'},
 ]);
 assert.deepEqual(sources.map(row=>row.id),['gem1']);
 assert.equal(sources[0].evidence,'candidate');
 assert.equal(sources[0].role,'generation');
 assert.equal(sources[0].matchedText,'Inflicts Freeze on enemies');
});
test('tree recommendations contain travel nodes, exclude disconnected nodes, and are deterministic',()=>{
 const one=recommendTreePaths(fixture,snap(['root']),3), two=recommendTreePaths(fixture,snap(['root']),3);
 assert.deepEqual(one,two);
 assert.deepEqual(one.paths.map(row=>row.targetId),['travel','target']);
 assert.deepEqual(one.paths[1].path,['travel','target']);
 assert.deepEqual(recommendTreePaths(fixture,snap(['root']),1).paths.map(row=>row.targetId),['travel']);
});
test('comparison leaves snapshots untouched and flags class or ascendancy mismatch',()=>{
 const before=snap(['root']);
 assert.deepEqual(compareTreeSnapshots(before,snap(['root','travel'])).added,['travel']);
 assert.equal(compareTreeSnapshots(before,{...snap([]),className:'Sorceress'}).compatible,false);
 assert.deepEqual(before.allocatedNodeIds,['root']);
});

test('all curated edges cite real, nonempty pinned keyword evidence', () => {
 const data=JSON.parse(readFileSync(new URL('../../../public/poe2/theory/index.json', import.meta.url),'utf8'));
 assert.ok(mechanics.length >= 20);
 for(const mechanic of mechanics) {
  const terms=mechanicReferenceTerms(mechanic,data.terms);
  const ids=new Set(terms.filter(term=>term.definition).map(term=>term.id));
  assert.ok(mechanic.edges.length);
  for(const edge of mechanic.edges) for(const id of edge.sourceIds) {
   assert.ok(ids.has(id),mechanic.id+' missing '+id);
  }
 }
});
test('resource and delivery matching excludes ambiguous generic text', () => {
 const rows=[
  {id:'flask',type:'item',name:'Flask',detail:'Gain 1 Charge on kill'},
  {id:'frenzy',type:'skill',name:'Attack',detail:'Consume a Frenzy Charge'},
  {id:'spirit-name',type:'item',name:'Spirit',detail:'A free spirit travels alone'},
  {id:'spirit-cost',type:'skill',name:'Aura',detail:'Reserves 30 Spirit'},
  {id:'chain',type:'skill',name:'Chain',detail:'Chain an enemy in place'},
  {id:'projectile',type:'skill',name:'Shot',detail:'Projectiles Chain once'},
 ];
 assert.deepEqual(mechanicSources(mechanics.find(row=>row.id==='charges'),rows).map(row=>row.id),['frenzy']);
 assert.deepEqual(mechanicSources(mechanics.find(row=>row.id==='spirit'),rows).map(row=>row.id),['spirit-cost']);
 assert.deepEqual(mechanicSources(mechanics.find(row=>row.id==='projectiles'),rows).map(row=>row.id),['projectile']);
});
test('intersects exact record identities and distinguishes matching clauses from separate effects', () => {
 const freeze=mechanics.find(row=>row.id==='freeze'), shock=mechanics.find(row=>row.id==='shock');
 const rows=[
  {id:'a',type:'skill',name:'Dual',detail:'Inflicts Freeze and Shock'},
  {id:'b',type:'item',name:'Separate',detail:'Freeze chance\nIncreased Shock magnitude'},
  {id:'c',type:'skill',name:'Shock name only',detail:'Freeze buildup'},
  {id:'c',type:'item',name:'Other record',detail:'Inflicts Shock'},
 ];
 const matches=sharedMechanicSources(mechanicSources(freeze,rows),mechanicSources(shock,rows));
 assert.deepEqual(matches.map(row=>row.left.id),['a','b']);
 assert.deepEqual(matches[0].commonClauses,['Inflicts Freeze and Shock']);
 assert.deepEqual(matches[1].commonClauses,[]);
});
test('finds shortest trails, retains direction and does not invent connections', () => {
 const trail=shortestMechanicTrail('freeze','shock');
 assert.equal(trail.length,2);
 assert.equal(trail[0].forward,false);
 assert.equal(trail[0].to,'ailment-threshold');
 assert.equal(trail[1].forward,true);
 assert.ok(trail.every(step=>step.edge.condition&&step.edge.sourceIds.length));
 assert.equal(shortestMechanicTrail('freeze','shock',true),undefined);
 const direct=shortestMechanicTrail('shock','ignite',true);
 assert.equal(direct.length,1);
 assert.equal(direct[0].edge.to,'ignite-damage');
 assert.equal(shortestMechanicTrail('charges','totems'),undefined);
});