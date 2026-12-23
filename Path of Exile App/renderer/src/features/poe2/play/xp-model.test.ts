import test from 'node:test';
import assert from 'node:assert/strict';
import { activeMs,emptyXP,observedPace,parseXP,putSnapshot,togglePause,xpTrend } from './xp-model.ts';
const row=(id:string,minutes:number,level:number,percent?:number,xp?:number)=>({id,at:minutes*60000,level,...(percent!==undefined?{percent}:{}),...(xp!==undefined?{xp}:{})});

test('pace uses actual observed progress and cumulative XP across levels, excluding pause intervals',()=>{
 let log=putSnapshot(emptyXP(),row('a',0,20,50,1000));
 log=togglePause(log,10*60000);log=togglePause(log,20*60000);
 log=putSnapshot(log,row('b',30,21,50,4000));
 const pace=observedPace(log,'all');
 assert.equal(activeMs(log,0,30*60000),20*60000);
 assert.equal(pace.minutesPerLevel,20);
 assert.equal(pace.xpPerHour,9000);
 assert.equal(pace.eta,null);
 assert.deepEqual(parseXP(JSON.stringify(log)),log);
});

test('ETA uses only contiguous same-level percentages and does not extrapolate exact XP without a threshold',()=>{
 let log=putSnapshot(emptyXP(),row('a',0,20,90));
 log=putSnapshot(log,row('b',10,21,10));log=putSnapshot(log,row('c',20,21,30));
 assert.equal(observedPace(log,'all').eta,35);
 assert.equal(observedPace(log,'15m').eta,35);
 log=putSnapshot(log,row('d',25,21,undefined,50000));
 assert.equal(observedPace(log,'all').eta,null);
 assert.equal(observedPace(log,'all').xpPerHour,null);
});

test('validation rejects invalid snapshots and trend only includes comparable observed readings',()=>{
 let log=putSnapshot(emptyXP(),row('a',0,1,20));
 log=putSnapshot(log,row('b',5,1,undefined,400));log=putSnapshot(log,row('c',10,1,40,500));
 assert.equal(xpTrend(log.snapshots,'progress').points.length,2);
 assert.equal(xpTrend(log.snapshots,'xp').points.length,2);
 assert.throws(()=>putSnapshot(log,row('d',10,1,50)));
 assert.throws(()=>putSnapshot(log,row('e',15,1,101)));
 assert.throws(()=>putSnapshot(log,row('f',20,0,5)));
});
