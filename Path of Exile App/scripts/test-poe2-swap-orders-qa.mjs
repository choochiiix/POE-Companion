import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCatalog } from '../crafting-engine/poe2/engine.ts';
import { createDraft, structuredSnapshot } from '../renderer/src/features/poe2/item-editor/item-bridge.ts';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const read = async path => JSON.parse(await readFile(resolve(appRoot, path), 'utf8'));
const [seed, items, augmentIndex] = await Promise.all([
  read('renderer/src/features/poe2/intelligence/doctor-supported-fixture.json'),
  read('renderer/public/poe2/items/items.json'), read('renderer/public/poe2/augments/index.json'),
]);
const catalog = parseCatalog(items);
const itemData = { catalog, uniques: items.uniques, augments: augmentIndex.entries };
function exact(baseName, modifiers) {
  const base = catalog.bases.find(row => row.name === baseName);
  assert.ok(base, `Missing pinned ${baseName} base`);
  return structuredSnapshot(itemData, { ...createDraft(itemData, base.id, 82), modifiers }).item;
}
const current = {
  ...seed,
  equipment: {
    ...seed.equipment,
    boots: exact('Rough Greaves', [
      { id: 'IncreasedLife7', values: { base_maximum_life: 110 } },
      { id: 'Strength7', values: { additional_strength: 30 } },
      { id: 'FireResist6', values: { 'base_fire_damage_resistance_%': 35 } },
    ]),
    'ring-two': exact('Iron Ring', [
      { id: 'IncreasedLife7', values: { base_maximum_life: 110 } },
      { id: 'Strength7', values: { additional_strength: 30 } },
      { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 35 } },
    ]),
  },
};
const target = {
  ...current,
  equipment: {
    ...current.equipment,
    boots: exact('Rough Greaves', [
      { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
      { id: 'Strength7', values: { additional_strength: 28 } },
      { id: 'FireResist6', values: { 'base_fire_damage_resistance_%': 35 } },
      { id: 'ColdResist1', values: { 'base_cold_damage_resistance_%': 6 } },
    ]),
    'ring-two': exact('Iron Ring', [
      { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
      { id: 'Strength7', values: { additional_strength: 28 } },
      { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 31 } },
    ]),
  },
};
const buildId = 'swap-order-current';
const targetId = 'swap-order-target';
const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: appRoot, env: { ...process.env, RENDERER_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
let context;
let stderr = '';
function waitForServer() {
  return new Promise((ready, reject) => {
    let stdout = '';
    const timer = setTimeout(() => reject(new Error(`Renderer startup timed out. ${stderr}`)), 15_000);
    server.stdout.on('data', chunk => {
      stdout += chunk.toString();
      const match = stdout.match(/React renderer: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) { clearTimeout(timer); ready(match[1]); }
    });
    server.stderr.on('data', chunk => { stderr += chunk.toString(); });
    server.on('error', error => { clearTimeout(timer); reject(error); });
    server.on('exit', code => { clearTimeout(timer); reject(new Error(`Renderer exited (${code}). ${stderr}`)); });
  });
}

try {
  const serverUrl = await waitForServer();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ current, target, buildId, targetId }) => {
    localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(current));
    localStorage.setItem('poe-companion.poe2.lab.v1', JSON.stringify({ schemaVersion: 1, variants: [
      { id: buildId, name: 'Current QA', build: current, updatedAt: 1, checkpoints: [], notes: '', milestones: [] },
      { id: targetId, name: 'Target QA', build: target, updatedAt: 2, checkpoints: [], notes: '', milestones: [] },
    ] }));
    sessionStorage.setItem('poe-companion.active-variant.v1.poe2', buildId);
    localStorage.setItem('poe-companion.targets.v1.poe2', JSON.stringify([[buildId, targetId]]));
  }, { current, target, buildId, targetId });
  await page.goto(`${serverUrl}/#stats`);
  await page.getByLabel('Campaign resistance penalty (%)').fill('-30');
  await page.goto(`${serverUrl}/#studio`);
  await page.getByRole('button', { name: /Target build/ }).click();
  await page.getByRole('button', { name: 'Swap order' }).click();
  const explanation = page.locator('.swap-order-explanation');
  await explanation.waitFor();
  const text = await explanation.innerText();
  assert.match(text, /[Ee]quipping (?:Rare )?Iron Ring first leaves (?:Cold resistance at 71%|it at 71%)/);
  assert.match(text, /[Ee]quipping (?:Rare )?Rough Greaves first leaves (?:Cold resistance at 75%|it at 75%)/);
  assert.match(text, /Both orders finish at 3080 Life and 77% Cold before the 75% cap \(75% effective\)/);
  const earlier = page.getByRole('button', { name: 'Move Second Ring earlier' });
  const later = page.getByRole('button', { name: 'Move Boots later' });
  if (await earlier.isVisible()) await earlier.click();
  if (await later.isVisible()) await later.click();
  assert.match(await explanation.innerText(), /Both orders finish at 3080 Life/);
  await page.getByText('Why did Life and Cold change?').click();
  const change = page.getByText('Explain life change').first();
  await change.click();
  await page.locator('details.metric-change[open]').getByText(/Direct flat change.*net \+6/).first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await explanation.isVisible(), true);
  assert.deepEqual(errors, [], 'Swap order walkthrough raised browser errors');
  console.log(`PASS isolated +31 swap-order UI walkthrough at ${serverUrl}`);
} finally {
  await context?.close();
  await browser?.close();
  server.kill();
}
