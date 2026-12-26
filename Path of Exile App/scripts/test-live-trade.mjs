// Explicit live smoke test. Only synthetic ring/amulet criteria leave this process.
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
  page.on('pageerror', (error) => console.error(error.message));
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  async function checkLayout(name) {
    await page.screenshot({ path: join(dir, name + '.png') });
    assert(await page.locator('.live-trade').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  }
  await page.goto(origin + '/#market');
  await click('Live trade');
  await page.locator('.live-trade textarea').fill(text);
  await click('Read item');
  await page.getByRole('checkbox', { name: /maximum Life/ }).waitFor();
  await click('Load official leagues');
  await page.locator('#live-trade-leagues option').first().waitFor({ state: 'attached' });
  await click('Search live offers');
  await page.locator('.live-trade-results-heading, .live-trade-error').first().waitFor();
  assert.equal(await page.locator('.live-trade-error').count(), 0, await page.locator('.live-trade').innerText());
  const offers = page.locator('.live-trade-offers article');
  console.log(await page.locator('.live-trade-results-heading').innerText(), await offers.count(), 'offers');
  assert(await offers.count() > 0);
  assert.match(await offers.first().textContent(), /maximum Life/);
  await checkLayout('desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkLayout('narrow');
  const league = await page.locator('#live-trade-leagues').inputValue();
  await page.addInitScript((capture) => {
    window.companionTrade = {
      onItem(callback) { callback(capture); return () => {}; },
      getActiveContext: async () => ({ available: false }), compareLocally() {},
    };
  }, { text, league });
  await page.goto('about:blank');
  await page.goto(origin + '/#live-trade-overlay');
  await page.getByRole('button', { name: 'Check live offers', exact: true }).click();
  await page.locator('.trade-overlay .live-trade-offers article').first().waitFor();
  assert.match(await offers.first().textContent(), /maximum Life/);
  await checkLayout('overlay');
  console.log('PASS', dir);
} finally {
  await browser?.close();
  server.close();
}
