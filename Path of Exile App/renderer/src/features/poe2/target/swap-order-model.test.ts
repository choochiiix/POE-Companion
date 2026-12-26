import test from 'node:test';
import assert from 'node:assert/strict';
import { stageGuideSkill,moveSwap,resistanceChange,sequenceBreaks,stageDependencyEvidence } from './swap-order-model.ts';

test('a linked gem follows the staged gear without importing future levels, points or other links', () => {
  const selected = { groupId: 'skill', skillId: 'current', selected: true, weaponSet: 1 };
  const other = { groupId: 'reserve', skillId: 'persistent', weaponSet: 1 };
  const current = { level: 14, tree: { className: 'Monk' }, equipment: { belt: { name: 'Strength' } }, poe2Skills: [selected, other] };
  const guide = { level: 80, poe2Skills: [{ ...selected, groupId: 'guide', skillId: 'new', level: 15 }] };
  const staged = stageGuideSkill(current, guide)!;
  assert.equal(staged.build.level, 14);
  assert.equal(staged.build.tree, current.tree);
  assert.equal(staged.build.equipment, current.equipment);
  assert.deepEqual(staged.build.poe2Skills, [{ ...selected, skillId: 'new', level: 15 }, other]);
  assert.equal(current.poe2Skills[0].skillId, 'current');
  assert.equal(stageGuideSkill(current, { ...guide, poe2Skills: [selected, ...guide.poe2Skills] }), undefined);
});

test('ordered swaps preserve every step and stay within bounds',()=>{
 assert.deepEqual(moveSwap(['one','two','three'],'two',-1),['two','one','three']);
 assert.deepEqual(moveSwap(['one','two'],'two',1),['one','two']);
});

test('verified cap gaps open and restore without inventing thresholds',()=>{
 const capped={effective:75,maximum:75,uncapped:85,verified:true,reasons:[]};
 const below={effective:63,maximum:75,uncapped:63,verified:true,reasons:[]};
 assert.equal(resistanceChange('fire',capped,below,true).cap,'opened');
 assert.equal(resistanceChange('fire',capped,below,true).gapAfter,12);
 assert.equal(resistanceChange('fire',below,capped,true).cap,'restored');
 const unresolved=resistanceChange('fire',capped,{...below,verified:false},true);
 assert.equal(unresolved.cap,'unverified');
 assert.equal(unresolved.delta,null);
});

test('intermediate requirement failures are flagged even when later steps may recover them',()=>{
 assert.equal(sequenceBreaks(0,1),true);
 assert.equal(sequenceBreaks(1,1),false);
 assert.equal(sequenceBreaks(1,1,true),true);
 assert.equal(sequenceBreaks(2,1),false);
});

test('dependency checklist evidence records actual equipment, gem, passive, Spirit and level states',()=>{
 const metric=(value:number)=>({value,verified:true,reasons:[]});
 const evaluation={
  result:{requirements:[{sourceId:'equipment:ring-two',slot:'ring-two',status:'unmet',deficits:{level:2},reasons:['Level requirement unmet.']}],
   skillIdentity:{skillId:'spark'},reservation:{capacity:metric(100),used:metric(110),remaining:metric(-10),overReserved:true}},
  legality:{equipment:'verified',skill:'illegal',passives:'unknown',reservation:'illegal'},
 } as unknown as Parameters<typeof stageDependencyEvidence>[0];
 const rows=stageDependencyEvidence(evaluation,'equipment:ring-two');
 assert.deepEqual(rows.map(row=>row.kind),['equipment','level','gem','passive','Spirit']);
 assert.deepEqual(rows.map(row=>row.state),['needs-prerequisite','needs-prerequisite','needs-prerequisite','check-in-game','needs-prerequisite']);
 assert.match(rows[4].actual??'',/remaining -10/);
});
