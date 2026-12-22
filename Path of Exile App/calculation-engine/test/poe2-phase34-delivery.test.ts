import assert from 'node:assert/strict';
import test from 'node:test';
import { baseTimingTerm, componentTiming, hitDelivery, rechargeTerm } from '../poe2/delivery.ts';

test('scenario damage per use, missing frequency and projectile limits are distinct', () => {
  for (const [hits, dps] of [[1,2000],[3,6000],[5,10000]] as const) {
    const result = hitDelivery(1000, 2, hits, 5);
    assert.equal(result?.scenarioDps, dps);
    assert.equal(result?.damagePerUse, dps / 2);
  }
  for (const n of [0, 6, 1.1, undefined, Infinity, NaN]) assert.equal(hitDelivery(1000,2,n,5), undefined);
  assert.equal(hitDelivery(1000,null,3,5)?.scenarioDps, null);
  assert.equal(hitDelivery(1000,0,3,5)?.scenarioDps, 0);
  assert.equal(hitDelivery(1000,-1,3,5), undefined);
  assert.equal(hitDelivery(1000,Infinity,3,5), undefined);
  assert.equal(hitDelivery(Number.MAX_VALUE,2,3,5), undefined);
});

test('stored uses, quality truncation, tick rounding and raw milliseconds', () => {
  const id = 'base_cooldown_speed_+%';
  const quality = { sourceIds: [id], valuesById: { [id]: 1250 }, text: '{base_cooldown_speed_+%}% increased Cooldown Recovery Rate' };
  const row = { cooldownMs: 3000, storedUses: 1 };
  assert.equal(rechargeTerm(quality,row,3)?.increasedRecovery,3);
  assert.ok(Math.abs(rechargeTerm(quality,row,20)!.seconds - 73 * .033) < 1e-10);
  assert.equal(rechargeTerm(quality,{...row, storedUses: 3},20)?.seconds,2.4);
  for (const q of [NaN,Infinity,1.5,-1]) assert.equal(rechargeTerm(quality,row,q),undefined);
  for (const change of [{cooldownMs:0},{storedUses:0},{cooldownBypassType:1}])
    assert.equal(rechargeTerm(quality,{...row,...change},20),undefined);
  const fuse = { sourceIds: ['base_skill_detonation_time'], valuesById: {base_skill_detonation_time:850} };
  assert.equal(baseTimingTerm(fuse)?.seconds,.85);
  assert.equal(baseTimingTerm({...fuse,sourceIds:['display_only']}),undefined);
  assert.deepEqual(componentTiming({ staticLines:[fuse,fuse],qualityLines:[quality,quality] },row,20),[]);
});
