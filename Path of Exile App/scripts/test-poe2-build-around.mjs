/** Exercise the production renderer on a disposable origin, never the user's Lab. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const market = await mkdtemp(join(tmpdir(), 'poe-build-around-'));
process.env.POE_MARKET_DIR = market;
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const key = 'poe-companion.poe2.build.v1';
const lab = 'poe-companion.poe2.lab.v1';
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(12000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const saved = () =>
      page.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), [key, lab]);
    const sandbox = page.locator('.sandbox');
    const panel = page.locator('.build-around');
    const detail = panel.locator('.ba-inspect');
    const choices = panel.locator('.ba-rows button');
    const tab = name => panel.locator('nav button').filter({ hasText: name }).click();
    const host = panel.locator('select[aria-label="Support host skill"]');
    async function open() {
      await button('Build around this').click();
      await panel.waitFor();
      assert.equal(await panel.locator('nav button').count(), 6);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflow');
    }
    async function item(name) {
      await button('Unique first').click();
      await page.getByRole('searchbox', { name: 'Find a unique' }).fill(name);
      await page.locator('#theory-unique-card').getByText(name, { exact: true }).first().waitFor();
      await open();
      assert.equal(await panel.locator('h2').innerText(), name);
    }
    const checkOverview = async () => {
      assert.deepEqual(await choices.evaluateAll(rows => rows.map(row => row.dataset.kind)),
        ['skill', 'support', 'unique', 'notable', 'ascendancy']);
      assert.equal(await detail.locator('dt').count(), 2);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    await page.goto(origin + '/#theorycrafting');
    await sandbox.locator('.sandbox-plan').waitFor({ state: 'attached' });
    const before = await saved();
    await open();
    assert.equal(await panel.locator('h2').innerText(), 'Fireball');
    await checkOverview();
    await tab('Uniques');
    assert.equal(await detail.locator('h3').innerText(), 'The Searing Touch');
    await button('Build around The Searing Touch').click();
    await panel.locator('h2').getByText('The Searing Touch', { exact: true }).waitFor();
    await button('Back from connections').click();
    assert.equal(await panel.locator('h2').innerText(), 'Fireball');
    await button('Back from connections').click();
    await item('Voltaxic Rift');
    await checkOverview();
    await tab('Skills');
    await choices.filter({ has: page.locator('strong', { hasText: /^Arc$/ }) }).click();
    await button('Focus on this skill').click();
    const focus = panel.locator('.ba-focus');
    await focus.getByText('Arc', { exact: true }).waitFor();
    assert.equal(await choices.first().locator('strong').innerText(), 'Arc');
    await tab('Notables');
    assert.deepEqual((await detail.locator('dt').allTextContents()).slice(0, 2), ['Voltaxic Rift', 'Arc']);
    await tab('Supports');
    await detail.getByText('Support for Arc', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'focused layout overflow');
    await button('Clear focus').click();
    await focus.waitFor({ state: 'hidden' });
    assert.equal(await choices.first().locator('strong').innerText(), 'Lightning Arrow');
    await tab('Uniques');
    assert.equal(await detail.locator('h3').innerText(), 'Beyond Reach');
    await tab('Ascendancies');
    assert.match(await detail.innerText(), /Strike Twice/);
    await choices.first().press('ArrowDown');
    assert.equal(await choices.nth(1).getAttribute('aria-pressed'), 'true');
    assert.equal(await detail.locator('h3').innerText(), await choices.nth(1).locator('strong').innerText());
    await choices.nth(1).press('Home');
    assert.equal(await choices.first().getAttribute('aria-pressed'), 'true');
    await tab('Supports');
    await host.selectOption({ label: 'Arc' }, { force: true });
    await detail.getByText('Support for Arc', { exact: true }).waitFor();
    await host.selectOption({ label: 'Lightning Arrow' }, { force: true });
    await detail.getByText('Support for Lightning Arrow', { exact: true }).waitFor();
    const support = await detail.locator('h3').innerText();
    assert.deepEqual(await detail.locator('dt').allTextContents(), ['Voltaxic Rift', 'Lightning Arrow', support]);
    await button('Try link in Sandbox').click();
    const strip = page.locator('.theory-linked-supports[aria-label="Sandbox support plan"]');
    await strip.getByText('1 / 5 supports', { exact: true }).waitFor();
    assert.equal(await strip.locator('.theory-linked-copy strong').innerText(), support);
    const plan = sandbox.locator('.sandbox-plan');
    assert.match(await plan.innerText(), /Lightning Arrow/);
    assert.match(await plan.innerText(), /Shortlist · 1 \/ 24/);
    await button('Undo sandbox change').click();
    await strip.getByText('0 / 5 supports', { exact: true }).waitFor();
    assert.doesNotMatch(await plan.innerText(), /Voltaxic Rift|Shortlist · 1 \/ 24/);
    await page.locator('.theory-skill-chooser-trigger').click();
    await page.getByLabel('Search theorycrafting skills').fill('Detonate');
    await button('Choose Detonate').click();
    await open();
    assert.match(await panel.innerText(), /Detonate has no support sockets/);
    await tab('Supports');
    assert.equal(await choices.count(), 0);
    await host.selectOption({ index: 1 }, { force: true });
    await detail.waitFor();
    const companion = await host.locator('option:checked').innerText();
    assert.notEqual(companion, 'Detonate');
    assert.equal((await detail.locator('dt').allTextContents())[1], companion);
    await button('Unique first').click();
    await page.getByRole('searchbox', { name: 'Find a unique' }).fill('Graveturn Bell');
    const preview = page.locator('.ba-preview');
    await preview.getByText(/No verified modifiers/).waitFor();
    await preview.getByRole('button', { name: /^Skills / }).click();
    assert.equal(await panel.locator('h2').innerText(), 'Graveturn Bell');
    assert.equal(await panel.locator('nav button[aria-pressed=true]').innerText(), 'Skills');
    await item('Requiem');
    assert.match(await panel.innerText(), /Dark Blade base only/);
    await item("Oro's Sacrifice");
    assert.match(await detail.locator('a').first().getAttribute('href'), /^https:\/\/poe2db\.tw\//);
    await item('Prism of Belief');
    await panel.locator('.theory-skill-chooser-trigger').click();
    await page.getByLabel('Search theorycrafting skills').fill('Spark');
    await button('Choose Spark').filter({ hasText: 'Tier 1' }).click();
    await detail.locator('h3').getByText('Spark', { exact: true }).waitFor();
    await tab('Supports');
    assert.equal((await detail.locator('dt').allTextContents())[1], 'Spark');
    await item('Bramblejack');
    await button('Search mechanic chains').click();
    await page.locator('.tc-summary h2').first().waitFor();
    assert.deepEqual(await saved(), before, 'build research changed the character or Lab');
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Build connections passed at', width);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  await rm(market, { recursive: true, force: true });
}
