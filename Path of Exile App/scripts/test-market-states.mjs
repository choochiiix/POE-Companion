import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from '../crafting-ui/market/store.mjs';
import { categories } from '../crafting-ui/market/ninja.mjs';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { createServer } = await import('node:net');
const probe = createServer();
await new Promise((resolveReady, reject) =>
  probe.once('error', reject).listen(0, '127.0.0.1', resolveReady),
);
const port = probe.address().port;
await new Promise((resolveClose) => probe.close(resolveClose));
const baseUrl = `http://127.0.0.1:${port}`;
const runDir = await mkdtemp(join(tmpdir(), 'poe-market-states-'));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const old = Date.now() - 4 * 60 * 60_000;
const hour = 60 * 60_000;
const primary = 'exalted-orb';
const rates = { 'divine-orb': 120, 'chaos-orb': 4, 'mirror-of-kalandra': 12_000 };

const store = openStore(runDir);
store.set('leagues', [
  { id: 'Test', archived: false },
  { id: 'Archived', archived: true },
]);
store.set('league', 'Test');
store.set('feeds:Test', {
  Currency: { data: old, success: old, checked: old },
});
const currencyItems = [
  { id: 'divine-orb', name: 'Divine Orb', price: 120, volume: 900 },
  { id: 'chaos-orb', name: 'Chaos Orb', price: 4, volume: 1200 },
  { id: 'mirror-of-kalandra', name: 'Mirror of Kalandra', price: 12_000, volume: 40 },
];
for (let index = 0; index < 25; index++) {
  const time = old - 24 * hour + index * hour;
  store.save('Test', 'Currency', {
    items: currencyItems.map((item, itemIndex) => ({
      ...item,
      type: 'Currency',
      baseType: item.name,
      primary,
      volumeUnit: primary,
      trend: [2, 3, 4, 3, 5, 7],
      price: item.price * (0.52 + index / 60),
      time,
      fetched: time,
    })),
    primary,
    rates,
    time,
    fetched: time,
  });
}
store.close();

