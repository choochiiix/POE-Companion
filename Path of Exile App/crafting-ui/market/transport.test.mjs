import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createTransport, marketUserAgent } from './transport.mjs';
import { createRelayServer } from './relay.mjs';

test('local direct requests use the GitHub project contact by default', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.headers['User-Agent']);
    return Response.json({});
  });
  for (const env of [{}, { POE_MARKET_CONTACT: '  ' }]) {
    const transport = createTransport(env);
    assert.equal(transport.configMessage, '');
    await transport.request({ feed: 'exchange', league: 'Standard', type: 'Currency' });
    await transport.request({ feed: 'ggg' });
  }
  const identity = 'POE-Companion/1.0 (contact: https://github.com/choochiiix/POE-Companion)';
  assert.deepEqual(calls, [identity, 'OAuth ' + identity, identity, 'OAuth ' + identity]);
});

test('packaged clients still require a relay', async () => {
  for (const env of [{ POE_MARKET_PACKAGED: '1' }, { POE_MARKET_PACKAGED: '1', POE_MARKET_CONTACT: 'dev@example.test' }]) {
    const transport = createTransport(env);
    assert.ok(transport.configMessage);
    await assert.rejects(
      transport.request({ feed: 'leagues' }),
      new RegExp(transport.configMessage),
    );
  }
  assert.equal(createTransport({ POE_MARKET_RELAY: 'http://127.0.0.1:1' }).configMessage, '');
});

test('direct transport builds HTTPS provider URLs, identifies itself and parses response metadata', async (t) => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify({ next_change_id: 3600 }), {
      status: 200,
      headers: { ETag: '"one"', 'Cache-Control': 'max-age=60' },
    });
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  const { request } = createTransport({ POE_MARKET_CONTACT: 'dev@example.test' });
  const leagues = await request({ feed: 'leagues' });
  await request({ feed: 'exchange', league: 'Test League', type: 'Currency', etag: '"old"' });
  const ggg = await request({ feed: 'ggg', cursor: 7200 });
  assert.match(calls[0].url, /^https:\/\/poe\.ninja\/poe2\/api\/economy\/leagues$/);
  assert.match(calls[1].url, /league=Test\+League&type=Currency/);
  assert.equal(calls[1].options.headers['If-None-Match'], '"old"');
  assert.equal(calls[0].options.headers['User-Agent'], marketUserAgent('dev@example.test'));
  assert.equal(leagues.status, 200);
  assert.equal(leagues.etag, '"one"');
  assert.ok(leagues.next > Date.now());
  assert.equal(ggg.time, 3_600_000);
  assert.match(calls[2].url, /currency-exchange\/poe2\/7200$/);
});

test('transport preserves 304 and parses retry-after while rejecting provider errors', async (t) => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(null, { status: 304, headers: { 'Retry-After': '5' } });
  t.after(() => {
    globalThis.fetch = original;
  });
  const { request } = createTransport({ POE_MARKET_CONTACT: 'dev@example.test' });
  const result = await request({ feed: 'leagues' });
  assert.equal(result.status, 304);
  assert.ok(result.next >= Date.now() + 4_000);
  globalThis.fetch = async () => new Response('bad', { status: 429 });
  await assert.rejects(request({ feed: 'leagues' }), (error) => error.status === 429);
});

test('transport validates relay origin, categories and bounds provider bodies', async (t) => {
  assert.ok(createTransport({ POE_MARKET_RELAY: 'http://example.com' }).configMessage);
  assert.ok(createTransport({ POE_MARKET_RELAY: 'http://user:pass@127.0.0.1:4318' }).configMessage);
  const original = globalThis.fetch;
  let redirect;
  globalThis.fetch = async (_url, options) => {
    redirect = options.redirect;
    return new Response('x'.repeat(2 * 1024 * 1024 + 1));
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  const { request } = createTransport({ POE_MARKET_CONTACT: 'dev@example.test' });
  await assert.rejects(
    request({ feed: 'exchange', league: 'L', type: 'Currency' }),
    /exceeds 2 MiB/,
  );
  assert.equal(redirect, 'error');
  await assert.rejects(
    request({ feed: 'stash', league: 'L', type: 'UniqueMaps' }),
    /Invalid stash/,
  );
});

test('relay deduplicates in-flight work and serves a shared cached response', async (t) => {
  let count = 0;
  const server = createRelayServer({
    contact: 'dev@example.test',
    fetchImpl: async () => {
      count++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return new Response('{"ok":true}', {
        status: 200,
        headers: { ETag: '"shared"', 'Content-Type': 'application/json' },
      });
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = `http://127.0.0.1:${server.address().port}/market?feed=leagues`;
  const [a, b] = await Promise.all([fetch(url), fetch(url)]);
  assert.deepEqual(await a.json(), { ok: true });
  assert.deepEqual(await b.json(), { ok: true });
  assert.equal(count, 1);
  const notModified = await fetch(url, { headers: { 'If-None-Match': '"shared"' } });
  assert.equal(notModified.status, 304);
  assert.equal(count, 1);
  assert.equal((await fetch(url.replace('feed=leagues', 'feed=unknown'))).status, 400);
  assert.equal((await fetch(`${url}&provider=https://evil.example`)).status, 400);
});

test('relay propagates retry timing and delays later provider requests', async (t) => {
  let count = 0;
  const timestamps = [];
  const server = createRelayServer({
    contact: 'dev@example.test',
    fetchImpl: async (_url, options) => {
      assert.equal(options.redirect, 'error');
      count++;
      timestamps.push(Date.now());
      return new Response('{}', {
        status: 200,
        headers: count === 1 ? { 'Retry-After': '0.08' } : {},
      });
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/market?feed=exchange&type=Currency&league=`;
  const first = await fetch(`${base}A`);
  assert.equal(first.headers.get('retry-after'), '0.08');
  await fetch(`${base}B`);
  assert.ok(timestamps[1] - timestamps[0] >= 70);
});
