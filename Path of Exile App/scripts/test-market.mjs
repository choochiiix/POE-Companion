import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHistory } from '../crafting-ui/market/ggg.mjs';
import { openStore } from '../crafting-ui/market/store.mjs';
import { exchangeFixture, stashFixture } from '../crafting-ui/market/fixtures.mjs';
import { categories, normalize } from '../crafting-ui/market/ninja.mjs';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { createServer } = await import('node:net');
const probe = createServer();
await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const baseUrl = `http://127.0.0.1:${port}`;
const runDir = await mkdtemp(join(tmpdir(), 'poe-market-qa-'));
const shots = join(runDir, 'screenshots');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const currencyCatalog = JSON.parse(
  await readFile(join(appRoot, 'renderer/public/poe2/currency/catalog.json'), 'utf8'),
);
const localArt = new Map(
  currencyCatalog.currencies.map((item) => [item.name.toLowerCase(), item.icon]),
);

await mkdir(runDir, { recursive: true });
await mkdir(shots, { recursive: true });
const store = openStore(runDir);
store.set('leagues', [
  { id: 'Test', archived: false },
  { id: 'Archived', archived: true },
]);
store.save('Archived', 'Currency', {
  time: Date.now(),
  primary: 'exalted-orb',
  items: [],
  rates: {},
});
store.set('feeds:Archived', { Currency: { success: Date.now(), empty: true } });
store.set('league', 'Test');
store.set(
  'feeds:Test',
  Object.fromEntries(
    categories.map(({ type }) => [
      type,
      {
        data: Date.now(),
        success: Date.now(),
        checked: Date.now(),
      },
    ]),
  ),
);
const now = Date.now();
const fixtureRates = {
  'exalted-orb': 1,
  'divine-orb': 120,
  'chaos-orb': 4,
  'mirror-of-kalandra': 12_000,
};
for (const category of categories) {
  const raw = category.feed === 'exchange' ? exchangeFixture : stashFixture;
  const normalized = normalize(raw, category.type, now, now);
  let items = normalized.items.map((item, index) => ({
    ...item,
    id:
      category.type === 'Currency'
        ? ['divine-orb', 'chaos-orb', 'mirror-of-kalandra'][index] || item.id
        : `${category.type}:${item.id}`,
    name:
      category.type === 'Currency'
        ? ['Divine Orb', 'Chaos Orb', 'Mirror of Kalandra'][index] || item.name
        : `${category.label} QA Item`,
    baseType: category.label,
    price: category.type === 'Currency' ? [120, 4, 12_000][index] || 7 : 7,
    volume: category.feed === 'exchange' ? 700 + index : undefined,
    listings: category.feed === 'stash' ? 9 : undefined,
    primary: 'exalted-orb',
    volumeUnit: 'exalted-orb',
    trend: [2, 3, 4, 3, 5, 7],
  }));
  if (category.type === 'Currency') {
    items = ['divine-orb', 'chaos-orb', 'mirror-of-kalandra', 'exalted-orb'].map((id, index) => ({
      ...(normalized.items[0] || {}),
      id,
      type: category.type,
      name: ['Divine Orb', 'Chaos Orb', 'Mirror of Kalandra', 'Exalted Orb'][index],
      price: [120, 4, 12_000, 1][index],
      primary: 'exalted-orb',
      volume: [900, 1200, 40, 800][index],
      volumeUnit: 'exalted-orb',
      // Mirror has no feed image. Explorer can still resolve its exact name from the offline catalog.
      art: id === 'mirror-of-kalandra' ? undefined : localArt.get(id.replaceAll('-', ' ')),
      trend: [2, 3, 4, 3, 5, 7],
      time: now,
      fetched: now,
    }));
  }
  if (!items.length)
    items.push({
      id: category.type === 'Currency' ? 'divine-orb' : `${category.type}:fixture`,
      type: category.type,
      name: `${category.label} QA Item`,
      baseType: category.label,
      price: 7,
      primary: 'exalted-orb',
      volume: category.feed === 'exchange' ? 700 : undefined,
      volumeUnit: 'exalted-orb',
      listings: category.feed === 'stash' ? 9 : undefined,
      trend: [2, 3, 4, 3, 5, 7],
      time: now,
      fetched: now,
    });
  const anchor = now - 7 * 86_400_000;
  const hourly = 3_600_000;
  const priceAt = (item, index, hour) => {
    if (category.type !== 'Currency') return item.price * (hour ? 0.52 + hour / 60 : 0.5);
    const slope = [0.04, -0.03, 0.02, 0][index];
    const movement = Math.sin(hour / 7 + index) * 0.008 + Math.sin(hour / 2) * 0.003;
    return item.price * (1 - slope * (1 - hour / 168) + movement);
  };
  store.save('Test', category.type, {
    items: items.map((item, index) => ({
      ...item,
      price: priceAt(item, index, 0),
      time: anchor,
      fetched: anchor,
    })),
    primary: 'exalted-orb',
    rates: fixtureRates,
    time: anchor,
    fetched: anchor,
  });
  // Give the watchlist a full week of currency observations, with both gains and losses.
  // Other categories retain a large gap so the trend cannot interpolate through it.
  const lastHour = category.type === 'Currency' ? 167 : 24;
  for (let hour = 1; hour <= lastHour; hour++) {
    const time = anchor + hour * hourly;
    const points = items.map((item, index) => ({
      ...item,
      price: priceAt(item, index, hour),
      time,
      fetched: time,
    }));
    store.save('Test', category.type, {
      items: points,
      primary: 'exalted-orb',
      rates: fixtureRates,
      time,
      fetched: time,
    });
  }
  store.save('Test', category.type, {
    items,
    primary: 'exalted-orb',
    rates: fixtureRates,
    time: now,
    fetched: now,
  });
}
const bulk = Array.from({ length: 5000 }, (_, i) => ({
  type: 'UniqueWeapons',
  id: 'bulk-' + i,
  name: 'Sample ' + i,
  price: i + 1,
  listings: i,
  primary: 'exalted-orb',
}));
store.save('Scale', 'UniqueWeapons', { time: now, primary: 'exalted-orb', items: bulk, rates: {} });
const started = performance.now();
const sample = store.overview({ league: 'Scale', quote: 'exalted-orb', limit: '100' });
assert.equal(sample.total, 5000);
assert.equal(sample.items.length, 100);
console.log('5000-item SQLite query, ms', Math.round(performance.now() - started));
const history = openHistory(store.db);
const pair = [
  'Metadata/Items/Currency/CurrencyModValues',
  'Metadata/Items/Currency/CurrencyAddModToRare',
];
for (let i = 24; i >= 0; i--)
  history.ingest(
    {
      next_change_id: (Math.floor(now / 3600000) - i) * 3600,
      markets: [
        {
          league: 'Test',
          market_id: pair.join('|'),
          market_pair: pair,
          volume_traded: { [pair[0]]: 1, [pair[1]]: 100 + i },
        },
      ],
    },
    now,
  );
