import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignRewards,setRewardState,type FixedReward} from './campaign-planner.ts';
import {emptyRoute,markReward,nextReward,parseRoute,routeProgress,visibleRewards,campaignRewardKey} from './campaign-route.ts';

const first=campaignRewards[0] as FixedReward;

test('manual checklist state is separate from modeled reward states and supports independent filters',()=>{
 const rewards={};const route=markReward(emptyRoute(),first,true);
 assert.equal(routeProgress(route).checked,1);
 assert.equal(nextReward(route,rewards)?.title,campaignRewards[1].title);
 assert.equal(visibleRewards({...route,filter:'unchecked'},rewards,'act1').length,2);
 assert.equal(visibleRewards({...route,filter:'unresolved'},rewards,'act1').length,3);
 const modeled=setRewardState(rewards,first,'present');
 assert.equal(visibleRewards({...route,filter:'unresolved'},modeled,'act1').length,2);
 assert.deepEqual(rewards,{});
 assert.equal(routeProgress(route).checked,1);
 assert.deepEqual(parseRoute(JSON.stringify(route)),route);
});

test('route storage accepts exact canonical keys only and keeps one checklist decision per exclusive choice',()=>{
 const choice=campaignRewards.find(row=>row.kind==='choice')!;
 const key=campaignRewardKey(choice);
 const route=markReward(emptyRoute(),choice,true);
 assert.deepEqual(route.checked,[key]);
 assert.throws(()=>parseRoute(JSON.stringify({...route,checked:[key,key]})));
 assert.throws(()=>parseRoute(JSON.stringify({...route,checked:['fictional quest']})));
 assert.throws(()=>parseRoute(JSON.stringify({...route,act:'act99'})));
});
