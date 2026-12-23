import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const outputDir = resolve(appRoot, '.validation', 'poe2-qa', `${Date.now()}-${process.pid}`);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const routes = [
  ['character', 'Character'],
  ['crafting', 'Crafting'],
  ['tree', 'Skill tree'],
  ['skills', 'Skills'],
  ['theorycrafting', 'Theorycrafting'],
  ['items', 'Item library'],
  ['compendium', 'Compendium'],
];

const poe1Sentinels = {
  'poe-companion.character.v1': JSON.stringify({ characterClass: 'Marauder', ascendancy: '' }),
  'poe-companion.equipment.v1': JSON.stringify({ qaSentinel: 'poe1-equipment' }),
  'poe-companion.gear.v1': JSON.stringify({ version: 1, items: {}, qaSentinel: 'poe1-gear' }),
  'poe-companion.skills.v1': JSON.stringify({ version: 1, groups: [], qaSentinel: 'poe1-skills' }),
  'poe-companion.calculation.v1': JSON.stringify({
    version: 1,
    level: 42,
    groupId: 'qa-poe1',
    gemEndpoint: 'first',
    penalty: -30,
    enemyResistance: 0,
    enemyArmour: 0,
    enemyEvasion: 0,
    enemyAccuracy: 0,
    incomingHit: 100,
    overrides: {},
  }),
  'poe-companion.poe1.build.v1': JSON.stringify({ qaSentinel: 'poe1-build' }),
  'poe.tree.3_29.Marauder.': JSON.stringify({ selected: [], masteries: {}, qaSentinel: 'poe1-tree' }),
};

const poe2BuildSentinel = JSON.stringify({ qaSentinel: 'poe2-build', level: 43 });
const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: appRoot,
  env: { ...process.env, RENDERER_PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let browser;
let context;
let stderr = '';
let serverUrl;

function waitForServer() {
  return new Promise((resolveReady, reject) => {
    let stdout = '';
    const timeout = setTimeout(() => reject(new Error(`Renderer startup timed out. ${stderr}`)), 15_000);
    server.stdout.on('data', chunk => {
      stdout += chunk.toString();
      const match = stdout.match(/React renderer: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolveReady(match[1]);
      }
    });
    server.stderr.on('data', chunk => { stderr += chunk.toString(); });
    server.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
    server.on('exit', code => {
      clearTimeout(timeout);
      reject(new Error(`Renderer exited before becoming ready (${code}). ${stderr}`));
    });
  });
}

async function waitForGame(page, game) {
  await page.waitForFunction(
    expected => document.querySelector('.app-shell')?.getAttribute('data-game') === expected,
    game,
    { timeout: 10_000 },
  );
}

async function assertNoOverflow(page, route, width) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.equal(fits, true, `${route} overflows the ${width}px viewport`);
}

