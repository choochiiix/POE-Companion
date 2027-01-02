import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const artifactDir = resolve(process.env.POE_QA_ARTIFACT_DIR || '.validation');
const { gems } = JSON.parse(await readFile(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
const categories = [
  'Quarterstaff', 'Dagger & Trap', 'Elemental', 'Occult', 'Primal', 'Flail',
  'Mace', 'Axe', 'Crossbow', 'Sword', 'Spear', 'Bow',
];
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
    const classes = page.getByRole('group', { name: 'Skill class' });
    const category = name => classes.getByRole('button', { name, exact: true });
    const chooseClass = name => category(name).click();
    const types = page.getByRole('group', { name: 'Gem type' });
    const chooseType = name => types.getByRole('button', { name, exact: true }).click();
    assert.equal(await types.getByRole('button').count(), 2);
    assert.equal(await types.getByRole('button', { name: 'Skill gems' }).getAttribute('aria-pressed'), 'true');
    const rows = page.locator('.poe2-skill-result');
    const library = page.locator('.poe2-skill-browser');
    const beforeBrowsing = await savedBuild();
    const filters = library.getByRole('button', { name: /^Skill filters/ });
    const finder = page.getByRole('dialog', { name: 'Skill filters' });
    await filters.press('Enter');
    const tagPicker = finder.getByLabel('Require gem tag', { exact: true });
    await tagPicker.press('Enter');
    const menu = finder.locator('.spring-dropdown-menu:popover-open');
    const filterTags = menu.getByRole('combobox');
    await filterTags.fill('fiRe');
    const fire = menu.getByRole('option', { name: 'Fire', exact: true });
    await fire.locator('mark').filter({ hasText: 'Fire' }).waitFor();
    assert.equal(await menu.locator('.spring-dropdown-count').innerText(), String(await menu.getByRole('option').count()));
    await filterTags.fill('no-tag-qqq');
    await menu.getByText('No matching options').waitFor();
    assert.ok(await menu.locator('.spring-dropdown-count').isHidden());
    await filterTags.press('Escape');
    await finder.getByRole('button', { name: 'Projectile attacks' }).click();
    await finder.getByRole('button', { name: /^Filter and inspect / }).first().waitFor();
    await page.keyboard.press('Escape');
    await finder.waitFor({ state: 'hidden' });
    assert.equal(await filters.evaluate(el => el === document.activeElement), true);
    assert.equal(await library.getByRole('button', { name: 'Clear skill filters' }).count(), 0);
    await filters.click();
    await finder.getByRole('button', { name: 'Manual spells' }).click();
    const show = finder.getByRole('button', { name: /^Show [1-9]/ });
    const resultCount = (await show.innerText()).match(/\d+/)[0];
    await show.click();
    await finder.waitFor({ state: 'hidden' });
    assert.equal(await types.getByRole('button', { name: 'Skill gems' }).locator('span').innerText(), resultCount);
    await library.getByRole('button', { name: 'Clear skill filters' }).click();
    assert.equal(await savedBuild(), beforeBrowsing);
    assert.deepEqual(await classes.getByRole('button').allTextContents(),
      [...categories, 'Equipped gems', 'All gems']);
    assert.equal(await category('All gems').getAttribute('aria-pressed'), 'true');
    assert.ok(await classes.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return [...el.querySelectorAll('button')].every(button => {
        const box = button.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.top >= rect.top && box.bottom <= rect.bottom &&
          box.left >= rect.left && box.right <= rect.right;
      });
    }), 'All category controls must be visible without opening a filter or scrolling the category list');
    await category('All gems').press('Home');
    assert.equal(await category('Quarterstaff').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('ArrowRight');
    assert.equal(await category('Dagger & Trap').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('End');
    const list = library.locator('.poe2-skill-results');
    await list.evaluate(el => { el.scrollTop = 240; });
    assert.ok(await list.evaluate(el => el.scrollTop > 0));
    for (const name of categories) {
      await chooseClass(name);
      const expected = gems.filter(gem => gem.name !== 'Coming Soon' && gem.kind === 'active' &&
        gem.craftingTypes?.includes(name)).sort((a, b) => (a.craftingLevel ?? 99) - (b.craftingLevel ?? 99));
      const spirit = gem => [4, 8, 14].includes(gem.craftingLevel);
      assert.deepEqual(await rows.locator('strong').allTextContents(),
        expected.filter(gem => !spirit(gem)).map(gem => gem.name), name);
      assert.equal(await list.evaluate(el => el.scrollTop), 0);
      await chooseType('Spirit gems');
      assert.deepEqual(await rows.locator('strong').allTextContents(),
        expected.filter(spirit).map(gem => gem.name), name + ' spirit');
      assert.equal(await category(name).getAttribute('aria-pressed'), 'true');
      await chooseType('Skill gems');
    }
    await chooseClass('Equipped gems');
    await library.getByText('No gems equipped in Set 1.').waitFor();
    assert.equal(await rows.count(), 0);
    assert.equal(await savedBuild(), beforeBrowsing, 'Browsing a category must not equip a gem');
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
    assert.equal(await rows.count(), 0);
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
    const beforeEquipped = await savedBuild();
    await chooseClass('Equipped gems');
    assert.deepEqual(await rows.locator('strong').allTextContents(), ['Fireball']);
    await chooseType('Spirit gems');
    assert.equal(await rows.count(), 0);
    assert.equal(await library.locator('[data-gem-role="support"]').count(), 0);
    await chooseType('Skill gems');
    await chooseClass('All gems');
    assert.equal(await savedBuild(), beforeEquipped, 'Changing the equipped view does not alter groups or links');
    const controlled = linked.getByRole('group', { name: 'Socket 4 · Controlled Destruction' });
    await controlled.waitFor();
    const title = controlled.getByRole('button', { name: 'Controlled Destruction' });
    await title.press('Enter');
    const supportDialog = page.getByRole('dialog', { name: 'Support gem' });
    await supportDialog.getByRole('heading', { name: 'Controlled Destruction' }).waitFor();
    await page.keyboard.press('Escape');
    await supportDialog.waitFor({ state: 'hidden' });
    assert.ok(await title.evaluate(el => el === document.activeElement));
    assert.equal(await savedBuild(), beforeEquipped);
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
      if (name === 'Elemental Penetration') {
        const summary = previews.locator('summary').filter({ has: page.getByText(name, { exact: true }) }).first();
        await summary.getByText('120% cost', { exact: true }).waitFor();
      }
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
    const progression = page.getByRole('button', { name: 'Gem progression', exact: true });
    await progression.click();
    const chart = page.getByRole('dialog', { name: /Gem progression.*Perforate/ });
    const slider = chart.getByRole('slider');
    await slider.press('Home');
    await slider.press('ArrowRight');
    assert.equal(await slider.getAttribute('aria-valuenow'), '2');
    await chart.getByRole('button', { name: 'A Lv 13' }).click();
    await slider.press('End');
    assert.equal(await slider.getAttribute('aria-valuenow'), '40');
    await chart.getByRole('button', { name: 'B Lv 2' }).click();
    await slider.locator('svg').click();
    assert.equal(await slider.getAttribute('aria-valuenow'), '20');
    await page.keyboard.press('Escape');
    await chart.waitFor({ state: 'hidden' });
    assert.equal(await page.getByLabel('Preview level', { exact: true }).inputValue(), '13');
    assert.equal(await savedBuild(), saved, 'Exploring the level chart cannot change a skill group');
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
    await page.getByRole('button', { name: 'Back to Flame Breath', exact: true }).press('Enter');
    const restored = page.locator('.poe2-skill-detail[data-editing=true]:focus');
    await restored.getByRole('heading', { name: 'Flame Breath', exact: true }).waitFor();
    assert.equal(await linked.getByRole('group').count(), 5);
    assert.equal(await savedBuild(), saved, 'Returning to the socketed skill must preserve links and level');
    await page.getByLabel('Search gems').fill('Trinity');
    assert.equal(await rows.getByText('Trinity', { exact: true }).count(), 0);
    await chooseType('Spirit gems');
    await rows.getByText('Trinity', { exact: true }).first().click();
    assert.equal(await slots.count(), 5);
    await page.getByLabel('Search gems').fill('Abiding Hex');
    await page.locator('.skill-empty').filter({ hasText: 'No gems match these filters.' }).waitFor();
    await page.getByRole('button', { name: 'Reset filters', exact: true }).waitFor();
    await chooseType('Skill gems');
    assert.equal(await rows.count(), 0);
    await search.fill('Abiding Hex');
    await page.locator('.socket-panel .support-preview').filter({ hasText: 'Abiding Hex' })
      .locator('summary').first().waitFor();
    assert.equal(await slots.count(), 5);
    assert.equal(await savedBuild(), saved);
    await page.getByLabel('Search gems').fill('Artillery Ballista');
    await rows.getByText('Artillery Ballista', { exact: true }).first().click();
    await search.fill("Cirel's Cultivation");
    const cultivation = previews.filter({ hasText: "Cirel's Cultivation" });
    await cultivation.locator('.support-preview-copy').waitFor();
    assert.equal((await cultivation.innerText()).match(/115%/g)?.length, 1);
    assert.equal(await cultivation.locator('[data-rules=false] li').count(), 3);
    const rules = cultivation.locator('[data-rules=true]');
    assert.equal(await rules.locator('li').count(), 3);
    assert.match(await rules.innerText(), /only have one active Totem/);
    assert.match(await rules.innerText(), /4 metres/);
    assert.ok(await cultivation.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.equal(await savedBuild(), saved);
    await page.close();
    console.log('Skill sockets passed at', width);
  }
} finally {
  await browser?.close();
  server.close();
}
