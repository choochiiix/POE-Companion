import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlayerData, playerBuilds } from './poe2-player-corpus.mjs';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const outputDir = resolve(appRoot, '.validation', 'poe2-player-journeys', `${Date.now()}-${process.pid}`);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: appRoot,
  env: { ...process.env, RENDERER_PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const cases = new Map([...playerBuilds(loadPlayerData())].map(row => [row.name, row]));
for (const name of ['Monk/Ice Nova', 'Sorceress/Ice Nova', 'Sorceress/Spark', 'Witch/Contagion'])
  assert.ok(cases.has(name), `Player corpus is missing ${name}`);

let stderr = '';
let serverUrl;
let browser;
function waitForServer() {
  return new Promise((ready, reject) => {
    let stdout = '';
    const timeout = setTimeout(() => reject(new Error(`Renderer startup timed out. ${stderr}`)), 15_000);
    server.stdout.on('data', chunk => {
      stdout += chunk.toString();
      const match = stdout.match(/React renderer: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) { clearTimeout(timeout); ready(match[1]); }
    });
    server.stderr.on('data', chunk => { stderr += chunk.toString(); });
    server.on('error', error => { clearTimeout(timeout); reject(error); });
    server.on('exit', code => { clearTimeout(timeout); reject(new Error(`Renderer exited (${code}). ${stderr}`)); });
  });
}

function seedFor(name, imported = false) {
  const row = cases.get(name);
  const id = 'qa-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const build = imported ? { ...row.start,
    pobSource: { report: { issues: [{ domain: 'equipment', path: '/equipment/1', status: 'unsupported',
      message: 'Imported item has an unclassified property.', affectsCalculation: true }], counts: {} } } } : row.start;
  return {
    id,
    store: { schemaVersion: 1, variants: [{ id, name, build, updatedAt: 1,
      checkpoints: [], notes: '', milestones: [] }] },
  };
}

async function openCase(name, width, imported = false) {
  const seed = seedFor(name, imported === true);
  if (imported === 'split') {
    const variant = seed.store.variants[0];
    variant.name = 'Monk-' + 'GlacialExpedition'.repeat(4);
    variant.build = { ...variant.build, name: variant.name };
  }
  if (imported === 'direct') seed.store.variants[0].build = cases.get(name).direct;
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 }, reducedMotion: 'reduce' });
  const errors = [];
  const externalRequests = [];
  await context.route('**/*', async route => {
    if (route.request().url().startsWith(`${serverUrl}/`)) return route.continue();
    externalRequests.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(({ id, store, light }) => {
    if (sessionStorage.getItem('__poe2PlayerJourneySeeded') === 'true') return;
    if (light) {
      localStorage.setItem('poe-companion.palette-overrides.v1', 'enabled');
      localStorage.setItem('poe-companion.theme.v1', JSON.stringify({ version: 1, fonts: {}, colors: {
        '--bg': '#f6f7fb', '--panel': '#ffffff', '--nav': '#f0f2fb', '--raised': '#e2e6ef',
        '--bg-secondary': '#ffffff', '--surface': '#ffffff', '--surface-raised': '#eff3fb',
        '--text': '#101826', '--text-secondary': '#27344b', '--text-muted': '#394860',
        '--accent': '#004d4b', '--success': '#006341', '--divider': '#b0b8c3',
      } }));
    }
    localStorage.setItem('poe-companion.poe2.lab.v1', JSON.stringify(store));
    sessionStorage.setItem('poe-companion.active-variant.v1.poe2', id);
    sessionStorage.setItem('__poe2PlayerJourneySeeded', 'true');
  }, { ...seed, light: imported === 'direct' });
  await page.goto(serverUrl);
  await page.locator('.app-shell[data-game="poe2"]').waitFor();
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Build Studio', exact: true }).click();
  await page.locator('.app-shell').waitFor();
  await page.locator('.studio-readiness').waitFor({ state: 'visible', timeout: 20_000 });
  return { context, page, errors, externalRequests };
}

async function assertNoOverflow(page, width, journey) {
  const widthState = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(widthState.document <= widthState.viewport, `${journey} overflows ${width}px: ${JSON.stringify(widthState)}`);
}

async function readinessMetric(page, metric) {
  const row = page.locator(`.studio-readiness li[data-metric="${metric}"]`);
  await row.waitFor({ state: 'visible', timeout: 15_000 });
  return row;
}

async function reviewSkillSetup(page) {
  const hit = await readinessMetric(page, 'offence.averageHit');
  const summary = hit.locator('details > summary');
  if (await summary.count()) await summary.click();
  await hit.getByRole('button', { name: 'Review skill setup', exact: true }).click();
  await page.locator('.app-shell[data-route="skills"]').waitFor();
}

async function openSkills(page) {
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Skills', exact: true }).click();
  await page.locator('.app-shell[data-route="skills"]').waitFor();
}

async function openStudio(page) {
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Build Studio', exact: true }).click();
  await page.locator('.app-shell[data-route="studio"]').waitFor();
  await page.locator('.studio-readiness').waitFor({ state: 'visible', timeout: 20_000 });
}

async function openCharacter(page) {
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: 'Character', exact: true }).click();
  await page.locator('.app-shell[data-route="character"]').waitFor();
}

