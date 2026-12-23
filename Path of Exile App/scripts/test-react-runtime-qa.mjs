import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';
import { workshopControls } from './poe2-workshop-browser.mjs';

const require = createRequire(import.meta.url);
const { chromium, _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = process.env.DESIGN_QA_DIR || tmpdir();
await mkdir(dir, { recursive: true });
const profile = await mkdtemp(path.join(dir, 'companion-runtime-'));
process.env.POE_MARKET_DIR = path.join(profile, 'market');
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const snap = (page, name) => page.screenshot({ path: path.join(profile, name + '.png') });
async function checkWidth(page) {
  await page.waitForTimeout(250);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, 'Horizontal document overflow of ' + overflow + 'px');
}
async function appearance(page, theme, stress = false) {
  await button(page, 'Settings').click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.locator('#interfaceTheme').selectOption(theme);
  if (stress) {
    for (const [name, value] of [['Display density','compact'], ['Text size','large'], ['Motion','reduced']]) {
      await dialog.getByLabel(name, {exact:true}).selectOption(value);
    }
    await page.waitForFunction(() => document.documentElement.dataset.motion === 'reduced');
    await dialog.locator('button:visible').last().scrollIntoViewIfNeeded();
    await checkWidth(page);
    await snap(page, 'short-settings');
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(value => document.documentElement.dataset.interface === value, theme);
}
async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}
const server = makeServer();
const port = await listen(server);
let browser, app;
try {
  browser = await chromium.launch({ channel:'msedge' });
  const page = await browser.newPage({ viewport:{ width:1440, height:900 } });
  page.setDefaultTimeout(14000);
  page.on('pageerror', error => errors.push(error.message));
  const origin = 'http://127.0.0.1:' + port + '/';
  page.on('request', request => {
    const url = request.url();
    if (!url.startsWith(origin) || /aurora|devault-ascii/i.test(url)) errors.push(url);
  });
  await page.addInitScript(() => {
    const frames = [];
    window.firstInterface = frames;
    function check() {
      if (document.querySelector('.app-shell')) frames.push(document.documentElement.dataset.interface);
      else requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  });
  await page.goto(origin);
  await page.waitForFunction(() => window.firstInterface.length);
  assert.deepEqual(await page.evaluate(() => window.firstInterface), ['carbon']);
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('.skip-link:focus-visible').count());
  await page.keyboard.press('Enter');
  await page.locator('#workspace-content:focus').waitFor();
  await button(page,'PoE2').click();
  await page.getByRole('button', { name: 'Build Lab', exact: true }).click();
  const draft = page.getByLabel('New variant name');
  const long = 'Energy shield and elemental resistances '.repeat(4).trim();
  await draft.fill(long);
  await appearance(page,'ink');
  assert.equal(await draft.inputValue(),long);
  await button(page,'Create from current').click();
  const active = page.getByLabel('Select active build', {exact:true});
  await active.locator('option').filter({hasText:long}).waitFor({state:'attached'});
  await draft.fill('Unfinished alternate');
  await button(page,'Skill tree').click();
  const canvas = page.locator('canvas:visible').first();
  await canvas.waitFor();
  await page.waitForTimeout(1200);
  await snap(page, 'tree-ink');
  const ink = await canvas.screenshot();
  await appearance(page,'carbon');
  await page.waitForTimeout(650);
  assert.ok(!ink.equals(await canvas.screenshot()), 'Tree did not redraw on a palette change');
  await button(page,'Character').click();
  assert.equal(await draft.inputValue(),'Unfinished alternate');
  await page.setViewportSize({width:1100,height:540});
  await appearance(page,'ink',true);
  await checkWidth(page);
  await active.click();
  const menu = page.locator('.spring-dropdown-menu:popover-open');
  await menu.waitFor();
  const box = await menu.boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1101 && box.y + box.height <= 541);
  await snap(page, 'long-variant');
  await page.keyboard.press('Escape');
  await button(page,'Crafting').click();
  const workshop = workshopControls(page);
  await workshop.panel.locator('.ws-board').waitFor();
  await checkWidth(page);
  await page.setViewportSize({width:390,height:750});
  await workshop.view('Item');
  await workshop.btn('Full item card').click();
  const card = page.locator('.ws-full-item-dialog .item-tooltip');
  await card.waitFor();
  assert.ok((await card.boundingBox()).width > 250);
  await checkWidth(page);
  await snap(page, 'narrow-rare');
  await page.keyboard.press('Escape');
  await checkWidth(page);
  assert.deepEqual(errors,[]);
  console.log('PASS production, keyboard, theme redraw, long name, draft, short height, large compact, reduced motion and narrow Rare card.');
  await browser.close();
  if (process.argv.includes('--electron')) {
    const reservation = createServer();
    const testPort = await listen(reservation);
    await new Promise(resolve => reservation.close(resolve));
    const userData = path.join(profile,'electron');
    app = await _electron.launch({
      executablePath: require('electron'),
      args: ['--user-data-dir=' + userData, '--start-minimized', 'desktop/main.cjs'],
      env: { ...process.env, POE_COMPANION_TEST_PORT:String(testPort) },
      timeout:30000,
    });
    const window = await app.firstWindow();
    window.on('pageerror', error => errors.push(error.message));
    await window.waitForURL('http://127.0.0.1:' + testPort + '/**');
    assert.equal(path.resolve(await app.evaluate(({ app }) => app.getPath('userData'))), path.resolve(userData));
    await window.locator('html[data-interface=carbon]').waitFor();
    await button(window,'PoE2').click();
    await button(window,'Crafting').click();
    await window.locator('.ws-board').waitFor();
    await appearance(window,'ink');
    await snap(window,'electron-ink');
    const handle = await app.browserWindow(window);
    await handle.evaluate(win => win.webContents.setZoomFactor(2));
    await window.getByRole('navigation',{name:'Workshop views'}).waitFor();
    await checkWidth(window);
    // Screenshot the native contents. Playwright's page clip is in CSS pixels at this zoom.
    const capture = await handle.evaluate(async win => (await win.webContents.capturePage()).toPNG().toString('base64'));
    await writeFile(path.join(profile, 'electron-200.png'), Buffer.from(capture, 'base64'));
    await appearance(window,'carbon');
    await handle.evaluate(win => win.webContents.setZoomFactor(1));
    await checkWidth(window);
    assert.deepEqual(errors,[]);
    console.log('PASS isolated Electron, shared production renderer, 200% zoom and theme switching.');
  }
} finally {
  console.log('Captures:', profile);
  await app?.close();
  await browser?.close();
  server.close();
}
