import { createHash } from 'node:crypto';
import { marketUserAgent } from './transport.mjs';

export function createArtwork(db, env) {
  const urls = new Map();
  const pending = new Map();
  let controller = new AbortController();
  db.exec('CREATE TABLE IF NOT EXISTS market_art (key TEXT PRIMARY KEY, mime TEXT, bytes BLOB)');
  const read = db.prepare('SELECT mime,bytes FROM market_art WHERE key=?');
  const write = db.prepare('INSERT OR IGNORE INTO market_art VALUES(?,?,?)');
  function register(value) {
    if (typeof value !== 'string') return;
    if (/^\/(poe2|assets)\/[\w%./+-]+$/.test(value) && !value.includes('..')) return value;
    if (
      !/^https:\/\/(poe\.ninja|web\.poecdn\.com|www\.poe\.ninja)\/(image\/|images\/|gen\/|assets\/)/.test(
        value,
      )
    )
      return;
    const key = createHash('sha256').update(value).digest('hex');
    urls.set(key, value);
    if (urls.size > 20000) urls.delete(urls.keys().next().value);
    return '/api/market/art?key=' + key;
  }
  async function download(key, signal) {
    const response = await fetch(urls.get(key), {
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
      headers: { 'User-Agent': marketUserAgent(env.POE_MARKET_CONTACT) },
    });
    const mime = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !['image/png', 'image/webp', 'image/jpeg'].includes(mime)) {
      await response.body?.cancel();
      return;
    }
    let length = 0;
    const chunks = [];
    for await (const part of response.body) {
      if ((length += part.length) > 512 * 1024) return;
      chunks.push(part);
    }
    const bytes = Buffer.concat(chunks);
    if (!signal.aborted && bytes.length) {
      write.run(key, mime, bytes);
      return { bytes, mime };
    }
  }
  return {
    register,
    cancel() {
      controller.abort();
      controller = new AbortController();
    },
    async serve(key, res, online) {
      let data = read.get(key || '');
      if (
        !data &&
        online &&
        urls.has(key) &&
        env.POE_MARKET_CONTACT &&
        !env.POE_MARKET_RELAY &&
        env.POE_MARKET_PACKAGED !== '1'
      ) {
        if (!pending.has(key) && pending.size < 3)
          pending.set(
            key,
            download(key, controller.signal)
              .catch(() => undefined)
              .finally(() => pending.delete(key)),
          );
        data = await pending.get(key);
      }
      if (!data) {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': data.mime,
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(data.bytes);
    },
  };
}
