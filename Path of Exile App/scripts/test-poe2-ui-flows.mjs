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
  const guide = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await page.keyboard.press('?');
  await guide.getByRole('searchbox').fill('shortlist');
  assert.equal(await guide.locator('dt').count(), 1);
  await guide.getByRole('searchbox').fill('Ctrl+K');
  assert.equal(await guide.locator('dt').innerText(), 'Search builds, tools and gear');
  await page.keyboard.press('Escape');
  await guide.waitFor({ state: 'hidden' });
  await settings();
  const help = button(page, 'Keyboard shortcuts');
  await help.press('Enter');
  await guide.getByRole('heading', { name: 'Canvas' }).waitFor();
  await page.keyboard.press('Escape');
  await guide.waitFor({ state: 'hidden' });
  await page.locator('.shortcuts-trigger:focus').waitFor();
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
  await button(page, 'Widen left pane').press('Enter');
  assert.equal(await divider.getAttribute('aria-valuenow'), '70');
  await button(page, 'Widen right pane').click();
  assert.equal(await divider.getAttribute('aria-valuenow'), '30');
  await button(page, 'Reset to equal widths').press('Enter');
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
  const palette = page.getByRole('dialog', { name: 'Search PoE2' });
  await button(palette, 'Clear search').click();
  assert.equal(await search.inputValue(), '');
  assert.ok(await search.evaluate(input => input === document.activeElement));
  await search.fill('Goldrim');
  await button(palette, 'Search all categories').click();
  assert.equal(await search.inputValue(), 'Goldrim');
  assert.equal(await button(palette, 'All').getAttribute('aria-pressed'), 'true');
  const goldrim = palette.getByRole('option', { name: /Goldrim/ }).first();
  await goldrim.waitFor();
  await goldrim.locator('strong mark').filter({ hasText: 'Goldrim' }).waitFor();
  await button(palette, 'Tools').click();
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