async function assertSubstantiveContent(page, view, id) {
  const selector = `.poe2-page[data-page="${id}"]`;
  await page.waitForFunction(({ pageSelector, routeId }) => {
    const root = document.querySelector(pageSelector);
    if (!root) return false;
    if (root.querySelector('[role="alert"]')) return true;
    if ([...root.querySelectorAll('[role="status"]')].some(node => /\bloading\b/i.test(node.textContent || ''))) return false;
    if (routeId === 'character') {
      return root.querySelectorAll('select[aria-label="PoE 2 character class"] option').length >= 2;
    }
    if (routeId === 'theorycrafting') {
      return root.querySelectorAll('select[aria-label="Active skill gem"] option').length > 1;
    }
    if (routeId === 'compendium') return root.querySelectorAll('.poe2-compendium-row').length > 0;
    if (routeId === 'items') return root.querySelectorAll('.poe2-item-card').length > 0;
    const loading = [...root.querySelectorAll('[role="status"]')]
      .some(node => /\bloading\b/i.test(node.textContent || ''));
    const controls = root.querySelectorAll('input, select, textarea, canvas, [role="tablist"]').length;
    const records = root.querySelectorAll('article, [role="listitem"], [role="option"], .poe2-compendium-row').length;
    return !loading && (controls > 0 || records > 0);
  }, { pageSelector: selector, routeId: id }, { timeout: 15_000 });

  const alerts = await view.locator('[role="alert"]').allTextContents();
  assert.deepEqual(alerts, [], `${id} shows a data or render error`);
  const summary = await view.evaluate(element => ({
    controls: element.querySelectorAll('input, select, textarea, canvas, [role="tablist"]').length,
    records: element.querySelectorAll('article, [role="listitem"], [role="option"], .poe2-compendium-row').length,
    loading: [...element.querySelectorAll('[role="status"]')].map(node => node.textContent || ''),
  }));
  assert.ok(summary.controls > 0 || summary.records > 0, `${id} has no loaded controls or records`);
  assert.equal(summary.loading.some(text => /\bloading\b/i.test(text)), false,
    `${id} still shows a loading state`);

  if (id === 'character') {
    const count = await view.locator('select[aria-label="PoE 2 character class"] option').count();
    assert.ok(count >= 2, `Character loaded only ${count} class choices`);
  } else if (id === 'theorycrafting') {
    const count = await view.locator('select[aria-label="Active skill gem"] option').count();
    assert.ok(count > 1, `Theorycrafting loaded only ${count} active skill choices`);
  } else if (id === 'compendium') {
    const count = await view.locator('.poe2-compendium-row').count();
    assert.ok(count > 0, 'Compendium loaded no reference records');
  } else if (id === 'items') {
    const count = await view.locator('.poe2-item-card').count();
    assert.ok(count > 0, 'Item library loaded no item records');
  }
}

async function assertPoe1SavesUnchanged(page) {
  const values = await page.evaluate(keys => Object.fromEntries(
    keys.map(key => [key, localStorage.getItem(key)]),
  ), Object.keys(poe1Sentinels));
  assert.deepEqual(values, poe1Sentinels, 'PoE1 saves changed while PoE2 was active');
}

async function openPoe2Route(page, id, label, width) {
  await page.getByRole('navigation', { name: 'App sections' })
    .getByRole('button', { name: label, exact: true }).click();
  await page.waitForFunction(
    expected => document.querySelector('.app-shell')?.getAttribute('data-route') === expected,
    id,
    { timeout: 10_000 },
  );
  const view = page.locator(`.poe2-page[data-page="${id}"]`);
  await view.waitFor({ state: 'visible', timeout: 15_000 });
  await view.locator('h1').first().waitFor({ state: 'visible', timeout: 15_000 });
  await assertNoOverflow(page, label, width);
  return view;
}

