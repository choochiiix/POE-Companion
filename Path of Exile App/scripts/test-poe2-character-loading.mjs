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
  const totals = overview.getByRole('complementary', { name: 'Character totals' });
  const life = totals.getByRole('button', { name: /^Inspect Life,/ });
  await life.press('Enter');
  const breakdown = totals.getByRole('region', { name: 'Life breakdown' });
  await breakdown.getByRole('listitem').filter({ hasText: 'Candlemass' }).waitFor();
  await breakdown.getByText('Inputs and rule').press('Enter');
  await overview.keyboard.press('Escape');
  assert.equal(await life.evaluate(element => element === document.activeElement), true);
  assert.equal(await life.getAttribute('aria-expanded'), 'false');
  await totals.getByText('Resistances', { exact: true }).waitFor();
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
  const rolls = board.getByRole('table', { name: 'Equipped modifiers' });
  await button(rolls, 'Inspect modifiers for Ring 1').press('Enter');
  assert.equal(await slot('ring-one').getAttribute('aria-pressed'), 'true');
  assert.match(await stat('fire').innerText(), /Ring 1 .*35%/);
  await button(rolls, 'Inspect modifiers for Ring 2').press('Enter');
  assert.match(await stat('cold').innerText(), /Ring 2 .*35%/);
  assert.equal(await stat('cold').locator('[data-current=true]').count(), 1);
  const coldTotal = board.locator('button.gear-res-row[data-stat=cold]');
  assert.equal(await coldTotal.getAttribute('aria-description'), '30 points above cap');
  const traceCold = button(board, 'Trace Cold resistance');
  await traceCold.press('Enter');
  assert.equal(await board.locator('.gear-source').count(), 3);
  await page.keyboard.press('Escape');
  assert.equal(await slot('ring-two').getAttribute('aria-pressed'), 'true');
  await board.locator('.gear-traces button[data-stat=cold]:focus').waitFor();
  assert.ok(await traceCold.evaluate(el => el === document.activeElement));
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
  const compare = page.getByRole('dialog', { name: 'Compare Ring 2' });
  const paste = button(compare, 'Paste item');
  const focused = locator => locator.and(page.locator(':focus')).waitFor();
  const reviewState = () => page.evaluate(() => [
    localStorage.getItem('poe-companion.poe2.lab.v1'),
    localStorage.getItem('poe-companion.poe2.item-vault.v1'),
    sessionStorage.getItem('poe-companion.active-variant.v1.poe2'),
  ]);
  const beforeReview = await reviewState();
  await paste.press('Enter');
  const inbox = page.getByRole('dialog', { name: 'Paste item' });
  const editor = inbox.getByRole('textbox', { name: 'English item text' });
  const draft = ['Item Class: Rings', 'Rarity: Rare', 'Winter Reach', 'Iron Ring', '--------',
    'Item Level: 82', '--------', 'Adds 1 to 4 Physical Damage to Attacks (implicit)', '--------',
    '+120 to maximum Life', '+28 to Strength', '+31% to Cold Resistance'].join('\n');
  await editor.focus();
  await editor.evaluate((input, text) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: text }));
  }, draft);
  await focused(button(inbox, 'Edit text'));
  await editor.waitFor({ state: 'hidden' });
  await inbox.getByRole('heading', { name: 'Ring 2 meets your goals', exact: true }).waitFor();
  const modifiers = inbox.getByRole('list', { name: 'New item modifiers' });
  const introduced = await modifiers.innerText();
  assert.match(introduced, /\+31% to Cold Resistance/);
  assert.match(introduced, /\+120 to Maximum Life/);
  assert.doesNotMatch(introduced, /Fire Resistance|Lightning Resistance|35%/);
  const trial = button(inbox, 'Try on a copy');
  const destinations = inbox.getByRole('group', { name: 'Destination slot' });
  const destination = name => destinations.getByRole('button', { name });
  const first = destination(/^Replace Ring 1.*Iron Ring.*35% Fire.*35% Lightning/);
  const second = destination(/^Replace Ring 2.*Iron Ring.*35% Cold/);
  assert.equal(await second.getAttribute('aria-pressed'), 'true');
  await first.focus();
  for (const [index, control] of [first, second].entries()) {
    const label = 'Ring ' + (index + 1);
    const identity = (await control.innerText()).replace(/\s+/g, ' ');
    assert.ok(identity.includes('Iron Ring') && identity.includes(label), identity);
    assert.match(identity, index ? /\+35% Cold/ : /\+35% Fire.*\+35% Lightning/);
    if (index) await page.keyboard.press('Tab');
    await focused(control);
    await page.keyboard.press(index ? 'Space' : 'Enter');
    await focused(control);
    assert.equal(await control.getAttribute('aria-pressed'), 'true');
    assert.equal(await destinations.getByRole('button', { pressed: true }).count(), 1);
    assert.ok((await trial.getAttribute('title')).endsWith(label));
    assert.equal(await modifiers.innerText(), introduced);
    const stats = inbox.getByRole('table', { name: 'Character stats after swapping ' + label });
    assert.equal(await stats.locator('tr[data-stat=fire] .swap-result').count(), 1);
    assert.equal(await stats.locator('tr[data-stat=fire] .swap-result b').innerText(), index ? '75%' : '70%');
  }
  await button(inbox, 'Edit text').press('Enter');
  await focused(editor);
  assert.equal(await editor.inputValue(), draft);
  await page.keyboard.press('Escape');
  await compare.waitFor();
  await focused(paste);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await focused(button(board, 'Compare'));
  assert.equal(await slot('ring-two').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await reviewState(), beforeReview);
  assert.equal(await read(), saved);
  assert.equal(await page.evaluate(() => window.inspectionWrites), 0);

  // Reopen the retained draft only after checking that inspection made no writes.
  await button(board, 'Compare').press('Enter');
  await paste.press('Enter');
  await button(inbox, 'Save to vault').press('Enter');
  const confirmation = inbox.getByRole('status').filter({ hasText: 'Saved 1 item to Item Vault.' });
  await focused(confirmation);
  assert.ok(await button(inbox, 'Saved to Vault').isDisabled());
  const afterSave = await reviewState();
  assert.deepEqual(JSON.parse(afterSave[1]).entries.map(entry => entry.label), ['Winter Reach']);
  await page.keyboard.press('Enter');
  await focused(confirmation);
  assert.deepEqual(await reviewState(), afterSave);
  assert.equal(await read(), saved);
  await page.keyboard.press('Escape');
  await focused(paste);
  await page.keyboard.press('Escape');
  await focused(button(board, 'Compare'));
  console.log('PASS clipboard save retains dialog focus and repeated Enter saves only once');

  await button(page, 'Set 2').click();
  await count('8/10');
  assert.equal(await slot('main-hand').getAttribute('data-filled'), 'false');
  await button(page, 'Set 1').click();
  await count('9/10');
  console.log('PASS read-only gear trace, stable geometry, single paste, keyboard comparison, nested dialogs and set changes');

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

  async function partialRing(number, expected) {
    const original = [await read(), await reviewState()];
    await slot(expected.at(-1)).press('Enter');
    await button(board, 'Compare').press('Enter');
    const gear = page.getByRole('dialog', { name: 'Compare Ring ' + number, exact: true });
    await button(gear, 'Paste item').press('Enter');
    await editor.fill(draft.replace('Item Level: 82\n--------\n', ''));
    await inbox.getByText('Item level is missing.', { exact: true }).waitFor();
    const destination = inbox.locator('select[aria-label="Destination slot"]');
    await destination.waitFor({ state: 'attached' });
    assert.deepEqual(await destination.locator('option').evaluateAll(nodes => nodes.map(o => o.value)), expected);
    assert.equal(await destination.inputValue(), expected.at(-1));
    await inbox.getByText('Equipped · Ring ' + number + ' · Set 1', { exact: true }).waitFor();
    await destination.selectOption('ring-one', { force: true });
    await inbox.getByText('Equipped · Ring 1 · Set 1', { exact: true }).waitFor();
    assert.equal(await trial.count(), 0);
    await page.keyboard.press('Escape');
    await inbox.waitFor({ state: 'hidden' });
    await gear.waitFor();
    await page.keyboard.press('Escape');
    await gear.waitFor({ state: 'hidden' });
    assert.deepEqual([await read(), await reviewState()], original);
  }
  await load(build);
  await partialRing(2, ['ring-one', 'ring-two']);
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
  await partialRing(3, ['ring-one', 'ring-two', 'ring-three']);
  console.log('PASS partial paste keeps the chosen ring and offers only unlocked destinations');

  await load({ ...build, level: 61, poe2Skills: [] });
  const beforeClub = [await read(), await reviewState()];
  await button(page, 'Paste item').press('Enter');
  const club = ['Item Class: One Hand Maces', 'Rarity: Rare', 'Ash Knell', 'Torment Club',
    '--------', 'Requirements:', 'Level: 65', 'Str: 86', '--------', 'Item Level: 82', '--------',
    '20% reduced Attribute Requirements', '+28 to Strength', '45% increased Physical Damage',
    'Adds 2 to 5 Physical Damage'].join('\n');
  await editor.fill(club);
  const requires = 'Level 65, 86 Str';
  await inbox.locator('.incoming-requirements').getByText(requires, { exact: true }).waitFor();
  await inbox.getByText(/Your level is too low/).first().waitFor();
  assert.equal(await inbox.locator('.swap-goals tr[data-stat] .swap-change').count(), 0);
  const goals = inbox.locator('.swap-other-goals');
  if (await goals.isVisible()) {
    await goals.click();
    const results = inbox.locator('.swap-goals tbody td.swap-result');
    assert.ok(await results.count() > 0);
    for (const result of await results.all()) assert.match(await result.innerText(), /Unavailable/);
  }
  await inbox.getByRole('button', { name: /Preview · Ash Knell/ }).press('Enter');
  const blocked = page.getByRole('dialog', { name: /Ash Knell/ });
  await blocked.getByText(/Your level is too low/).waitFor();
  assert.equal(await blocked.locator('.poe2-build-comparison').count(), 0);
  const rawStrength = blocked.getByRole('region', { name: 'Item changes' })
    .locator('tr[data-modifier="Strength"] .swap-new');
  assert.equal(await rawStrength.innerText(), '+28');
  const requirement = blocked.getByRole('table', { name: 'Item requirements' })
    .getByRole('row', { name: /Strength/i }).getByRole('cell').last();
  assert.equal(await requirement.innerText(), '86');
  const rightEdge = (cell) => cell.evaluate(el => el.getBoundingClientRect().right);
  assert.ok(Math.abs(await rightEdge(rawStrength) - await rightEdge(requirement)) < 1,
    'New item modifiers and requirements must align');
  await page.screenshot({ path: output + 'blocked-item.png' });
  await page.keyboard.press('Escape');
  await blocked.waitFor({ state: 'hidden' });
  const fullCard = inbox.locator('.clipboard-full-card');
  await fullCard.getByText('Full pasted item card', { exact: true }).click();
  await fullCard.getByText(requires, { exact: true }).waitFor();
  assert.doesNotMatch(await fullCard.innerText(), /108 Str/);
  assert.equal(await editor.inputValue(), club);
  await page.keyboard.press('Escape');
  await inbox.waitFor({ state: 'hidden' });
  assert.deepEqual([await read(), await reviewState()], beforeClub);
  console.log('PASS full pasted card matches the reduced Strength requirement and stricter printed level');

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
  // Retry clears the alert before the replacement catalog has loaded.
  await slot('off-hand').and(page.locator(':enabled')).waitFor();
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
    const details = board.getByText('Import and effect details', { exact: true });
    await details.press('Enter');
    await board.getByText(/Unverified import/).waitFor();
    await details.press('Enter');
    assert.match(await slot('ring-two').getAttribute('aria-description'), /intelligence|require/i);
    assert.equal(await board.locator('.gear-rolls > div').count(), 14);
    // The unmet Intelligence requirement invalidates the resistance total.
    await coldTotal.getByText('illegal', { exact: true }).waitFor();
    await coldTotal.focus();
    assert.equal(await coldTotal.getAttribute('aria-description'), 'illegal');
    await page.keyboard.press('Enter');
    await board.locator('.gear-back').waitFor();
    await page.keyboard.press('Escape');
    await focused(coldTotal);
    await board.getByRole('heading', { name: long.name, exact: true }).waitFor();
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
