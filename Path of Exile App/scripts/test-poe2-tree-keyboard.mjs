import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 1200, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, hasTouch: width === 390, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Skill tree', exact: true }).click();
    const search = page.getByRole('searchbox', { name: 'Search nodes' });
    await search.waitFor();
    if (width === 1200) {
      await page.setViewportSize({ width, height: 800 });
      await search.fill('life');
      await page.locator('.poe2-tree-match-count').waitFor();
      assert.ok(await search.evaluate(input => {
        const css = getComputedStyle(input);
        const query = input.getBoundingClientRect();
        const step = document.querySelector('.poe2-tree-search-step').getBoundingClientRect();
        return input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) >= 100 &&
          (query.right <= step.left || query.bottom <= step.top);
      }), 'Query remains readable beside or above the result controls');
      await context.close();
      continue;
    }
    const chooseClass = async name => {
      await page.getByLabel('Class', { exact: true }).click();
      await page.getByRole('listbox', { name: 'Class options' }).getByRole('option', { name, exact: true }).click();
    };
    const optionsButton = page.getByRole('button', { name: 'Tree options' });
    const budget = page.getByLabel('Passive point budget');
    assert.equal(await budget.isVisible(), false);
    await optionsButton.press('Enter');
    await budget.waitFor();
    await optionsButton.press('Space');
    assert.equal(await budget.isVisible(), false);
    assert.ok(await page.locator('.poe2-tree-controls').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await chooseClass('Warrior');
    await page.evaluate(() => localStorage.setItem('p8-sentinel', 'unchanged'));
    const save = () => page.evaluate(() => localStorage.getItem('poe-companion.poe2.build.v1'));
    const before = await save();
    const canvas = page.locator('.poe2-tree-canvas');
    const minimap = page.getByRole('button', { name: 'Tree minimap' });
    await minimap.click();
    const overview = page.getByRole('button', { name: 'Pan passive tree' });
    const viewport = overview.locator('g');
    await page.waitForFunction(() => document.querySelector('.tree-overview g')?.hasAttribute('transform'));
    const start = await viewport.getAttribute('transform');
    const scale = await viewport.locator('rect').getAttribute('transform');
    await overview.press('ArrowRight');
    await page.waitForFunction(value => document.querySelector('.tree-overview g').getAttribute('transform') !== value, start);
    assert.equal(await viewport.locator('rect').getAttribute('transform'), scale);
    await overview.press('Enter');
    await page.waitForFunction(() => document.querySelector('.tree-overview g').getAttribute('transform') === 'translate(100 100)');
    await minimap.click();
    await overview.waitFor({ state: 'detached' });
    assert.equal(await save(), before, 'Minimap movement only changes the camera');
    await canvas.press('/');
    assert.ok(await search.evaluate(el => el === document.activeElement));
    const collections = page.getByRole('group', { name: 'Node collections' });
    await collections.waitFor();
    assert.equal(await collections.getByRole('button', { name: 'All nodes' }).getAttribute('aria-pressed'),
      'true', 'The search shortcut must not narrow the default results to keystones');
    await search.fill('Strength');
    const results = page.getByRole('region', { name: 'Search results' });
    const choices = results.locator('li button');
    assert.equal(await choices.count(), 20);
    const names = await choices.allTextContents();
    assert.equal(new Set(names).size, names.length, 'Duplicate names have unique context and IDs');
    await search.focus();
    for (let i = 0; i < 20 && !await choices.first().evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Tab');
    assert.equal(await choices.first().evaluate(el => el === document.activeElement), true, 'Tab reaches result');
    assert.notEqual(await choices.first().evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'Visible focus outline');
    const firstId = (await choices.first().innerText()).match(/Node (\d+)/)[1];
    await page.keyboard.press('Enter');
    await page.locator('.poe2-tree-inspector').getByText(`NODE ${firstId}`, { exact: true }).waitFor();
    await choices.nth(1).focus();
    const secondId = (await choices.nth(1).innerText()).match(/Node (\d+)/)[1];
    await page.keyboard.press('Space');
    await page.locator('.poe2-tree-inspector').getByText(`NODE ${secondId}`, { exact: true }).waitFor();
    const next = results.getByRole('button', { name: 'Next results' });
    const previous = results.getByRole('button', { name: 'Previous results' });
    await next.focus(); await page.keyboard.press('Enter');
    assert.match(await results.innerText(), /Page 2 of/);
    assert.equal(await choices.first().evaluate(el => el === document.activeElement), true, 'Next page focuses first result');
    await previous.focus(); await page.keyboard.press('Space');
    assert.match(await results.innerText(), /Page 1 of/);
    assert.equal(await choices.first().evaluate(el => el === document.activeElement), true, 'Previous boundary focuses first result');
    while (await next.isEnabled()) {
      await next.focus(); await page.keyboard.press('Enter');
      assert.equal(await choices.first().evaluate(el => el === document.activeElement), true, 'Every new page focuses first result');
    }
    assert.equal(await next.isDisabled(), true, 'Last-page boundary reached without losing focus');
    await search.fill('no-such-node-xyz');
    await results.getByText('No matching nodes.').waitFor();
    await search.fill('Ancestral Empowerment');
    const asc = results.getByRole('button', { name: /Titan · Node 3762$/ });
    await asc.focus(); await page.keyboard.press('Enter');
    await page.locator('.poe2-tree-inspector').getByText('NODE 3762', { exact: true }).waitFor();
    assert.match(await page.locator('.poe2-tree-inspector').innerText(), /Titan · (Allocated|Connected|Not connected)/);
    assert.equal(await page.getByLabel('Tree view', { exact: true }).inputValue(), 'Warrior1');
    await page.getByRole('button', { name: 'Fit tree', exact: true }).click();
    await asc.focus(); await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    const box = await canvas.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.locator('.poe2-tree-inspector').getByText('NODE 3762', { exact: true }).waitFor();
    assert.equal(await save(), before, 'Inspection preserves active build save');
    assert.equal(await page.evaluate(() => localStorage.getItem('p8-sentinel')), 'unchanged');
    assert.ok(await results.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Results fit viewport');
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    const options = await page.getByLabel('Tree view', { exact: true }).locator('option').allTextContents();
    assert.deepEqual(options, ['Passive tree', 'Titan', 'Warbringer', 'Smith of Kitava'], 'Only the current class trees are offered');
    await search.fill('Life Flask Charges');
    assert.equal(await results.getByRole('button', { name: /Pathfinder · Node 16$/ }).count(), 0, 'Other-class results do not lead to unsupported views');
    await search.fill('grants');
    assert.ok(await next.isEnabled(), 'Warrior has multiple pages for the retained query');
    await next.focus(); await page.keyboard.press('Enter');
    assert.match(await results.innerText(), /Page 2 of/);
    await chooseClass('Ranger');
    assert.equal(await search.inputValue(), 'grants');
    assert.ok((await choices.count()) > 0, 'Class change does not strand results on an invalid page');
    assert.match(await results.innerText(), /Showing 1/);
    assert.ok((await choices.count()) <= 20);
    assert.equal(await next.count(), 0, 'The smaller result set has no second page');
    const rangerOptions = await page.getByLabel('Tree view', { exact: true }).locator('option').allTextContents();
    assert.ok(rangerOptions.includes('Pathfinder') && !rangerOptions.includes('Titan'));
    await search.fill('Life Flask Charges');
    await results.getByRole('button', { name: /Pathfinder · Node 16$/ }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('p8-sentinel')), 'unchanged');
    await chooseClass('Warrior');
    // Exercise pointer inspection and the existing explicit allocation, refund, and undo controls.
    await optionsButton.click();
    await budget.fill('100');
    await optionsButton.click();
    assert.equal(await budget.inputValue(), '100');
    await search.fill('3936');
    await search.press('Enter');
    await page.locator('.poe2-tree-inspector').getByText('NODE 3936', { exact: true }).waitFor();
    await page.waitForTimeout(300);
    const passiveBox = await canvas.boundingBox();
    await page.mouse.click(passiveBox.x + passiveBox.width / 2, passiveBox.y + passiveBox.height / 2);
    await page.locator('.poe2-tree-inspector').getByText('NODE 3936', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Allocate shortest path' }).click();
    assert.ok(JSON.parse(await save()).tree.allocatedNodeIds.includes('3936'));
    await page.getByRole('button', { name: 'Refund node' }).click();
    assert.ok(!JSON.parse(await save()).tree.allocatedNodeIds.includes('3936'));
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.ok(JSON.parse(await save()).tree.allocatedNodeIds.includes('3936'));
    await chooseClass('Duelist');
    await page.locator('.poe2-tree-controls label').filter({hasText: /^Ascendancy/})
      .locator('select').first().selectOption({label: 'Knight'}, {force: true});
    await search.fill('60095');
    await search.press('Enter');
    const inspector = page.locator('.poe2-tree-inspector');
    await inspector.getByRole('heading', { name: 'Righteous Bastion' }).waitFor();
    assert.equal(await inspector.locator('.poe2-tree-stat').textContent(),
      'Gain Guard for 4 seconds equal to 25% of Damage Blocked');
    assert.equal(await inspector.locator('.poe2-tree-path-cost').textContent(), '2 ascendancy points');
    assert.ok(await inspector.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await inspector.screenshot({path: '.validation/node-details-' + width + '.png'});
    await inspector.getByText('Explain keywords').click();
    await inspector.getByText(/Guard is a Buff that provides a buffer/).waitFor();
    await inspector.getByText('Explain keywords').click();
    await chooseClass('Monk');
    await page.locator('.poe2-tree-controls label').filter({hasText: /^Ascendancy/})
      .locator('select').first().selectOption({label: 'Acolyte of Chayula'}, {force: true});
    await search.fill('34567');
    await search.press('Enter');
    const link = inspector.getByRole('button', { name: 'Archon of Chayula', exact: true });
    const preview = page.getByRole('dialog', { name: 'Archon of Chayula' });
    const prior = await save();
    await link.hover();
    await preview.getByText('Requires 100 Glory to use').waitFor({ timeout: 5000 });
    await preview.getByText("Chayula's Will", { exact: true }).waitFor();
    await preview.hover();
    await page.waitForTimeout(300);
    assert.ok(await preview.isVisible());
    assert.ok(await preview.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight + 1;
    }));
    await page.screenshot({ path: '.validation/tree-preview-' + width + '.png' });
    await page.mouse.move(1, 1);
    await preview.waitFor({ state: 'hidden', timeout: 2000 });
    await link.focus();
    await preview.waitFor({ timeout: 2000 });
    await page.keyboard.press('Escape');
    await preview.waitFor({ state: 'hidden', timeout: 2000 });
    if (width === 390) {
      await link.tap();
      await preview.waitFor({ timeout: 2000 });
      // A corner tap can hit the Class label after the inspector scrolls into view.
      await results.getByRole('status').tap();
      await preview.waitFor({ state: 'hidden', timeout: 2000 });
      assert.equal(await page.getByLabel('Class', { exact: true }).getAttribute('aria-expanded'), 'false');
    }
    assert.equal(await save(), prior);
    await chooseClass('Duelist');
    await page.locator('.poe2-tree-controls label').filter({hasText: /^Ascendancy/})
      .locator('select').first().selectOption({label: 'Master at Arms'}, {force: true});
    await search.fill('635');
    assert.match(await choices.first().innerText(), /Node 635$/, 'Exact ID ranks above partial ID matches');
    await search.press('Enter');
    await inspector.getByText('NODE 635', { exact: true }).waitFor();
    await inspector.getByRole('button', { name: 'Forge of the Molten One' }).focus({ timeout: 5000 });
    await page.getByRole('dialog').getByText(/Superheat your weapon/).waitFor({ timeout: 3000 });
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px keyboard results, focus, paging, no results, cross-tree center, save and reduced motion`);
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
}
