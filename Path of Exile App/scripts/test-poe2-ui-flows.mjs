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

async function developerPanel(page) {
  const settings = () => button(page.getByRole('navigation', { name: 'App sections' }), 'Settings').click();
  await settings();
  const trigger = button(page, 'Developer panel');
  const panel = page.getByRole('dialog', { name: 'Developer panel', exact: true });
  const refresh = button(panel, 'Refresh app');
  const status = text => panel.getByRole('status').filter({ hasText: text }).waitFor();
  await trigger.press('Enter');
  await status('Latest UI loaded');
  assert.match(await panel.innerText(), /unsaved work and crafting history/);
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.locator('.developer-trigger:focus').waitFor();

  // Simulate a rebuild without changing the files served to other sessions.
  const extension = page.viewportSize().width > 1000 ? '.js' : '.css';
  const documents = /^http:\/\/127\.0\.0\.1:\d+\/(index\.html)?$/;
  let rebuilding = true;
  const serve = async route => {
    if (rebuilding) return route.fulfill({ status: 503 });
    const response = await route.fetch();
    const body = (await response.text()).replace(extension + '"', extension + '?updated"');
    await route.fulfill({ response, body });
  };
  await page.route(documents, serve);
  await trigger.click();
  await status('Local build unavailable');
  assert.ok(await refresh.isDisabled());
  rebuilding = false;
  await button(panel, 'Check again').click();
  await status('New UI available');
  // A second build can start after the panel opens. Keep the working UI alive.
  rebuilding = true;
  await refresh.click();
  await status('Local build unavailable');
  assert.ok(await refresh.isDisabled());
  rebuilding = false;
  await button(panel, 'Check again').click();
  await status('New UI available');
  const url = page.url();
  await Promise.all([page.waitForEvent('load'), refresh.click()]);
  await page.locator('.poe2-calculations').waitFor();
  assert.equal(page.url(), url);
  assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation')[0].type), 'reload');
  assert.equal(await page.locator('head [src$="?updated"], head [href$="?updated"]').count(), 1);
  await settings();
  await trigger.click();
  await status('Latest UI loaded');
  await button(panel, 'Close developer panel').click();
  await panel.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Settings' }).waitFor({ state: 'hidden' });
  await page.unroute(documents, serve);
}

async function layouts(page) {
  const popover = page.locator('.layouts-popover');
  const open = () => button(page, 'Workspace layouts').click();
  const divider = page.locator('.pane-resizer');
  await open();
  assert.match(await popover.locator('.layouts-card').first().innerText(), /Character planner/);
  assert.equal(await button(popover, /Map journal/).count(), 0);
  assert.equal(await button(popover, /Filter testing/).count(), 0);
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
  assert.equal(await button(page.locator('.section-menu'), 'Loot filters').count(), 0);
  await button(page.locator('.section-menu'), 'Build Studio').click();
  await page.locator('.section-menu').waitFor({ state: 'hidden' });
  await page.waitForURL('**/#studio');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Search offline catalog' });
  await button(page.locator('.discovery-filters'), 'Tools').click();
  await search.fill('Loot filters');
  await page.getByText('No matching tools or records.', { exact: true }).waitFor();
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

async function workspaceTools(page) {
  await page.goto(base + '/#studio');
  const planning = button(page.locator('.studio-tabs'), 'Planning');
  await planning.press('Enter');
  const progression = page.getByRole('menuitem', { name: 'Progression' });
  await progression.press('Enter');
  await button(page.locator('.studio-tabs'), 'Progression').waitFor();
  await page.getByRole('heading', { name: 'Plan a leveling route' }).waitFor();

  await page.goto(base + '/#canvas');
  const newBoard = button(page, 'New board');
  await newBoard.press('Enter');
  const blank = page.getByRole('menuitem', { name: 'Blank board' });
  await blank.waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.canvas-title button:focus').waitFor();
  assert.ok(await newBoard.evaluate(el => el === document.activeElement));

  const viewport = page.viewportSize();
  if (viewport.width > 1000) {
    const stage = page.locator('.canvas-stage');
    await button(stage, 'Fit board').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
      const bounds = document.querySelector('.canvas-stage').getBoundingClientRect();
      const cards = [...document.querySelectorAll('.canvas-piece')];
      return cards.length && cards.every(card => {
        const box = card.getBoundingClientRect();
        return box.left >= bounds.left && box.right <= bounds.right &&
          box.top >= bounds.top && box.bottom <= bounds.bottom;
      });
    });
    await button(stage, 'Zoom in').click();
    const zoom = stage.getByTitle('Reset zoom', { exact: true });
    const manual = await zoom.innerText();
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => document.querySelector('.canvas-stage').clientWidth > 390);
    assert.equal(await zoom.innerText(), manual, 'Resizing preserves a manual zoom');
  }

  await page.goto(base + '/#notes');
  const toggle = button(page, 'Show references');
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  await toggle.press('Space');
  const references = page.getByRole('complementary', { name: 'Note references' });
  await references.waitFor();
  await toggle.press('Space');
  await references.waitFor({ state: 'hidden' });

  await page.goto(base + '/#compendium');
  const citations = page.locator('.poe2-research-citations');
  await citations.waitFor();
  assert.equal(await citations.evaluate(el => el.open), false);
  await citations.locator('summary').press('Enter');
  await citations.locator('.poe2-research-citation').first().waitFor();
  const categories = page.getByRole('navigation', { name: 'Compendium categories' });
  if (await categories.isVisible()) {
    await categories.getByRole('button', { name: /^Skills\b/ }).click();
  } else {
    await page.getByLabel('Filter Compendium records', { exact: true }).click();
    await page.getByRole('listbox', { name: 'Filter Compendium records options' })
      .getByRole('option', { name: /^Skills ·/ }).click();
  }
  await page.getByRole('searchbox', { name: 'Search the PoE2 reference' }).fill('Fireball');
  await page.getByRole('heading', { name: 'Fireball', exact: true }).waitFor();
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
    await developerPanel(page);
    if (width > 1000) await layouts(page);
    else await phoneSearch(page);
    await workspaceTools(page);
    await page.goto(base + '/#filters');
    await page.locator('.app-shell[data-route="character"]').waitFor();
    assert.equal(await button(page.getByRole('navigation', { name: 'App sections' }), 'Loot filters').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS', width, 'px navigation, developer panel refresh and retired routes');
  }
} finally {
  await browser?.close();
  server.close();
}
