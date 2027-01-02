// The real server, sync queue and SQLite cache with a loopback-only poe.ninja fixture.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const requests = [];
const relay = createServer((req, res) => {
  const query = new URL(req.url, 'http://localhost').searchParams;
  requests.push(Object.fromEntries(query));
  const fixture = {
    leagues: [{ id: 'Test League' }, { id: 'Other League' }],
    Currency: {
      core: { primary: 'divine' },
      lines: [
        { id: 'exalted', name: 'Exalted Orb', primaryValue: 0.0025 },
        { id: 'chaos', name: 'Chaos Orb', primaryValue: 0.04 },
      ],
    },
    UniqueArmours: {
      core: { primary: 'divine' },
      lines: [
        { id: 1, name: 'Bramblejack', baseType: 'Runemastered Rusted Cuirass', primaryValue: 0.12 },
        { id: 2, name: 'Bramblejack', baseType: 'Rusted Cuirass', primaryValue: 0.00075 },
        { id: 3, name: 'Blackbraid', baseType: 'Fur Plate', primaryValue: 7.5 },
      ].map((line) => ({ ...line, listingCount: 28, corrupted: false })),
    },
  }[query.get('type') || query.get('feed')];
  res.writeHead(fixture ? 200 : 503, { 'content-type': 'application/json' });
  res.end(JSON.stringify(fixture || {}));
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

const app = makeServer();
let browser;
try {
  process.env.POE_MARKET_DIR = await mkdtemp(join(tmpdir(), 'poe-unique-prices-'));
  process.env.POE_MARKET_RELAY = await listen(relay);
  const origin = await listen(app);
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (req) => {
    if (req.url().startsWith('http') && !req.url().startsWith(origin + '/')) errors.push(req.url());
  });
  page.setDefaultTimeout(15_000);
  const price = page.getByRole('region', { name: 'Market price' });
  const search = page.getByRole('searchbox', { name: 'Search names, bases, tags and modifiers' });
  const showArmour = () => search.fill('name:Bramblejack | name:Blackbraid | name:Edyrn');
  const card = (name) => page.locator('.poe2-item-card-select').filter({ hasText: name });
  const text = (value) => price.getByText(value, { exact: true }).waitFor();
  const sync = (action, league = '') =>
    page.evaluate(
      async ({ action, league }) => {
        const response = await fetch(
          '/api/market/sync?' + new URLSearchParams({ action, league }),
          {
            method: 'POST',
            headers: { 'X-Market-Control': '1' },
          },
        );
        if (!response.ok) throw Error('Sync control failed');
      },
      { action, league },
    );

  const toolbar = page.locator('.utility-bar');
  const online = toolbar.getByRole('button', { name: 'Go online' });
  const offline = toolbar.getByRole('button', { name: 'Go offline' });
  await page.goto(origin + '/#market');
  await page.getByRole('heading', { name: 'Get league prices' }).waitFor();
  const give = page.getByLabel('You give quantity');
  const receive = page.getByLabel('You receive quantity');
  await give.fill('3');
  await receive.fill('100');
  const rate = page.locator('.market-counter output');
  assert.match(await rate.innerText(), /1 Divine Orb = 33\.3 Exalted Orb/);
  const sizes = page.getByRole('region', { name: 'Whole-orb trade sizes' });
  await sizes.getByRole('button', { name: 'Give 15 Divine Orb for 500 Exalted Orb' }).press('Enter');
  assert.equal(await give.inputValue(), '15');
  assert.equal(await receive.inputValue(), '500');
  await sizes.getByRole('button', { name: 'Give 3 Divine Orb for 100 Exalted Orb' }).click();
  assert.equal(await receive.inputValue(), '100');
  await page.getByRole('button', { name: 'Swap trade sides' }).click();
  assert.equal(await receive.inputValue(), '3');
  assert.equal(await sizes.getByRole('button', { name: 'Give 100 Exalted Orb for 3 Divine Orb' }).getAttribute('aria-pressed'), 'true');
  await give.fill('0');
  assert.equal(await sizes.count(), 0);
  assert.match(await rate.innerText(), /positive whole quantities/i);
  await give.fill('100');
  await page.getByRole('button', { name: /You receive · Divine Orb/ }).click();
  const find = page.getByLabel('Find currency');
  await find.fill('Chaos Orb');
  await find.press('Enter');
  await page.getByRole('button', { name: /You receive · Chaos Orb/ }).waitFor();
  assert.equal(await receive.inputValue(), '');
  const tools = page.getByRole('navigation', { name: 'Market tools' });
  assert.equal(await tools.getByRole('button', { pressed: true }).innerText(), 'Explorer');
  assert.equal(await tools.getByRole('button', { name: 'Overview' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Go online' }).count(), 1);
  await page.goto(origin + '/#items');
  await showArmour();
  await card('Blackbraid').click();
  await text('Use the top toolbar to fetch prices.');
  assert.deepEqual(requests, []);
  await online.click();
  await text('7.5 Divine Orb');
  await text('Test League');
  await text('28 listings');
  await page.goto(origin + '/#market');
  await page
    .locator('.market-fresh[data-state="online"], .market-fresh[data-state="syncing"]')
    .waitFor();
  await page.getByRole('region', { name: 'Market explorer' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Go offline' }).count(), 1);
  await offline.click();
  await online.waitFor();
  await page.getByRole('searchbox', { name: 'Search market' }).fill('Bramblejack');
  const prices = page
    .getByRole('row', { name: 'Open Bramblejack' })
    .locator('.market-price-trigger');
  await prices.filter({ hasText: '0.3 Exalted Orb' }).waitFor();
  await prices.filter({ hasText: '3 Chaos Orb' }).waitFor();
  await page.goto(origin + '/#items');
  assert.deepEqual(requests.map((request) => request.type || request.feed).slice(0, 3), [
    'leagues',
    'Currency',
    'UniqueArmours',
  ]);
  assert.ok(requests.every((request) => !('q' in request)));
  await showArmour();
  await card('Bramblejack')
    .locator('.unique-card-price')
    .filter({ hasText: '0.3 Exalted' })
    .waitFor();
  await card('Blackbraid')
    .locator('.unique-card-price')
    .filter({ hasText: '7.5 Divine' })
    .waitFor();
  assert.equal(await card("Edyrn's Tusks").locator('.unique-card-price').count(), 0);
  const sortMenu = page.locator('.poe2-items-view-menu > summary');
  const sort = page.locator('select[aria-label="Sort items"]');
  const names = page.locator('.poe2-item-card-select strong');
  await sortMenu.click();
  await sort.selectOption('Price ↑', { force: true });
  assert.deepEqual(await names.allTextContents(), ['Bramblejack', 'Blackbraid', "Edyrn's Tusks"]);
  await sort.selectOption('Price ↓', { force: true });
  assert.deepEqual(await names.allTextContents(), ['Blackbraid', 'Bramblejack', "Edyrn's Tusks"]);
  await sortMenu.click();
  await search.clear();
  await names.first().filter({ hasText: 'Blackbraid' }).waitFor();
  await showArmour();
  await card('Bramblejack').press('Enter');
  await text('0.3 Exalted Orb');
  await text('Rusted Cuirass');
  assert.equal(await price.getByText('3 Chaos Orb').isVisible(), false);
  await price.locator('summary').press('Enter');
  await text('3 Chaos Orb');
  await text('Runemastered Rusted Cuirass');
  await price.getByText('3 Chaos Orb', { exact: true }).hover();
  const tip = page.locator('.market-quote-tip');
  await tip.waitFor();
  assert.equal(await tip.locator('[data-orb="exalted"] strong').first().innerText(), '48');
  assert.equal(await tip.locator('[data-orb="divine"] strong').first().innerText(), '0.1');
  await page.keyboard.press('Escape');
  await tip.waitFor({ state: 'hidden' });

  await page.setViewportSize({ width: 390, height: 860 });
  await page.reload();
  await online.waitFor();
  assert.ok(await online.locator('span').isVisible());
  await showArmour();
  await card('Blackbraid').click();
  await text('7.5 Divine Orb');
  assert.match(await price.innerText(), /Offline[\s\S]*Cached/);
  assert.ok(
    await price.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const back = page.getByRole('button', { name: 'Back to results', exact: true });
  await back.click();
  await card("Edyrn's Tusks").click();
  await text('No poe.ninja estimate for this unique.');
  await back.click();
  await page.route(
    '**/api/market/overview?*q=Blackbraid*',
    (route) => route.fulfill({ status: 503, json: { error: 'Temporary cache failure' } }),
    { times: 1 },
  );
  await card('Blackbraid').click();
  await price.getByRole('button', { name: 'Retry' }).click();
  await text('7.5 Divine Orb');
  await sync('select', 'Other League');
  await page.reload();
  await showArmour();
  await card('Blackbraid').click();
  await text('Other League · Offline');
  await text('Use the top toolbar to fetch prices.');
  assert.doesNotMatch(await price.innerText(), /Divine Orb/);
  await back.click();
  await search.clear();
  await page.getByRole('button', { name: /^Bases / }).click();
  await price.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS offline start, prioritized sync, alternate bases, keyboard, narrow cache and league isolation',
  );
} finally {
  await browser?.close();
  app.close();
  relay.close();
}