console.log(
  'Synthetic GGG coverage',
  new Date(history.status().first).toISOString(),
  new Date(history.status().last).toISOString(),
);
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
    const ready = () => {
      clearTimeout(timer);
      resolveReady();
    };
    server.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('React renderer:')) ready();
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
  const errors = [];
  const externalRequests = [];
  let marketRequests = 0;
  let dashboardRequests = 0;
  page.on('request', (r) => {
    if (r.url().includes('/api/market/')) marketRequests++;
    if (r.url().includes('/api/market/dashboard')) dashboardRequests++;
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (!route.request().url().startsWith(`${baseUrl}/`)) {
      externalRequests.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(`${baseUrl}/#market`, { waitUntil: 'domcontentloaded' });
  try {
    await page
      .getByRole('heading', { name: /market/i })
      .first()
      .waitFor({ timeout: 15_000 });
  } catch {
    throw new Error(
      `Market route did not render. URL=${page.url()} BODY=${(await page.locator('body').innerText()).slice(0, 1200)}`,
    );
  }
  await page
    .locator('.market-sources summary')
    .filter({ hasText: '24/24 categories' })
    .waitFor({ timeout: 5000 });
  assert.match(
    await page.locator('.market-sources summary').innerText(),
    /Offline.*24\/24 categories/,
  );
  const explorer = page.getByRole('region', { name: 'Market explorer' });
  const browse = page.getByRole('navigation', { name: 'Browse', exact: true });
  const watchButton = explorer.getByRole('button', { name: 'Watchlist', exact: true });
  const watchlist = explorer.getByRole('table', { name: 'Market watchlist' });
  async function checkLanding() {
    await explorer.getByRole('row', { name: 'Open Divine Orb' }).waitFor({ timeout: 10_000 });
    assert.doesNotMatch(await browse.innerText(), /\bBrowse\b/i);
    assert.equal(await browse.getByRole('button').first().innerText(), 'Explorer');
    assert.deepEqual(
      await browse
        .getByRole('button')
        .allTextContents()
        .then((labels) => labels.map((label) => label.replace(/\d+$/, ''))),
      ['Explorer', 'Compare', 'Converter'],
    );
    assert.equal(await page.getByRole('button', { name: /Add .* to shopping basket/i }).count(), 0);
    assert.equal(await browse.getByRole('button', { pressed: true }).innerText(), 'Explorer');
    assert.equal(await page.locator('.market-tabs').getByText('Overview').count(), 0);
    assert.equal(await watchlist.count(), 0);
  }
  await checkLanding();
  const categorySearch = explorer.getByRole('searchbox', { name: 'Find category' });
  await explorer.getByRole('button', { name: 'All categories', exact: true }).press('Shift+Tab');
  assert.ok(await categorySearch.evaluate(input => {
    const style = getComputedStyle(input);
    return input.matches(':focus-visible') && style.outlineStyle !== 'none' &&
      parseFloat(style.outlineWidth) >= 2;
  }), 'Category search needs a visible keyboard focus indicator');
  const rates = explorer.getByRole('region', { name: 'Quick exchange' });
  const amount = (orb) => rates.getByRole('textbox', { name: orb + ' Orb amount' });
  await rates.waitFor();
  assert.equal(await amount('Divine').inputValue(), '1');
  assert.equal(await amount('Chaos').inputValue(), '30');
  assert.equal(await amount('Exalted').inputValue(), '120');
  await amount('Exalted').fill('60');
  assert.equal(await amount('Divine').inputValue(), '0.5');
  assert.equal(await amount('Chaos').inputValue(), '15');
  // A single Exalted produces a long fraction that must fit without scrolling.
  await amount('Exalted').fill('1');
  assert.equal(await amount('Divine').inputValue(), '0.00833333');
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 1150, height: 768 });
  const root = page.locator('html');
  const textSize = await root.getAttribute('data-text-size');
  await root.evaluate((html) => { html.dataset.textSize = 'large'; });
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await amount('Divine').evaluate((input) => input.scrollWidth <= input.clientWidth),
    'Quick exchange clips the Divine fraction with Large text',
  );
  await root.evaluate((html, size) => {
    if (size === null) delete html.dataset.textSize;
    else html.dataset.textSize = size;
  }, textSize);
  await page.setViewportSize(viewport);
  await amount('Chaos').fill('0');
  await rates.getByRole('alert').waitFor();
  assert.equal(await amount('Divine').inputValue(), '');
  for (const text of ['1,5', '1e309', '-1', '1.2.3']) {
    await amount('Divine').fill('');
    await amount('Divine').pressSequentially(text);
    await amount('Divine').press('Tab');
    assert.equal(await amount('Divine').inputValue(), text);
    assert.equal(await amount('Divine').getAttribute('aria-invalid'), 'true');
    assert.equal(await amount('Chaos').inputValue(), '');
    assert.equal(await amount('Exalted').inputValue(), '');
  }
  await amount('Divine').fill('1.5');
  assert.equal(await amount('Chaos').inputValue(), '45');
  assert.equal(await amount('Exalted').inputValue(), '180');
  assert.match(await rates.getByRole('status').innerText(), /Chaos Orb 45, Exalted Orb 180/);
  await amount('Divine').fill('1');
  assert.equal(await rates.getByRole('alert').count(), 0);
  const mirror = explorer.getByRole('row', { name: 'Open Mirror of Kalandra' }).locator('img');
  await mirror.waitFor();
  assert.equal(await mirror.getAttribute('src'), localArt.get('mirror of kalandra'));
  const denomination = page.getByLabel('Denomination', { exact: true });
  const divineRow = explorer.getByRole('row', { name: 'Open Divine Orb' });
  const divinePrice = divineRow.locator('.market-price-trigger');
  const quoteTip = page.locator('.market-quote-tip');
  async function checkTip(divineValue, chaosValue) {
    await quoteTip.waitFor({ timeout: 4000 });
    for (const [orb, value] of [
      ['divine', divineValue],
      ['chaos', chaosValue],
    ]) {
      const equivalent = quoteTip.locator('[data-orb="' + orb + '"] strong').first();
      assert.equal(await equivalent.innerText(), value);
    }
    await page.keyboard.press('Escape');
    await quoteTip.waitFor({ state: 'hidden' });
  }
  assert.equal(await denomination.inputValue(), '');
  await divinePrice.filter({ hasText: '120 Exalted Orb' }).waitFor();
  await divinePrice.hover();
  await checkTip('1', '30');
  await page.mouse.move(1, 1);
  await divinePrice.focus();
  await checkTip('1', '30');
  await denomination.selectOption('chaos-orb');
  await divinePrice.filter({ hasText: '30 Chaos Orb' }).waitFor();
  await denomination.selectOption('exalted-orb');
  await divinePrice.filter({ hasText: '120 Exalted Orb' }).waitFor();
  await divinePrice.hover();
  await checkTip('1', '30');
  await denomination.selectOption('');
  // Sparse reports should be legible without inventing a continuous price curve.
  const sparsePath = '**/api/market/series?**';
  const sparseSeries = async route => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get('id') !== 'chaos-orb') return route.fallback();
    const points = [2, 3, 4].map((value, index) => ({
      time: now - (2 - index) * 45 * 3_600_000,
      value,
      activity: 600 * index,
    }));
    return route.fulfill({
      json: {
        source: 'poe.ninja snapshots',
        unit: 'exalted-orb',
        activityUnit: 'exalted-orb',
        step: 3_600_000,
        points: points.filter(p => p.time >= Number(query.get('from'))),
      },
    });
  };
  await page.route(sparsePath, sparseSeries);
  const chaosRow = explorer.getByRole('row', {name: 'Open Chaos Orb'});
  await chaosRow.press('Enter');
  const detail = page.locator('.market-detail');
  const snapshots = detail.locator('.market-snapshots li');
  await snapshots.nth(2).waitFor();
  assert.equal(await snapshots.count(), 3);
  assert.equal(await detail.locator('.market-chart-plot').count(), 0);
  assert.match(await detail.locator('.market-current-rate button').innerText(), /4\s*Exalted Orb/);
  assert.equal(await snapshots.last().locator('b').innerText(), '+33.3%');
  const quick = detail.getByRole('group', {name:'Quick quantities'});
  await quick.getByRole('button', {name:'10',exact:true}).click();
  const exchange = detail.getByRole('region', {name:'Exchange value'});
  assert.equal(await exchange.locator('dd').first().innerText(), '40');
  await exchange.getByRole('spinbutton').fill('0');
  assert.equal(await exchange.getByRole('alert').count(), 1);
  await exchange.getByRole('spinbutton').fill('15');
  assert.equal(await exchange.locator('dd').first().innerText(), '60');
  await detail.getByRole('button',{name:'24H',exact:true}).click();
  await detail.getByText('One observation', {exact:true}).waitFor();
  await detail.getByRole('button',{name:'Volume',exact:true}).click();
  await snapshots.locator('strong').filter({hasText:'1,200'}).waitFor();
  await detail.getByRole('button',{name:/back to market/i}).click();
  await page.unroute(sparsePath, sparseSeries);
  const pin = divineRow.locator('.quote-actions button').first();
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'), 'true');
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'), 'false');
  const history = divineRow.getByRole('button', { name: 'Price history for Divine Orb' });
  await history.click();
  const chart = explorer.locator('.quote-history');
  await chart.locator('.market-chart-plot svg').waitFor();
  const samples = chart.locator('.market-chart-stats b').last();
  assert.equal(await samples.innerText(), '169');
  await chart.getByRole('button', { name: 'Zoom in' }).click();
  assert.equal(await samples.innerText(), '85');
  await chart.getByRole('button', { name: 'Reset zoom' }).click();
  assert.equal(await samples.innerText(), '169');
  await history.click();
  assert.equal(dashboardRequests, 0, 'landing on Explorer skips the dashboard request');
  await watchButton.click();
  await watchlist.waitFor({ timeout: 10_000 });
  assert.equal(await page.getByRole('heading', { name: 'League snapshot' }).count(), 0);
  assert.equal(await watchlist.locator('.watch-row').count(), 5);
  for (const name of ['Chaos Orb', 'Divine Orb', 'Mirror of Kalandra']) {
    await watchlist.getByRole('button', { name, exact: true }).waitFor();
  }
  await watchlist.getByRole('button', { name: 'Price', exact: true }).click();
  assert.match(await watchlist.locator('.watch-row').first().innerText(), /Mirror of Kalandra/);
  await watchlist.getByRole('button', { name: 'Price', exact: true }).click();
  assert.match(await watchlist.locator('.watch-row').first().innerText(), /Chaos Orb/);
  await watchlist.getByRole('button', { name: 'Item', exact: true }).click();
  assert.equal(await watchlist.locator('[aria-sort="ascending"]').innerText(), 'Item');
  const divine = watchlist.getByRole('row', { name: /^Divine Orb/ });
  await divine.getByRole('img', { name: /7D price trend · 169 observations/ }).waitFor();
  assert.match(await divine.locator('td').nth(1).innerText(), /^\+/);
  const chaos = watchlist.getByRole('row', { name: /^Chaos Orb/ });
  assert.match(await chaos.locator('td').nth(1).innerText(), /^-/);
  const sparse = watchlist.getByRole('row', { name: /QA Item/ }).first();
  assert.match(await sparse.locator('.watch-trend path').getAttribute('d'), / M /);
  const ranges = page.getByRole('group', { name: 'Watchlist time range' });
  await ranges.getByRole('button', { name: '1D' }).click();
  await divine.getByRole('img', { name: /1D price trend · 25 observations/ }).waitFor();
  assert.equal(
    await sparse.locator('.watch-trend').count(),
    0,
    'one observation cannot form a trend',
  );
  await ranges.getByRole('button', { name: '30D' }).click();
  assert.equal(await divine.locator('td').nth(1).innerText(), '—', 'no monthly baseline');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await checkLanding();
  await watchButton.click();
  await watchlist.locator('.watch-trend').first().waitFor({ timeout: 10_000 });

  for (const width of [1440, 1100, 900, 768, 390]) {
    await page.setViewportSize({ width, height: 960 });
    await page.screenshot({ path: join(shots, `market-watchlist-${width}.png`), fullPage: true });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Market overflows at ${width}px`,
    );
    assert.ok(await watchlist.evaluate((table) => table.scrollWidth <= table.clientWidth + 1));
  }
  console.log(`Watchlist screenshots: ${shots}`);

  const categoryCount = categories.length;
  const search = page.getByRole('searchbox', { name: 'Search market', exact: true });
  await page.setViewportSize({ width: 1440, height: 960 });
  await divine.getByRole('button', { name: 'Divine Orb', exact: true }).click();
  await watchlist.getByRole('button', { name: /Item details/ }).click();
  await page.getByRole('button', { name: 'Pin to comparison' }).click();
  await page.getByRole('button', { name: 'Remove Divine Orb' }).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await checkLanding();
  await watchButton.click();
  const pinned = watchlist.getByRole('button', { name: 'Divine Orb, pinned', exact: true });
  await pinned.waitFor();
  await divine.locator('.watch-trend').waitFor();
  assert.equal(await divine.count(), 1, 'a pinned benchmark appears once after reload');
  await page.getByLabel('Denomination', { exact: true }).selectOption('divine-orb');
  await watchlist
    .getByRole('img', { name: /observations in Divine Orb/ })
    .first()
    .waitFor();
  assert.equal(
    await chaos.locator('td').first().innerText(),
    '<' + new Intl.NumberFormat().format(0.1),
  );
  await chaos.locator('.market-price-trigger').hover();
  await checkTip('<' + new Intl.NumberFormat().format(0.1), '1');
  await page.getByLabel('Denomination', { exact: true }).selectOption('exalted-orb');
  await watchlist
    .getByRole('img', { name: /observations in Exalted Orb/ })
    .first()
    .waitFor();
  const searchStart = performance.now();
  await search.fill('QA Item');
  await page
    .locator('.market-results-summary')
    .filter({ hasText: '23 matching' })
    .waitFor({ timeout: 5000 });
  console.log(
    'Cross-category search to rendered results, ms',
    Math.round(performance.now() - searchStart),
  );
  assert.equal(await watchlist.count(), 0);
  await search.fill('');
  await pinned.waitFor();
  await explorer.getByRole('button', { name: 'All categories' }).click();
  assert.equal(await explorer.locator('.market-change-unit').count(), 0);
  await denomination.selectOption('');
  await explorer.getByText('7-day changes measured in Exalted Orb', { exact: true }).waitFor();
  await explorer.getByRole('button', { name: '7 days', exact: true }).click();
  await explorer.locator('th[aria-sort="descending"]').filter({ hasText: '7 days' }).waitFor();
  await explorer.getByText('More filters').click();
  assert.equal(await explorer.getByLabel('Sort by').inputValue(), 'change');
  const direction = explorer.getByRole('combobox', { name: 'Change', exact: true });
  await direction.selectOption('up');
  await explorer.getByRole('row', { name: 'Open Divine Orb' }).waitFor();
  assert.equal(await explorer.getByRole('row', { name: 'Open Chaos Orb' }).count(), 0);
  await direction.selectOption('down');
  await explorer.getByRole('row', { name: 'Open Chaos Orb' }).waitFor();
  assert.equal(await explorer.getByRole('row', { name: 'Open Divine Orb' }).count(), 0);
  await explorer.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await explorer.getByText('More filters').click();
  for (const category of categories) {
    const categoryButton = page
      .getByRole('navigation', { name: 'Market categories' })
      .getByRole('button')
      .filter({ hasText: category.label })
      .first();
    await categoryButton.waitFor({ timeout: 3000 });
    await categoryButton.click();
    await page.waitForTimeout(80);
    const rowName = category.type === 'Currency' ? 'Divine Orb' : `${category.label} QA Item`;
    const row = page.getByRole('row', { name: new RegExp(rowName, 'i') }).first();
    await row.waitFor({ timeout: 8000 });
    const rowText = await row.innerText();
    assert.match(rowText, /\d/, `${category.type} row includes a price`);
    assert.match(
      rowText,
      category.feed === 'exchange' ? /exalted[ -]orb/i : /listings/i,
      `${category.type} row shows its activity unit`,
    );
    if (category === categories[0]) {
      await row.focus();
      await row.press('Enter');
    } else await row.click();
    await page
      .getByRole('heading', { name: new RegExp(rowName, 'i') })
      .first()
      .waitFor({ timeout: 3000 });
    if (category === categories[0]) {
      await page.getByRole('button', { name: 'GGG history' }).click();
      await page
        .locator('.market-detail .market-chart-stats')
        .filter({ hasText: '25' })
        .waitFor({ timeout: 4000 });
      await page.getByRole('button', { name: 'Zoom in' }).click();
      await page.getByRole('button', { name: 'Pan chart left' }).click();
      await page.locator('.market-detail .market-chart-plot svg').first().press('ArrowRight');
      await page.locator('.market-detail .market-chart-tooltip').first().waitFor({ timeout: 4000 });
      await page.getByRole('button', { name: 'Expand chart', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: /expanded/i });
      await dialog.waitFor({ state: 'visible' });
      await dialog.getByRole('button', { name: 'Close chart', exact: true }).click();
      await page.getByRole('button', { name: 'Reset zoom', exact: true }).click();
    }
    let rangeChanged = false;
    for (const range of ['24H', '1D', '7D', '30D']) {
      const control = page.getByRole('button', { name: range, exact: true }).first();
      if (await control.count()) {
        await control.click();
        rangeChanged = true;
        break;
      }
    }
    assert.ok(rangeChanged, `chart range controls available for ${category.type}`);
    await page.getByRole('button', { name: /back to market/i }).click();
    if (category === categories[0]) {
      await page.waitForFunction(() =>
        document.activeElement?.getAttribute('aria-label')?.includes('Open Divine Orb'),
      );
    }
  }
  assert.equal(categoryCount, 24, 'fixture contract covers all market categories');
  await page.getByRole('button', { name: 'Converter', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Amount 1', exact: true }).waitFor({ timeout: 5000 });
  await page.getByText(/Converted total/).waitFor();
  await page.getByRole('spinbutton', { name: 'Amount 1', exact: true }).fill('3');
  await page.getByRole('button', { name: /add source currency/i }).click();
  await page.getByRole('spinbutton', { name: 'Amount 2', exact: true }).fill('2');
  await page.getByRole('button', { name: /swap first source and target/i }).click();

  await page.getByRole('button', { name: 'Converter', exact: true }).click();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 });
    await page.screenshot({ path: join(shots, `market-converter-${width}.png`), fullPage: true });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Converter overflows at ${width}px`,
    );
  }
  const chooseLeague = async (league) => {
    const result = await context.request.post(
      baseUrl + '/api/market/sync?action=select&league=' + league,
      { headers: { Origin: baseUrl, 'X-Market-Control': '1' } },
    );
    assert.equal(result.status(), 200);
    await page.reload();
  };
  await chooseLeague('Archived');
  await explorer.getByText('No cached results').waitFor({ timeout: 8000 });
  await watchButton.click();
  await page.locator('.market-empty-card').waitFor({ timeout: 8000 });
  await page.locator('.market-sources summary').click();
  await page
    .getByText(/Currency · Empty/)
    .first()
    .waitFor({ timeout: 4000 });
  await chooseLeague('Test');
  await checkLanding();
  await watchButton.click();
  await watchlist.waitFor({ timeout: 8000 });
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('Denied', 'SecurityError');
        },
      });
  });
  await page.reload();
  await checkLanding();
  await watchButton.click();
  await watchlist.waitFor({ timeout: 8000 });
  console.log(
    'Loopback market requests',
    marketRequests,
    'external requests',
    externalRequests.length,
  );
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  assert.deepEqual(
    externalRequests,
    [],
    `unexpected browser requests: ${externalRequests.join(', ')}`,
  );
  console.log(
    `PASS Market built-browser QA; ${categoryCount} categories, converter, responsive widths; screenshots: ${shots}`,
  );
} finally {
  await browser?.close();
  server.kill();
}