async function chooseSpringOption(page, label, option) {
  const control = page.getByRole('combobox', { name: label, exact: true });
  await control.click();
  const listbox = page.getByRole('listbox', { name: `${label} options`, exact: true });
  await listbox.getByRole('option', { name: option, exact: true }).click();
  await page.waitForFunction(({ controlLabel, text }) => {
    const select = [...document.querySelectorAll('select')]
      .find(element => element.getAttribute('aria-label') === controlLabel);
    return select?.selectedOptions[0]?.textContent?.trim() === text;
  }, { controlLabel: label, text: option });
  await listbox.waitFor({ state: 'hidden' });
}

async function resolveIceNovaFromSkills(page) {
  await openSkills(page);
  await chooseSpringOption(page, 'Consumed infusion', 'None');
  await chooseSpringOption(page, 'Nova origin', 'Player');
  await openStudio(page);
}

async function runIceNova(name, width) {
  const { context, page, errors, externalRequests } = await openCase(name, width);
  try {
    const inputRow = await readinessMetric(page, 'offence.averageHit');
    assert.notEqual(await inputRow.getAttribute('data-state'), 'eligible',
      'Ice Nova should identify an input the player can resolve');
    await reviewSkillSetup(page);
    const infusion = page.getByLabel('Consumed infusion', { exact: true });
    const origin = page.getByLabel('Nova origin', { exact: true });
    await infusion.waitFor({ state: 'visible' });
    await origin.waitFor({ state: 'visible' });
    assert.equal((await infusion.locator('option').allTextContents()).some(text => text.trim() === 'None'), true,
      'Consumed infusion needs a real None option');
    assert.equal((await origin.locator('option').allTextContents()).some(text => text.trim() === 'Player'), true,
      'Nova origin needs a real Player option');
    await chooseSpringOption(page, 'Consumed infusion', 'None');
    await chooseSpringOption(page, 'Nova origin', 'Player');
    await assertNoOverflow(page, width, 'Ice Nova setup');
    await openStudio(page);
    const resolvedBeforeReload = await readinessMetric(page, 'offence.averageHit');
    assert.equal(await resolvedBeforeReload.getAttribute('data-state'), 'eligible',
      'Ice Nova setup did not resolve its hit result before reload');
    await page.reload();
    await page.locator('.app-shell[data-game="poe2"]').waitFor();
    await openStudio(page);
    const resolved = await readinessMetric(page, 'offence.averageHit');
    assert.equal(await resolved.getAttribute('data-state'), 'eligible',
      'Resolved Ice Nova input did not survive reload');
    await openSkills(page);
    const restoredInfusion = page.getByLabel('Consumed infusion', { exact: true });
    const restoredOrigin = page.getByLabel('Nova origin', { exact: true });
    assert.equal(await restoredInfusion.locator('option:checked').innerText(), 'None');
    assert.equal(await restoredOrigin.locator('option:checked').innerText(), 'Player');
    await chooseSpringOption(page, 'Nova origin', 'Unknown');
    await openStudio(page);
    const blockedAgain = await readinessMetric(page, 'offence.averageHit');
    assert.notEqual(await blockedAgain.getAttribute('data-state'), 'eligible',
      'Clearing Ice Nova origin must remove eligibility again');
    assert.match(await blockedAgain.innerText(), /unresolved|missing|setup|input/i,
      'Clearing Ice Nova setup did not restore its blocker');
    await assertNoOverflow(page, width, 'Ice Nova cleared setup');
    assert.deepEqual(errors, [], 'Ice Nova journey logged browser errors');
    assert.deepEqual(externalRequests, [], 'Ice Nova journey requested outside the isolated app origin');
    return `${name} None/Player saved through reload and blocker restored after clear`;
  } finally { await context.close(); }
}

