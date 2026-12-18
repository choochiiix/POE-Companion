import test from 'node:test';
import assert from 'node:assert/strict';
import { makeServer } from '../server.mjs';

test('native transport forwards validated local requests, preserves identity and exposes missing metrics', async t => {
  const calls = [];
  let closed = false;
  const runtime = {
    status: async () => ({ available: true, ready: true }),
    evaluate: async (request, { signal }) => {
      calls.push({ request, signal });
      return { requestId: request.requestId, metrics: { Life: 100, Mana: NaN }, warnings: [] };
    },
    close: async () => { closed = true; },
  };
  const server = makeServer({ pob2Runtime: runtime });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); assert.ok(closed); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = { schemaVersion: 1, requestId: 'test-1', xml: '<PathOfBuilding2><Build/></PathOfBuilding2>', weaponSet: 1,
    encounter: { resistancePenalty: 0, enemyResistance: 0 }, omissions: ['Unmapped passive'] };
  const post = (body, headers = {}) => fetch(origin + '/api/poe2/calculate', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  assert.equal((await fetch(origin + '/api/poe2/status')).status, 200);
  assert.equal((await post(request, { Origin: 'https://example.com' })).status, 403);
  assert.equal((await post({ ...request, weaponSet: 3 })).status, 400);
  assert.equal((await post({ ...request, xml: '<!DOCTYPE foo><PathOfBuilding2/>' })).status, 400);
  const response = await post(request, { Origin: origin });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.requestId, request.requestId);
  assert.equal(result.provider.id, 'pob2-native');
  assert.equal(result.coverage, 'partial');
  assert.deepEqual(result.omissions, request.omissions);
  assert.equal(result.metrics.Life, 100);
  assert.equal(result.metrics.Mana, null);
  assert.equal(result.metrics.TotalDPS, null);
  assert.equal(calls.length, 1);
});

test('native transport reports unavailable runtime as a recoverable error', async t => {
  const runtime = { status: async () => ({available:false}), evaluate: async () => {throw Error('Native unavailable');}, close: async () => {} };
  const server = makeServer({pob2Runtime:runtime});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/poe2/calculate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({schemaVersion:1,requestId:'failure',xml:'<PathOfBuilding2><Build/></PathOfBuilding2>',weaponSet:1,encounter:{resistancePenalty:0,enemyResistance:0},omissions:[]})});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,'Native unavailable');
});
