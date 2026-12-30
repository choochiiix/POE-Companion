// Isolated Electron session. No access to the player's clipboard or saved Market data.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dir = await mkdtemp(join(tmpdir(), 'companion-overlay-'));
const electronEnv = {
  ...process.env,
  POE_MARKET_DIR: join(dir, 'market'),
};
delete electronEnv.ELECTRON_RUN_AS_NODE;
const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = String(probe.address().port);
await new Promise((done) => probe.close(done));
let app;
try {
  app = await _electron.launch({
    executablePath: require('electron'),
    cwd: appRoot,
    args: ['--user-data-dir=' + dir, join(appRoot, 'scripts/trade-overlay-fixture.cjs')],
    env: { ...electronEnv, POE_COMPANION_TEST_PORT: port },
  });
  const main = await app.firstWindow();
  await main.evaluate(() => { location.hash = 'market'; });
  await main.getByRole('heading', { name: 'Market', exact: true }).waitFor();
  assert.equal(await main.getByRole('button', { name: /live trade/i }).count(), 0);
  const initial = await main.evaluate(() => window.companionTrade.getSettings());
  assert.equal(initial.enabled, false);
  assert.equal(initial.hotkey, 'Ctrl+D');
  // Exercise the isolated comparison bridge without restoring a Market entry point.
  const configure = (enabled, hotkey) => main.evaluate(
    settings => window.companionTrade.configure(settings),
    { enabled, hotkey, league: 'Standard' },
  );
  assert.equal((await configure(true, 'Ctrl+D')).enabled, true);
  assert.equal(await app.evaluate(() => globalThis.activeShortcut), 'Ctrl+D');
  const opened = app.waitForEvent('window', { timeout: 10000 });
  await app.evaluate(() => {
    globalThis.testCapture = {
      status: 'ok',
      text: 'Rarity: Rare\nSample\nStellar Amulet\n--------\nItem Level: 82\n--------\n+155 to maximum Life',
    };
    return globalThis.activateOverlay();
  });
  const overlay = await opened;
  const item = overlay.locator('.trade-overlay pre');
  await item.waitFor({ timeout: 10000 });
  assert.match(await item.textContent(), /maximum Life/);
  assert.equal(await overlay.getByRole('button', { name: 'Compare locally' }).count(), 1);
  assert.equal(await overlay.getByRole('button', { name: /live offers/i }).count(), 0);
  await app.evaluate(() => {
    globalThis.testCapture = { status: 'failed' };
    return globalThis.activateOverlay();
  });
  await overlay.getByText(/No fresh equipment text/).waitFor();
  assert.equal(await item.count(), 0);
  await overlay.getByRole('button', { name: /Close/ }).click();
  assert.equal((await configure(true, 'Alt+Q')).enabled, true);
  assert.equal(await app.evaluate(() => globalThis.activeShortcut), 'Alt+Q');
  assert.equal((await configure(false, 'Alt+Q')).enabled, false);
  assert.equal(await app.evaluate(() => globalThis.activeShortcut), undefined);
  console.log('PASS Electron local comparison, stale capture, shortcut rebind and cleanup');
} finally {
  if (app) await app.close();
  await rm(dir, { recursive: true, force: true });
}
