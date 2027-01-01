import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = JSON.parse(await readFile(resolve(appRoot, 'renderer/src/features/poe2/intelligence/doctor-supported-fixture.json'), 'utf8'));
const buildId = 'protection-qa';
const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: appRoot,
  env: { ...process.env, RENDERER_PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let browser;
let context;
let serverUrl;
let stderr = '';
function waitForServer() {
  return new Promise((resolveReady, reject) => {
    let stdout = '';
    const timeout = setTimeout(() => reject(new Error(`Renderer startup timed out. ${stderr}`)), 15_000);
    server.stdout.on('data', chunk => {
      stdout += chunk.toString();
      const match = stdout.match(/React renderer: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) { clearTimeout(timeout); resolveReady(match[1]); }
    });
    server.stderr.on('data', chunk => { stderr += chunk.toString(); });
    server.on('error', error => { clearTimeout(timeout); reject(error); });
    server.on('exit', code => { clearTimeout(timeout); reject(new Error(`Renderer exited before ready (${code}). ${stderr}`)); });
  });
}

try {
  serverUrl = await waitForServer();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ build, buildId }) => {
    localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(build));
    localStorage.setItem('poe-companion.poe2.lab.v1', JSON.stringify({ schemaVersion: 1, variants: [{
      id: buildId, name: 'Protection QA', build, updatedAt: 1, checkpoints: [], notes: '', milestones: [],
    }] }));
    sessionStorage.setItem('poe-companion.active-variant.v1.poe2', buildId);
    localStorage.setItem('poe-companion.poe2.protected-interactions.v1', JSON.stringify({
      version: 1,
      interactions: [{ id: 'voltaxic-multi-ailment', buildId, title: 'QA interaction', protectedAt: 1 }],
    }));
  }, { build, buildId });
  await page.goto(`${serverUrl}/#character`);
  await page.locator('.app-shell[data-game="poe2"]').waitFor();
  const protection = page.getByRole('region', { name: 'Protected interactions' });
  await protection.waitFor();
  const shortcut = page.getByRole('button', { name: 'Review protected interactions' });
  await shortcut.waitFor();
  await protection.getByRole('button', { name: 'Stop protecting' }).click();
  await protection.getByRole('button', { name: 'Protect this interaction' }).waitFor();
  await shortcut.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 390, height: 844 });
  await protection.getByRole('button', { name: 'Protect this interaction' }).click();
  await protection.getByRole('button', { name: 'Stop protecting' }).waitFor();
  await shortcut.waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Crafting', exact: true }).click();
  await page.locator('.ws-board').waitFor();
  assert.equal(await protection.isVisible(), false, 'Protection controls stay out of the crafting workspace');
  await shortcut.press('Enter');
  await protection.waitFor();
  await protection.locator('button:focus').waitFor();
  assert.equal(await protection.locator('button:focus').innerText(), 'Stop protecting');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.protected-interactions.v1') || 'null'));
  assert.deepEqual(stored.interactions.map(row => [row.id, row.buildId]), [['voltaxic-multi-ailment', buildId]]);
  assert.deepEqual(errors, [], 'Protection toggle caused a browser error');
  console.log(`PASS isolated interaction protection toggle at ${serverUrl}`);
} finally {
  await context?.close();
  await browser?.close();
  server.kill();
}
