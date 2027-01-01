import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = join(root, '.validation', 'decision-flow-' + Date.now() + '-' + process.pid);
await mkdir(dir, { recursive: true });
const fixture = JSON.parse(await readFile(join(root, 'renderer/src/features/poe2/intelligence/doctor-supported-fixture.json'), 'utf8'));
const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: root, env: { ...process.env, RENDERER_PORT: process.env.POE_COMPANION_TEST_PORT || '0', POE_MARKET_DIR: dir, POE_MARKET_RELAY: '' },
  stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true,
});
const errors = [];
let browser, page;
async function capture(label) {
  await page.screenshot({ path: join(dir, label + '.png') });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label + ' overflow');
}
// Measure individual figures in the actual cell. A local font shorthand can reset inherited tabular digits.
async function assertTabularDigits(scope, selectors) {
  for (const selector of selectors) {
    const value = scope.locator(selector).first();
    await value.filter({ hasText: /\d/ }).waitFor();
    const widths = await value.evaluate(async element => {
      await document.fonts.ready;
      const probe = document.createElement('span');
      probe.style.cssText = 'all: unset; position: fixed; visibility: hidden; width: max-content';
      element.append(probe);
      try {
        return Array.from('0123456789', digit => {
          probe.textContent = digit;
          return probe.getBoundingClientRect().width;
        });
      } finally { probe.remove(); }
    });
    assert.ok(Math.min(...widths) > 0 && Math.max(...widths) - Math.min(...widths) < .02,
      selector + ' must use equal-width digits, got ' + widths.join(', '));
  }
}
const ring = ['Item Class: Rings', 'Rarity: Rare', 'Winter Reach', 'Iron Ring', '--------',
  'Item Level: 82', '--------', 'Adds 1 to 4 Physical Damage to Attacks (implicit)', '--------',
  '+120 to maximum Life', '+28 to Strength', '+31% to Cold Resistance'].join('\n');
const statRing = ['Item Class: Rings', 'Rarity: Rare', 'Rune Whorl', 'Lazuli Ring', '--------',
  'Item Level: 82', '--------', '+29 to maximum Mana (implicit)', '--------',
  '+174 to maximum Mana', '+30 to Intelligence', '+28 to Dexterity', '+402 to Accuracy Rating'].join('\n');
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });
const labKey = 'poe-companion.poe2.lab.v1';
const buildKey = 'poe-companion.poe2.build.v1';
const vaultKey = 'poe-companion.poe2.item-vault.v1';
async function checkPrintedLevel(page, url) {
  const boots = ['Item Class: Boots', 'Rarity: Rare', 'Frost March', 'Rough Greaves',
    '--------', 'Requirements:', 'Level: 65', '--------', 'Item Level: 82',
    '--------', '20% reduced Attribute Requirements', '+31% to Cold Resistance'].join('\n');
  await page.goto(url + '/#items');
  for (const level of [61, 100]) {
    await page.evaluate(({ buildKey, build, level }) => {
      localStorage.setItem(buildKey, JSON.stringify({ ...build, level, poe2Skills: [] }));
      localStorage.setItem('poe-companion.poe2.goals.v1:working', JSON.stringify({ cold: 75 }));
      sessionStorage.setItem('poe-companion.active-variant.v1.poe2', 'working');
    }, { buildKey, build: fixture, level });
    await page.reload();
    await btn(page.locator('[data-page="items"]'), 'Paste item').click();
    const inbox = page.getByRole('region', { name: 'Clipboard inbox' });
    await inbox.getByRole('textbox', { name: 'English item text' }).fill(boots);
    await btn(inbox, 'Edit goals & penalty').click();
    await inbox.getByLabel('Campaign penalty (%)').fill(level === 61 ? '-30' : '-60');
    await btn(inbox, 'Done editing').click();
    if (level === 61) {
      await inbox.getByText(/Your level is too low/).first().waitFor();
      const legal = inbox.locator('.roll-thresholds');
      await legal.locator('summary').click();
      await legal.getByText(/Resolve item requirements/).waitFor();
      assert.equal(await legal.locator('article').count(), 0);
    } else {
      await btn(inbox, 'Save item plan').click();
      const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.item-plan.v1:working')));
      assert.equal(plan.slot, 'boots');
      assert.equal(plan.rolls.cold, 30);
    }
  }
}