try {
  await mkdir(outputDir, { recursive: true });
  serverUrl = await waitForServer();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  const pageErrors = [];
  const externalRequests = [];
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(`${serverUrl}/`)) return route.continue();
    externalRequests.push(url);
    return route.abort();
  });

  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(({ poe1, poe2Build }) => {
    if (localStorage.getItem('__poe2QaSeeded') === 'true') return;
    for (const [key, value] of Object.entries(poe1)) localStorage.setItem(key, value);
    localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe1'));
    localStorage.setItem('poe-companion.poe2.build.v1', poe2Build);
    localStorage.setItem('__poe2QaSeeded', 'true');
  }, { poe1: poe1Sentinels, poe2Build: poe2BuildSentinel });
  await page.goto(serverUrl);
  await page.locator('.app-shell[data-game="poe1"]').waitFor();
  assert.equal(await page.getByRole('group', { name: 'Game workspace' }).count(), 1);
  const switchGroup = page.getByRole('group', { name: 'Game workspace' });
  const poe1Button = switchGroup.getByRole('button', { name: 'PoE1', exact: true });
  const poe2Button = switchGroup.getByRole('button', { name: 'PoE2', exact: true });
  assert.equal(await poe1Button.getAttribute('aria-pressed'), 'true');
  assert.equal(await poe2Button.getAttribute('aria-pressed'), 'false');
  assert.match(await poe2Button.getAttribute('title'), /^PoE2\s+·\s+\S+/);
  await assertPoe1SavesUnchanged(page);

  // Keyboard activation and the same accessible controls while navigation is collapsed.
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
  assert.equal(await poe2Button.isVisible(), true, 'PoE2 toggle is hidden with the collapsed sidebar');
  await poe2Button.focus();
  assert.equal(await poe2Button.evaluate(element => element === document.activeElement), true,
    'Keyboard focus does not reach PoE2');
  await page.keyboard.press('Enter');
  await waitForGame(page, 'poe2');
  assert.equal(await poe1Button.getAttribute('aria-pressed'), 'false');
  assert.equal(await poe2Button.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => localStorage.getItem('poe-companion.game.v1')), JSON.stringify('poe2'));
  assert.equal(await page.evaluate(() => localStorage.getItem('poe-companion.poe2.build.v1')), poe2BuildSentinel);

  const routeDurations = {};
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    if (width === 390) {
      assert.equal(await poe1Button.isVisible(), true, 'PoE1 toggle is hidden at the narrow viewport');
      assert.equal(await poe2Button.isVisible(), true, 'PoE2 toggle is hidden at the narrow viewport');
      await poe1Button.click();
      await waitForGame(page, 'poe1');
      assert.equal(await poe1Button.getAttribute('aria-pressed'), 'true');
      await poe2Button.click();
      await waitForGame(page, 'poe2');
      assert.equal(await poe2Button.getAttribute('aria-pressed'), 'true');
    }
    for (const [id, label] of routes) {
      const start = performance.now();
      const view = await openPoe2Route(page, id, label, width);
      await assertSubstantiveContent(page, view, id);
      if (id === 'crafting' && width === 1440) {
        const baseline = JSON.parse(await readFile(join(appRoot,
          'crafting-engine/test/fixtures-poe2-workshop-003d160d.json'), 'utf8'));
        const provenance = JSON.parse(await readFile(join(appRoot,
          'data-sources/poe2/crafting/provenance.json'), 'utf8'));
        const { loaded, missing } = await page.evaluate(async () => {
          const response = await fetch('/poe2/currency/catalog.json');
          const { currencies } = await response.json();
          const paths = [...new Set(currencies.map(row => row.icon).filter(Boolean))];
          for (let index = 0; index < paths.length; index += 12) {
            await Promise.all(paths.slice(index, index + 12).map(async path => {
              const image = new Image();
              image.src = path;
              await image.decode();
              if (!image.naturalWidth) throw new Error('Invalid currency art ' + path);
            }));
          }
          return {
            loaded: currencies.filter(row => row.icon).map(row => [row.id, row.icon]),
            missing: currencies.filter(row => !row.icon).map(row => row.id),
          };
        });
        const icons = new Map(loaded);
        assert.equal(icons.size, loaded.length);
        assert.equal(baseline.currencies.length, 188);
        for (const id of baseline.currencies) assert.ok(icons.has(id), 'Lost original art for ' + id);
        assert.equal(loaded.length, provenance.assets.length);
        for (const asset of provenance.assets)
          assert.equal(icons.get(asset.id), '/poe2/crafting/currency/' + asset.output);
        assert.deepEqual(missing.sort(), provenance.unresolved.map(row => row.id).sort());
        console.log('Currency artwork', { decoded: loaded.length, missing: missing.length });
      }
      if (id === 'character' && width === 1440) {
        const level = view.getByRole('spinbutton', { name: 'Character level' });
        await level.fill('44');
        await page.waitForFunction(() => {
          const saved = JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || 'null');
          return saved?.level === 44;
        });
        await view.getByText('Hit chance context', { exact: true }).click();
        const accuracy = view.getByRole('spinbutton', { name: 'Enemy accuracy' });
        const evasion = view.getByRole('spinbutton', { name: 'Target evasion' });
        const distance = view.getByRole('spinbutton', { name: 'Attack distance (m)' });
        await accuracy.fill('850');
        await evasion.fill('1200');
        await distance.fill('12');
        assert.equal(await accuracy.inputValue(), '850');
        assert.equal(await evasion.inputValue(), '1200');
        assert.equal(await distance.inputValue(), '12');
        const savedEnemyContext = await page.evaluate(() => {
          const saved = JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || 'null');
          return saved?.calculation?.enemy;
        });
        assert.equal(savedEnemyContext?.accuracy, undefined, 'session enemy Accuracy leaked into the saved build');
        assert.equal(savedEnemyContext?.evasion, undefined, 'session target Evasion leaked into the saved build');
        assert.equal(savedEnemyContext?.distanceMeters, undefined, 'session attack distance leaked into the saved build');
        await accuracy.fill('');
        await evasion.fill('');
        await distance.fill('');
      }
      routeDurations[`${id}-${width}`] = Math.round(performance.now() - start);
      if (id === 'skills') {
        const rows = view.locator('.poe2-skill-result');
        const missing = rows.filter({ has: page.locator('[data-missing="true"]') }).first();
        await missing.click();
        const detail = view.locator('.poe2-skill-detail-title .poe2-artwork');
        await detail.locator('b').waitFor();
        assert.ok((await detail.innerText()).trim().length <= 2);
        const loaded = rows.filter({ has: page.locator('.poe2-artwork img') }).first();
        await loaded.click();
        const icon = detail.locator('img');
        await icon.scrollIntoViewIfNeeded();
        await icon.evaluate(image => image.decode());
        assert.ok((await view.locator('.gem-flavour').innerText()).includes('Power Charge'));
        assert.equal(await view.locator('.poe2-skill-source-details code').isVisible(), false);
        assert.equal(await icon.evaluate(image => getComputedStyle(image).objectFit), 'contain');
        for (const tile of [missing.locator('.poe2-artwork'), loaded.locator('.poe2-artwork'), detail]) {
          const box = await tile.boundingBox();
          assert.ok(box && box.width === box.height && box.width >= 40, 'Gem artwork must stay square');
        }
        const search = view.getByRole('searchbox').first();
        for (const [name, level, effect] of [['Cull The Weak', '3', '109%'], ['Trinity', '23', '100 Spirit']]) {
          await search.fill(name);
          await rows.filter({hasText: name}).first().click();
          await view.getByLabel('Preview level').fill(level);
          await view.getByLabel('Quality (%)').fill('20');
          const card = view.locator('.gem-card');
          await card.getByText(effect, {exact:true}).waitFor();
          assert.ok((await card.innerText()).includes(name === 'Trinity' ? '15 (0–15)' : 'Spear'));
          await card.screenshot({ path: join(outputDir, name + '-' + width + '.png') });
        }
        for (const [name, first, second, text] of [
          ['Ice Shot', 'Arrow', 'Shards', 'Fires 7 Projectiles'],
          ['Plague Bearer', 'Plague Bearer', 'Plague Nova', 'Nova radius'],
        ]) {
          await search.fill(name);
          await rows.filter({ hasText: name }).first().click();
          const card = view.locator('.gem-card');
          const tab = label => card.getByRole('tab', { name: label, exact: true });
          await tab(first).press('ArrowRight');
          assert.equal(await tab(second).getAttribute('aria-selected'), 'true');
          assert.ok((await card.getByRole('tabpanel').innerText()).includes(text));
          await card.screenshot({ path: join(outputDir, name + '-' + width + '.png') });
          await tab(first).click();
          assert.ok(!(await card.getByRole('tabpanel').innerText()).includes(text));
        }
        await search.clear();
      }
      if (width === 1440) {
        await page.screenshot({ path: join(outputDir, `${id}-1440.png`) });
      } else if (id === 'character' || id === 'tree' || id === 'items') {
        await page.screenshot({ path: join(outputDir, `${id}-${width}.png`) });
      }
      assert.ok(await view.isVisible(), `${label} did not become visible in PoE2`);
      await assertPoe1SavesUnchanged(page);
    }
  }

  // The route active in each workspace must be restored when switching games.
  await page.getByRole('button', { name: 'PoE1', exact: true }).click();
  await waitForGame(page, 'poe1');
  assert.equal(await page.locator('.app-shell').getAttribute('data-route'), 'character');
  await page.getByRole('button', { name: 'PoE2', exact: true }).click();
  await waitForGame(page, 'poe2');
  assert.equal(await page.locator('.app-shell').getAttribute('data-route'), 'compendium');
  await assertPoe1SavesUnchanged(page);
  await page.reload();
  await page.locator('.app-shell[data-game="poe2"][data-route="compendium"]').waitFor();
  await assertPoe1SavesUnchanged(page);

  const settingsButton = page.getByRole('button', { name: 'Settings', exact: true });
  await settingsButton.click();
  const settingsDialog = page.getByRole('dialog', { name: 'Settings' });
  await settingsDialog.waitFor();
  await page.keyboard.press('Escape');
  await settingsDialog.waitFor({ state: 'hidden' });
  assert.equal(await settingsButton.evaluate(element => element === document.activeElement), true,
    'Settings does not return keyboard focus to its opener');

  // New tabs read the stored preference; already-open tabs keep their own selection.
  const secondTab = await context.newPage();
  secondTab.on('pageerror', error => pageErrors.push(error.message));
  await secondTab.goto(serverUrl);
  await secondTab.locator('.app-shell[data-game="poe2"]').waitFor();
  await secondTab.getByRole('button', { name: 'PoE1', exact: true }).click();
  await secondTab.locator('.app-shell[data-game="poe1"]').waitFor();
  await waitForGame(page, 'poe2');
  const thirdTab = await context.newPage();
  thirdTab.on('pageerror', error => pageErrors.push(error.message));
  await thirdTab.goto(serverUrl);
  await thirdTab.locator('.app-shell[data-game="poe1"]').waitFor();
  await page.reload();
  await page.locator('.app-shell[data-game="poe1"]').waitFor();
  await assertPoe1SavesUnchanged(page);
  assert.equal(await page.evaluate(() => JSON.parse(
    localStorage.getItem('poe-companion.poe2.build.v1') || 'null',
  )?.level), 44, 'PoE2 build edit did not survive reload');
  await page.getByRole('button', { name: 'PoE2', exact: true }).click();
  await waitForGame(page, 'poe2');
  await page.getByRole('navigation').getByRole('button', {name: 'Character', exact: true}).click();
  const restoredLevel = page.getByRole('spinbutton', { name: 'Character level' });
  await restoredLevel.waitFor({ state: 'visible' });
  assert.equal(await restoredLevel.inputValue(), '44', 'PoE2 level did not restore after reload and game switching');

  // An inaccessible Storage object must still permit an in-session game switch.
  const deniedPage = await context.newPage();
  deniedPage.on('pageerror', error => pageErrors.push(error.message));
  await deniedPage.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() { throw new DOMException('Storage denied by QA', 'SecurityError'); },
  }));
  await deniedPage.goto(serverUrl);
  await deniedPage.locator('.app-shell[data-game="poe1"]').waitFor();
  await deniedPage.getByRole('button', { name: 'PoE2', exact: true }).click();
  await deniedPage.locator('.app-shell[data-game="poe2"]').waitFor();

  assert.deepEqual(pageErrors, [], 'PoE2 browser pages raised uncaught errors');
  assert.deepEqual(externalRequests, [], 'PoE2 runtime attempted a request outside the isolated origin');
  console.log(`PASS PoE1 save sentinels, accessible toggle, seven PoE2 routes at 1440/768/390px, ` +
    `route context, reload and new-tab preference, denied-storage switch, offline requests, and no page errors.\n` +
    `Origin: ${serverUrl}\nCaptures: ${outputDir}\nRoute timings (ms): ${JSON.stringify(routeDurations)}`);
} finally {
  await context?.close();
  await browser?.close();
  server.kill();
}