async function runSpark(width) {
  const { context, page, errors, externalRequests } = await openCase('Sorceress/Spark', width);
  try {
    const hit = await readinessMetric(page, 'offence.averageHit');
    const dps = await readinessMetric(page, 'offence.dps');
    assert.equal(await hit.getAttribute('data-state'), 'eligible', 'Spark component hit should remain available');
    assert.match(await dps.innerText(), /Projectile contact and repeat timing/i,
      'Spark must retain the projectile contact and repeat-timing blocker');
    await page.getByRole('navigation', { name: 'App sections' })
      .getByRole('button', { name: 'Character', exact: true }).click();
    await page.locator('.app-shell[data-route="character"]').waitFor();
    const timed = page.getByTestId('timed-actions-window');
    await timed.waitFor({ state: 'visible', timeout: 15_000 });
    assert.match(await timed.innerText(), /Spark projectile contact and repeat timing remain unresolved/i,
      'Spark timeline must not count extra projectile hits without delivery timing');
    await assertNoOverflow(page, width, 'Spark readiness');
    assert.deepEqual(errors, [], 'Spark journey logged browser errors');
    assert.deepEqual(externalRequests, [], 'Spark journey requested outside the isolated app origin');
    return 'Spark hit remains available with projectile timing blocker';
  } finally { await context.close(); }
}

async function runContagion(width) {
  const { context, page, errors, externalRequests } = await openCase('Witch/Contagion', width);
  try {
    await openCharacter(page);
    const section = page.getByRole('region', { name: 'Contagion damage over time', exact: true });
    await section.waitFor({ state: 'visible', timeout: 15_000 });
    assert.match(await section.innerText(), /Production result.*1\.95 Chaos\/s for 5,?000 ms per application/i,
      'Contagion production DoT value or duration changed');
    assert.match(await section.innerText(), /pure DoT/i, 'Contagion must be labeled as pure DoT');
    assert.match(await section.innerText(), /does not create a hit or hit DPS/i,
      'Pure DoT output must explain that its damage is not hit DPS');
    await section.getByText('Conditional application window', { exact: true }).click();
    await section.getByLabel('Observation window (ms)').fill('7000');
    await section.getByLabel('Application times (ms)').fill('0, 2000');
    await section.getByText(/13\.65 Chaos/i).waitFor();
    await assertNoOverflow(page, width, 'Contagion DoT');
    assert.deepEqual(errors, [], 'Contagion journey logged browser errors');
    assert.deepEqual(externalRequests, [], 'Contagion journey requested outside the isolated app origin');
    return 'Contagion pure DoT 1.95 Chaos/s; two applications total 13.65 Chaos';
  } finally { await context.close(); }
}

