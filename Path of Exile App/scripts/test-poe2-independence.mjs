import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { makeServer } from '../crafting-ui/server.mjs';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const validation = fileURLToPath(new URL('../.validation/', import.meta.url));
mkdirSync(validation, { recursive: true });
const isolatedTemp = mkdtempSync(join(validation, 'independence-'));
process.env.TEMP = isolatedTemp;
process.env.TMP = isolatedTemp;
process.env.TMPDIR = isolatedTemp;
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
process.env.POB2_HOME = fileURLToPath(new URL('../node_modules/poe2-reference-missing/', import.meta.url));
process.env.POE2_REFERENCE_PYTHON = fileURLToPath(new URL('../node_modules/poe2-python-missing/python.exe', import.meta.url));

async function freePort() {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}

async function waitForServer(origin, child) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw Error(`Preview server exited with ${child.exitCode}.`);
    try { if ((await fetch(origin)).ok) return; } catch { /* still starting */ }
    await delay(100);
  }
  throw Error(`Preview server did not start at ${origin}.`);
}

async function assertRemovedEndpoints(origin, label) {
  for (const path of ['/api/poe2/status', '/api/poe2/calculate']) {
    assert.equal((await fetch(origin + path)).status, 404, `${label} GET ${path}`);
    assert.equal((await fetch(origin + path, { method: 'POST', body: '{}' })).status, 404, `${label} POST ${path}`);
  }
  console.log(`PASS removed PoE2 calculation endpoints return 404 on ${label}`);
}

const normalPort = await freePort();
const normal = makeServer();
await new Promise(resolve => normal.listen(normalPort, '127.0.0.1', resolve));
const normalOrigin = `http://127.0.0.1:${normalPort}`;
let preview;
let browser;
try {
  await assertRemovedEndpoints(normalOrigin, 'normal server');

  const previewPort = await freePort();
  const referenceDirectory = new URL('../node_modules/pob2-reference-source/', import.meta.url);
  const previewEnv = {
    ...process.env,
    RENDERER_PORT: String(previewPort),
    POB2_HOME: fileURLToPath(referenceDirectory),
    POE2_REFERENCE_PYTHON: fileURLToPath(new URL('../node_modules/pob2-python/python.exe', import.meta.url)),
  };
  preview = spawn(process.execPath, ['renderer/server.mjs'], {
    cwd: appRoot,
    env: previewEnv,
    stdio: 'ignore',
    windowsHide: true,
  });
  const previewOrigin = `http://127.0.0.1:${previewPort}`;
  await waitForServer(previewOrigin, preview);
  await assertRemovedEndpoints(previewOrigin, 'built preview server');

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const externalRequests = [];
  const nativeRequests = [];
  const errors = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === normalOrigin) return route.continue();
    externalRequests.push(url.href);
    return route.abort();
  });
  page.on('request', request => {
    if (/\/api\/poe2\/(?:status|calculate)/.test(request.url())) nativeRequests.push(request.url());
  });
  page.on('pageerror', error => errors.push(String(error)));
  // Build Studio is the landing page. Exercise the live Character panel directly.
  await page.goto(normalOrigin + '/#character');
  const calculations = page.locator('[aria-label="PoE 2 build calculations"]');
  await calculations.waitFor();
  await calculations.getByText(/Companion independent TypeScript engine/).waitFor();

  const life = calculations.locator('.poe2-calc-metric').filter({ has: page.getByText('Life', { exact: true }) }).locator('strong').first();
  await life.filter({ hasText: /\d/ }).waitFor();
  const initialLife = await life.innerText();
  const level = page.getByRole('spinbutton', { name: 'Character level' });
  await level.fill('80');
  await level.blur();
  await page.waitForFunction(previous => {
    const root = document.querySelector('[aria-label="PoE 2 build calculations"]');
    const metric = [...(root?.querySelectorAll('.poe2-calc-metric') ?? [])]
      .find(row => row.querySelector('span')?.textContent === 'Life');
    const value = metric?.querySelector('strong')?.textContent;
    return !!value && /\d/.test(value) && value !== previous;
  }, initialLife);
  assert.notEqual(await life.innerText(), initialLife, 'supported level change updates local Life');

  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await calculations.isVisible());
  assert.deepEqual(nativeRequests, []);
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(errors, []);
  console.log('PASS offline Character calculation with missing reference paths, level update, and no calculation request');

  const presentPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const presentExternalRequests = [];
  const presentCalculationRequests = [];
  await presentPage.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === previewOrigin) return route.continue();
    presentExternalRequests.push(url.href);
    return route.abort();
  });
  presentPage.on('request', request => {
    if (/\/api\/poe2\/(?:status|calculate)/.test(request.url())) presentCalculationRequests.push(request.url());
  });
  presentPage.on('pageerror', error => errors.push(String(error)));
  await presentPage.goto(previewOrigin + '/#character');
  const previewCalculations = presentPage.locator('[aria-label="PoE 2 build calculations"]');
  await previewCalculations.getByText(/Companion independent TypeScript engine/).waitFor();
  await presentPage.close();
  assert.deepEqual(presentCalculationRequests, []);
  assert.deepEqual(presentExternalRequests, []);
  assert.deepEqual(errors, []);
  console.log('PASS preview calculation with staged reference paths present; no automatic reference selection or network access');
} finally {
  await browser?.close();
  if (preview && preview.exitCode === null) {
    preview.kill();
    await Promise.race([new Promise(resolve => preview.once('exit', resolve)), delay(5000)]);
  }
  normal.closeAllConnections();
  await new Promise(resolve => normal.close(resolve));
}