async function retryDraftCatalog(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 880 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  try {
    const skills = '**/poe2/skills/data.json';
    await page.route(skills, route => route.fulfill({ status: 503 }));
    await page.goto(base + '/#canvas');
    await button(page.locator('.canvas-bar'), 'Note').click();
    await button(page, 'New board').click();
    await page.getByRole('menuitem', { name: 'Wild Draft' }).press('Enter');
    const draft = page.getByRole('region', { name: 'Wild draft' });
    await draft.getByText('No active skill is available in the loaded reference data.').waitFor();
    const original = await draft.elementHandle();
    await page.unroute(skills);
    await button(draft, 'Retry catalog').press('Enter');
    await button(draft, 'Lock Active skill').waitFor();
    assert.ok(await original.evaluate(el => el.isConnected), 'Retry keeps the open draft mounted');
    assert.ok(await draft.evaluate(el => el.contains(document.activeElement)));
    await page.keyboard.press('Escape');
    await page.locator('.canvas-stage .canvas-card').waitFor();
    assert.ok(await button(page, 'Undo board edit').isEnabled(), 'Retry preserves board undo history');
  } finally {
    await page.close();
  }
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
    const edge = stage.getByRole('button', { name: /^Inspect link / }).first();
    await stage.focus();
    await page.keyboard.press('Tab');
    assert.ok(await edge.evaluate(el => document.activeElement === el));
    await page.getByRole('tooltip').waitFor();
    assert.equal(await stage.locator('.canvas-piece[data-traced=true]').count(), 2);
    await edge.press('Enter');
    const connection = page.getByRole('region', { name: 'Connection inspector' });
    await connection.getByLabel('Connection label').waitFor();
    await button(connection, 'Close inspector').click();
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
    await edge.hover();
    await page.getByRole('tooltip').waitFor();
    const preview = await page.locator('.canvas-link-preview').boundingBox();
    assert.ok(preview && preview.x >= 0 && preview.x + preview.width <= 390, 'The full connection fits on a phone');
    await page.keyboard.press('Escape');
    await edge.press('Enter');
    const divider = page.getByRole('separator', { name: 'Board height' });
    await divider.waitFor();
    const height = async () => (await stage.boundingBox()).height;
    const initial = await height();
    await divider.press('ArrowDown');
    assert.ok(await height() > initial);
    await button(page, 'More detail space').click();
    assert.ok(await height() < initial);
    assert.ok(await stage.evaluate(el => el.getBoundingClientRect().bottom <=
      document.querySelector('.canvas-rail').getBoundingClientRect().top), 'Details leave the board accessible');
    await divider.press('Enter');
    assert.equal(await height(), initial);
    await button(connection, 'Close inspector').click();
    await divider.waitFor({ state: 'hidden' });
    await button(stage, 'Zoom in').click();
    const zoom = stage.getByTitle('Reset zoom', { exact: true });
    const manual = await zoom.innerText();
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => document.querySelector('.canvas-stage').clientWidth > 390);
    assert.equal(await zoom.innerText(), manual, 'Resizing preserves a manual zoom');

    // Search a larger board without relying on the identities in the starter draft.
    const note = button(page.locator('.canvas-bar'), 'Note');
    for (let i = 0; i < 6; i++) await note.click();
    const inspector = page.getByRole('region', { name: 'Card inspector' });
    await inspector.getByLabel('Note title').fill('Atlas route');
    await button(inspector, 'Save').click();
    await button(inspector, 'Close inspector').click();
    const index = page.getByRole('complementary', { name: 'Board index' });
    await index.getByRole('searchbox').fill('atlas route');
    assert.equal(await index.getByRole('button').count(), 1);
    await button(index, 'Show Atlas route on board').press('Enter');
    const selected = button(stage, 'Atlas route · note');
    assert.equal(await selected.getAttribute('aria-pressed'), 'true');
    assert.ok(await selected.evaluate(card => card === document.activeElement));
    assert.equal(await inspector.getByLabel('Note title').inputValue(), 'Atlas route');
    await selected.press('Escape');
    await index.waitFor();

    // Switching while the index is mounted must remove the previous stage and cards.
    await newBoard.click();
    await blank.click();
    await page.getByRole('region', { name: 'Start a board' }).waitFor();
    assert.equal(await stage.count(), 1);
    assert.equal(await stage.locator('.canvas-card').count(), 0);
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
  if (viewport.width < 965) {
    await button(page, 'Show notes list').press('Enter');
    await page.locator('.journal-example-links button').first().press('Enter');
    assert.ok(await references.evaluate(panel => panel.contains(document.activeElement)));
    await page.keyboard.press('Escape');
    await references.waitFor({ state: 'hidden' });
    assert.ok(await toggle.evaluate(el => el === document.activeElement));
  }
  await button(page, 'Keep example').click();
  await button(page, 'Quick capture note').click();
  const capture = page.getByRole('dialog', { name: 'Quick capture', exact: true });
  const tagField = capture.getByRole('textbox', { name: 'Tags', exact: true });
  const tag = button(capture.getByRole('group', { name: 'Notebook tags' }), '#lightning');
  await tagField.fill('#gear');
  await tag.press('Enter');
  assert.equal(await tagField.inputValue(), '#gear #lightning');
  await tag.press('Space');
  assert.equal(await tagField.inputValue(), '#gear');
  await button(capture, 'Close').click();
  await capture.waitFor({ state: 'hidden' });
  const guide = page.getByRole('navigation', { name: 'In this note' });
  await button(guide, 'Outline').press('Enter');
  await page.getByRole('dialog', { name: 'Note outline' }).getByRole('button', { name: /Gear to watch for/ }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Gear to watch for');
  await guide.getByRole('button', { name: /Next task/ }).click();
  const firstTask = page.locator('.notes-reader-task-line input').first();
  assert.ok(await firstTask.evaluate(el => document.activeElement === el && !el.checked));
  await firstTask.press('Space');
  await guide.getByText(/1\/2 done/).waitFor();
  await firstTask.press('Space');
  await button(page, 'Tasks').press('Enter');
  const agenda = page.getByRole('region', { name: 'Notebook task agenda' });
  const taskStatus = agenda.getByRole('group', { name: 'Task completion status' });
  await agenda.getByRole('heading', { name: '2 open tasks' }).waitFor();
  assert.ok(await agenda.getByRole('checkbox').last().evaluate(el => el.getBoundingClientRect().bottom < innerHeight));
  const goldrim = button(agenda, 'Open unique reference Goldrim');
  await goldrim.press('Enter');
  const taskReference = page.getByRole('dialog', { name: 'Task reference' });
  await taskReference.getByRole('heading', { name: 'Goldrim' }).waitFor();
  await page.keyboard.press('Escape');
  await taskReference.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open unique reference Goldrim');
  await agenda.getByRole('checkbox').first().press('Space');
  await button(taskStatus, 'Completed 1').press('Enter');
  assert.equal(await agenda.getByRole('checkbox').count(), 1);
  await agenda.getByRole('checkbox').first().press('Space');
  await button(taskStatus, 'Open 2').press('Enter');
  await button(page, 'Read').press('Enter');
  const title = page.getByRole('textbox', { name: 'Note title', exact: true });
  assert.ok(await title.isEditable(), 'Kept example is writable without reloading');
  await title.fill('My Spark plan');
  await title.press('?');
  assert.equal(await title.inputValue(), 'My Spark plan?');
  assert.equal(await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).count(), 0);
  await title.press('Backspace');
  await button(page, 'Write').click();
  await page.getByRole('textbox', { name: 'Ink note body' }).waitFor();
  assert.equal(await title.inputValue(), 'My Spark plan');

  await page.goto(base + '/#theorycrafting');
  const advice = page.locator('.concept-advice[data-compact=true] article[data-status="eligible"]')
    .filter({ has: page.locator('.ca-tradeoff') }).first();
  await advice.locator('.ca-source strong').first().waitFor();
  await advice.locator('summary').press('Enter');
  await advice.locator('.ca-record').waitFor();
  assert.ok(await advice.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  if (viewport.width < 500) {
    const details = await advice.locator('details').boundingBox();
    assert.ok(details.width > (await advice.boundingBox()).width * .9, 'Phone explanations span the row');
  }
  await advice.locator('summary').press('Enter');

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
  await retryDraftCatalog(browser);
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