async function runTimelineAndSurvival(width) {
  const { context, page, errors, externalRequests } = await openCase('Monk/Ice Nova', width);
  try {
    await resolveIceNovaFromSkills(page);
    await openCharacter(page);
    const action = page.getByTestId('timed-actions-window');
    await action.waitFor({ state: 'visible', timeout: 15_000 });
    const actionSummary = action.getByTestId('action-window-summary');
    await actionSummary.waitFor({ state: 'visible' });
    await action.getByTestId('action-window-starting-mana').fill('14');
    await page.waitForFunction(() => /2 paid starts.*2 completed uses.*15\.68 damage/.test(
      document.querySelector('[data-testid="action-window-summary"]')?.innerText ?? ''));
    await action.getByTestId('action-window-starting-mana').fill('0');
    await actionSummary.waitFor();
    assert.match(await actionSummary.innerText(), /0 paid starts/);
    assert.match(await actionSummary.innerText(), /unaffordable attempts/);
    await action.locator('details > summary').click();
    const actionTimeline = action.getByTestId('action-window-timeline');
    await actionTimeline.waitFor({ state: 'visible' });
    assert.match(await actionTimeline.innerText(), /payment blocked/,
      'Resource-limited action timeline did not show the failed Mana payment');
    const sandbox = page.locator('summary').filter({ hasText: /^Combat Sandbox/ }).first();
    await sandbox.click();
    const buildResult = page.locator('summary').filter({ hasText: /^A ·/ }).first();
    await buildResult.waitFor({ state: 'visible' });
    await buildResult.click();
    const survival = page.locator('section[aria-label="Build A landed-hit survival"]');
    await survival.waitFor({ state: 'visible', timeout: 15_000 });
    const boundaryLine = await survival.innerText();
    assert.match(boundaryLine, /Largest survivable integer hit.*first lethal integer hit/s,
      'Survival did not report adjacent integer thresholds');
    const boundary = boundaryLine.match(/Largest survivable integer hit\s+([\d,]+);\s+first lethal integer hit\s+([\d,]+)/i);
    assert.ok(boundary, 'Survival boundary did not render integer values');
    assert.equal(Number(boundary[2].replaceAll(',', '')), Number(boundary[1].replaceAll(',', '')) + 1,
      'Survival must expose the adjacent survivable and lethal integer hits');
    const incomingHit = page.getByLabel('Hit damage', { exact: true });
    await incomingHit.fill(boundary[1].replaceAll(',', ''));
    await page.waitForFunction(() => document.querySelector('section[aria-label="Build A landed-hit survival"]')
      ?.textContent?.includes('Survives'));
    await incomingHit.fill(boundary[2].replaceAll(',', ''));
    await page.waitForFunction(() => document.querySelector('section[aria-label="Build A landed-hit survival"]')
      ?.textContent?.includes('Lethal'));
    assert.deepEqual(errors, [], 'Timeline and survival journey logged browser errors');
    assert.deepEqual(externalRequests, [], 'Timeline and survival journey requested outside the isolated app origin');
    await assertNoOverflow(page, width, 'Timeline and survival');
    return 'resource-limited action and adjacent survivable/lethal integer boundary shown';
  } finally { await context.close(); }
}

async function runMonk(width, direct) {
  const { context, page, errors, externalRequests } = await openCase('Monk/Falling Thunder', width, direct ? 'direct' : false);
  try {
    const life = await readinessMetric(page, 'resources.life');
    assert.equal(await life.getAttribute('data-state'), direct ? 'unknown' : 'eligible');
    if (!direct) assert.match(await life.innerText(), /\b42\b/);
    await openCharacter(page);
    if (direct) {
      await page.getByRole('button', { name: 'Assume unrecorded rewards absent' }).click();
    } else {
      const level = page.getByRole('spinbutton', { name: 'Character level' });
      await level.fill('2');
      await level.blur();
    }
    await openStudio(page);
    await page.reload();
    const changed = await readinessMetric(page, 'resources.life');
    assert.equal(await changed.getAttribute('data-state'), 'eligible');
    assert.match(await changed.innerText(), /\b54\b/);
    assert.match(await page.locator('.studio-budget-summary').innerText(), /1 from levels.*0 allocated.*verified/);
    await changed.locator('summary').first().click();
    await changed.locator('.metric-evidence').waitFor();
    assert.match(await changed.innerText(), /Rounded to nearest point\s*54/);
    await assertNoOverflow(page, width, 'Monk readiness');
    const contrast = await changed.locator('.metric-evidence dd').last().evaluate(el => {
      const rgb = color => color.match(/[\d.]+/g).map(Number).slice(0, 3);
      const luminance = values => values.map(v => v / 255)
        .map(v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4))
        .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      let parent = el;
      while (parent && getComputedStyle(parent).backgroundColor === 'rgba(0, 0, 0, 0)') parent = parent.parentElement;
      const bg = luminance(rgb(getComputedStyle(parent).backgroundColor));
      const fg = luminance(rgb(getComputedStyle(el).color));
      return { bg, fg, ratio: (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05) };
    });
    assert.equal(contrast.bg > contrast.fg, direct, 'Expected the chosen light or dark palette');
    assert.ok(contrast.ratio >= 4.5, 'Life value contrast ' + JSON.stringify(contrast));
    await changed.screenshot({ path: resolve(outputDir, 'monk-' + width + '-' + direct + '.png') });
    await page.emulateMedia({ forcedColors: 'active' });
    await assertNoOverflow(page, width, 'High contrast Monk');
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
    return direct ? 'Direct level 2 needs explicit reward states, then 54 Life' : 'Level 1 to 2, 42 to 54 Life after reload';
  } finally { await context.close(); }
}

