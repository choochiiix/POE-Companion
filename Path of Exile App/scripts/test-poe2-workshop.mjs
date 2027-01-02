import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';
import { parseCatalog, withWorkshopTargets } from '../crafting-engine/poe2/engine.ts';
import { simulateRecipe } from '../crafting-engine/poe2/recipe-simulation.ts';
import { artOutsideMilestone } from './poe2-workshop-art-scope.mjs';
import { workshopControls } from './poe2-workshop-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const diagnostics = [];
const checks = [];
const captures = [];
const passed = name => { console.log('PASS ' + name); checks.push(name); };
const urls = new Set();
const viewport = [1440, 1100, 390];
const digest = data => createHash('sha256').update(data).digest('hex');
const filepath = 'docs/POE2-WORKSHOP-BROWSER.json';
const capturesRoot = resolve(process.env.POE2_WORKSHOP_OUTPUT_DIR || '.validation/carbon-ink/workshop-browser');
let browser, page;
try {
  await mkdir(capturesRoot, { recursive: true });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const profile = await browser.newContext({ viewport: { width: viewport[0], height: 960 },
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  await profile.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    diagnostics.push('External request ' + url.href);
    return route.abort();
  });
  page = await profile.newPage();
  page.setDefaultTimeout(8500);
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', e => diagnostics.push(e.message));
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) diagnostics.push(message.type() + ' ' + message.text().slice(0, 260));
  });
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400) diagnostics.push(response.status() + ' ' + path);
    urls.add(path);
  });
  page.on('requestfailed', req => {
    // A closed worker or disconnected image may cancel an in-flight local response.
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') diagnostics.push('Request failure ' + req.url());
  });
  const { panel, btn, start, apply, inspect, view, picker, inspector, item, select, chooseTool, close, search } = workshopControls(page);
  const nav = name => page.getByRole('navigation', { name: 'App sections' }).getByRole('button', {name, exact: true}).click();
  const open = async name => {
    if (name === 'Recipes') await chooseTool('Experiments', name);
    else if (name === 'Modifier pool') await chooseTool('Item tools', name);
    else await btn(name).click();
    await page.getByRole('dialog').waitFor();
  };
  const resize = width => page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
  const expectText = async (locator, pattern) => assert.match(await locator.innerText(), pattern);
  const stepCount = async () => Number((await panel.locator('.ws-tools').getByRole('button', { name: /History/ }).innerText()).match(/\d+/)[0]);
  const rollRecord = async () => {
    const record = item.locator('.ws-roll-sources');
    if (!await record.evaluate(el => el.open)) await record.locator('summary').first().click();
    return item.locator('.ws-rolls').innerText();
  };
  const showOmens = async () => {
    const options = inspector.locator('.ws-omens');
    assert.equal(await options.evaluate(el => el.open), false);
    await options.locator('summary').press('Enter');
    assert.equal(await options.evaluate(el => el.open), true);
  };
  const currentOffers = () => page.locator('.ws-offers input').evaluateAll(inputs => inputs.map(i => i.value));
  const storedRecipe = () => page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.recipe.v1')));
  const focused = locator => locator.evaluate(el => el === document.activeElement);
  async function screenshot(label) {
    // A new session or deep fork must remain reachable even after the tabs overflow.
    const position = await panel.locator('.poe2-craft-tabs').evaluate(bar => {
      const tab = bar.querySelector('[aria-pressed=true]').getBoundingClientRect();
      const frame = bar.getBoundingClientRect();
      return { left: tab.left - frame.left, right: frame.right - tab.right };
    });
    assert.ok(position.left >= -1 && position.right >= -1,
      label + ' active session clipped: ' + JSON.stringify(position));
    const dim = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('.ws-art')].map(img => img.decode()));
      const region = document.querySelector('.ws-dialog') ?? document.querySelector('#poe2CraftingPanel');
      const overflow = [region, ...region.querySelectorAll('.ws-panel, .ws-offers, .ws-pool, .ws-choice, .ws-actions')]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map(el => [el.className, el.scrollWidth, el.clientWidth]);
      return { viewport: innerWidth, document: document.documentElement.scrollWidth, overflow };
    });
    const file = label + '-' + dim.viewport + '.jpg';
    await page.screenshot({ path: capturesRoot + '/' + file, quality: 89, fullPage: !await page.getByRole('dialog').count() });
    captures.push(file);
    assert.ok(dim.document <= dim.viewport + 1, JSON.stringify(dim));
    assert.deepEqual(dim.overflow, [], file + ' ' + JSON.stringify(dim.overflow));
  }
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await nav('Crafting');
  await panel.locator('.ws-board').waitFor();
  await expectText(item, /Rawhide Belt/);
  assert.equal(await item.getAttribute('data-rarity'), 'rare');
  assert.equal(await panel.locator('.ws-setup').isVisible(), false);
  await btn('Experiments').press('Enter');
  await page.getByRole('menuitem', { name: 'Simulation lab' }).waitFor();
  await page.keyboard.press('Escape');
  await panel.locator('button[aria-haspopup=menu]:focus').waitFor();
  assert.ok(await focused(btn('Experiments')));
  await btn('More actions').click();
  await item.getByRole('button', { name: 'Open vault' }).waitFor();
  await btn('More actions').click();
  assert.equal(await item.getByRole('button', { name: 'Open vault' }).isVisible(), false);
  const totals = item.locator('.ws-totals summary');
  assert.deepEqual(await totals.locator('span').allTextContents(),
    ['Elemental res +42%', 'Total res +66%', 'Strength +24']);
  await totals.click();
  await expectText(item, /Fire 42% · Cold 0% · Lightning 0% · Chaos 24%/);
  await totals.click();
  const fire = item.locator('.ws-suffix .ws-modifier-row').last();
  await expectText(fire, /T1/);
  const disclosure = fire.locator('summary');
  await disclosure.press('Enter');
  await expectText(fire, /of Tzteosh/);
  await expectText(fire, /Range 41–45/);
  await expectText(fire, /Required iLvl 82/);
  await disclosure.press('Enter');
  assert.equal(await fire.locator('.ws-roll-detail').isVisible(), false);
  assert.equal(await stepCount(), 0);
  assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
  for (const width of viewport) {
    await resize(width);
    await screenshot('start');
    if (width === 390) {
      await view('Library'); await screenshot('library');
      await view('Action'); await screenshot('action');
      await view('Item');
    }
  }
  await resize(1440);
  passed('Desktop, compact and mobile layout, reduced motion and status');
  const categories = picker.getByRole('button', { name: 'Browse material categories' });
  await categories.press('Enter');
  const browserGrid = page.getByRole('dialog', { name: 'Material categories' });
  const abyss = browserGrid.getByRole('button', { name: /^Abyss, 3 usable of/ });
  await abyss.waitFor();
  assert.ok(await abyss.evaluate(el => el === document.activeElement));
  await browserGrid.getByRole('button', { name: /^Orbs,/ }).press('Enter');
  await browserGrid.waitFor({ state: 'hidden' });
  assert.equal(await picker.getByRole('button', { name: 'Orbs', exact: true }).getAttribute('aria-pressed'), 'true');
  await categories.press('Enter');
  await abyss.press('Enter');
  await browserGrid.waitFor({ state: 'hidden' });
  assert.equal(await stepCount(), 0);
  const filter = picker.getByRole('button', { name: 'Filter materials' });
  const controls = picker.locator('#ws-material-filters');
  assert.equal(await controls.isVisible(), false);
  await filter.press('Enter');
  await controls.getByRole('checkbox', { name: 'Usable only' }).check();
  assert.equal(await picker.locator('.ws-choice[data-usable=false]').count(), 0);
  assert.equal(await picker.locator('.ws-choice[data-usable=true]').count(), 3);
  await controls.getByRole('checkbox', { name: 'Usable only' }).uncheck();
  const groups = picker.getByRole('navigation', { name: 'Craft categories' }).getByRole('button');
  const categoryCount = await groups.count();
  assert.ok(categoryCount >= 12);
  async function checkFourTiers(name) {
    const family = picker.getByRole('group', { name, exact: true });
    assert.deepEqual(await family.locator('.poe2-orb-art small').allTextContents(), ['I', 'II', 'III', 'IV']);
    for (const [index, prefix] of ['Lesser ', '', 'Greater ', 'Perfect '].entries()) {
      const variant = family.getByRole('button').nth(index);
      await variant.focus();
      await page.keyboard.press('Enter');
      await inspector.getByRole('heading', { name: prefix + name, exact: true }).waitFor();
      assert.equal(await variant.getAttribute('aria-pressed'), 'true');
    }
    await select('Craft tier', 'Perfect');
    assert.deepEqual(await family.locator('.poe2-orb-art small').allTextContents(), ['IV']);
    await select('Craft tier', 'All');
    await family.scrollIntoViewIfNeeded();
    await screenshot(name.replaceAll(' ', '-'));
    passed(name + ' tier selection and stable badges under filtering');
  }
  for (const group of await groups.all()) {
    await group.click();
    assert.ok(await picker.locator('.ws-choice').count(), await group.getAttribute('aria-label'));
    if (await group.getAttribute('aria-label') === 'Augments') await checkFourTiers('Vision Rune');
    if (await group.getAttribute('aria-label') === 'Essences') {
      await picker.getByRole('button', { name: /^Essence of the Abyss ·/ }).click();
      await expectText(inspector.locator('.ws-effect'), /Bears the Mark of the Abyssal Lord/);
      await checkFourTiers('Essence of Insulation');
      assert.equal(await picker.getByRole('button', { name: /^Essence of the Abyss ·/ }).count(), 1);
    }
    if (await group.getAttribute('aria-label') === 'Orbs') {
      const exalt = picker.getByRole('group', { name: 'Exalted Orb', exact: true });
      assert.deepEqual(await exalt.locator('.poe2-orb-art small').allTextContents(), ['I', 'II', 'III']);
      for (const [index, name] of ['Exalted Orb', 'Greater Exalted Orb', 'Perfect Exalted Orb'].entries()) {
        const variant = exalt.getByRole('button').nth(index);
        await variant.focus();
        await page.keyboard.press('Enter');
        await inspector.getByRole('heading', { name, exact: true }).waitFor();
        assert.equal(await variant.getAttribute('aria-pressed'), 'true');
      }
      await screenshot('orb-families');
      passed('One Exalted Orb row with three keyboard-selectable tiers');
    }
  }
  await filter.press('Enter');
  assert.equal(await controls.isVisible(), false);
  const inventory = await page.evaluate(async () => {
    const [{ currencies }, { entries }] = await Promise.all(['/poe2/currency/catalog.json','/poe2/augments/index.json']
      .map(async url => (await fetch(url)).json()));
    const ids = [...currencies,...entries];
    const failures = [];
    const assets = ids.filter(r => r.icon);
    for (let i=0; i<assets.length; i+=25) await Promise.all(assets.slice(i,i+25).map(async r => {
      const image = new Image();
      image.src = r.icon;
      try {
        await image.decode();
        if (new URL(image.src).origin !== location.origin || !image.naturalWidth || !image.naturalHeight)
          failures.push(r.id);
      } catch { failures.push(r.id); }
    }));
    return { total: ids.length, assets: assets.length, missing: ids.filter(r => !r.icon).map(({id, name, icon}) => ({id, name, icon, status: 'missing'})), failures };
  });
  assert.deepEqual(inventory.failures, []);
  assert.ok(inventory.total >= 506 && inventory.assets >= 488);
  assert.equal(inventory.assets + inventory.missing.length, inventory.total);
  assert.deepEqual(inventory.missing.filter(r => !artOutsideMilestone(r)), []);
  assert.equal(await stepCount(), 0);
  passed(categoryCount + ' categories and ' + inventory.assets + ' browser-decoded local icons in scope');
  await page.setViewportSize({ width: 1440, height: 900 });
  await inspect('Preserved Collarbone');
  await btn('Clear craft search').click();
  await picker.getByRole('button', { name: 'Abyss', pressed: true, exact: true }).waitFor();
  await expectText(picker.locator('.ws-choice[aria-pressed=true]'), /Preserved Collarbone/);
  await showOmens();
  const omen = inspector.getByRole('button', { name: 'Arm Omen of Sinistral Necromancy' });
  assert.match(await omen.innerText(), /Will add only prefix modifiers/);
  assert.match(await omen.getAttribute('title'), /While this item is active in your inventory/);
  await inspector.locator('.ws-omens summary').press('Enter');
  assert.equal(await inspector.locator('.ws-omens').evaluate(el => el.open), false);
  await expectText(inspector.locator('.ws-next-step'), /Reserves one open prefix/);
  await expectText(inspector.locator('.ws-sampling'), /Actual Well odds are unknown/);
  const beforeAction = await panel.evaluate(root => {
    const selectors = ['.ws-item-art', '.ws-suffix .ws-modifier-row:last-child', '.ws-item-footer',
      '.ws-action-outlook', '.ws-apply'];
    return selectors.every(selector => {
      const rect = root.querySelector(selector).getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight;
    });
  });
  assert.ok(beforeAction, 'item, final rolled modifier, cost and Apply fit together before a craft');
  passed('Material filters, search return, Omen summaries and complete 1440 × 900 craft view');
  await btn('Pin').click();
  await btn('Apply Preserved Collarbone').focus();
  await page.keyboard.press('Enter');
  await expectText(item.locator('.ws-pending'), /Unrevealed Desecrated prefix/i);
  await page.waitForFunction(() => document.activeElement?.classList.contains('ws-open-well'));
  assert.equal(await item.locator('.ws-roll-sources').evaluate(el => el.open), false);
  assert.equal(await stepCount(), 1);
  assert.equal(await item.locator('.ws-rolls details').count(), 4);
  assert.equal(await inspector.locator('.ws-apply').count(), 0, 'the pending decision replaces Apply');
  assert.equal(await btn('Reveal at Well of Souls').evaluate(button => {
    const rect = button.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight && button.contains(
      document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  }), true, 'the next decision is visible without scrolling');
  await inspector.getByRole('button', { name: /Arm Omen of Abyssal Echoes/ }).click();
  await resize(1440);
  await btn('Reveal at Well of Souls').press('Enter');
  await page.locator('.ws-well').waitFor();
  const original = await currentOffers();
  assert.equal(new Set(original).size, 3);
  assert.equal(await btn('Confirm choice').isDisabled(), true);
  await screenshot('well');
  await close();
  await page.waitForFunction(() => document.activeElement?.classList.contains('ws-open-well'));
  await inspect('Exalted Orb');
  assert.equal(await inspector.locator('.ws-apply').getAttribute('aria-disabled'), 'true');
  await nav('Character'); await nav('Crafting');
  await btn('Reopen Well of Souls').press('Enter');
  assert.deepEqual(await currentOffers(), original);
  await page.getByRole('radio').first().check();
  await btn('Reroll once').click();
  const latest = await currentOffers();
  assert.equal(new Set(latest).size, 3);
  assert.ok(latest.every(id => !original.includes(id)));
  assert.equal(await btn('Confirm choice').isDisabled(), true);
  assert.equal(await btn('Reroll once').count(), 0);
  assert.match(await page.locator('[role="status"][aria-live="polite"]').last().innerText(), /Offers refreshed.*reroll spent/i);
  assert.equal(await page.locator('.ws-offers input').first().evaluate(el => el === document.activeElement), true,
    'reroll moves keyboard focus to the first refreshed offer without selecting it');
  await btn('Decide later').click();
  await btn('Reopen Well of Souls').click();
  assert.deepEqual(await currentOffers(), latest);
  await resize(390);
  assert.match(await panel.locator('.poe2-craft-tabs button[aria-pressed=true]').getAttribute('aria-label'), /Session \d+:.*seed \d+, step \d+/);
  await screenshot('well');
  await page.getByRole('radio').first().focus();
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.getByRole('radio').nth(1).isChecked());
  await btn('Confirm choice').press('Enter');
  await page.locator('.ws-well').waitFor({ state: 'hidden' });
  await resize(1440);
  assert.match(await panel.locator('.poe2-craft-tabs button[aria-pressed=true]').getAttribute('aria-label'), /Session \d+:.*seed \d+, step \d+/);
  await expectText(item.locator('.ws-modifier-row[data-change=Added]'), /desecrated/i);
  const chosen = await rollRecord();
  assert.match(chosen, /desecrated/i);
  assert.equal(await item.locator('.ws-rolls details').count(), 5);
  assert.equal(await stepCount(), 4);
  await expectText(inspector.locator('.ws-spending').last(), /Spent · 2/);
  await btn('Undo last action').click();
  await btn('Reopen Well of Souls').click();
  assert.deepEqual(await currentOffers(), latest);
  await close();
  await btn('Redo last action').click();
  assert.equal(await rollRecord(), chosen);
  await open('Compare');
  await expectText(page.getByRole('dialog'), /Pinned snapshot/);
  await close();
  assert.ok(await focused(btn('Compare')));
  await btn('Fork session').click();
  assert.equal(await rollRecord(), chosen);
  passed('Rare belt, Echoes, stable Well offers, navigation, one reroll, keyboard confirmation, undo, redo, compare and fork');
  await open('Recipes');
  await btn('Save recipe').click();
  const saved = await storedRecipe();
  assert.equal(saved.steps.length, 4);
  assert.equal(saved.steps.at(-1).choice.modIds.length, 1);
  await btn('Run 500 trials').click();
  await btn('Cancel batch').click();
  await expectText(page.getByRole('dialog'), /Cancelled/);
  await btn('Run 500 trials').click();
  await page.getByText(/Complete · 500 trials/).waitFor({ timeout: 60000 });
  await expectText(page.getByRole('dialog'), /need a choice.*Starting seed 42.*Median spend/is);
  assert.ok(saved.sampling.some(note => note.includes('Well odds')));
  const [download] = await Promise.all([page.waitForEvent('download'), btn('Export trials and seeds').click()]);
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.deepEqual(exported.recipe, saved);
  const local = async file => JSON.parse(await readFile('renderer/public/poe2/' + file, 'utf8'));
  const offline = withWorkshopTargets(parseCatalog(await local('items/items.json')), await local('crafting/targets.json'));
  assert.deepEqual(exported.result, simulateRecipe(offline, saved, 500));
  assert.ok(exported.result.unavailable > 0 && exported.result.successes > 0);
  assert.deepEqual(exported.result.trials[0].spent, saved.summarySpend);
  assert.equal(exported.result.trials[0].success, true);
  await page.getByRole('region', {name: 'Simulation results'}).scrollIntoViewIfNeeded();
  await screenshot('recipes');
  await page.getByText(/Portable recipe/).click();
  const bad = structuredClone(saved);
  bad.steps.at(-1).selection = original[0];
  await page.getByLabel(/Load JSON for review/).setInputFiles({ name: 'stale.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(bad)) });
  await page.getByText(/invalid choice, action or Omen/).waitFor();
  await btn('Replay as new session').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await rollRecord(), chosen);
  assert.equal(await stepCount(), 4);
  passed('Recipe priority, forged stale selection rejection, worker cancellation, 500 trials and seeded replay');


  await start({ base: 'Rawhide Belt', level: 64 });
  await inspect('Orb of Transmutation');
  await open('Modifier pool');
  const pool = page.locator('.ws-pool');
  await expectText(pool.locator('.ws-panel-title'), /111 eligible/);
  const poolSearch = pool.getByLabel('Search modifiers');
  await poolSearch.fill('IncreasedLife');
  const life = pool.locator('details').filter({hasText: 'IncreasedLife10'}).first();
  await life.locator('summary').click();
  await expectText(life, /140-159.*Eligible/is);
  await expectText(life, /160-179.*Requires item level 65/is);
  await screenshot('tier-64');
  await close();
  await apply('Orb of Transmutation');
  await inspect('Regal Orb');
  await showOmens();
  await inspector.getByRole('button', { name: 'Arm Omen of Sinistral Coronation', exact: true }).click();
  await open('Modifier pool');
  await select('Pool source', 'eligible');
  assert.equal(await pool.locator('summary').filter({hasText:/suffix/i}).count(), 0);
  assert.ok(await pool.locator('summary').filter({hasText:/prefix/i}).count() > 0);
  await close();
  await btn('Apply Regal Orb').click();
  await expectText(item.locator('.ws-prefix h4'), /Prefixes 2\/3/i);
  await expectText(inspector.locator('.ws-spending').last(), /Spent · 3/);
  await btn('Undo last action').click();
  await expectText(inspector.locator('.ws-armed'), /Coronation/);
  await btn('Redo last action').click();
  await btn('Fork session').click();
  const wrong = await inspect('Perfect Essence of Haste');
  assert.equal(await wrong.getAttribute('aria-disabled'), 'true');
  await wrong.press('Enter');
  assert.equal(await stepCount(), 2);
  passed('Level 64 Life gate, directed Regal pool, Omen charges, invalid target and independent fork');

  await start({base:'Rawhide Belt', rarity:'rare', seed:43});
  await apply('Exalted Orb');
  await btn('Apply Exalted Orb').click();
  assert.equal(await item.locator('.ws-rolls details').count(), 6);
  await inspect('Preserved Collarbone');
  await expectText(inspector.locator('.ws-outlook-risk'), /Removes one unlocked modifier/);
  assert.doesNotMatch(await inspector.innerText(), /Reserves one open/);
  await btn('Apply Preserved Collarbone').click();
  assert.equal(await item.locator('.ws-rolls details').count(), 5);
  assert.equal(await item.locator('.ws-removed').count(), 1);
  await btn('Reveal at Well of Souls').click();
  assert.equal((await currentOffers()).length, 3);
  await page.getByRole('radio').last().check();
  await btn('Confirm choice').click();
  assert.equal(await item.locator('.ws-rolls details').count(), 6);
  await expectText(item, /desecrated/i);
  passed('Full belt removes exactly one unlocked roll and fills its side at the Well');

  await start({ rarity:'magic' });
  await apply('Essence of Haste');
  assert.equal(await item.getAttribute('data-rarity'), 'rare');
  assert.match(await rollRecord(), /essence/i);
  await start({ rarity:'rare', seed:0 });
  await apply('Perfect Essence of Haste');
  await rollRecord();
  const forced = item.locator('.ws-rolls details').filter({hasText:'EssenceOnslaughtonKill1'});
  await forced.locator('summary').click();
  await expectText(forced, /CurrencyPerfectEssenceSpeed/);
  await inspect('Exalted Orb');
  await open('Modifier pool');
  await poolSearch.fill('EssenceOnslaughtonKill1');
  await expectText(pool.locator('.ws-panel-title'), /\b0 eligible/);
  await close();
  await start({base:'Rusted Cuirass', rarity:'rare', seed:0});
  await apply('Essence of Hysteria');
  assert.match(await rollRecord(), /essence/i);
  passed('Ordinary, Perfect and Corrupted Essence outputs, forced-source identity and natural exclusion');

  async function insert(name) {
    await inspect(name);
    const action = inspector.getByRole('button', { name: /^(?:Insert augment|Replace augment|Upgrade socketed Rune|Convert to Jewel socket)$/ });
    assert.ok(await action.isEnabled(), await inspector.innerText());
    const n = await stepCount();
    await action.click();
    assert.equal(await stepCount(), n+1);
  }
  await start();
  await apply("Artificer's Orb");
  await insert('Greater Glacial Rune');
  await insert('Masterwork Rune');
  await expectText(item, /Perfect Glacial Rune/);
  await insert('Soul Core of Opiloti');
  await insert('Idol of the Sycophant');
  await expectText(item, /Idol of the Sycophant/);
  await apply('Orb of Extraction');
  await expectText(item, /Item destroyed/);
  await open(/^History · \d+/);
  await expectText(page.getByRole('dialog'), /Returned · Idol of the Sycophant/);
  await close();
  await btn('Undo last action').click();
  await expectText(item, /Idol of the Sycophant/);
  await start({base:'Rusted Cuirass'});
  await apply("Artificer's Orb");
  await btn("Apply Artificer's Orb").click();
  await insert("Amanamu's Gaze");
  await insert('Legacy of Ashrend');
  await inspect('Emergent Instinct');
  await expectText(inspector, /socket-bound/i);
  assert.ok(await inspector.getByRole('button', {name:'Replace augment'}).isDisabled());
  await select('Augment socket', '1');
  await inspect('Legacy of Blackbraid');
  await expectText(inspector, /Conflicts with the existing/);
  await screenshot('socket-limit');
  await start({base:'Rusted Greathelm'});
  await apply("Artificer's Orb");
  await insert('Raven-Touched Shard');
  await expectText(item, /Raven-Touched Shard/);
  await start({base:'Stocky Mitts'});
  await apply("Artificer's Orb");
  await insert("Cadigan's Epiphany");
  await expectText(item, /1 Jewel socket/);
  passed('Five Augment families, Masterwork, shared limits, socket binding, conversion, extraction and undo');


  for (const [base, slot, effect] of [
    ['Grasping Ring', 'Gloves', /reduced Life Regeneration/],
    ['Corona Amulet', 'Helmet', /no Critical Damage Bonus/],
    ['Stalking Belt', 'Boots', /unaffected by Slows/],
  ]) {
    await start({ base, rarity: 'rare' });
    await insert('Carved Tenacity');
    const activeEffect = inspector.locator('.ws-effect').first();
    await expectText(activeEffect, new RegExp(slot + ' effects'));
    await expectText(activeEffect, effect);
    await expectText(item, /Carved Tenacity/);
    await expectText(item, effect);
    await btn('Undo last action').click();
    assert.doesNotMatch(await item.innerText(), /Carved Tenacity/);
    await btn('Redo last action').click();
    await expectText(item, effect);
  }
  passed('Three native jewellery sockets resolve different effects for the same Rune and replay exactly');

  await start({ kind:'flask', base:'Lesser Life Flask' });
  await apply("Glassblower's Bauble");
  await expectText(item, /Quality \+1%/);
  await start({ kind:'gem', base:'Ice Nova' });
  await apply("Gemcutter's Prism");
  await expectText(item, /Quality \+5%/);
  for (const [i, tier] of ['Lesser', 'Greater', 'Perfect'].entries()) {
    await apply(tier + " Jeweller's Orb");
    await expectText(item, new RegExp('Support sockets ' + (i + 3) + '/5'));
  }
  assert.equal(await (await inspect("Artificer's Orb")).getAttribute('aria-disabled'), 'true');
  await start({base:'Pyrophyte Staff', level:16});
  await expectText(item, /Granted skills · level 5/);
  await expectText(item, /2\/5 support sockets/);
  for (const [i, tier] of ['Lesser', 'Greater', 'Perfect'].entries()) {
    await apply(tier + " Jeweller's Orb");
    await expectText(item, new RegExp((i + 3) + '/5 support sockets'));
  }
  await apply('Perfect Flux');
  await expectText(item, /Granted skills · level 20/);
  await expectText(item, /5\/5 support sockets/);
  await btn('Undo last action').click();
  await expectText(item, /Granted skills · level 5/);
  await btn('Redo last action').click();
  await expectText(item, /Granted skills · level 20/);
  passed('All three Jeweller tiers and a reversible Perfect Flux on a granted skill');
  await start({base:'Iron Ring', rarity:'rare', seed:0});
  await apply('Vaal Orb');
  await apply('Vaal Siphoner');
  await expectText(item, /Bathing in Blood/);
  assert.ok(await btn('Apply Vaal Siphoner').isDisabled());
  await btn('Complete Vaal Siphoner').click();
  await expectText(item, /Vaal Siphoner · effective rolls/);
  await expectText(item, /Downgraded/);
  await expectText(inspector, /Spent · 2\s+Vaal Orb\s+×1\s+Vaal Siphoner\s+×1/);
  const completed = await item.innerText();
  await btn('Undo last action').click();
  await expectText(item, /Bathing in Blood/);
  await btn('Complete Vaal Siphoner').click();
  assert.equal(await item.innerText(), completed);
  passed('Siphoner payment, pending kill requirement, downgraded roll and deterministic completion');
  await inspect('Vaal Cultivation Orb');
  await btn('Try a corrupted copy of The Adorned').click();
  await expectText(item, /The Adorned/);
  await expectText(item, /containing Corrupted Magic Jewels/);
  await btn('Apply Vaal Cultivation Orb').click();
  await expectText(item, /Cultivated · one modifier replaced/);
  await expectText(item, /UniqueMutatedVaal/);
  assert.ok(await btn('Apply Vaal Cultivation Orb').isDisabled());
  await btn('Undo last action').click();
  await expectText(item, /containing Corrupted Magic Jewels/);
  await btn('Redo last action').click();
  await expectText(item, /Cultivated · one modifier replaced/);
  passed('The Adorned source, Cultivation replacement, repeat guard and redo');
  await start({kind:'waystone', base:'Waystone (Tier 1)'});
  await apply('Orb of Alchemy');
  assert.equal(await item.locator('.ws-rolls details').count(), 4);
  await start({kind:'jewel', base:'Ruby'});
  await apply('Refined Flesh Catalyst');
  await expectText(item, /Quality \+1%/);
  await start({base:'Iron Ring'});
  await apply('Flesh Catalyst');
  await btn('Apply Flesh Catalyst').click();
  await expectText(item, /Quality \+2%/);
  await apply('Reaver Catalyst');
  await expectText(item, /Reaver Catalyst · Quality \+1%/);
  passed('Flask and gem quality, all three Jewellers, Waystone, refined Jewel and Catalyst replacement');

  await start({base:'Rusted Cuirass', rarity:'rare'});
  await inspect('Verisium');
  await expectText(inspector, /Runeforged Rusted Cuirass/);
  await btn('Apply Verisium').click();
  await expectText(item, /Runeforged Rusted Cuirass/);
  await expectText(inspector, /Spent · 20/);
  await btn('Undo last action').click();
  await expectText(item, /Rusted Cuirass/);
  assert.doesNotMatch(await item.innerText(), /Runeforged Rusted Cuirass/);
  await btn('Redo last action').click();
  await apply('Exalted Orb');
  assert.equal(await item.locator('.ws-rolls details').count(), 5);
  await apply('Starlit Ore');
  await open(/^History · \d+/);
  await expectText(page.getByRole('dialog'), /Created item.*Serle's Grit/is);
  await expectText(page.getByRole('dialog'), /Current item unchanged/);
  const output = await btn('Open output copy').boundingBox();
  assert.ok(output && output.y > 0 && output.y + output.height < page.viewportSize().height);
  await screenshot('outputs');
  await btn('Open output copy').click();
  assert.equal(await item.getAttribute('data-rarity'), 'unique');
  await expectText(item, /Serle's Grit/);
  assert.equal(((await item.innerText()).match(/Has 3 Sockets/gi) ?? []).length, 1);
  await expectText(item, /Runic Tempering/);
  await start({base:'Rusted Cuirass', rarity:'rare'});
  await inspect('Bloodvial of Eldra');
  await select('Modifier to mark', 'LightningResist4');
  await btn('Apply Bloodvial of Eldra').click();
  await btn('Use Reforging Bench').click();
  await expectText(item, /Fractured · protected/);
  assert.match(await rollRecord(), /bloodforged/i);
  await inspect('Divine Orb');
  await showOmens();
  await inspector.getByRole('button', {name:'Arm Omen of Sanctification'}).click();
  await btn('Apply Divine Orb').click();
  await expectText(item, /Sanctified · effective rolls/);
  assert.equal(await (await inspect('Exalted Orb')).getAttribute('aria-disabled'), 'true');
  passed('Runeforging quantities, transformed base, separate unique output, Bloodforged suffix and Sanctification');

  await start({base:'Rawhide Belt', rarity:'rare', seed:54});
  await inspect('Core Destabiliser');
  await select('Unsocketed Soul Core','Metadata/Items/SoulCores/SoulCoreSpecial1');
  await btn('Apply Core Destabiliser').click();
  await expectText(inspector, /Spent · 2/);
  await expectText(item, /Rawhide Belt/);
  await start({base:'Rusted Cuirass', rarity:'rare', seed:11});
  await start({base:'Rusted Cuirass', rarity:'rare', seed:12});
  await inspect('Recombination');
  await select('Second session copy', await page.locator('select[aria-label="Second session copy"] option').last().getAttribute('value'));
  const boxes = inspector.locator('.ws-bench-input');
  const consume = btn('Consume both copies');
  assert.ok(await consume.isDisabled());
  await boxes.first().getByRole('checkbox').first().check();
  for (const box of await boxes.last().getByRole('checkbox').all()) {
    await box.check();
    if (await consume.isEnabled()) break;
    await box.uncheck();
  }
  assert.ok(await consume.isEnabled(), await inspector.innerText());
  await consume.click();
  await open(/^History · \d+/);
  await expectText(page.getByRole('dialog'), /Two input copies consumed/);
  await close();
  await btn('Undo last action').click();
  assert.equal(await item.locator('.ws-rolls details').count(), 4);
  await apply('Mirror of Kalandra');
  const sourceTab = panel.locator('.poe2-craft-tabs button[aria-pressed="true"]');
  const sourceLabel = await sourceTab.getAttribute('aria-label');
  const sourceItem = await item.innerText();
  const errorsBeforeCopy = diagnostics.filter(message => /Seed must be an integer/.test(message)).length;
  if (await btn('New item').isVisible()) await btn('New item').click();
  await panel.getByLabel('Craft seed').fill('-1');
  if (await btn('Hide settings').isVisible()) await btn('Hide settings').click();
  await open(/^History · \d+/);
  await expectText(page.getByRole('dialog'), /Mirrored output/);
  await btn('Open output copy').click();
  assert.equal(diagnostics.filter(message => /Seed must be an integer/.test(message)).length, errorsBeforeCopy);
  const copyLabel = await panel.locator('.poe2-craft-tabs button[aria-pressed="true"]').getAttribute('aria-label');
  assert.equal(await (await inspect('Chaos Orb')).getAttribute('aria-disabled'), 'true');
  await expectText(inspector, /mirrored/i);
  await panel.getByRole('button', { name: sourceLabel, exact: true }).click();
  assert.equal(await item.innerText(), sourceItem, 'opening the copy leaves the original session unchanged');
  await btn('New item').click();
  await panel.getByLabel('Craft seed', { exact: true }).fill('42');
  await panel.getByRole('button', { name: copyLabel, exact: true }).click();
  await inspect('Chaos Orb');
  passed('Core input, two-copy recombination, mirror output and immutable result');
  await nav('Theorycrafting');
  await nav('Crafting');
  await panel.locator('.ws-board').waitFor();
  await expectText(inspector, /mirrored/i);
  passed('route navigation and workshop session retention');

  await resize(390);
  const tools = btn('Workshop tools');
  assert.equal(await btn('Experiments').isVisible(), false);
  await tools.press('Enter');
  await btn('Experiments').waitFor();
  await btn('New item').click();
  assert.equal(await btn('Experiments').isVisible(), false);
  await btn('Create item').focus();
  await page.keyboard.press('Enter');
  await btn('New item').waitFor();
  assert.ok(await focused(panel.locator('.poe2-craft-tabs button[aria-pressed=true]')));
  passed('Keyboard focus follows the new session when mobile settings close');
  await resize(1440);
  await open('Recipes');
  const targetMod = page.locator('select[aria-label="Target modifier"]');
  await targetMod.selectOption({ index: 1 }, { force: true });
  await page.locator('select[aria-label="Target stat"]').selectOption({ index: 1 }, { force: true });
  await page.getByLabel('Target minimum').fill('1');
  const targets = page.locator('.poe2-craft-setup').filter({ has: page.getByLabel('Target minimum') });
  await targets.getByRole('button', { name: 'Add target', exact: true }).click();
  const firstSession = panel.locator('.poe2-craft-tabs button[aria-pressed=true]');
  const firstAccessible = await firstSession.getAttribute('aria-label');
  await targets.getByLabel('Recipe name').fill('Session A target');
  await btn('Save recipe').click();
  await close();
  await start({ base: 'Rawhide Belt', rarity: 'rare', seed: 11 });
  assert.notEqual(firstAccessible, await panel.locator('.poe2-craft-tabs button[aria-pressed=true]').getAttribute('aria-label'));
  await panel.getByRole('button', { name: firstAccessible, exact: true }).click();
  await open('Recipes');
  assert.equal(await targets.getByLabel('Recipe name').inputValue(), 'Session A target');
  await btn('Save recipe').click();
  assert.equal((await storedRecipe()).name, 'Session A target');
  assert.equal((await storedRecipe()).targets.length, 1, 'Switching sessions retains session A target');
  await btn('Fork session').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await open('Recipes');
  assert.equal(await targets.getByLabel('Recipe name').inputValue(), 'Session A target');
  await btn('Save recipe').click();
  assert.equal((await storedRecipe()).targets.length, 1, 'Forked session keeps an independent target draft');
  await close();
  await resize(390);
  const sessionTabs = panel.locator('.poe2-craft-tabs button');
  const tabLabels = await sessionTabs.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  assert.ok(new Set(tabLabels).size === tabLabels.length, 'same-base sessions have distinct compact accessible labels');
  await view('Library');
  await search.fill('Chaos Orb');
  await picker.locator('.ws-choice').filter({ has: page.getByText('Chaos Orb', { exact: true }) }).focus();
  await page.keyboard.press('Enter');
  assert.equal(await panel.locator('.ws-compact-nav button').filter({ hasText: 'Action' }).evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await inspector.evaluate(el => el.contains(document.activeElement)), true, 'next Tab reaches visible action controls at 390px');
  await resize(768);
  await view('Library');
  await search.fill('Exalted Orb');
  await picker.locator('.ws-choice').filter({ has: page.getByText('Exalted Orb', { exact: true }) }).focus();
  await page.keyboard.press('Enter');
  assert.equal(await panel.locator('.ws-compact-nav button').filter({ hasText: 'Action' }).evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await inspector.evaluate(el => el.contains(document.activeElement)), true, 'next Tab reaches visible action controls at 768px');
  await resize(1440);
  const desktopLabels = await sessionTabs.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  assert.ok(new Set(desktopLabels).size === desktopLabels.length, 'same-base sessions have distinct desktop accessible labels');
  passed('Recipe targets and options survive session switches and fork independently');
  await resize(1440);
  await start({ base: 'Plumed Focus' });
  assert.ok(await (await inspect('Orb of Chance')).isDisabled());
  await apply("Hinekora's Lock");
  await inspect('Orb of Chance');
  await showOmens();
  await inspector.getByRole('button', { name: 'Arm Omen of the Ancients', exact: true }).click();
  await expectText(inspector, /Guaranteed Unique/);
  await btn('Inspect with Hinekora’s Lock').click();
  await expectText(inspector, /The Eternal Spark/);
  await expectText(item, /Plumed Focus/);
  assert.equal(await stepCount(), 1);
  await btn('Apply Orb of Chance').click();
  await expectText(item, /The Eternal Spark/);
  await expectText(item, /Crystal Focus/);
  await expectText(inspector, /Spent · 3/);
  const uniqueFocus = await item.innerText();
  await btn('Undo last action').click();
  await expectText(item, /Plumed Focus/);
  await expectText(inspector.locator('.ws-armed'), /Ancients/);
  await btn('Redo last action').click();
  assert.equal(await item.innerText(), uniqueFocus);
  passed('Ancients, locked same-class forecast, base change, three paid inputs and replay');

  assert.deepEqual([...new Set(diagnostics)], []);
  assert.ok(urls.size > 100);
  const evidence = {
    bundle: digest(await readFile('renderer/dist/index.html')),
    script: digest((await readFile(new URL(import.meta.url), 'utf8')).replaceAll('\r\n', '\n')),
    browser: 'Edge', viewport, reducedMotion: true, checks, captures,
    inventory: { ...inventory, missing: inventory.missing.map(r => r.id) }, diagnostics,
  };
  if (process.argv.includes('--record')) await writeFile(filepath, JSON.stringify(evidence,null,2) + '\n');
  if (process.argv.includes('--check')) assert.deepEqual(evidence, JSON.parse(await readFile(filepath,'utf8')),
    'Stale Workshop browser evidence. Run the built app checks with --record.');
} catch (error) {
  console.error('Completed checks', checks.length, 'Diagnostics', [...new Set(diagnostics)].slice(0,6));
  if (page && !page.isClosed()) {
    console.error((await page.locator('body').innerText()).slice(-900));
    await page.screenshot({ path: capturesRoot + '/failure.jpg', quality: 85 });
  }
  throw error;
} finally {
  await browser?.close();
  server.close();
}
