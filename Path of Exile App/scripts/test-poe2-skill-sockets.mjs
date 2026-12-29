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
  for (const width of [1679, 1024, 390]) {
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
    const savedBuild = () => page.evaluate(() => localStorage.getItem('poe-companion.poe2.build.v1'));
    await slots.first().waitFor();
    await page.getByRole('heading', { name: 'Equipped supports', exact: true }).waitFor();
    await page.getByText('Search supports', { exact: true }).waitFor();
    assert.equal(await slots.count(), 5);
    assert.match(await slots.first().getAttribute('aria-label'), /available$/);
    if (width >= 1024) {
      const [library, detail, sockets] = await Promise.all([
        page.locator('.poe2-skill-browser').boundingBox(),
        page.locator('.poe2-skill-detail').boundingBox(),
        page.locator('.socket-panel').boundingBox(),
      ]);
      assert.ok(detail.x < sockets.x, 'Equipped supports belong to the right of the skill');
      if (width > 1140) assert.ok(library.x < detail.x, 'The library belongs to the left on wide screens');
      else assert.ok(library.y < detail.y && library.width >= detail.width + sockets.width,
        'The library uses the full row above both panes at medium widths');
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
    const previews = page.locator('.support-socket-choice > details');
    const firstSummary = previews.first().locator('summary');
    await firstSummary.press('Enter');
    await previews.first().locator('.support-preview-copy').waitFor();
    await previews.nth(1).locator('summary').press('Space');
    assert.equal(await previews.first().getAttribute('open'), null);
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 0,
      'Reading support effects must not link the support');
    await search.fill('30% more Hit Damage');
    await page.getByRole('button', { name: 'Add Controlled Destruction to socket 4', exact: true }).waitFor();
    assert.equal(await previews.filter({ hasText: 'Controlled Destruction' }).count(), 1);
    await search.fill('Controlled Destruction');
    await page.getByRole('button', { name: 'Add Controlled Destruction to socket 4', exact: true }).press('Enter');
    await slots.nth(3).getByText('Controlled Destruction').waitFor();
    await page.locator('.socket-tools input:focus').waitFor();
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
    const linkedSummary = page.locator('.socket-linked > summary');
    await linkedSummary.click();
    assert.equal(await controlled.isVisible(), false);
    await linkedSummary.click();
    await controlled.waitFor();
    await slots.nth(3).click();
    await results.first().click();
    assert.equal(await controlled.count(), 0);
    assert.doesNotMatch(await slots.nth(3).innerText(), /Controlled Destruction/);
    await slots.nth(3).click();
    await page.locator('.socket-current button').press('Space');
    await page.locator('.socket-tools input:focus').waitFor();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 0);
    assert.equal(await linked.count(), 0);
    for (let i = 0; i < 5; i++) await results.first().click();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 5);
    const fullBuild = await savedBuild();
    await search.fill('damage');
    await previews.first().locator('summary').click();
    await previews.first().locator('.support-preview-copy').waitFor();
    assert.equal(await results.count(), 0, 'A full rack requires an explicit replacement target');
    assert.equal(await savedBuild(), fullBuild, 'Inspecting a candidate must not replace an equipped support');
    await slots.first().click();
    assert.equal(await search.inputValue(), 'damage');
    assert.match(await results.first().getAttribute('aria-label'), /^Replace .+ with /);
    assert.equal(await savedBuild(), fullBuild, 'Choosing a replacement target is only a preview');
    const beforeSwap = await slots.allTextContents();
    const replacement = await previews.first().locator('summary strong').innerText();
    await results.first().click();
    assert.deepEqual(await slots.allTextContents(), [replacement, ...beforeSwap.slice(1)],
      'Only the chosen support changes when replacing a gem in a full rack');
    await page.getByLabel('Search gems').fill('Flame Breath');
    await rows.getByText('Flame Breath', { exact: true }).first().click();
    assert.equal(await search.inputValue(), '');
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 0);
    const effects = page.locator('.gem-card .gem-effect-rows');
    await effects.first().getByText('100%', { exact: true }).first().waitFor();
    assert.match(await effects.first().innerText(), /Physical damage to Fire damage/);
    assert.ok(await effects.first().locator('li').count() >= 9);
    assert.match(await effects.nth(1).innerText(), /Rage cost/);
    assert.equal(await linked.count(), 0);
    await search.fill('Explosion radius is 2 metres');
    const fiery = previews.filter({ hasText: 'Fiery Death' });
    await fiery.locator('summary').waitFor();
    if (!await fiery.evaluate(el => el.open)) await fiery.locator('summary').click();
    assert.match(await fiery.innerText(), /Explosion radius is 2 metres/);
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
    const saved = await savedBuild();
    await page.getByLabel('Search gems').fill('Perforate');
    await rows.getByText('Perforate', { exact: true }).first().click();
    assert.equal(await page.locator('.socket-rack [data-filled=true]').count(), 0);
    assert.equal(await page.locator('.linked-effects').count(), 0);
    await page.getByLabel('Preview level', { exact: true }).fill('13');
    const reference = page.locator('.gem-reference');
    const tabs = reference.getByRole('tab');
    assert.deepEqual(await tabs.allTextContents(), ['Strikes', 'Drill', 'Blood Waves', 'Sand Disks']);
    const facts = reference.locator(':scope > .gem-facts');
    assert.match(await facts.innerText(), /16 Mana/);
    assert.equal(await facts.getByText('Quality', { exact: true }).count(), 0);
    await tabs.first().press('End');
    const part = reference.getByRole('tabpanel');
    assert.match(await part.innerText(), /111%/);
    await tabs.last().press('ArrowLeft');
    assert.match(await part.innerText(), /188%/);
    assert.equal(await savedBuild(), saved, 'Reading parts and preview levels must leave the build alone');
    assert.equal(await reference.evaluate(el => el.scrollWidth <= el.clientWidth), true);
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
