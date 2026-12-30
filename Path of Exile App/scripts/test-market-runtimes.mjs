import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdtemp, rm, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const require = createRequire(import.meta.url);
const electronPath = require('electron');
const children = new Set();
const tempRoot = await mkdtemp(join(tmpdir(), 'poe-market-runtime-'));

async function freePort() {
  const { createServer } = await import('node:net');
  const server = createServer();
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function launch(executable, args, env, label, cwd = appRoot) {
  const child = spawn(executable, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    windowsHide: true,
  });
  child.label = label;
  child.output = '';
  child.stdout.on('data', (chunk) => {
    child.output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    child.output += chunk;
  });
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}

async function waitFor(child, port, label) {
  const deadline = Date.now() + 20_000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw Error(`${label} exited (${child.exitCode}): ${child.output}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/market/status`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) return response;
      lastError = Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(150);
  }
  throw Error(`${label} did not become ready: ${lastError}; ${child.output}`);
}

async function verifyOffline(port, origin, marketDir) {
  const response = await fetch(`http://127.0.0.1:${port}/api/market/status`);
  assert.equal(response.status, 200);
  const initial = await response.json();
  assert.equal(initial.online, false, 'market must start offline');
  assert.ok(Array.isArray(initial.categories), 'status includes the category registry');

  const sync = await fetch(`http://127.0.0.1:${port}/api/market/sync?action=offline`, {
    method: 'POST',
    headers: { Origin: origin, 'X-Market-Control': '1' },
  });
  assert.equal(sync.status, 200);
  assert.equal((await sync.json()).online, false);
  const after = await (await fetch(`http://127.0.0.1:${port}/api/market/status`)).json();
  assert.equal(after.online, false);
  await access(join(marketDir, 'market.sqlite'));
}

async function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (child.connected) child.send('shutdown');
  else child.kill();
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    delay(5000).then(() => {
      if (child.exitCode === null) child.kill();
    }),
  ]);
}

try {
  const envBase = { POE_MARKET_DIR: join(tempRoot, 'main-market') };

  const mainPort = await freePort();
  const mainMarketDir = join(tempRoot, 'main-market');
  const main = launch(
    process.execPath,
    ['crafting-ui/server.mjs'],
    {
      ...envBase,
      POE_MARKET_DIR: mainMarketDir,
      POE_COMPANION_TEST_PORT: String(mainPort),
    },
    'main server',
  );
  await waitFor(main, mainPort, 'main server');
  await verifyOffline(mainPort, `http://127.0.0.1:${mainPort}`, mainMarketDir);
  await stop(main);

  const previewPort = await freePort();
  const previewMarketDir = join(tempRoot, 'preview-market');
  const preview = launch(
    process.execPath,
    ['renderer/server.mjs'],
    {
      POE_MARKET_DIR: previewMarketDir,
      RENDERER_PORT: String(previewPort),
    },
    'renderer preview server',
  );
  await waitFor(preview, previewPort, 'renderer preview server');
  await verifyOffline(previewPort, `http://127.0.0.1:${previewPort}`, previewMarketDir);
  await stop(preview);

  const electronPort = await freePort();
  const electronMarketDir = join(tempRoot, 'electron-market');
  const electronServer = launch(
    electronPath,
    ['crafting-ui/server.mjs'],
    {
      POE_COMPANION_TEST_PORT: String(electronPort),
      POE_MARKET_DIR: electronMarketDir,
      ELECTRON_RUN_AS_NODE: '1',
    },
    'Electron as Node server',
  );
  await waitFor(electronServer, electronPort, 'Electron as Node server');
  await verifyOffline(electronPort, `http://127.0.0.1:${electronPort}`, electronMarketDir);
  await stop(electronServer);

  const vitePort = await freePort();
  const vitePreviewPort = await freePort();
  const proxyBackend = launch(
    process.execPath,
    ['crafting-ui/server.mjs'],
    {
      POE_COMPANION_TEST_PORT: String(vitePreviewPort),
      POE_MARKET_DIR: join(tempRoot, 'vite-market'),
    },
    'Vite proxy backend',
  );
  await waitFor(proxyBackend, vitePreviewPort, 'Vite proxy backend');
  const rendererRoot = join(appRoot, 'renderer');
  const vite = launch(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      '--host',
      '127.0.0.1',
      '--port',
      String(vitePort),
      '--strictPort',
    ],
    {
      POE_COMPANION_PREVIEW_ORIGIN: `http://127.0.0.1:${vitePreviewPort}`,
    },
    'Vite dev server',
    rendererRoot,
  );
  await waitFor(vite, vitePort, 'Vite market proxy');
  const viteMarketDir = join(tempRoot, 'vite-market');
  await verifyOffline(vitePort, `http://127.0.0.1:${vitePort}`, viteMarketDir);
  await stop(vite);
  await stop(proxyBackend);

  const packageJson = JSON.parse(await readFile(join(appRoot, 'package.json'), 'utf8'));
  const resources =
    packageJson.build?.extraResources?.find((item) => item.to === '.')?.filter ?? [];
  assert.ok(
    resources.includes('crafting-ui/server.mjs') &&
      resources.includes('crafting-ui/market/*.mjs'),
    'packaged resources include the server and market runtime modules',
  );
  assert.ok(
    resources.includes('renderer/dist/**'),
    'packaged resources include the built renderer',
  );
  assert.ok(
    resources.includes('!crafting-ui/market/*.test.mjs') &&
      resources.includes('!crafting-ui/market/fixtures.mjs') &&
      resources.includes('!crafting-ui/market/relay.mjs'),
    'packaged resources exclude market tests, fixtures, and relay runtime',
  );

  console.log(
    'Market runtime checks passed: main server, renderer preview, Vite proxy, Electron as Node, and packaging filters.',
  );
} finally {
  await Promise.all([...children].map(stop));
  await rm(tempRoot, { recursive: true, force: true });
}
