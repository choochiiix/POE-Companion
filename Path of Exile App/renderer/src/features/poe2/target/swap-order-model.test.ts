import test from 'node:test';
import assert from 'node:assert/strict';
import { moveSwap,resistanceChange } from './swap-order-model.ts';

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
