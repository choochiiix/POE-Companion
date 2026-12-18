import assert from 'node:assert/strict';
import { createPob2Runtime } from '../calculation-engine/poe2/native-runtime.mjs';
import { fixtures, data } from './pob2-fixture-inputs.mjs';
import { mapPob2Build } from '../renderer/src/features/poe2/pob2-mapping.ts';

const request=(i,id)=>{const fixture=fixtures[i];return {...mapPob2Build(fixture.build,data,fixture.context),requestId:id,weaponSet:fixture.context.weaponSet,encounter:fixture.context};};
let child, starts=0;
const runtime=createPob2Runtime({onSpawn: spawned=>{child=spawned;starts++;}});
try{
 const first=await runtime.evaluate(request(0,'first'));
 const second=await runtime.evaluate(request(1,'second'));
 const repeat=await runtime.evaluate(request(0,'repeat'));
 assert.notEqual(first.metrics.Life,second.metrics.Life);
 assert.deepEqual(first.metrics,repeat.metrics);
 assert.equal(starts,1,'consecutive builds use one runtime');
 const setOne=await runtime.evaluate(request(5,'set-one'));
 const setTwo=await runtime.evaluate(request(6,'set-two'));
 assert.notEqual(setOne.metrics.TotalDPS,setTwo.metrics.TotalDPS);
 assert.deepEqual((await runtime.evaluate(request(5,'set-one-again'))).metrics,setOne.metrics);
 const abort=new AbortController();
 const cancelled=runtime.evaluate(request(1,'cancel'),{signal:abort.signal});
 setTimeout(()=>abort.abort(),10);
 await assert.rejects(cancelled,/cancelled/);
 assert.deepEqual((await runtime.evaluate(request(0,'after-cancel'))).metrics,first.metrics);
 assert.equal(starts,2);
 const crashed=runtime.evaluate(request(1,'crash'));
 setTimeout(()=>child.kill(),10);
 await assert.rejects(crashed,/exited|pipe|closed/i);
 assert.deepEqual((await runtime.evaluate(request(0,'after-crash'))).metrics,first.metrics);
 assert.equal(starts,3);
 console.log('PASS native warm reuse, alternating builds and weapon sets, cancellation and crash recovery');
}finally{await runtime.close();}
const timeout=createPob2Runtime({timeoutMs:5});
try{await assert.rejects(timeout.evaluate(request(0,'timed-out')),/timed out/);console.log('PASS startup timeout');}finally{await timeout.close();}