async function runSplitEvidence() {
  const { context, page, errors, externalRequests } = await openCase('Monk/Ice Nova', 1440, 'split');
  try {
    const nav = page.getByRole('navigation', { name: 'App sections' });
    await nav.getByRole('button', { name: 'Character', exact: true }).click({ modifiers: ['Shift'] });
    const splitter = page.getByRole('separator', { name: 'Resize split view' });
    await splitter.waitFor();
    await splitter.press('Home');
    assert.equal(await splitter.getAttribute('aria-valuenow'), await splitter.getAttribute('aria-valuemin'));
    const life = await readinessMetric(page, 'resources.life');
    const disclosure = life.locator('details > summary').first();
    await disclosure.press('Enter');
    const trace = life.locator('.metric-evidence').first();
    await trace.waitFor();
    assert.match(await trace.innerText(), /42/);
    assert.match(await page.locator('body').innerText(), /GlacialExpedition/);
    const checkTrace = async width => {
      await assertNoOverflow(page, width, 'Long character name');
      const dimensions = await trace.evaluate(el => [el.scrollWidth, el.clientWidth]);
      assert.ok(dimensions[0] <= dimensions[1] + 1, 'Life trace overflow in ' + width + 'px ' + dimensions);
      await page.screenshot({ path: resolve(outputDir, 'long-name-' + width + '.png') });
    };
    await checkTrace(1440);
    await splitter.press('Enter');
    await page.getByRole('button', { name: 'Close split view', exact: true }).click();
    await splitter.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 390, height: 844 });
    await checkTrace(390);
    await disclosure.press('Enter');
    assert.ok(await disclosure.evaluate(el => document.activeElement === el));
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
    return 'long name, keyboard split resizing, expanded Life trace at minimum pane width and 390px';
  } finally { await context.close(); }
}

async function runKeyboardAndImportControl(width) {
  const { context, page, errors, externalRequests } = await openCase('Monk/Ice Nova', width, true);
  try {
    const buildButton = page.getByRole('navigation', { name: 'App sections' })
      .getByRole('button', { name: 'Build Studio', exact: true });
    await buildButton.focus();
    assert.equal(await buildButton.evaluate(element => element === document.activeElement), true,
      'Build Studio navigation button cannot receive keyboard focus');
    const life = await readinessMetric(page, 'resources.life');
    const disclosure = life.locator('details > summary').first();
    if (await disclosure.count()) {
      await disclosure.focus();
      await page.keyboard.press('Enter');
      assert.equal(await disclosure.evaluate(element => element === document.activeElement), true,
        'Readiness disclosure did not retain keyboard focus');
      await page.keyboard.press('Enter');
    }
    const importReason = await life.innerText();
    assert.match(importReason, /imported/i,
      'Unsupported imported equipment issue should be visible in readiness');
    await assertNoOverflow(page, width, 'Import readiness control');
    assert.deepEqual(errors, [], 'Keyboard/import journey logged browser errors');
    assert.deepEqual(externalRequests, [], 'Keyboard/import journey requested outside the isolated app origin');
    return 'keyboard focus, import/passive uncertainty, and viewport bounds checked';
  } finally { await context.close(); }
}

try {
  await mkdir(outputDir, { recursive: true });
  serverUrl = await waitForServer();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const outcomes = [await runSplitEvidence()];
  for (const width of process.argv.includes('--split-only') ? [] : [1440, 390]) {
    outcomes.push(await runMonk(width, false), await runMonk(width, true));
    outcomes.push(`${width}px: ${await runIceNova('Monk/Ice Nova', width)}`);
    outcomes.push(`${width}px: ${await runIceNova('Sorceress/Ice Nova', width)}`);
    outcomes.push(`${width}px: ${await runSpark(width)}`);
    outcomes.push(`${width}px: ${await runContagion(width)}`);
    outcomes.push(`${width}px: ${await runTimelineAndSurvival(width)}`);
    outcomes.push(`${width}px: ${await runKeyboardAndImportControl(width)}`);
  }
  console.log(`PASS PoE2 player journeys at 1440px and 390px\n${outcomes.map(row => '• ' + row).join('\n')}\nOrigin: ${serverUrl}\nQA output: ${outputDir}`);
} finally {
  await browser?.close();
  server.kill();
}
