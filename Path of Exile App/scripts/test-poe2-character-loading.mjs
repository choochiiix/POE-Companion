import { makeServer } from '../crafting-ui/server.mjs';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
for (const set of Object.values(build.weaponSets)) for (const item of Object.values(set)) {
  item.tags ??= []; item.level ??= 1; item.baseStats ??= {};
  for (const key of ['implicit', 'explicit', 'modifiers']) {
    if (typeof item[key] === 'string') item[key] = item[key] ? item[key].split('\n') : [];
    item[key] ??= [];
  }
}
const output = (process.env.POE_QA_ARTIFACT_DIR || '.validation/qa-' + Date.now()) + '/character/';
const buildKey = 'poe-companion.poe2.build.v1';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const server = makeServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const overview = await browser.newPage({ reducedMotion: 'reduce' });
  overview.setDefaultTimeout(12000);
  await overview.goto(origin + '/#character');
  const lab = overview.getByRole('button', { name: 'Build Lab', exact: true });
  await lab.waitFor();
  assert.equal(await lab.getAttribute('aria-expanded'), 'false');
  const cards = (page) => page.getByRole('group', { name: 'Equipment display' })
    .getByRole('button', { name: 'Cards', exact: true }).click();
  const outfit = page => button(page.getByRole('group', { name: 'Equipment display' }), 'Outfit').click();
  await overview.getByText('0/10 equipped', { exact: true }).waitFor();
  await overview.locator('.gear-board-slot:enabled').first().waitFor();
  await overview.locator('.gear-stat[data-stat=cold]').press('Enter');
  await overview.getByText('No equipped item supplies this bonus.').waitFor();
  await overview.keyboard.press('Escape');
  const helmet = overview.getByRole('button', { name: 'Choose item for Helmet' });

  for (const width of [1440, 390]) {
    await overview.setViewportSize({ width, height: 900 });
    await overview.evaluate(() => document.fonts.ready);
    for (const [mode, show] of [['Outfit', outfit], ['Cards', cards]]) {
      await show(overview);
      await helmet.waitFor();
      assert.equal(await overview.locator('.poe2-character-portrait,.poe2-weapon-summary').count(), 0);
      assert.ok(await overview.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await overview.screenshot({ path: output + mode + '-' + width + '.png' });
      await helmet.press('Enter');
      await overview.getByRole('dialog', { name: 'Choose Helmet' }).waitFor();
      await overview.keyboard.press('Escape');
      await overview.getByRole('dialog').waitFor({ state: 'hidden' });
      await overview.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'Choose item for Helmet');
    }
  }
  await overview.setViewportSize({ width: 1440, height: 900 });
  await button(overview, 'Edit profile').click();
  await overview.getByText('Class story').waitFor();
  const choose = (field, label) => overview.locator(`select[aria-label="PoE 2 character ${field}"]`)
    .selectOption({ label }, { force: true });
  await choose('class', 'Mercenary');
  const portrait = overview.locator('.utility-build .rail-portrait i');
  for (const [label, position] of [
    ['Tactician', '100% 0%'], ['Witchhunter', '0% 100%'],
    ['Gemling Legionnaire', '100% 100%'], ['Not selected', '0% 0%'],
  ]) {
    await choose('ascendancy', label);
    await overview.waitForFunction(({ label, position }) => {
      const node = document.querySelector('.utility-build .rail-portrait i');
      return node && document.querySelector('.utility-build .active-identity')?.textContent.includes(label) &&
        getComputedStyle(node).backgroundPosition === position;
    }, { label: label === 'Not selected' ? 'Mercenary' : label, position }, { timeout: 5000 });
    assert.equal(await portrait.evaluate(el => getComputedStyle(el).backgroundPosition), position);
    if (label === 'Witchhunter') await portrait.locator('..').screenshot({ path: output + 'witchhunter.png' });
  }
  await overview.close();
  for (let run = 0; run < 4; run++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    const page = await context.newPage(); page.setDefaultTimeout(30000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.evaluate(value => {
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value));
    }, build);
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let requestSeen;
    const requested = new Promise(resolve => { requestSeen = resolve; });
    if (run === 0) await page.route('**/poe2/items/items.json', async route => {
      requestSeen(); await held; await route.continue();
    });
    await page.reload();
    await page.getByRole('button', { name: 'Character', exact: true }).click();
    await cards(page);
    if (run === 0) {
      await requested;
      await page.getByText(/Loading item data/).first().waitFor();
      release();
      await page.getByText(/Loading item data/).first().waitFor({ state: 'hidden' });
    }
    await page.getByRole('button', { name: 'Build Lab', exact: true }).click();
    await page.getByLabel('New variant name').waitFor();
    await page.getByRole('button', { name: 'Save to vault', exact: true }).first().waitFor();
    assert.equal(await page.getByText(/Something went wrong/i).count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1'))), build);
    await context.close();
  }
  console.log('PASS Outfit, Cards, profile artwork, delayed item loading and three fresh Character starts');

  const session = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await session.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!request.url().startsWith(origin + '/')) errors.push(request.url()); });
  await page.goto(origin + '/#character');
  const board = page.locator('.gear-board');
  const slot = key => board.locator('[data-slot-id="' + key + '"]');
  const stat = key => board.locator('.gear-stat[data-stat="' + key + '"]');
  const count = value => page.getByText(value + ' equipped', { exact: true }).waitFor();
  const read = () => page.evaluate(key => localStorage.getItem(key), buildKey);
  async function load(value) {
    await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: buildKey, value });
    await page.reload();
    await board.waitFor();
    await page.locator('.poe2-character').getByText(/Loading item data/).waitFor({ state: 'hidden' });
  }
  await load(build);
  await count('9/10');
  await board.getByText('3,068', { exact: true }).waitFor();
  const saved = await read();
  await page.evaluate(key => {
    const set = Storage.prototype.setItem;
    window.inspectionWrites = 0;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) window.inspectionWrites++;
      return set.call(this, name, value);
    };
  }, buildKey);
  const original = await slot('ring-one').boundingBox();
  await slot('ring-one').press('Enter');
  await stat('cold').press('Enter');
  assert.equal(await board.locator('.gear-source').count(), 3);
  assert.equal(await slot('ring-two').locator('b').innerText(), '+35%');
  assert.deepEqual(await slot('ring-one').boundingBox(), original);
  await stat('life').press('Enter');
  assert.equal(await board.locator('.gear-source').count(), 8);
  await page.keyboard.press('Escape');
  assert.equal(await slot('ring-one').getAttribute('aria-pressed'), 'true');
  assert.ok(await stat('cold').evaluate(el => el === document.activeElement));
  await stat('cold').press('Enter');
  await board.locator('.gear-source').filter({ hasText: 'Ring 2' }).press('Enter');
  assert.equal(await slot('ring-two').getAttribute('aria-pressed'), 'true');
  await stat('cold').press('Enter');
  await board.locator('.gear-back').press('Enter');
  await stat('cold').press('Enter');
  await stat('cold').press('Enter');
  await button(board, 'Compare').press('Enter');
  await button(page.getByRole('dialog'), 'Paste item').press('Enter');
  await page.getByRole('textbox', { name: 'English item text' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Compare Ring 2' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await read(), saved);
  assert.equal(await page.evaluate(() => window.inspectionWrites), 0);
  await button(page, 'Set 2').click();
  await count('8/10');
  assert.equal(await slot('main-hand').getAttribute('data-filled'), 'false');
  await button(page, 'Set 1').click();
  await count('9/10');
  console.log('PASS read-only gear trace, stable geometry, nested dialogs and set changes');

  await slot('ring-one').press('Enter');
  await button(board, 'Change item').press('Enter');
  const picker = page.getByRole('dialog', { name: 'Choose Ring 1' });
  const search = picker.getByRole('searchbox', { name: 'Search items' });
  await search.pressSequentially('Iron Ring');
  const replacement = picker.getByRole('button', { name: /^Iron Ring\b/ }).first();
  await replacement.press('Enter');
  assert.equal(await read(), saved, 'Inspecting a base must not change the build.');
  await button(picker, 'Equip base').press('Enter');
  await picker.waitFor({ state: 'hidden' });
  await page.waitForFunction(({ key, before }) =>
    JSON.stringify(JSON.parse(localStorage.getItem(key)).equipment['ring-one']) !== before,
    { key: buildKey, before: JSON.stringify(build.equipment['ring-one']) });
  const changed = JSON.parse(await read());
  const equipped = changed.equipment['ring-one'];
  assert.ok([equipped.name, equipped.baseType].includes('Iron Ring'));
  const selected = equipped.name || equipped.baseType;
  await board.getByRole('heading', { name: selected, exact: true }).waitFor();
  assert.ok((await slot('ring-one').getAttribute('aria-label')).includes(selected));
  assert.notDeepEqual(changed.equipment['ring-one'], build.equipment['ring-one']);
  assert.deepEqual(changed.equipment['ring-two'], build.equipment['ring-two']);
  assert.equal(await slot('ring-one').getAttribute('aria-pressed'), 'true');
  console.log('PASS keyboard-only Ring 1 replacement keeps Ring 2 intact');

  const ring = build.equipment['ring-two'];
  for (const allocatedNodeIds of [['34785'], [], ['34785']]) {
    const granted = allocatedNodeIds.length > 0;
    await load({ className: 'Huntress', ascendancy: 'Ritualist', level: 100,
      tree: { allocatedNodeIds }, equipment: { 'ring-three': ring } });
    await count(granted ? '1/11' : '0/10');
    await stat('cold').getByText(granted ? '+35%' : '0%', { exact: true }).waitFor();
    assert.equal(await slot('ring-three').getAttribute('data-active'), String(granted));
    if (!granted) {
      await page.reload();
      await slot('ring-three').getByText('Inactive').waitFor();
      assert.deepEqual(JSON.parse(await read()).equipment['ring-three'], ring);
    }
  }
  const master = { className: 'Duelist', ascendancy: 'Master at Arms', weaponSet: 3,
    level: 100, tree: { allocatedNodeIds: ['50042'] }, weaponSets: { 3: build.weaponSets['1'] } };
  await load(master);
  await count('1/10');
  assert.equal(await button(page, 'Set 3').getAttribute('aria-pressed'), 'true');
  await load({ ...master, tree: { allocatedNodeIds: [] } });
  assert.equal(await button(page, 'Set 3').count(), 0);
  await count('0/10');
  console.log('PASS retained Ritualist ring through refund, reload and reallocation, and restricted third set');

  await page.route('**/poe2/items/items.json', route => route.fulfill({ json: {} }), { times: 1 });
  await load(build);
  const alert = page.locator('.poe2-character-alert');
  await alert.waitFor();
  await button(alert, 'Retry').click();
  await alert.waitFor({ state: 'hidden' });
  assert.ok(await slot('off-hand').isEnabled());
  await stat('life').getByText('+880', { exact: true }).waitFor();
  const long = { ...ring, name: 'Winter Reach of the Endless Frozen Expanse and the Last Midnight Star',
    icon: '/poe2/items/art/missing-test.webp', requirements: { ...ring.requirements, intelligence: 900 },
    explicit: Array.from({ length: 14 }, (_, i) => ({ id: 'qa:' + i, text: '+5% to Cold Resistance', stats: [] })),
    unresolvedLines: ['Unverified import'] };
  await page.route('**/missing-test.webp', route => route.abort());
  for (const theme of ['carbon', 'ink']) {
    await page.evaluate(theme => localStorage.setItem('poe-companion.interface.v1', theme), theme);
    await load({ ...build, equipment: { ...build.equipment, 'ring-two': long } });
    await slot('ring-two').locator('[data-missing=true]').waitFor();
    await board.getByRole('heading', { name: long.name, exact: true }).waitFor();
    await board.getByText(/Unverified import/).waitFor();
    assert.match(await slot('ring-two').getAttribute('aria-description'), /intelligence|require/i);
    assert.equal(await board.locator('.gear-rolls > div').count(), 14);
    for (const [width, height] of [[1440, 900], [1366, 768], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const inspector = board.locator('.gear-board-inspector');
      await inspector.evaluate(el => { el.scrollTop = 0; el.scrollIntoView({block:'center'}); });
      await page.screenshot({ path: output + theme + '-long-' + width + '.png' });
      await inspector.press('End');
      await inspector.evaluate(el => { el.scrollTop = el.scrollHeight; });
      assert.ok(await inspector.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
        el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && document.documentElement.scrollWidth <= innerWidth));
    }
  }
  assert.deepEqual(errors, []);
  await session.close();
  console.log('PASS partial catalog retry, missing art, long repeated rolls and unverified import');
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
