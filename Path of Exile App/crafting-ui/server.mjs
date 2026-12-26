import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Local server for the React app, curated PoE2 data, and Market API.
const root = new URL('./', import.meta.url);
const rendererRoot = new URL('../renderer/dist/', import.meta.url);
export function makeServer() {
  let market;
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (path.startsWith('/api/market/')) {
        market ??= import('./market/api.mjs').then(module => module.createMarket());
        try { return await (await market).handle(req, res); }
        catch {
          market = undefined;
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Market storage unavailable. Check directory permissions, available space and database version.' }));
          return;
        }
      }
      // Serve the React app at the established origin so existing browser saves
      // remain available. Other requests go through the narrow local data/API map below.
      const rendererPath = path === '/' || path === '/index.html'
        ? 'index.html'
        : /^\/assets\/[A-Za-z0-9._-]+\.(?:js|css|svg|jpg|png)$/.test(path)
          ? path.slice(1)
          : null;
      if (rendererPath) {
        const file = new URL(rendererPath, rendererRoot);
        const extension = file.pathname.split('.').pop();
        const body = await readFile(file);
        const types = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png' };
        res.writeHead(200, {
          'Content-Type': types[extension] || 'text/html',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(body);
        return;
      }
      let file;
      // The PoE2 renderer may read only its curated public package.
      // PoE1 data, artwork, and engine endpoints have been retired.
      if (path === '/poe2/studio/starter-data.json' || /^\/poe2\/(?:tree|items|skills|character|crafting|currency|theory|augments)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:json|png|jpg|webp)$/.test(path)) {
        file = new URL('../renderer/public/' + path.slice(1), root);
      }
      else { res.writeHead(404); res.end('Not found'); return; }
      // Read before sending headers so missing files return a clean 404.
      const extension = file.pathname.split('.').pop();
      const body = await readFile(file);
      const types = { json: 'application/json', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };
      res.writeHead(200, {
        'Content-Type': types[extension] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(body);
    } catch (error) {
      res.writeHead(error?.code === 'ENOENT' ? 404 : 500);
      res.end('Unable to serve local file');
    }
  });
  server.once('close', () => market?.then(service => service.close()).catch(() => {}));
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = makeServer();
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    server.close(() => process.exit(0));
    server.closeAllConnections();
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  process.once('disconnect', stop);
  process.on('message', message => { if (message === 'shutdown') void stop(); });
  server.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(Number(process.env.POE_COMPANION_TEST_PORT || 4317), '127.0.0.1', () =>
    console.log('Exile Companion: http://127.0.0.1:4317 â€” Ctrl+C to stop'),
  );
}


