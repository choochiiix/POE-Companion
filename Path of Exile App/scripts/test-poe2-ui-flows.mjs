// Focused smoke coverage for the built renderer. Every page has fresh browser storage.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

async function sectionScroll(page) {
  const nav = page.getByRole('navigation', { name: 'App sections' });
  await page.locator('.poe2-calculations').waitFor();
  await page.evaluate(() => window.scrollTo(0, 650));
  assert.ok(await page.evaluate(() => window.scrollY > 0));
  assert.ok((await nav.boundingBox()).y >= 0);
  await button(nav, 'Character').click();
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  await button(nav, 'Item library').click();
  await page.locator('.poe2-item-library-layout').waitFor();
  await page.evaluate(() => window.scrollTo(0, 650));
  await button(nav, 'Character').click();
  await page.locator('.poe2-calculations').waitFor();
  assert.equal(await page.evaluate(() => window.scrollY), 0);
}

async function layouts(page) {
  const popover = page.locator('.layouts-popover');
  const open = () => button(page, 'Workspace layouts').click();
  const divider = page.locator('.pane-resizer');
  await open();
  assert.match(await popover.locator('.layouts-card').first().innerText(), /Character planner/);
  assert.equal(await button(popover, /Map journal/).count(), 0);
  await button(popover, /Character planner/).click();
  assert.equal(await divider.getAttribute('aria-valuenow'), '40');
  await divider.press('ArrowRight');
  await button(page, 'Swap panes').click();
  await page.waitForURL('**/#tree');
  assert.equal(await divider.getAttribute('aria-valuenow'), '58');
  await open();
  await popover.getByLabel('Layout name').fill('My passive plan');
  await button(popover, 'Save').click();
  await popover.locator('.layouts-saved-card').waitFor();
  await page.keyboard.press('Escape');
  await button(page, 'Reset to equal widths').click();
  assert.equal(await divider.getAttribute('aria-valuenow'), '50');
  await button(page, 'Close split view').click();
  await open();
  await button(popover, /My passive plan ·/).click();
  assert.equal(await divider.getAttribute('aria-valuenow'), '58');
  await divider.press('Home');
  assert.equal(await divider.getAttribute('aria-valuenow'), '30');
  const original = page.viewportSize();
  await page.setViewportSize({ ...original, width: 1060 });
  await page.waitForFunction(() => {
    const divider = document.querySelector('.pane-resizer');
    return Number(divider?.getAttribute('aria-valuemin')) > 30;
  });
  const minimum = await divider.getAttribute('aria-valuemin');
  assert.equal(await divider.getAttribute('aria-valuenow'), minimum);
  const narrow = page.locator('[data-pane=left]:not([hidden])');
  assert.ok((await narrow.boundingBox()).width >= 344);
  await page.setViewportSize(original);
  await page.locator('.pane-resizer[aria-valuenow="30"]').waitFor();
  await button(page, 'Close split view').click();
}

async function phoneSearch(page) {
  await button(page, 'All sections').click();
  assert.equal(await button(page.locator('.section-menu'), 'Play Mode').count(), 0);
  await button(page.locator('.section-menu'), 'Build Studio').click();
  await page.locator('.section-menu').waitFor({ state: 'hidden' });
  await page.waitForURL('**/#studio');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Search offline catalog' });
  await button(page.locator('.discovery-filters'), 'Tools').click();
  await search.fill('Play Mode');
  await page.getByText('No matching tools or records.', { exact: true }).waitFor();
  await search.fill('Notes');
  const option = page.locator('.discovery-hit[aria-selected=true]');
  assert.equal(await option.locator('strong').innerText(), 'Notes');
  await option.click();
  const back = button(page, 'Back to search results');
  await back.waitFor();
  assert.equal(await option.isVisible(), false);
  await back.click();
  assert.equal(await search.evaluate((el) => el === document.activeElement), true);
  await search.press('Enter');
  await page.waitForURL('**/#notes');
  await button(page, 'Show notes list').waitFor();
}

async function drafts(page) {
  const setName = page.getByLabel('Filter name', { exact: true });
  const filterText = page.getByLabel('Generated filter text');
  const shelf = page.getByRole('region', { name: 'Session draft shelf' });
  await page.getByLabel('Search local base names').fill('Ruby Ring');
  await page.locator('.loot-catalog-row').getByText('Ruby Ring', { exact: true }).click();
  const snippet = await filterText.inputValue();
  assert.match(snippet, /BaseType == "Ruby Ring"/);
  await setName.fill('Rings');
  await button(page, 'Save set').click();
  await button(page, 'Save changes').waitFor();
  await setName.fill('Unsaved version');
  await button(page, 'New draft').click();
  assert.equal(await filterText.inputValue(), '');
  await button(shelf, 'Return to draft').click();
  assert.equal(await setName.inputValue(), 'Unsaved version');
  assert.equal(await filterText.inputValue(), snippet);
  await button(page, 'Open set').click();
  assert.equal(await setName.inputValue(), 'Rings');
  await button(shelf, 'Return to draft').click();
  assert.equal(await setName.inputValue(), 'Unsaved version');
  assert.equal(await filterText.inputValue(), snippet);
}

let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 880 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(base + '/#play');
    await page.locator('.app-shell[data-route="character"]').waitFor();
    assert.equal(await button(page.getByRole('navigation', { name: 'App sections' }), 'Play Mode').count(), 0);
    await sectionScroll(page);
    if (width > 1000) await layouts(page);
    else await phoneSearch(page);
    await button(page.getByRole('navigation', { name: 'App sections' }), 'Loot filters').click();
    await drafts(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS', width, 'px navigation and draft recovery');
  }
} finally {
  await browser?.close();
  server.close();
}
