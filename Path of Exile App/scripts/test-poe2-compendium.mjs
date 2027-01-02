// Built renderer, loopback origin, fresh storage. Never attach to the desktop session.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 880 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) failures.push(response.url());
    });
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/')) failures.push(request.url());
    });
    const panel = page.locator('#poe2CompendiumPanel');
    const search = panel.getByRole('searchbox', { name: 'Search the PoE2 reference' });
    const reader = panel.getByRole('complementary', { name: 'Reference details' });
    const heading = name => reader.getByRole('heading', { name, exact: true }).waitFor();
    const rows = panel.locator('.poe2-compendium-row');
    const tabs = panel.getByRole('navigation', { name: 'Compendium workspace' });
    const checkWidth = async () => {
      assert.deepEqual(await page.evaluate(() => [document.documentElement,
        ...document.querySelectorAll('#poe2CompendiumPanel, .poe2-compendium-inspector, .poe2-guide-results')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)), []);
    };
    const category = async name => {
      const categories = panel.getByRole('navigation', { name: 'Compendium categories' });
      if (await categories.isVisible()) {
        await categories.getByRole('button', { name: new RegExp('^' + name + ' ') }).click();
      } else {
        await panel.getByLabel('Filter Compendium records', { exact: true }).click();
        await page.getByRole('listbox', { name: 'Filter Compendium records options' })
          .getByRole('option', { name: new RegExp('^' + name + ' ·') }).click();
      }
    };

    await page.goto(origin + '/#compendium');
    await heading('Ignite');
    await reader.locator('.codex-title .term-sigil img').evaluate(icon => icon.decode());
    assert.equal(await reader.locator('.codex-facts dd').count(), 3);
    assert.match(await reader.locator('.codex-example').innerText(), /100 base Fire damage/);
    await checkWidth();

    const summaries = button(panel, 'Show result summaries');
    await rows.first().press('End');
    for (const expanded of [true, false]) {
      await summaries.press('Space');
      assert.equal(await summaries.getAttribute('aria-pressed'), String(expanded));
      assert.ok(await rows.last().evaluate(row => {
        const bounds = row.parentElement.getBoundingClientRect();
        const rect = row.getBoundingClientRect();
        return row.matches('[aria-current=true]') && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
      }), 'Changing summary density keeps the selected result visible');
    }
    await rows.last().press('Home');
    await page.keyboard.press('/');
    assert.equal(await search.evaluate(input => input === document.activeElement), true);
    await search.fill('zzqqxx misspelled');
    await panel.getByText('No matches in all entries').waitFor();
    await search.press('Escape');
    await heading('Ignite');
    await category('Ailments');
    assert.equal(await rows.count(), 7);
    await search.press('ArrowDown');
    await heading('Chill');
    const selected = rows.filter({ hasText: 'Chill' }).first();
    const excerpt = selected.locator('.poe2-guide-excerpt');
    assert.equal(await excerpt.isVisible(), false);
    await summaries.press('Space');
    await excerpt.waitFor();
    assert.match(await excerpt.innerText(), /Cold/i);
    await summaries.press('Space');
    await excerpt.waitFor({ state: 'hidden' });
    assert.equal(await selected.getAttribute('aria-current'), 'true');
    await heading('Chill');
    await search.press('ArrowUp');
    await heading('Ignite');
    await search.press('Enter');
    assert.equal(await reader.evaluate(el => el === document.activeElement), true);
    if (width < 650) {
      assert.ok((await reader.boundingBox()).y < 150);
      await button(reader, 'Results').click();
      assert.ok(await search.evaluate(input => input === document.activeElement));
    }
    const link = reader.locator('.codex-explainer').getByRole('button', { name: 'Flammability', exact: true });
    await link.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await link.focus();
    await page.getByRole('tooltip').filter({ hasText: 'Flammability' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('tooltip').waitFor({ state: 'hidden' });
    await link.press('Enter');
    await heading('Flammability');
    await button(reader, 'Back').click();
    await heading('Ignite');
    assert.equal(await rows.count(), 7);
    const trail = reader.getByRole('navigation', { name: 'Reading trail' });
    assert.equal(await button(trail, 'Forward').getAttribute('aria-description'), 'Flammability');
    await button(trail, 'Forward').press('Enter');
    await heading('Flammability');
    await button(trail, 'Back').press('Enter');
    await heading('Ignite');
    await checkWidth();
    await reader.getByLabel('Reading history', { exact: true }).click();
    await page.getByRole('listbox', { name: 'Reading history options' })
      .getByRole('option', { name: 'Flammability' }).click();
    await heading('Flammability');
    await button(reader, 'Back').click();
    await heading('Ignite');
    await button(reader, 'Pin for comparison').click();
    await rows.filter({ hasText: 'Chill' }).first().click();
    await heading('Chill');
    assert.equal(await button(trail, 'Forward').count(), 0, 'A new branch clears the forward destination');
    await button(reader, 'Pin for comparison').click();
    await tabs.getByRole('button', { name: /Pinned.*2\/3/ }).click();
    assert.equal(await panel.locator('.poe2-compare-identity').count(), 2);
    await checkWidth();
    await button(panel, 'Cards').click();
    assert.equal(await panel.locator('.poe2-research-pin').count(), 2);
    await button(panel, 'Read reference').first().click();
    await heading('Ignite');

    await category('Actions');
    await button(panel, 'A–Z').click();
    await button(panel.locator('.codex-letters'), 'C').click();
    assert.ok((await rows.locator('strong').allTextContents()).every(name => name.startsWith('C')));
    await button(panel, 'A–Z').click();
    await search.fill('self-cast');
    await heading('Cast');
    await search.press('Enter');
    await button(reader, 'Save to notebook').click();
    await button(reader, 'Saved to notebook').waitFor();
    await tabs.getByRole('button', { name: /Notebook/ }).click();
    await panel.locator('.research-notebook-list').getByText('Cast', { exact: true }).first().waitFor();
    await button(panel, 'Read live reference').click();
    await heading('Cast');

    await category('All entries');
    await search.fill('Festering wounds');
    await heading('Festering Wounds');
    assert.match(await reader.locator('.codex-article').innerText(), /8 seconds/);
    await reader.getByText('Source and record details', { exact: true }).click();
    assert.match(await reader.locator('.codex-original').innerText(), /4 seconds/);
    await search.fill('status:CarlsTestCheat');
    await reader.locator('.codex-notice').filter({ hasText: 'Source only' }).waitFor();
    await search.fill('status:poison_immunity');
    await reader.locator('.codex-lead').filter({ hasText: 'prevents Poison' }).waitFor();
    assert.equal(await reader.locator('.codex-facts').count(), 0);
    await search.fill('status:ignited');
    await heading('Ignited');
    await reader.getByText(/Other versions of this effect/).click();
    await reader.getByText('status:additional_ignite', { exact: true }).click();
    await reader.getByText('Source and record details', { exact: true }).click();
    await reader.getByText('status:additional_ignite', { exact: true }).waitFor();
    await checkWidth();

    if (width > 1000) {
      await search.fill('zzqqxx misspelled');
      await panel.getByText('No matches in all entries').waitFor();
      await page.keyboard.press('Control+k');
      const catalog = page.getByLabel('Search offline catalog');
      await catalog.fill('Fire');
      await page.locator('.discovery-hit strong').filter({ hasText: 'Fire · Debuff' }).first().waitFor();
      await page.locator('.discovery-hit strong').filter({ hasText: 'Fire · Item tag' }).waitFor();
      await catalog.fill('Ignite');
      await page.locator('.discovery-hit strong').filter({ hasText: 'Ignite · Ailment' }).click();
      await page.locator('.discovery-facts dd').filter({ hasText: '5 seconds' }).waitFor();
      assert.equal(await page.locator('.discovery-facts dd').count(), 3);
      assert.equal(await page.locator('.discovery-preview-body > .discovery-info').count(), 1);
      await page.locator('.discovery-example').filter({ hasText: '500 eligible Fire damage' }).waitFor();
      await page.getByText('Full definition', { exact: true }).click();
      await page.locator('.discovery-details .discovery-info').filter({ hasText: 'Flammability' }).waitFor();
      await catalog.fill('Festering Wounds');
      await page.locator('.discovery-hit').filter({ hasText: /Festering Wounds · / }).first().click();
      await button(page, 'Open in Compendium').click();
      await heading('Festering Wounds');
      await button(tabs, 'Reading desk').click();
      await panel.getByLabel('Find mechanic').fill('Time-Lost Jewel');
      await panel.locator('.glossary-desk-term-list').getByText('Time-Lost Jewel').first().click();
      await button(panel, 'Full record').first().click();
      await heading('Time-Lost Jewel');
      await search.fill('self-cast');
      await heading('Cast');
      await button(tabs, 'Reading desk').click();
      await button(panel, 'Add to Notes').first().click();
      await button(page, 'New linked note').click();
      const linkInNote = button(page, 'Open term reference Cast').first();
      await linkInNote.waitFor();
      await page.locator('.notes-inline-ref[data-kind=term]:not([data-unavailable])').first().waitFor();
      await linkInNote.click();
      await button(page, 'Open Compendium').click();
      await heading('Cast');
      await checkWidth();
    }
    if (width <= 760) {
      await search.fill('Voltaxic Rift');
      await reader.getByRole('heading', { name: 'Voltaxic Rift', exact: true }).first().waitFor();
      await button(reader, 'Open Item library').first().click();
      const inspector = page.locator('.poe2-items-inspector');
      await button(inspector, 'Back to results').waitFor();
      await inspector.getByText('Voltaxic Rift', { exact: true }).first().waitFor();
    }
    assert.deepEqual(failures, []);
    console.log('PASS Compendium dictionary, navigation, sources, pins and notebook at ' + width + 'px');
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
