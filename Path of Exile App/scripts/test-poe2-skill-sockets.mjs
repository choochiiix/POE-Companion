import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  await mkdir('.validation', { recursive: true });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1679, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 947 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => localStorage.setItem('poe-companion.interface.v1', 'emberforge'));
    await page.goto('http://127.0.0.1:' + server.address().port);
    const open = () => page.getByRole('navigation', { name: 'App sections' })
      .getByRole('button', { name: 'Skills', exact: true }).click();
    await open();
    const slots = page.locator('.socket-rack button');
    const search = page.getByLabel('Search compatible supports');
    const results = page.locator('.socket-results button[aria-label]');
    await slots.first().waitFor();
    assert.equal(await slots.count(), 5);
    await slots.nth(3).click();
    await search.fill('Controlled Destruction');
    await page.getByRole('button', { name: 'Socket Controlled Destruction', exact: true }).click();
    await slots.nth(3).getByText('Controlled Destruction').waitFor();
    await page.reload();
    await open();
    await slots.nth(3).getByText('Controlled Destruction').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.screenshot({ path: '.validation/skills-' + width + '.png' });
    await slots.nth(3).click();
    await results.first().click();
    assert.doesNotMatch(await slots.nth(3).innerText(), /Controlled Destruction/);
    await slots.nth(3).click();
    await page.locator('.socket-current button').click();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 0);
    for (let i = 0; i < 5; i++) await results.first().click();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 5);
    assert.equal(await search.count(), 0);
    await slots.first().click();
    await search.waitFor();
    for (const [name, count] of [['Trinity', 5], ['Abiding Hex', 0]]) {
      await page.getByLabel('Search gems').fill(name);
      if (name === 'Abiding Hex') {
        await page.getByText('No gems match this search.', { exact: true }).waitFor();
        await page.getByLabel('Gem type', { exact: true }).click();
        await page.getByRole('listbox', { name: 'Gem type options' })
          .getByRole('option', { name: 'Support', exact: true }).click();
      }
      await page.locator('.poe2-skill-result').getByText(name, { exact: true }).first().click();
      assert.equal(await slots.count(), count);
    }
    await page.close();
    console.log('Skill sockets passed at', width);
  }
} finally {
  await browser?.close();
  server.close();
}