async function checkMixedMetrics(page, url) {
  const inputs = JSON.parse(await readFile(join(root, 'calculation-engine/poe2/validation/reference-driven/phase33-offence-context-inputs.json'), 'utf8'));
  const build = inputs.fixtures.find(row => row.id.includes('skewer')).companionBuild;
  Object.assign(build.weaponSets[1]['main-hand'], {
    baseStats: {}, level: 1, itemLevel: 10, quality: 0, implicit: [], modifiers: [], tags: [], allowedSlots: ['main-hand'],
  });
  const incomplete = structuredClone(build), distant = structuredClone(build);
  incomplete.weaponSets[1]['main-hand'].fireDamageMax = 15;
  distant.calculation.enemy.distanceMeters = 25;
  const variants = [incomplete, distant].map((build, index) => ({
    id: 'comparison-' + index, name: index ? 'Distant target' : 'Incomplete range', build,
    updatedAt: 1, checkpoints: [], notes: '', milestones: [],
  }));
  await page.goto(url + '/#character');
  await page.evaluate(({ build, variants, buildKey, labKey }) => {
    localStorage.setItem(buildKey, JSON.stringify(build));
    localStorage.setItem(labKey, JSON.stringify({ schemaVersion: 1, variants }));
    sessionStorage.setItem('poe-companion.active-variant.v1.poe2', 'working');
  }, { build, variants, buildKey, labKey });
  await page.reload();
  await btn(page, 'Build Lab').click();
  const lab = page.locator('.poe2-lab-compare');
  const combat = page.locator('.poe2-calculations details.experiment').filter({ hasText: 'Combat Sandbox' });
  for (const panel of [lab, combat]) {
    await panel.locator(':scope > summary').click();
    const comparison = panel.locator('.poe2-build-comparison');
    for (const { id, name } of variants) {
      await panel.locator(':scope > label select').first().selectOption(id, { force: true });
      const warning = comparison.locator('.poe2-comparison-warning');
      await warning.filter({ hasText: name === 'Incomplete range' ? /Check the main-hand fire damage range. Enter both values/ : /distance/i }).waitFor();
      assert.doesNotMatch(await warning.innerText(), /skill parts differ|deltas are unavailable/i);
      assert.match(await comparison.locator('.poe2-comparison-context').innerText(), /Skewer/);
      assert.doesNotMatch(await comparison.locator('.poe2-comparison-context').innerText(), /Metadata\//);
      const life = comparison.getByRole('row', { name: /^Life/ });
      assert.equal(await life.getAttribute('data-comparable'), 'true');
      assert.equal(await life.locator('td').nth(2).innerText(), '0');
      const dps = comparison.getByRole('row', { name: /^Hits model/ });
      if (name === 'Incomplete range') assert.equal(await dps.count(), 0);
      else assert.match(await dps.innerText(), /Blocked/);
    }
  }
}
try {
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Local renderer timed out.')), 15000);
    server.stdout.on('data', chunk => {
      const match = chunk.toString().match(/React renderer: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    server.once('exit', code => reject(Error('Local renderer stopped ' + code)));
    server.once('error', reject);
  });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  console.log('Isolated QA captures', dir);
  for (const [width, theme] of [[1440, 'carbon'], [390, 'ink']]) {
    const context = await browser.newContext({ viewport: { width, height: 940 }, reducedMotion: 'reduce' });
    page = await context.newPage();
    page.setDefaultTimeout(18000);
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
      const request = route.request().url();
      if (!request.startsWith(url + '/') || request.startsWith(url + '/api/market/trade/')) {
        errors.push(request);
        return route.abort();
      }
      requests.push(new URL(request).pathname);
      return route.continue();
    });
    await page.goto(url + '/#studio');
    const studio = page.locator('.build-studio');
    const classes = studio.getByRole('group', { name: 'Starting class' });
    await btn(classes, 'Monk').click();
    await studio.getByRole('group', { name: 'Starting skill' }).getByRole('button').first().waitFor();
    assert.ok(requests.includes('/poe2/studio/starter-data.json'));
    assert.deepEqual(requests.filter(path => /\/(items\/items|tree\/tree|skills\/data|augments\/index)\.json$/.test(path)), [],
      'The fresh character form must not request the full calculation catalogs.');
    await capture('starter-' + width);
    await studio.getByLabel('Build name').fill('First Monk');
    await btn(studio, 'Overview').click();
    await btn(studio, 'New build').click();
    assert.equal(await studio.getByLabel('Build name').inputValue(), 'First Monk');
    await btn(studio, 'Create build').click();
    const readiness = studio.locator('.studio-readiness');
    await readiness.waitFor();
    assert.equal(await readiness.locator('li[data-state="eligible"]').count() >= 3, true);
    const hero = studio.locator('.studio-hero');
    const frame = await hero.boundingBox();
    const portrait = await hero.locator('.studio-portrait').boundingBox();
    assert.ok(Math.abs(portrait.width - portrait.height) < 1, 'Keep the sprite cell square');
    assert.ok(portrait.y <= frame.y + 1 && portrait.x <= frame.x + 1 &&
      portrait.x + portrait.width >= frame.x + frame.width - 1, 'Art fills the top of Active build');
    const edge = width === 390 ? 'right' : 'top';
    const positions = await studio.locator('.studio-vitals dd:first-of-type').evaluateAll(
      (values, edge) => values.map(value => value.getBoundingClientRect()[edge]), edge);
    assert.equal(positions.length, 5);
    assert.ok(Math.max(...positions) - Math.min(...positions) < 1,
      'Build snapshot values align across columns or down the narrow list');
    const budget = readiness.locator('.studio-budget-summary > summary');
    await budget.click();
    assert.equal((await hero.boundingBox()).height, frame.height,
      'Expanding readiness must not stretch the portrait panel');
    await budget.click();
    await hero.scrollIntoViewIfNeeded();
    await capture('readiness-' + width);
    console.log('PASS starter selection, deferred catalogs, retained draft and readiness', width);
    await page.evaluate(({ key, build, theme }) => {
      localStorage.setItem('poe-companion.interface.v1', theme);
      localStorage.setItem(key, JSON.stringify(build));
      sessionStorage.setItem('poe-companion.active-variant.v1.poe2', 'working');
    }, { key: buildKey, build: fixture, theme });
    await page.goto(url + '/#items');
    await page.reload();
    const items = page.locator('[data-page="items"]');
    await btn(items, 'Paste item').click();
    const inbox = page.getByRole('region', { name: 'Clipboard inbox' });
    const editor = inbox.getByRole('textbox', { name: 'English item text' });
    const bad = 'Rarity: Currency\nUnsupported currency';
    const batch = bad + '\n\n' + ring;
    await editor.fill(batch);
    await btn(inbox, 'Repair pasted text').click();
    await page.waitForFunction(() => document.activeElement?.id === 'clipboard-inbox-text');
    assert.equal(await editor.inputValue(), batch);
    assert.equal(await editor.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), bad);
    await editor.fill(bad);
    await btn(inbox, 'Add to batch').click();
    await btn(inbox, 'Open batch queue').click();
    await inbox.getByRole('button', { name: /Remove Unsupported item .* from inbox/ }).click();
    await editor.pressSequentially('Ra');
    assert.equal(await editor.inputValue(), 'Ra');
    await editor.fill(ring.replace('Item Level: 82\n--------\n', ''));
    await inbox.getByText('Exact comparison is unavailable.', { exact: true }).waitFor();
    assert.equal(await btn(inbox, 'Try on a copy').count(), 0);
    await editor.fill(statRing);
    const statPreview = inbox.locator('.swap-overview');
    await statPreview.getByText('Rune Whorl', { exact: true }).first().waitFor();
    for (const stat of ['mana', 'dexterity', 'intelligence', 'accuracy']) {
      const row = statPreview.locator('tr[data-stat="' + stat + '"]');
      await row.locator('.swap-reading b').waitFor();
      assert.notEqual(await row.locator('.swap-reading b').innerText(), await row.locator('.swap-before').innerText());
    }
    await btn(statPreview, 'Item modifiers').press('Enter');
    await statPreview.getByRole('table', { name: 'Equipped and incoming modifiers' }).waitFor();
    await btn(statPreview, 'Compare all slots').press('Enter');
    assert.equal(await statPreview.locator('tr[data-stat=mana] .swap-result').count(), 2);
    await btn(statPreview, 'Swap preview').press('Enter');
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
    if (!await editor.isVisible()) await btn(inbox, 'Edit text').click();
    await editor.fill(ring);
    await inbox.getByRole('heading', { name: 'Ring 2 meets your goals', exact: true }).waitFor();
    const slotChoice = (scope, slot) => scope.getByRole('group', { name: 'Destination slot' })
      .getByRole('button', { name: new RegExp('Ring ' + slot + '\\b') });
    const ringOne = slotChoice(inbox, 1);
    const ringTwo = slotChoice(inbox, 2);
    assert.equal(await ringTwo.getAttribute('aria-pressed'), 'true');
    for (const [index, choice] of [ringOne, ringTwo].entries()) {
      assert.equal(await choice.locator('strong').innerText(), 'Iron Ring');
      assert.match(await choice.innerText(), new RegExp('Ring ' + (index + 1)));
    }
    assert.match(await ringOne.innerText(), /35% Fire[\s\S]*35% Lightning/);
    assert.match(await ringTwo.innerText(), /35% Cold/);
    const trialOffset = async () => {
      const slot = await ringOne.boundingBox();
      const trial = await btn(inbox, 'Try on a copy').boundingBox();
      return [slot.width, trial.x - slot.x, trial.y - slot.y].map(Math.round);
    };
    const originalOffset = await trialOffset();
    await ringOne.press('Enter');
    await inbox.getByRole('heading', { name: 'Ring 1 misses 2 goals' }).waitFor();
    assert.equal(await ringOne.getAttribute('aria-pressed'), 'true');
    assert.ok(await ringOne.evaluate(button => document.activeElement === button));
    assert.match(await ringOne.getAttribute('aria-label'), /Fire & Lightning 5 points short/);
    assert.deepEqual(await trialOffset(), originalOffset);
    await ringTwo.press('Space');
    await inbox.getByRole('heading', { name: 'Ring 2 meets your goals', exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
    const rolls = inbox.getByRole('list', { name: 'New item modifiers' });
    const newRolls = await rolls.innerText();
    assert.match(newRolls, /\+31% to Cold Resistance/);
    assert.match(newRolls, /\+120 to Maximum Life/);
    assert.doesNotMatch(newRolls, /35%|Fire Resistance|Lightning Resistance/);
    assert.equal(await inbox.locator('.swap-candidate table').count(), 0);
    const ringPreview = inbox.getByRole('table', { name: 'Character stats after swapping Ring 2' });
    assert.equal(await ringPreview.locator('tr[data-stat=cold] .swap-result').count(), 1);
    assert.equal(await page.locator('html').getAttribute('data-interface'), theme);
    await assertTabularDigits(ringPreview.locator('tr[data-stat=cold]'), ['.swap-before', '.swap-reading b', '.swap-goal']);
    await inbox.getByText('Ring 1 stays equipped', { exact: true }).waitFor();
    await inbox.getByText('New ring', { exact: true }).waitFor();
    await btn(inbox, 'Edit goals & penalty').press('Enter');
    const quickPenalty = inbox.getByLabel('Campaign penalty (%)');
    assert.ok(await quickPenalty.evaluate(input => input === document.activeElement));
    await quickPenalty.fill('-30');
    await inbox.getByRole('heading', { name: 'Ring 2 leaves Cold 4 points short' }).waitFor();
    assert.equal(await ringPreview.locator('tr[data-stat=cold] .swap-result b').innerText(), '71%');
    await ringOne.press('Enter');
    const firstPreview = inbox.getByRole('table', { name: 'Character stats after swapping Ring 1' });
    await inbox.getByText('Ring 2 stays equipped', { exact: true }).waitFor();
    assert.equal(await firstPreview.locator('tr[data-stat=fire] .swap-result b').innerText(), '40%');
    assert.equal(await firstPreview.locator('tr[data-stat=cold] .swap-result b').innerText(), '75%');
    await ringTwo.press('Enter');
    await quickPenalty.fill('0');
    await btn(inbox, 'Done editing').press('Enter');
    assert.equal(await ringTwo.getAttribute('aria-pressed'), 'true');
    assert.equal(await rolls.innerText(), newRolls);
    await btn(inbox, 'Hide text').press('Enter');
    const editText = btn(inbox, 'Edit text');
    await editText.waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent === 'Edit text');
    await editText.press('Space');
    await page.waitForFunction(() => document.activeElement?.id === 'clipboard-inbox-text');
    assert.equal(await editor.inputValue(), ring);
    await ringOne.press('Enter');
    const compareSlots = btn(inbox, 'Compare all slots');
    await compareSlots.press('Enter');
    assert.equal(await editor.isVisible(), false);
    assert.equal(await compareSlots.getAttribute('aria-pressed'), 'true');
    assert.ok(await compareSlots.evaluate(el => el === document.activeElement));
    await btn(inbox, 'Swap preview').press('Space');
    await editText.press('Enter');
    assert.equal(await editor.inputValue(), ring);
    await btn(inbox, 'Add to batch').click();
    await btn(inbox, 'Open batch queue').waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent === 'Paste another item');
    assert.equal(await ringOne.getAttribute('aria-pressed'), 'true');
    await ringTwo.press('Enter');
    await compareSlots.click();
    const result = inbox.getByRole('region', { name: 'Slot results' });
    await inbox.getByText('Ring 2 meets every selected goal.', { exact: true }).waitFor();
    await inbox.locator('.clipboard-loot-comparison .decision-body > [role=status]').filter({ hasText: /Winter Reach.*Ring 2 meets your goals/ }).waitFor({ state: 'attached' });
    assert.ok(await result.getByRole('table', { name: 'Build goals by replacement slot' }).isVisible());
    assert.equal(await result.locator('thead th:not([scope=col]), tbody th:not([scope=row])').count(), 0);
    const requirements = inbox.locator('.clipboard-requirement-diff > summary');
    await requirements.press('Enter');
    await page.keyboard.press('Tab');
    const pasted = inbox.getByRole('region', { name: 'Ring 2 pasted item requirements' });
    assert.ok(await pasted.evaluate(el => document.activeElement === el));
    assert.ok(await pasted.getByRole('table', { name: 'Equipped and pasted item requirements' }).isVisible());
    await requirements.press('Enter');
    await inbox.locator('.decision-goals > summary').click();
    await inbox.getByRole('button', { name: /Increase Life above/ }).click();
    const shieldGoal = inbox.locator('.decision-goals').getByLabel('Energy Shield', { exact: true });
    await shieldGoal.fill('0');
    const ringCell = (goal, index) => result.locator('tr[data-stat="' + goal + '"] td').nth(index);
    const change = async cell => (await cell.locator('.swap-change').textContent()).replace('Change ', '').trim();
    assert.equal(await change(ringCell('fire', 0)), '-5 pp');
    assert.equal(await change(ringCell('fire', 1)), '0 pp');
    await shieldGoal.clear();
    await inbox.locator('.decision-goals > summary').click();
    await result.getByText('Life', { exact: false }).first().waitFor();
    assert.match((await result.innerText()).replace(/,/g, ''), /3068[\s\S]*3074[\s\S]*3074/);
    const life = ringCell('life', 1);
    assert.equal(await change(life), '+6');
    const updateBuild = build => page.evaluate(({ key, build }) => {
      const newValue = JSON.stringify(build);
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
    }, { key: buildKey, build });
    const missingCampaign = structuredClone(fixture);
    delete missingCampaign.calculation.campaignRewards;
    await updateBuild(missingCampaign);
    await life.getByText('Unavailable', { exact: true }).waitFor();
    assert.equal(await life.locator('.swap-change').count(), 0);
    await updateBuild({ ...fixture, poe2Skills: [] });
    await inbox.getByRole('heading', { name: 'Ring 2 meets your goals', exact: true }).waitFor();
    await inbox.locator('.swap-verdict').getByText(/Hit DPS unavailable.*Select a modeled skill/).waitFor();
    await updateBuild(fixture);
    await inbox.locator('.swap-verdict').getByText(/Hit DPS unavailable/).waitFor({ state: 'hidden' });
    await life.getByText('Meets goal', { exact: true }).waitFor();
    const penalty = inbox.getByLabel('Campaign penalty (%)');
    await penalty.fill('-30');
    const loot = inbox.locator('.clipboard-loot-comparison');
    for (const draft of ['', '-', '-201', '1', 'invalid']) {
      await penalty.fill(draft);
      assert.equal(await penalty.inputValue(), draft);
      assert.equal(await penalty.getAttribute('aria-invalid'), 'true');
      assert.equal(await loot.locator('.clipboard-goal-results, .decision-actions, .decision-summary, .decision-scroll').count(), 0);
      assert.equal(await loot.getByRole('button', { name: /Preview/ }).count(), 0);
      await loot.getByRole('alert').filter({ hasText: /Enter a campaign penalty/i }).waitFor();
      assert.equal(await result.count(), 0);
    }
    await penalty.clear();
    await penalty.pressSequentially('-200');
    assert.equal(await penalty.inputValue(), '-200');
    await result.waitFor();
    await penalty.fill('0');
    await inbox.getByRole('heading', { name: 'Ring 2 meets your goals', exact: true }).waitFor();
    await penalty.clear();
    await penalty.pressSequentially('-30');
    assert.equal(await penalty.evaluate(el => document.activeElement === el), true);
    await inbox.locator('.decision-reasons').getByText('Cold short by 4 points.', { exact: true }).waitFor();
    const cold = inbox.getByRole('table', { name: 'Build goals by replacement slot' })
      .getByRole('row', { name: /^Cold\b/ });
    assert.match(await cold.innerText(), /71%/);
    const destination = cold.locator('.swap-result[data-selected=true]');
    assert.equal(await destination.locator('.swap-shortfall').innerText(), '4 points short');
    assert.equal(await destination.locator('.swap-uncapped').innerText(), '71% uncapped · 75% cap');
    const coldFill = await destination.locator('.swap-meter > span').evaluate(fill =>
      fill.getBoundingClientRect().width / fill.parentElement.getBoundingClientRect().width);
    assert.ok(Math.abs(coldFill - 71 / 75) < .002);
    assert.equal(await inbox.getByRole('table', { name: 'Build goals by replacement slot' }).count(), 1);
    assert.equal(await inbox.locator('.decision-scroll').count(), 0);
    assert.match(await cold.innerText(), /4 points short/);
    assert.ok(await cold.evaluate(row => row.closest('table').scrollWidth <= row.closest('section').clientWidth + 1));
    // A goal gap and the change from the equipped ring can be different.
    const goals = inbox.locator('.decision-goals');
    await goals.locator('summary').click();
    const goal = goals.getByRole('spinbutton', { name: 'Cold (%)', exact: true });
    await goal.fill('73');
    assert.match(await cold.innerText(), /2 points short/);
    assert.match(await cold.innerText(), /-4 pp/);
    await goal.fill('75');
    await goals.locator('summary').click();
    await inbox.getByText('Replacement minimum · +35% Cold', { exact: true }).waitFor();
    const legal = inbox.locator('.roll-thresholds');
    assert.equal(await legal.locator('article').count(), 0, 'Keep legal roll evaluations off the opening path');
    await legal.locator('summary').press('Enter');
    await legal.getByText('Smallest legal Cold roll that meets every goal: +35%.', { exact: true }).waitFor();
    assert.match(await legal.innerText(), /Adjacent \+34% gives a goal miss at 74%/);
    await legal.locator('summary').press('Enter');
    await legal.locator('article').waitFor({ state: 'detached' });
    await result.scrollIntoViewIfNeeded();
    await capture('comparison-' + width);
    await btn(inbox, 'Save to vault').click();
    await inbox.getByText(/Saved 1 item to Item Vault/).waitFor();
    await btn(inbox, 'Draft a craft').click();
    const spending = page.getByRole('region', { name: 'Workshop spending decision' });
    await spending.waitFor();
    await spending.getByText(/Ring 2.*35% Cold/).first().waitFor();
    await spending.getByText(/Owned exact item.*Winter Reach/).first().waitFor();
    await spending.scrollIntoViewIfNeeded();
    await capture('spend-' + width);
    const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.item-plan.v1:working')));
    assert.equal(plan.slot, 'ring-two');
    assert.equal(plan.goals.life, 3069);
    assert.equal(plan.rolls.cold, 35);
    assert.equal(plan.encounter.penalty, -30);
    assert.equal(await btn(spending, 'Preview in Loot Filters').count(), 0);
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
    console.log('PASS Paste → Ring 2 at −30 → +35 plan → Workshop', width);

    await page.evaluate(() => { location.hash = 'character'; });
    const board = page.getByRole('region', { name: 'Equipment inspection' });
    const compare = btn(board, 'Compare');
    await board.locator('[data-slot-id="ring-one"]').press('Enter');
    await assertTabularDigits(board, ['.gear-totals dd', '.gear-res-row strong', '.gear-stat strong']);
    await compare.press('Enter');
    const swap = page.locator('.gear-dialog-compare');
    const vaultItem = swap.getByLabel('Compare Vault item for Ring 1', { exact: true });
    await swap.getByRole('button', { name: /Last saved.*Winter Reach/ }).press('Enter');
    await swap.getByRole('heading', { name: 'Ring 1 misses 2 goals' }).waitFor();
    assert.ok(await vaultItem.evaluate(input => input === document.activeElement));
    await vaultItem.press('Space');
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await swap.getByRole('button', { name: /Last saved.*Winter Reach/ }).waitFor();
    await vaultItem.press('Space');
    await swap.getByRole('option', { name: 'Winter Reach' }).last().waitFor();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await swap.getByRole('heading', { name: 'Ring 1 misses 2 goals' }).waitFor();
    const changes = swap.locator('.gear-swap-mods details').first();
    const removed = changes.locator('[data-change=removed]');
    await changes.locator('summary').press('Enter');
    await removed.getByText(/Fire Resistance/).waitFor();
    await slotChoice(swap, 2).press('Enter');
    await swap.getByRole('heading', { name: 'Preview ring swap', exact: true }).waitFor();
    await swap.getByRole('heading', { name: 'Ring 2 leaves Cold 4 points short' }).waitFor();
    await removed.getByText(/Cold Resistance/).waitFor();
    assert.doesNotMatch(await removed.innerText(), /Fire Resistance/);
    await swap.getByText('Requirements', { exact: true }).press('Enter');
    await swap.getByRole('columnheader', { name: 'Current · Ring 2' }).waitFor();
    await swap.getByLabel('Compare Vault item for Ring 2', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await swap.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.textContent === 'Compare');
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
    console.log('PASS Character → Vault slot, requirements, source lines and focus return', width);
    if (width === 1440) {
      const unavailable = await context.newPage();
      unavailable.on('pageerror', error => errors.push(error.message));
      unavailable.setDefaultTimeout(14000);
      await unavailable.route('**/poe2/skills/data.json', route => route.fulfill({ status: 503 }));
      await unavailable.addInitScript(() => sessionStorage.setItem('poe-companion.active-variant.v1.poe2', 'working'));
      await unavailable.goto(url + '/#character');
      const gearBoard = unavailable.locator('.gear-board').first();
      await gearBoard.locator('[data-slot-id="ring-two"]').press('Enter');
      await btn(gearBoard, 'Compare').press('Enter');
      const readOnly = unavailable.locator('.gear-dialog-compare');
      await readOnly.getByRole('button', { name: /Last saved.*Winter Reach/ }).press('Enter');
      await readOnly.getByText(/Character changes unavailable/).waitFor();
      await readOnly.getByRole('table', { name: 'Equipped and incoming modifiers' }).waitFor();
      await readOnly.getByRole('columnheader', { name: 'Current · Ring 2' }).waitFor();
      assert.match(await readOnly.locator('.swap-candidate').innerText(), /31% to Cold Resistance/i);
      assert.equal(await btn(readOnly, 'Try on a copy').count(), 0);
      assert.equal(await btn(readOnly, 'Save item plan').count(), 0);
      assert.deepEqual(await unavailable.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
      await unavailable.screenshot({ path: join(dir, 'missing-skill-data.png'), animations: 'disabled' });
      await unavailable.unroute('**/poe2/skills/data.json');
      await btn(readOnly, 'Retry calculation').press('Enter');
      await readOnly.getByRole('table', { name: 'Character stats after swapping Ring 2' }).waitFor();
      assert.ok(await btn(readOnly, 'Try on a copy').isEnabled());
      assert.deepEqual(await unavailable.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
      await unavailable.close();
      console.log('PASS missing skill data retains Vault comparison and withholds build actions');
    }
    const copyId = await page.evaluate(({ labKey, buildKey, vaultKey, plan }) => {
      const lab = JSON.parse(localStorage.getItem(labKey));
      const target = JSON.parse(localStorage.getItem(buildKey));
      target.equipment['ring-two'] = plan.item;
      target.tree.allocatedNodeIds.push('55'); // Fast Acting Toxins in the pinned tree.
      lab.variants.push({ id: 'qa-guide', updatedAt: 1, name: 'Owned ring stage', build: target, notes: '', milestones: [], checkpoints: [] });
      localStorage.setItem(labKey, JSON.stringify(lab));
      localStorage.setItem('poe-companion.targets.v1.poe2', JSON.stringify([['working', 'qa-guide']]));
      return JSON.parse(localStorage.getItem(vaultKey)).entries[0].id;
    }, { labKey, buildKey, vaultKey, plan });
    await page.goto(url + '/#studio');
    await page.reload();
    await btn(studio, 'Overview').click();
    await studio.getByRole('button', { name: /Plan a route to Fast Acting Toxins/ }).click();
    await studio.locator('[data-passive-id="55"]:focus').waitFor();
    console.log('PASS Continue focuses the requested target passive', width);
    await btn(studio, 'Planning').click();
    await page.getByRole('menuitem', { name: 'Guide', exact: true }).click();
    const share = studio.locator('.guide-share-export');
    await share.locator('summary').click();
    await btn(share, 'Preview shared contents').click();
    const preview = share.locator('pre');
    await preview.waitFor();
    const goalKey = 'poe-companion.poe2.goals.v1:working';
    const previousGoals = await page.evaluate(key => {
      const previous = localStorage.getItem(key);
      localStorage.setItem(key, JSON.stringify({ life: 3141 }));
      window.dispatchEvent(new StorageEvent('storage', { key }));
      return previous;
    }, goalKey);
    await preview.filter({ hasText: '"life": 3141' }).waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), btn(share, 'Download JSON').click()]);
    assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')).goals, { life: 3141 });
    await page.evaluate(({ key, previous }) => {
      if (previous === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previous);
      window.dispatchEvent(new StorageEvent('storage', { key }));
    }, { key: goalKey, previous: previousGoals });
    console.log('PASS open guide preview and download follow goal changes', width);
    await btn(studio, 'Target').click();
    await btn(studio, 'Equipment').click();
    const exact = studio.getByRole('button', { name: /Open exact Vault copy Winter Reach for Ring 2/ });
    await exact.waitFor();
    assert.equal(await exact.getAttribute('data-vault-entry'), copyId);
    await exact.click();
    const focused = page.locator('[data-vault-entry-id="' + copyId + '"]');
    await focused.waitFor();
    await page.waitForFunction(id => document.activeElement?.getAttribute('data-vault-entry-id') === id, copyId);
    await items.locator('.decision-box > summary').first().click();
    const vaulted = items.getByRole('region', { name: 'Slot results' }).first();
    await vaulted.waitFor();
    const ownedPenalty = items.locator('.decision-context').first().getByLabel('Campaign penalty (%)');
    await ownedPenalty.fill('-30');
    await ownedPenalty.clear();
    const decision = items.locator('.decision-body').first();
    assert.equal(await decision.locator('.decision-outcome, .decision-actions, .decision-summary, .decision-scroll').count(), 0);
    await decision.getByRole('alert').waitFor();
    const toggle = items.locator('.decision-box > summary').first();
    await toggle.click();
    await decision.waitFor({ state: 'detached' });
    await toggle.click();
    assert.equal(await ownedPenalty.inputValue(), '');
    await decision.getByRole('alert').waitFor();
    assert.equal(await decision.locator('.decision-actions, .decision-scroll').count(), 0);
    await ownedPenalty.pressSequentially('-30');
    await vaulted.waitFor();
    await items.getByText('Cold short by 4 points.', { exact: true }).first().waitFor();
    await capture('owned-' + width);
    await btn(items, 'Try on a copy').first().press('Enter');
    await studio.waitFor();
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), buildKey), fixture);
    const entries = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).variants, labKey);
    assert.equal(entries.at(-1).build.equipment['ring-two'].name, 'Winter Reach');
    await page.evaluate(() => { location.hash = 'crafting'; });
    await page.locator('[data-page="crafting"] .poe2-craft-equip').first().waitFor();
    const captureItem = page.locator('[data-page="crafting"] .item-capture').filter({ has: page.locator('.ws-transfer-actions') }).first();
    await btn(captureItem, 'More actions').click();
    const craftPreview = captureItem.getByRole('button', { name: /Preview .*Compare crafted item with build/ });
    await craftPreview.waitFor();
    await captureItem.getByText('Compare all slots', { exact: true }).click();
    const craftPenalty = captureItem.getByLabel('Campaign penalty (%)');
    await craftPenalty.clear();
    assert.equal(await craftPreview.count(), 0);
    await craftPenalty.fill('0');
    await craftPreview.waitFor();
    assert.equal(await page.getByRole('region', { name: 'Replacement goal' }).count(), 0, 'Other character inherited stale advice');
    console.log('PASS guide → exact owned Vault copy → comparison → isolated trial and invalidation', width);
    // Keep private progress on the trial variant while pairing a stage and refreshing its character.
    const characterId = entries.at(-1).id;
    await page.evaluate(({ labKey, characterId }) => {
      const lab = JSON.parse(localStorage.getItem(labKey));
      lab.variants.find(entry => entry.id === characterId).notes = 'Personal detour';
      localStorage.setItem(labKey, JSON.stringify(lab));
      sessionStorage.setItem('poe-companion.active-variant.v1.poe2', characterId);
    }, { labKey, characterId });
    await page.goto(url + '/#studio');
    await page.reload();
    await btn(studio, 'Target').click();
    const pairing = studio.getByRole('region', { name: 'My character and guide stage' });
    const review = async (action, build) => {
      await btn(pairing, action).click();
      await pairing.getByLabel('Guidance JSON, XML or local code').fill(JSON.stringify({
        format: 'poe-companion-build', formatVersion: 1, game: 'poe2', schemaVersion: 1,
        snapshotVersion: 'poe2-1.0.0-hotfix9', patch: '1.0.0 Hotfix 9', build,
      }));
      await btn(pairing, 'Review import').click();
    };
    await review('Import guide stage', fixture);
    await btn(pairing, 'Save and pair guide stage').click();
    await pairing.getByText(/Guide stage saved and paired/).waitFor();
    const pairingKey = 'poe-companion.targets.v1.poe2';
    const readTarget = () => page.evaluate(({ pairingKey, characterId }) =>
      JSON.parse(localStorage.getItem(pairingKey)).find(pair => pair[0] === characterId)?.[1], { pairingKey, characterId });
    const guideId = await readTarget();
    assert.ok(guideId && guideId !== 'qa-guide');
    await review('Import my character', fixture);
    await pairing.getByRole('region', { name: 'Guide progress after import' }).waitFor();
    await btn(pairing, 'Re-import into current character…').click();
    await btn(pairing, 'Confirm re-import').click();
    await pairing.getByText(/Re-imported into the same character/).waitFor();
    assert.equal(await readTarget(), guideId);
    const refreshed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).variants, labKey);
    assert.equal(refreshed.find(v => v.id === characterId).notes, 'Personal detour');
    assert.deepEqual(refreshed.find(v => v.id === characterId).build, fixture);
    assert.equal(refreshed.at(-1).build.equipment['ring-two'].name, 'Winter Reach');
    console.log('PASS independent guide import and re-import with progress, notes, backup and pairing', width);
    // Fake only the desktop bridge. Both renderer paths must work with the trade API blocked.
    const overlay = await context.newPage();
    overlay.on('pageerror', error => errors.push(error.message));
    await overlay.addInitScript(text => {
      let revision = 0;
      window.companionTrade = {
        onItem(callback) { callback({ text, league: 'Standard' }); return () => {}; },
        async getActiveContext() { return { available: true, characterName: 'Captured Monk', revision: String(++revision) }; },
        compareLocally(request) { window.testComparison = request; },
      };
    }, ring);
    await overlay.goto(url + '/#live-trade-overlay');
    await overlay.getByText(/Active character: Captured Monk/).waitFor();
    await overlay.getByLabel('Manual asking price').fill('12');
    await overlay.getByLabel('Offer currency').fill('exalted');
    await btn(overlay, 'Compare locally').click();
    await overlay.waitForFunction(() => !!window.testComparison);
    const request = await overlay.evaluate(() => window.testComparison);
    assert.ok(Number(request.context.revision) >= 2, 'Overlay did not request fresh context on click');
    assert.equal(request.text, ring);
    assert.deepEqual(request.manualOffer, { amount: '12', currency: 'exalted' });
    await overlay.close();
    await page.addInitScript(() => {
      window.companionTrade = {
        onContextRequest() { return () => {}; },
        onCompareLocal(callback) { window.receiveComparison = callback; return () => {}; },
      };
    });
    await page.reload();
    await page.waitForFunction(() => !!window.receiveComparison);
    await page.evaluate(value => window.receiveComparison(value), request);
    const dialog = page.getByRole('dialog', { name: /Compare locally/ });
    await dialog.getByText(/changed after capture for Captured Monk/).waitFor();
    assert.equal(await dialog.getByRole('region', { name: 'Slot results' }).count(), 0);
    await btn(dialog, 'Refresh comparison').click();
    await dialog.getByRole('region', { name: 'Goal comparison' }).waitFor();
    await dialog.getByText('Compare all slots', { exact: true }).click();
    await dialog.getByRole('region', { name: 'Slot results' }).waitFor();
    await dialog.getByText(/Manual ask 12 exalted/).waitFor();
    console.log('PASS offline overlay context refresh, manual ask and stale-result rejection', width);

    // A local damage roll must not turn the catalog's base range into a claimed final range.
    const weapon = ['Item Class: One Hand Maces', 'Rarity: Rare', 'Ash Knell', 'Torment Club',
      '--------', 'Requirements:', 'Level: 65', 'Str: 86', '--------', 'Item Level: 82',
      '--------', '20% reduced Attribute Requirements', '45% increased Physical Damage'].join('\n');
    await page.evaluate(({ buildKey, build }) => {
      build.level = 61;
      build.poe2Skills = [];
      build.weaponSets[1]['off-hand'] = { ...build.weaponSets[1]['main-hand'], name: 'Dusk Shortsword' };
      localStorage.setItem(buildKey, JSON.stringify(build));
      sessionStorage.setItem('poe-companion.active-variant.v1.poe2', 'working');
    }, { buildKey, build: fixture });
    await page.goto(url + '/#character');
    await page.reload();
    await board.locator('[data-slot-id="off-hand"]').click();
    await compare.click();
    const saves = () => page.evaluate(() => [Object.entries(localStorage).sort(),
      sessionStorage.getItem('poe-companion.active-variant.v1.poe2')]);
    const checkWeapon = async scope => {
      const card = scope.locator('.incoming-card');
      await card.getByRole('heading', { name: 'Ash Knell' }).waitFor();
      assert.equal(await card.locator('.incoming-properties > div').filter({ hasText: 'Physical Damage' }).innerText(),
        'Base Physical Damage 41–69');
      assert.match(await card.innerText(), /45% increased Physical Damage/);
      assert.match(await card.innerText(), /Requires Level 65, 86 Str/);
      assert.equal(await scope.locator('[data-slot="off-hand"]').getAttribute('aria-pressed'), 'true');
      assert.match(await btn(scope, 'Try on a copy').getAttribute('title'), /in Off Hand$/);
      await scope.getByText(/Your level is too low.*level 65.*level 61/).first().waitFor();
      await scope.getByText('Requirements', { exact: true }).click();
      assert.equal(await scope.getByRole('row', { name: /^level\b/i }).locator('td').last().innerText(), '65');
      assert.equal(await scope.getByRole('row', { name: /^strength\b/i }).locator('td').last().innerText(), '86');
    };
    await btn(swap, 'Paste item').click();
    const beforePaste = await saves();
    await editor.fill(weapon);
    await checkWeapon(inbox);
    assert.deepEqual(await saves(), beforePaste);
    await btn(inbox, 'Save to vault').click();
    await inbox.getByText(/Saved 1 item to Item Vault/).waitFor();
    await page.keyboard.press('Escape');
    await inbox.waitFor({ state: 'hidden' });
    const beforeVault = await saves();
    await swap.getByRole('button', { name: /Last saved.*Ash Knell/ }).click();
    await checkWeapon(swap);
    assert.deepEqual(await saves(), beforeVault);
    console.log('PASS Off Hand → Paste and Vault retain destination, base damage, requirements and saves', width);
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    if (width === 1440) {
      await checkPrintedLevel(page, url);
      console.log('PASS printed level gates legal rolls and preserves the selected planning estimate');
    }
    await checkMixedMetrics(page, url);
    console.log('PASS Build Lab and Combat retain Life with unresolved weapon damage or mismatched distance', width);
    await context.close();
  }
  assert.deepEqual(errors, []);
} catch (error) {
  if (page && !page.isClosed()) {
    await page.screenshot({ path: join(dir, 'failure.png') }).catch(() => {});
    console.error('Visible alerts', await page.getByRole('alert').allTextContents().catch(() => []), errors);
  }
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
