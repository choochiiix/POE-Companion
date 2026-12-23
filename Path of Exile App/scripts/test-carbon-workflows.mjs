import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
// The desktop's node launcher reports a virtual process.execPath that child_process cannot open.
const server = spawn('node', ['renderer/server.mjs'], {
  cwd: appRoot,
  env: { ...process.env, RENDERER_PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let browser;
let context;
let stderr = '';
let serverUrl;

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
    server.on('exit', code => {
      clearTimeout(timeout);
      reject(new Error(`Renderer exited before becoming ready (${code}). ${stderr}`));
    });
  });
}

async function chooseCurrency(page, name) {
  const search = page.getByRole('searchbox', { name: 'Search crafting items and effects' });
  await search.fill(name);
  const choice = page.getByRole('button', { name: new RegExp(`^${name} ·`), exact: false });
  await choice.waitFor({ state: 'visible' });
  await choice.click();
  await page.getByRole('heading', { name, exact: true }).waitFor({ state: 'visible' });
  return page.locator('.ws-apply');
}

async function waitForSessionStep(page, step) {
  await page.waitForFunction(expected => {
    const active = document.querySelector('nav[aria-label="Crafting sessions"] button[aria-pressed="true"]');
    return active?.getAttribute('aria-label')?.includes(`step ${expected}`);
  }, step);
}

try {
  serverUrl = await waitForServer();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const pageErrors = [];
  const externalRequests = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await context.route('**/*', async route => {
    if (route.request().url().startsWith(`${serverUrl}/`)) return route.continue();
    externalRequests.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe2')));
  await page.goto(`${serverUrl}/#crafting`);
  await page.locator('.app-shell[data-game="poe2"]').waitFor();
  const workshop = page.locator('.poe2-page[data-page="crafting"]');
  await workshop.getByRole('heading', { name: 'Crafting Workshop' }).waitFor({ timeout: 15_000 });
  await page.getByRole('status').filter({ hasText: /In memory|Offline|seeded/ }).first().waitFor({ timeout: 15_000 });

  // Rejected actions must expose a reason and leave the item step unchanged.
  const blockedApply = await chooseCurrency(workshop, 'Orb of Transmutation');
  assert.equal(await blockedApply.getAttribute('aria-disabled'), 'true', 'invalid action is marked unavailable');
  const reason = await workshop.locator('#ws-current-reason').innerText();
  assert.match(reason, /unavailable|requires|cannot|only|normal|magic|rare/i, 'invalid action explains its blocker');
  await blockedApply.click({ force: true });
  await waitForSessionStep(page, 0);

  // A random craft survives undo and redo with the same restored RNG result.
  const annulment = await chooseCurrency(workshop, 'Orb of Annulment');
  assert.equal(await annulment.getAttribute('aria-disabled'), 'false', 'Orb of Annulment is applicable');
  await annulment.click();
  await waitForSessionStep(page, 1);
  const afterCraft = await workshop.locator('.poe2-craft-item').innerText();
  await workshop.getByRole('button', { name: 'Undo last action' }).click();
  await waitForSessionStep(page, 0);
  await workshop.getByRole('button', { name: 'Redo last action' }).click();
  await waitForSessionStep(page, 1);
  assert.equal(await workshop.locator('.poe2-craft-item').innerText(), afterCraft,
    'redo restores the exact crafted result');

  // The seeded starter belt supports a complete Well of Souls interaction.
  const collarbone = await chooseCurrency(workshop, 'Preserved Collarbone');
  assert.equal(await collarbone.getAttribute('aria-disabled'), 'false');
  await collarbone.click();
  await waitForSessionStep(page, 2);
  await workshop.getByRole('button', { name: 'Reveal at Well of Souls' }).click();
  const well = page.getByRole('dialog', { name: 'Well of Souls' });
  await well.waitFor({ state: 'visible' });
  const offers = well.locator('input[type="radio"]');
  assert.ok(await offers.count() > 1, 'Well of Souls shows multiple modifier offers');
  await offers.first().check();
  const confirm = well.getByRole('button', { name: 'Confirm choice' });
  assert.equal(await confirm.isEnabled(), true, 'Well confirmation enables after choosing an offer');
  await confirm.click();
  await well.waitFor({ state: 'hidden' });
  await waitForSessionStep(page, 4);
  assert.equal(await workshop.getByRole('button', { name: /Reopen Well of Souls/ }).count(), 0,
    'completed choice clears the pending Well state');

  // History can inspect a checkpoint and fork it into an independent session.
  await workshop.getByRole('button', { name: /History ·/ }).click();
  const history = page.getByRole('dialog', { name: 'History' });
  await history.waitFor({ state: 'visible' });
  const stepButtons = history.getByRole('button').filter({ hasText: 'Orb of Annulment' });
  assert.ok(await stepButtons.count() > 0, 'history includes the real craft');
  await history.getByRole('button', { name: 'Fork checkpoint' }).click();
  await waitForSessionStep(page, 4);
  assert.equal(await page.locator('nav[aria-label="Crafting sessions"] button').count(), 2,
    'fork creates a second session');
  assert.match(await page.locator('nav[aria-label="Crafting sessions"] button[aria-pressed="true"]')
    .getAttribute('aria-label'), /branch 4/i);

  // Route, game, and appearance changes must keep the active workshop branch intact.
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Theorycrafting', exact: true }).click();
  await page.locator('.app-shell[data-route="theorycrafting"]').waitFor();
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Crafting', exact: true }).click();
  await page.locator('.app-shell[data-route="crafting"]').waitFor();
  await waitForSessionStep(page, 4);

  const gameSwitch = page.getByRole('group', { name: 'Game workspace' });
  await gameSwitch.getByRole('button', { name: 'PoE1', exact: true }).click();
  await page.locator('.app-shell[data-game="poe1"]').waitFor();
  await gameSwitch.getByRole('button', { name: 'PoE2', exact: true }).click();
  await page.locator('.app-shell[data-game="poe2"][data-route="crafting"]').waitFor();
  await waitForSessionStep(page, 4);

  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.waitFor({ state: 'visible' });
  const interfaceTheme = settings.getByLabel('Interface theme', { exact: true });
  const initialTheme = await interfaceTheme.inputValue();
  await interfaceTheme.selectOption(initialTheme === 'carbon' ? 'ink' : 'carbon');
  await page.waitForFunction(() => document.documentElement.dataset.interface ===
    document.querySelector('#interfaceTheme')?.value);
  await settings.getByRole('button', { name: 'Close dialog' }).click();
  await waitForSessionStep(page, 4);
  await workshop.getByRole('button', { name: /History ·/ }).click();
  const preservedHistory = page.getByRole('dialog', { name: 'History' });
  await preservedHistory.waitFor({ state: 'visible' });
  assert.ok(await preservedHistory.getByRole('button').filter({ hasText: 'Orb of Annulment' }).count() > 0,
    'craft history survives route, game, and theme changes');

  assert.deepEqual(pageErrors, [], 'workflows produce no page errors');
  assert.deepEqual(externalRequests, [], 'all browser requests stay on the local renderer');
  console.log('Carbon workflow QA passed: blocked action, Well of Souls, seeded undo/redo, history fork, route/game/theme preservation.');
} finally {
  await context?.close();
  await browser?.close();
  server.kill();
  await delay(50);
}
