import test from 'node:test';
import assert from 'node:assert/strict';
import { compareTreeSnapshots, mechanicSources, mechanics, recommendTreePaths } from './mechanics-model.ts';

const snap=(ids)=>({className:'Warrior',ascendancy:'',allocatedNodeIds:ids,nodeWeaponSets:{},attributeSelections:{},variantSelections:{},masterySelections:{},passivePointBudget:6,ascendancyPointBudget:0,weaponSetPointBudgets:{'1':0,'2':0,'3':0}});
const fixture={game:'poe2',version:'test',sourceCommit:'',retrievedOn:'',bounds:{minX:0,minY:0,maxX:0,maxY:0},classNodeOverrides:{},classes:[{name:'Warrior',treeIndex:0,startNodeId:'root',baseAttributes:{strength:0,dexterity:0,intelligence:0},ascendancies:[]}],ascendancies:{},classStartNodeIds:{Warrior:'root'},ascendancyStartNodeIds:{},groups:{},nodes:{root:{id:'root',name:'Start',stats:[],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:['travel'],type:'classStart',classStartIndexes:[0]},travel:{id:'travel',name:'Travel',stats:['+5 Strength'],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:['root','target'],type:'small'},target:{id:'target',name:'Fire notable',stats:['Ignite deals damage'],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:['travel'],type:'notable',isNotable:true},disconnected:{id:'disconnected',stats:[],x:0,y:0,group:'',orbit:0,orbitIndex:0,links:[],type:'notable'}}};

test('mechanic graph preserves edge direction and conditions; text matches remain candidates',()=>{
 const freeze=mechanics.find(row=>row.id==='freeze');
 assert.deepEqual([freeze.edges[0].from,freeze.edges[0].to,freeze.edges[0].kind],['cold-hit','freeze','generates']);
 assert.ok(freeze.edges[0].condition);
 assert.equal(mechanicSources(freeze,[{id:'gem1',type:'skill',name:'Freeze Nova',detail:'cold'}])[0].evidence,'candidate');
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
