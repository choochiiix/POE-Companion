import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const artifactDir = resolve(process.env.POE_QA_ARTIFACT_DIR || '.validation');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  await mkdir(artifactDir, { recursive: true });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1679, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 947 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(45000);
    await page.addInitScript(() => localStorage.setItem('poe-companion.interface.v1', 'emberforge'));
    await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'domcontentloaded' });
    const open = () => page.getByRole('navigation', { name: 'App sections' })
      .getByRole('button', { name: 'Skills', exact: true }).click();
    await open();
    const slots = page.locator('.socket-rack button');
    const search = page.getByLabel('Search compatible supports');
    const results = page.locator('.socket-results button[aria-label]');
    await slots.first().waitFor();
    assert.equal(await slots.count(), 5);
    assert.match(await slots.first().getAttribute('aria-label'), /available$/);
    if (width > 1140) {
      const paneX = await Promise.all([
        page.locator('.poe2-skill-browser').boundingBox(),
        page.locator('.poe2-skill-detail').boundingBox(),
        page.locator('.socket-panel').boundingBox(),
      ]);
      assert.ok(paneX[0].x < paneX[1].x && paneX[1].x < paneX[2].x,
        'Library, selected skill and sockets follow the editing sequence');
    }
    const addToSet = page.getByRole('button', { name: 'Add to this set', exact: true });
    const addGroup = page.getByRole('button', { name: 'Add as new group', exact: true });
    assert.equal(await addToSet.count(), 1);
    assert.equal(await addGroup.count(), 0);
    await slots.first().click();
    await search.fill('Accelerated Growth');
    await page.locator('.socket-conflicts').getByText('Accelerated Growth', { exact: true }).waitFor();
    assert.match(await page.locator('.socket-conflicts').innerText(), /Incompatible/);
    await search.clear();
    await page.locator('.skill-class-disclosure > summary').click();
    const classes = page.getByRole('group', { name: 'Skill class' });
    const chooseClass = name => classes.getByRole('button', { name, exact: true }).click();
    const rows = page.locator('.poe2-skill-result');
    await chooseClass('Crossbow');
    await rows.getByText('Explosive Grenade', { exact: true }).waitFor();
    assert.equal(await rows.getByText('Fireball', { exact: true }).count(), 0);
    const tiers = (await rows.locator('.skill-tier').allTextContents()).map(t => Number(t.slice(1)));
    assert.ok(tiers.length > 1);
    assert.deepEqual(tiers, [...tiers].sort((a, b) => a - b));
    await page.screenshot({ path: resolve(artifactDir, 'classes-' + width + '.png') });
    await page.getByLabel('Search gems').fill('Fireball');
    assert.equal(await rows.count(), 0);
    await chooseClass('Elemental');
    await rows.getByText('Fireball', { exact: true }).waitFor();
    await page.getByLabel('Search gems').clear();
    await chooseClass('Axe');
    await page.getByText(/Axe skills are coming soon/).waitFor();
    await chooseClass('All gems');
    await rows.getByText('Abyssal Apparition', { exact: true }).waitFor();
    await slots.nth(3).click();
    await search.fill('30% more Hit Damage');
    await page.getByRole('button', { name: 'Add Controlled Destruction to socket 4', exact: true }).waitFor();
    await search.fill('Controlled Destruction');
    await page.getByRole('button', { name: 'Add Controlled Destruction to socket 4', exact: true }).click();
    await slots.nth(3).getByText('Controlled Destruction').waitFor();
    assert.match(await slots.nth(3).getAttribute('aria-label'), /occupied$/);
    await addGroup.waitFor();
    assert.equal(await addToSet.count(), 0);
    await page.reload();
    await open();
    await slots.nth(3).getByText('Controlled Destruction').waitFor();
    const linked = page.getByRole('region', { name: 'Socketed support effects' });
    const controlled = linked.getByRole('group', { name: 'Socket 4 · Controlled Destruction' });
    await controlled.waitFor();
    assert.match(await linked.innerText(), /30% more Hit Damage/);
    assert.match(await linked.innerText(), /cannot deal Critical Hits/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.screenshot({ path: resolve(artifactDir, 'skills-' + width + '.png') });
    await slots.nth(3).click();
    await results.first().click();
    assert.equal(await controlled.count(), 0);
    assert.doesNotMatch(await slots.nth(3).innerText(), /Controlled Destruction/);
    await slots.nth(3).click();
    await page.locator('.socket-current button').click();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 0);
    assert.equal(await linked.count(), 0);
    for (let i = 0; i < 5; i++) await results.first().click();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 5);
    assert.equal(await search.count(), 0);
    await slots.first().click();
    await search.waitFor();
    await page.getByLabel('Search gems').fill('Flame Breath');
    await rows.getByText('Flame Breath', { exact: true }).first().click();
    const effects = page.locator('.gem-card .gem-effect-rows');
    await effects.first().getByText('100%', { exact: true }).first().waitFor();
    assert.match(await effects.first().innerText(), /Physical damage to Fire damage/);
    assert.ok(await effects.first().locator('li').count() >= 9);
    assert.match(await effects.nth(1).innerText(), /Rage cost/);
    assert.equal(await linked.count(), 0);
    for (const [index, name] of ['Defy II', 'Efficiency II', 'Elemental Penetration', 'Fiery Death', 'Fire Attunement'].entries()) {
      await search.fill(name);
      await page.getByRole('button', { name: 'Add ' + name + ' to socket ' + (index + 1), exact: true }).first().click();
    }
    assert.equal(await linked.getByRole('group').count(), 5);
    assert.equal(await linked.locator('img, h5').count(), 0);
    const nativeColor = await effects.first().locator('li').first().evaluate(el => getComputedStyle(el).color);
    const supportColors = await linked.locator('li, li strong').evaluateAll(nodes =>
      [...new Set(nodes.map(el => getComputedStyle(el).color))]);
    assert.equal(supportColors.length, 1);
    assert.notEqual(supportColors[0], nativeColor);
    assert.match(await linked.innerText(), /Explosion radius is 2 metres/);
    if (width === 1679) {
      await page.evaluate(() => window.scrollTo(0, 0));
      const bounds = await linked.boundingBox();
      assert.ok(bounds.y + bounds.height <= 947,
        'All Flame Breath modifiers should fit above the fold, last row ends at ' + (bounds.y + bounds.height));
    }
    assert.match(await linked.innerText(), /40% less Cost/);
    assert.match(await linked.innerText(), /50% less Cold and Lightning Damage/);
    assert.match(await linked.innerText(), /25% of Damage as Extra Fire Damage/);
    await page.locator('.gem-card').screenshot({ path: resolve(artifactDir, 'flame-' + width + '.png') });
    for (const [name, count] of [['Trinity', 5], ['Abiding Hex', 0]]) {
      await page.getByLabel('Search gems').fill(name);
      if (name === 'Abiding Hex') {
        await page.locator('.skill-empty').filter({ hasText: 'No gems match these filters.' }).waitFor();
        await page.getByRole('button', { name: 'Reset filters', exact: true }).waitFor();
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
