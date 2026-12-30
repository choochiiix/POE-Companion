// Regression guard for the retired live trade UI. Exercise only the local comparison bridge.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = await mkdtemp(join(tmpdir(), 'live-trade-qa-'));
process.env.POE_MARKET_DIR = dir;
const server = makeServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const text = 'Item Class: Amulets\nRarity: Rare\nSample\nStellar Amulet\n--------\nItem Level: 82\n--------\n+155 to maximum Life';
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  page.setDefaultTimeout(20000);
  const errors = [];
  const unexpected = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin + '/') && !url.startsWith(origin + '/api/market/trade/')) {
      return route.continue();
    }
    unexpected.push(url);
    return route.abort();
  });
  await page.goto(origin + '/#market');
  await page.getByRole('heading', { name: 'Market', exact: true }).waitFor();
  assert.equal(await page.getByText(/live trade|live offers|live equipment search/i).count(), 0);
  const league = 'Standard';
  await page.addInitScript((capture) => {
    window.companionTrade = {
      onItem(callback) { callback(capture); return () => {}; },
      getActiveContext: async () => ({ available: true, characterName: 'Test', revision: '7' }),
      compareLocally(request) { window.testComparison = request; },
    };
  }, { text, league });
  await page.goto('about:blank');
  await page.goto(origin + '/#live-trade-overlay');
  await page.getByText('Active character: Test', { exact: true }).waitFor();
  assert.equal(await page.getByText(/live trade|live offers|live equipment search/i).count(), 0);
  assert.match(await page.locator('.trade-overlay pre').innerText(), /maximum Life/);
  for (const width of [1366, 390, 300]) {
    await page.setViewportSize({ width, height: 600 });
    await page.screenshot({ path: join(dir, 'local-' + width + '.png') });
    assert(await page.locator('.trade-overlay').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
  await page.getByLabel('Manual asking price').fill('2.5');
  await page.getByRole('button', { name: 'Compare locally' }).click();
  await page.waitForFunction(() => !!window.testComparison);
  assert.deepEqual(await page.evaluate(() => window.testComparison), {
    text, league, context: { characterName: 'Test', revision: '7' },
    manualOffer: { amount: '2.5', currency: 'Exalted Orb' },
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  console.log('PASS local comparison, no live requests or trade controls', dir);
} finally {
  await browser?.close();
  server.close();
}
