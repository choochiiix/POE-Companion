// Isolated Electron session. No access to the player's clipboard or saved Market data.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = await mkdtemp(join(tmpdir(), 'companion-overlay-'));
const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = String(probe.address().port);
await new Promise((done) => probe.close(done));
const app = await _electron.launch({
  executablePath: require('electron'),
  args: ['--user-data-dir=' + dir, 'scripts/trade-overlay-fixture.cjs'],
  env: { ...process.env, POE_MARKET_DIR: join(dir, 'market'), POE_COMPANION_TEST_PORT: port },
});
try {
  const main = await app.firstWindow();
  await main.evaluate(() => { location.hash = 'market'; });
  await main.getByRole('button', { name: 'Live trade', exact: true }).click();
  const hotkey = main.getByLabel('Shortcut', { exact: true });
  assert.equal(await hotkey.inputValue(), 'Ctrl+D');
  await main.getByRole('button', { name: 'Load overlay leagues', exact: true }).click();
  await main.locator('.live-trade-settings select').waitFor();
  await main.getByRole('button', { name: 'Enable overlay', exact: true }).click();
  const disable = main.getByRole('button', { name: 'Disable overlay' });
  await disable.waitFor({ timeout: 5000 });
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
  await overlay.getByRole('button', { name: 'Check live offers', exact: true }).click();
  const offer = overlay.locator('.live-trade-offers article').first();
  await offer.waitFor({ timeout: 35000 });
  assert.match(await offer.textContent(), /maximum Life/);
  await app.evaluate(() => {
    globalThis.testCapture = { status: 'failed' };
    return globalThis.activateOverlay();
  });
  await overlay.getByText(/No fresh equipment text/).waitFor();
  assert.equal(await offer.count(), 0);
  await overlay.getByRole('button', { name: /Close/ }).click();
  await hotkey.fill('Alt+Q');
  await main.getByRole('button', { name: 'Save settings', exact: true }).click();
  await main.waitForFunction(async () => (await window.companionTrade.getSettings()).hotkey === 'Alt+Q');
  assert.equal(await app.evaluate(() => globalThis.activeShortcut), 'Alt+Q');
  await disable.click();
  await main.getByRole('button', { name: 'Enable overlay', exact: true }).waitFor();
  assert.equal(await app.evaluate(() => globalThis.activeShortcut), undefined);
  console.log('PASS Electron explicit live offers, stale capture, shortcut rebind and cleanup');
} finally {
  await app.close();
}
