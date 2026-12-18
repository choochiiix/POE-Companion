import { createPob2Runtime } from '../calculation-engine/poe2/native-runtime.mjs';
import { isNativeRequest, nativeRequestLimit, normalizeNativeMetrics, pob2Reference } from '../calculation-engine/poe2/native-contract.ts';

function send(res, status, value) {
  if (res.destroyed) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(value));
}

function localRequest(req) {
  const host = req.headers.host;
  const origin = req.headers.origin;
  return ['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    typeof host === 'string' && /^127\.0\.0\.1:\d{1,5}$/.test(host) &&
    (!origin || origin === `http://${host}`) && req.headers['sec-fetch-site'] !== 'cross-site';
}

async function readRequest(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > nativeRequestLimit) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}

export function createPoe2Api(runtime = createPob2Runtime()) {
  let pending = 0;
  return {
    close: () => runtime.close(),
    async handle(req, res, path) {
      if (path !== '/api/poe2/status' && path !== '/api/poe2/calculate') return false;
      if (!localRequest(req)) {
        send(res, 403, { error: 'Local same-origin requests only.' });
        return true;
      }
      if (path === '/api/poe2/status' && req.method === 'GET') {
        try { send(res, 200, { provider: pob2Reference, ...await runtime.status() }); }
        catch { send(res, 503, { provider: pob2Reference, error: 'Native runtime is unavailable.' }); }
        return true;
      }
      if (path !== '/api/poe2/calculate' || req.method !== 'POST') {
        send(res, 405, { error: 'Method not allowed.' });
        return true;
      }
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
        send(res, 415, { error: 'Expected application/json.' });
        return true;
      }
      if (Number(req.headers['content-length']) > nativeRequestLimit || pending >= 12) {
        send(res, 429, { error: 'Native request limit reached. Retry shortly.' });
        return true;
      }
      pending++;
      const controller = new AbortController();
      const cancel = () => { if (!res.writableEnded) controller.abort(); };
      res.once('close', cancel);
      let request;
      try {
        request = await readRequest(req);
        if (!isNativeRequest(request)) {
          send(res, 400, { error: 'Invalid native calculation request.' });
          return true;
        }
        const result = await runtime.evaluate(request, { signal: controller.signal });
        if (result?.requestId !== request.requestId) throw Error('Native response identity mismatch.');
        const warnings = Array.isArray(result.warnings) ? result.warnings.filter(x => typeof x === 'string').slice(0, 1000).map(x => x.slice(0, 2000)) : [];
        const metrics = normalizeNativeMetrics(result.metrics);
        send(res, 200, {
          schemaVersion: 1, requestId: request.requestId, provider: pob2Reference,
          metrics, warnings, omissions: request.omissions,
          coverage: request.omissions.length || warnings.length ? 'partial' : 'mapped',
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Native calculation failed.';
        send(res, 503, { provider: pob2Reference, requestId: request?.requestId, error: message.slice(0, 1000) });
      } finally {
        pending--;
        res.off('close', cancel);
      }
      return true;
    },
  };
}
