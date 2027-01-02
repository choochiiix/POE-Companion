import { chooseItemTool, workshopControls } from './poe2-workshop-browser.mjs';
import { makeServer } from '../crafting-ui/server.mjs';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const captures = (process.env.POE_QA_ARTIFACT_DIR || '.validation/qa-' + Date.now()) + '/item-cards/';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser, page;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  page = await context.newPage();
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))errors.push(r.url())});
  const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const nav=name=>page.getByRole('navigation',{name:'App sections'}).getByRole('button',{name,exact:true}).click();
  await page.goto(origin);
  await nav('Item library');
  const toolsTrigger = page.getByRole('button', { name: 'Item tools', exact: true });
  await toolsTrigger.click();
  const toolsMenu = page.getByRole('group', { name: 'Item tools', exact: true });
  for (const name of ['Library', 'Rare editor', 'Item vault']) await toolsMenu.getByRole('button', { name, exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await toolsTrigger.waitFor({ state: 'visible' });
  assert.equal(await toolsTrigger.evaluate(el => el === document.activeElement), true, 'Escape restores focus to Tools');
  const entries = page.locator('.poe2-item-card-select');
  const inspector = page.locator('.poe2-items-inspector');
  await entries.first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  const sixth = await entries.nth(5).boundingBox();
  assert.ok(sixth && sixth.y + sixth.height <= 844, 'Six complete gallery items fit on a phone');
  await toolsTrigger.click();
  await toolsMenu.getByRole('button', { name: 'Scout filters' }).click();
  const terms = toolsMenu.getByRole('searchbox', { name: /Modifier terms/ });
  await terms.fill('life');
  await terms.press('Escape');
  assert.equal(await toolsMenu.isVisible(), false);
  await btn('Remove Scout filter').click();
  assert.equal(await page.locator('.catalog-active-filters').count(), 0);
  const first = entries.first();
  const second = entries.nth(1);
  for (const width of [1679, 390]) {
    await page.setViewportSize({ width, height: 947 });
    if (await btn('Back to results').isVisible()) await btn('Back to results').click();
    await second.click();
    await inspector.getByRole('heading', { name: await second.locator('strong').innerText(), exact: true }).waitFor();
    assert.equal(await second.getAttribute('aria-pressed'), 'true');
    assert.equal(await first.getAttribute('aria-pressed'), 'false');
    assert.doesNotMatch(await second.innerText(), /attribute requirements/i);
    const resultsBox = await page.locator('.poe2-items-results').boundingBox();
    const previewBox = await inspector.boundingBox();
    if (width === 1679) assert.ok(previewBox.x >= resultsBox.x + resultsBox.width);
    else {
      assert.equal(resultsBox, null, 'On phones, details replace the gallery');
      assert.ok(previewBox && previewBox.width <= width);
    }
    await page.screenshot({ path: captures + 'library-' + width + '.png' });
    if (width === 390) {
      await btn('Back to results').click();
      await page.waitForFunction(() => document.activeElement.matches('.poe2-item-card-select[aria-pressed=true]'));
    }
    await first.press('Enter');
    await inspector.getByRole('heading', { name: await first.locator('strong').innerText(), exact: true }).waitFor();
  }
  await page.setViewportSize({width:1440,height:960});
  const compare = btn(/^Compare shortlist,/);
  assert.equal(await compare.count(), 0);
  await first.press('s');
  await second.press('s');
  await btn('Compare shortlist, 2 of 8 saved').waitFor();
  await compare.press('Enter');
  const comparison = page.getByRole('region', { name: 'Scrollable shortlisted item comparison' });
  await comparison.waitFor();
  assert.deepEqual(await comparison.locator('thead strong').allTextContents(),
    await entries.locator('strong').allTextContents().then(names => names.slice(0, 2)));
  await page.setViewportSize({ width: 390, height: 720 });
  const columns = page.getByRole('group', { name: 'Comparison columns' });
  await columns.getByRole('button', { name: 'Next item column' }).press('Enter');
  await columns.getByText('2 of 2', { exact: true }).waitFor();
  assert.ok(await comparison.evaluate(el => el.scrollLeft > 0));
  await comparison.evaluate(el => { el.scrollTop = el.scrollHeight; });
  assert.ok(await comparison.evaluate(el => Math.abs(el.querySelector('thead th').getBoundingClientRect().top -
    el.getBoundingClientRect().top) < 3), 'Column headers stay visible over long modifier lists');
  await columns.getByRole('button', { name: 'Previous item column' }).press('Enter');
  await columns.getByText('1 of 2', { exact: true }).waitFor();
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByLabel('Differences only').press('Escape');
  assert.ok(await compare.evaluate(el => el === document.activeElement));
  await second.press('s');
  await first.press('s');
  assert.equal(await compare.count(), 0);
  const showFilters = () => page.getByRole('button', { name: /^Filters/ }).click();
  await showFilters();
  const types = page.getByRole('group', { name: 'Base type', exact: true });
  await types.getByRole('button', { name: 'Bow', exact: true }).click();
  assert.ok(await page.locator('.poe2-item-card-select').count());
  assert.ok((await entries.locator('small').allInnerTexts()).every(text => /(?:^|· )Bow$/.test(text)));
  const query = page.getByRole('searchbox', {name:'Search names, bases, tags and modifiers'});
  await query.fill('mod:"attack speed"');
  await page.locator('.poe2-item-card .catalog-card-effect mark').filter({ hasText: 'attack speed' }).first().waitFor();
  await query.fill('Quill Rain');
  assert.equal(await page.locator('.poe2-item-card .catalog-card-effect').count(), 0);
  assert.equal(await page.locator('.poe2-item-card-select').count(), 1);
  await query.clear();
  await query.press('ArrowDown');
  assert.equal(await page.locator('.poe2-item-card-select').first().evaluate(el => el === document.activeElement), true, 'Search hands keyboard focus to the first result');
  await query.focus();
  const filterPanel = page.locator('#catalog-refinements');
  await filterPanel.getByRole('group', { name: 'Base type', exact: true }).getByRole('button', { name: 'Belt', exact: true }).click();
  await page.getByRole('button', { name: /^Filters/ }).click();
  assert.equal(await filterPanel.isVisible(), false, 'Closing filters keeps the selected type applied');
  assert.match(await page.locator('.poe2-items-result-count').innerText(), /uniques/);
  assert.ok(await btn('Remove Type · Belt filter').isVisible());
  for (const width of [1215, 390]) {
    await page.setViewportSize({width, height: 861});
    await page.locator('.catalog-picker').screenshot({ path: `${captures}catalog-types-${width}.png` });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await showFilters();
  await types.getByRole('button', { name: 'Belt', exact: true }).focus();
  await page.keyboard.press('Enter');
  assert.ok((await entries.locator('small').allInnerTexts()).every(text => /(?:^|· )Belt$/.test(text)));
  await btn('All types').click();
  await page.setViewportSize({width:1440, height:960});
  const colors = new Set();
  async function capture(rarity) {
    // Crafting can still show the same item during the transition to the
    // vault. Wait for the destination before measuring the responsive card.
    const destination = rarity === 'Rare' ? page : page.getByRole('region',{name:'Item vault',exact:true});
    const card = destination.locator('.design-card[data-rarity="'+rarity+'"]:visible');
    const face = card.locator('.item-tooltip');
    await face.waitFor();
    colors.add(await face.locator('h3').evaluate(el => getComputedStyle(el).color));
    const text = await face.innerText();
    assert.doesNotMatch(text,/attack_time|Metadata\/|additional_all|Raw |0 Str|0 Int|0 Dex/);
    for (const width of [1440,832,390]) {
      await page.setViewportSize({width,height:947});
      await face.waitFor({state:'visible'});
      await face.scrollIntoViewIfNeeded();
      await face.screenshot({path:captures + 'item-card-'+rarity+'-'+width+'.png'});
      assert.ok(await face.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth),rarity+' overflow '+width);
      if (rarity==='Rare' && width===832) await card.locator('..').screenshot({path:captures + 'item-card-panel.png'});
    }
    await page.setViewportSize({width:1440,height:947});
    return text;
  }
  await chooseItemTool(page, 'Rare editor');
  await page.getByLabel('Search bases').fill('Golden Blade');
  await btn(/^Golden Blade · One Hand Sword/).first().click();
  const rare=await capture('Rare');
  for (const value of ['3–28','5.00%','1.10','+16 to all Attributes']) assert.ok(rare.includes(value),rare);
  const summary=page.locator('.design-card:visible summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  await page.getByText(/Raw additional_all_attributes/).first().waitFor();
  await page.keyboard.press('Enter');
  await chooseItemTool(page, 'Library');
  const search=page.getByRole('searchbox', {name:'Search names, bases, tags and modifiers'});
  const library = page.locator('.poe2-item-details .item-tooltip');
  await search.fill('Astramentis');
  await library.getByRole('heading', {name: 'Astramentis'}).waitFor();
  assert.equal(await library.getByRole('group', {name: 'Implicit', exact: true}).locator('.item-effect').count(), 1);
  const effects = library.getByRole('group', {name: 'Explicit', exact: true}).locator('.item-effect');
  assert.equal(await effects.count(), 2);
  for (const width of [1215, 390]) {
    await page.setViewportSize({width, height: 748});
    if (width === 390) await entries.first().press('Enter');
    await library.screenshot({path:captures + 'astramentis-' + width + '.png'});
    assert.ok(await effects.nth(1).evaluate(el => {
      const style = getComputedStyle(el);
      return style.fontVariantCaps === 'normal' && parseFloat(style.marginTop) >= 4 &&
        el.scrollWidth <= el.clientWidth + 1;
    }));
  }
  await page.setViewportSize({width:1440, height:947});
  await search.fill('Quill Rain');
  await library.getByRole('heading',{name:'Quill Rain'}).waitFor();
  assert.match(await library.innerText(),/Rigwald/);
  await btn('Save to vault').click();
  await chooseItemTool(page, 'Item vault');
  assert.match(await capture('Unique'),/Rigwald/);
  await chooseItemTool(page, 'Library');
  await btn(/^Bases/).click();
  await search.fill('Shortbow');
  await btn('Save to vault').click();
  await chooseItemTool(page, 'Item vault');
  assert.match(await capture('Normal'),/7–14/);
  await nav('Crafting');
  const ws = workshopControls(page);
  await ws.start();
  await ws.apply('Orb of Transmutation');
  await ws.btn('Full item card').click();
  const live=page.getByRole('dialog', {name:'Full item card'}).locator('.design-card[data-rarity="Magic"] .item-tooltip');
  await live.waitFor();
  assert.ok((await live.boundingBox()).width >= 300, 'Full card has room for its property and modifier bands');
  const liveText=await live.innerText();
  await ws.close();
  await btn('Equip in PoE2 build').click();
  await nav('Character');
  await page.getByRole('group',{name:'Equipment display'}).getByRole('button',{name:'Cards',exact:true}).click();
  const equipped=page.locator('.poe2-equipment-slot .item-tooltip').first();
  await equipped.waitFor();
  assert.equal(await equipped.innerText(),liveText);
  await nav('Crafting');
  const currentCraft=page.locator('#poe2CraftingPanel .poe2-craft-item');
  await currentCraft.getByRole('button',{name:'Save to vault',exact:true}).click();
  await currentCraft.getByRole('button',{name:'More actions',exact:true}).click();
  await currentCraft.getByRole('button',{name:'Open vault',exact:true}).click();
  const magic = await capture('Magic');
  assert.doesNotMatch(magic, /SwordImplicitDisplay/);
  assert.match(magic, /7\.4%/);
  assert.equal(colors.size,4);
  await nav('Compendium');
  await page.getByLabel('Search the PoE2 reference').fill('Quill Rain');
  await page.locator('.poe2-compendium-row').filter({hasText:'Quill Rain'}).first().click();
  await page.locator('.poe2-compendium-inspector .item-tooltip').getByText('Quill Rain',{exact:true}).waitFor();
  await nav('Theorycrafting');
  await btn('Unique first').click();
  await page.locator('#poe2TheorycraftingPanel .design-card[data-rarity="Unique"]').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS rarity colors, Golden Blade properties, keyboard disclosure, flavour and 1440/832/390 layouts');
} catch(e) {
  if(page)console.error((await page.locator('main').innerText()).slice(-1400));
  throw e;
} finally {
  await browser?.close();
  server.close();
}
