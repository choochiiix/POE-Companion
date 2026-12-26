import { makeServer } from '../crafting-ui/server.mjs';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
for (const set of Object.values(build.weaponSets)) for (const item of Object.values(set)) {
  item.tags ??= []; item.level ??= 1; item.baseStats ??= {};
  for (const key of ['implicit', 'explicit', 'modifiers']) {
    if (typeof item[key] === 'string') item[key] = item[key] ? item[key].split('\n') : [];
    item[key] ??= [];
  }
}
const server = makeServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const overview = await browser.newPage({ reducedMotion: 'reduce' });
  await overview.goto(origin + '/#character');
  const lab = overview.getByRole('button', { name: 'Build Lab', exact: true });
  await lab.waitFor();
  assert.equal(await lab.getAttribute('aria-expanded'), 'false');
  const cards = (page) => page.getByRole('group', { name: 'Equipment display' })
    .getByRole('button', { name: 'Cards', exact: true }).click();
  await cards(overview);
  const helmet = overview.getByRole('button', { name: 'Choose item for Helmet' });
  await overview.locator('.poe2-empty-slot:enabled').first().waitFor();
  for (const width of [1440, 390]) {
    await overview.setViewportSize({ width, height: 900 });
    await overview.evaluate(() => document.fonts.ready);
    const portrait = await overview.locator('.poe2-character-portrait.has-portrait').boundingBox();
    assert.ok(portrait && Math.abs(portrait.width - portrait.height) < 1);
    assert.ok(await overview.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await overview.screenshot({ path: `.validation/character-overview-${width}.png` });
    await helmet.focus();
    await overview.keyboard.press('Enter');
    await overview.getByRole('dialog', { name: 'Choose Helmet' }).waitFor();
    await overview.keyboard.press('Escape');
    await overview.getByRole('dialog').waitFor({ state: 'hidden' });
  }
  const choose = (field, label) => overview.locator(`select[aria-label="PoE 2 character ${field}"]`)
    .selectOption({ label }, { force: true });
  await choose('class', 'Mercenary');
  const portrait = overview.locator('.poe2-character-portrait');
  for (const [label, position] of [
    ['Tactician', '100% 0%'], ['Witchhunter', '0% 100%'],
    ['Gemling Legionnaire', '100% 100%'], ['Not selected', '0% 0%'],
  ]) {
    await choose('ascendancy', label);
    const name = (label === 'Not selected' ? 'Mercenary' : label) + ' portrait';
    await portrait.and(overview.getByRole('img', { name, exact: true })).waitFor();
    await overview.waitForFunction(({ name, position }) => {
      const node = document.querySelector('.poe2-character-portrait');
      return node?.getAttribute('aria-label') === name && getComputedStyle(node).backgroundPosition === position;
    }, { name, position }, { timeout: 5000 });
    assert.equal(await portrait.evaluate(el => getComputedStyle(el).backgroundPosition), position);
    if (label === 'Witchhunter') await portrait.screenshot({ path: '.validation/witchhunter.png' });
  }
  await overview.close();
  for (let run = 0; run < 4; run++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    const page = await context.newPage(); page.setDefaultTimeout(30000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.evaluate(value => {
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value));
    }, build);
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let requestSeen;
    const requested = new Promise(resolve => { requestSeen = resolve; });
    if (run === 0) await page.route('**/poe2/items/items.json', async route => {
      requestSeen(); await held; await route.continue();
    });
    await page.reload();
    await page.getByRole('button', { name: 'Character', exact: true }).click();
    await cards(page);
    if (run === 0) {
      await requested;
      await page.getByText(/Loading item data/).first().waitFor();
      release();
      await page.getByText(/Loading item data/).first().waitFor({ state: 'hidden' });
    }
    await page.getByRole('button', { name: 'Build Lab', exact: true }).click();
    await page.getByLabel('New variant name').waitFor();
    await page.getByRole('button', { name: 'Save to vault', exact: true }).first().waitFor();
    assert.equal(await page.getByText(/Something went wrong/i).count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1'))), build);
    await context.close();
  }
  console.log('PASS delayed item loading and three fresh Character starts');
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