const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: appRoot,
  env: {
    ...process.env,
    POE_COMPANION_TEST_PORT: String(port),
    RENDERER_PORT: String(port),
    POE_MARKET_DIR: runDir,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
let stderr = '';
try {
  await new Promise((resolveReady, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Renderer startup timed out. ${stderr}`)),
      20_000,
    );
    server.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('React renderer:')) {
        clearTimeout(timer);
        resolveReady();
      }
    });
    server.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    server.on('error', reject);
    server.on('exit', (code) => reject(new Error(`Renderer exited (${code}). ${stderr}`)));
  });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const externalRequests = [];
  const errors = [];
  let expectedDashboardFailure = false;
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const text = message.text();
      if (expectedDashboardFailure && /status of 503/i.test(text)) return;
      errors.push(text);
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (!route.request().url().startsWith(`${baseUrl}/`)) {
      externalRequests.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  const capture = async (name) => {
    if (!process.env.DESIGN_QA_DIR) return;
    await page.screenshot({ path: join(process.env.DESIGN_QA_DIR, 'state-' + name + '.png') });
  };
  await page.goto(`${baseUrl}/#market`, { waitUntil: 'domcontentloaded' });
  if (!(await page.getByRole('heading', { name: /^Market$/i }).count())) {
    await page
      .getByRole('navigation', { name: 'App sections' })
      .getByRole('button', { name: 'Market', exact: true })
      .click();
  }
  await page.getByRole('heading', { name: 'Market', exact: true }).waitFor({ timeout: 12_000 });
  const explorer = page.getByRole('region', { name: 'Market explorer' });
  const watchButton = explorer.getByRole('button', { name: 'Watchlist', exact: true });
  const row = explorer.getByRole('row', { name: 'Open Divine Orb' });
  await row.waitFor({ timeout: 8000 });
  await capture('explorer');
  await watchButton.press('Enter');
  const watch = page.getByRole('region', { name: 'Watchlist' });
  const ranges = watch.getByRole('group', { name: 'Watchlist time range' });
  const chaos = watch.getByRole('button', { name: 'Chaos Orb', exact: true });
  await chaos.waitFor({ timeout: 12_000 });

  assert.match(await page.locator('.market-fresh').innerText(), /Stale/i, 'stale cache is labelled');
  assert.equal(
    await page.getByRole('button', { name: 'Go online', exact: true }).count(),
    1,
    'fixture starts offline without initiating a provider sync',
  );
  assert.equal(await watch.locator('.watch-row').count(), 3, 'fixture has three prices');
  const change = watch.locator('.watch-row').first().locator('td').nth(1);
  assert.equal(await change.innerText(), '—', 'no seven-day baseline');
  await ranges.getByRole('button', { name: '1D', exact: true }).click();
  assert.equal(await change.innerText(), '+76.92%');
  await watch.getByRole('img', { name: /1D price trend · 25 observations/ }).first().waitFor();
  await watch.getByRole('button', { name: 'Change', exact: true }).click();
  assert.equal(await watch.locator('[aria-sort="descending"]').innerText(), 'Change');
  await ranges.getByRole('button', { name: '30D', exact: true }).click();
  assert.equal(await change.innerText(), '—', 'no thirty-day baseline');
  await watch.getByRole('img', { name: /30D price trend/ }).first().waitFor();
  await ranges.getByRole('button', { name: '7D', exact: true }).click();
  await capture('watchlist');

  await chaos.press('Enter');
  assert.equal(await chaos.getAttribute('aria-expanded'), 'true');
  await page.locator('.market-chart-plot svg').first().waitFor({ timeout: 5000 });
  assert.match(
    await page.locator('.market-chart-plot svg').first().getAttribute('aria-label'),
    /Chaos Orb/i,
    'selected benchmark switches the chart item',
  );
  const chartRange = page.getByRole('group', { name: 'Chart time range' });
  await chartRange.getByRole('button', { name: '30D', exact: true }).click();
  assert.equal(
    await chartRange.getByRole('button', { name: '30D', exact: true }).getAttribute('aria-pressed'),
    'true',
    'chart range switching remains active',
  );

  for (const theme of ['carbon', 'ink']) {
    await page.getByRole('button', {name:'Settings', exact:true}).click();
    await page.locator('#interfaceTheme').selectOption(theme);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', {name:'Settings'}).waitFor({state:'hidden'});
    const expand = page.getByRole('button', {name:'Expand chart', exact:true}).first();
    await expand.click();
    const chart = page.locator('dialog.market-chart-dialog[open]');
    await chart.waitFor();
    assert.equal(await chart.evaluate(node => getComputedStyle(node).backdropFilter), 'none');
    await capture(theme + '-chart');
    await page.keyboard.press('Escape');
    await chart.waitFor({state:'hidden'});
    assert.equal(await expand.evaluate(el => el === document.activeElement), true);
  }

  await watch.getByRole('button', { name: /Item details/ }).click();
  await page.getByRole('button', { name: /back to market/i }).click();
  await page.waitForFunction(() => document.activeElement?.matches('.watch-history button') &&
    document.activeElement.textContent.includes('Item details'));
  await chaos.press('Space');
  assert.equal(await chaos.getAttribute('aria-expanded'), 'false');
  await explorer.getByRole('button', { name: 'All categories' }).click();
  await row.waitFor({ timeout: 5000 });
  await row.focus();
  await row.press('Enter');
  await page.getByRole('heading', { name: 'Divine Orb', exact: true }).waitFor();
  await capture('market-detail');
  await page.getByRole('button', { name: /back to market/i }).click();
  await page.waitForFunction(() =>
    document.activeElement?.getAttribute('aria-label')?.includes('Open Divine Orb'),
  );

  const chooseLeague = async (league) => {
    const response = await context.request.post(
      `${baseUrl}/api/market/sync?action=select&league=${encodeURIComponent(league)}`,
      { headers: { Origin: baseUrl, 'X-Market-Control': '1' } },
    );
    assert.equal(response.status(), 200, `fixture league ${league} can be selected`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Market', exact: true }).waitFor();
  };
  await chooseLeague('Archived');
  await explorer.getByText('No cached results').waitFor({ timeout: 8000 });
  await capture('market-empty');
  await watchButton.click();
  await page.locator('.market-empty-card').waitFor({ timeout: 8000 });
  assert.match(await page.locator('.market-empty-card').innerText(), /No cached prices/i);

  await capture('watchlist-empty');
  await chooseLeague('Test');
  await row.waitFor({ timeout: 8000 });
  expectedDashboardFailure = true;
  await page.route('**/api/market/dashboard*', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"fixture"}' }),
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await row.waitFor({ timeout: 8000 });
  await watchButton.click();
  await page
    .getByText(/Market data could not be loaded/i)
    .waitFor({ timeout: 8000 });
  await capture('market-error');
  await page.unroute('**/api/market/dashboard*');
  expectedDashboardFailure = false;

  assert.deepEqual(externalRequests, [], `unexpected external requests: ${externalRequests.join(', ')}`);
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log('PASS Market state QA: stale, offline, missing, request error, focus return and chart switching');
} finally {
  await browser?.close();
  const exited =
    server.exitCode !== null || server.signalCode !== null
      ? Promise.resolve()
      : new Promise((resolveExit) => server.once('exit', resolveExit));
  server.kill();
  await exited;
  await rm(runDir, { recursive: true, force: true });
}
