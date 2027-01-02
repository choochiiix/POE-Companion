import assert from 'node:assert/strict';
import { workshopControls } from './poe2-workshop-browser.mjs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { openStore } from '../crafting-ui/market/store.mjs';
import { categories } from '../crafting-ui/market/ninja.mjs';
import { interfaceChoices } from '../crafting-ui/features/settings/theme-model.js';

// Visual and responsive smoke coverage for the rebuilt production renderer.
// Run from the app directory: node scripts/test-react-design-qa.mjs [--routes=Character,Crafting] [--themes=carbon,ink] [--widths=1440,390] [--no-screenshots]
const args = Object.fromEntries(process.argv.slice(2).filter(value => value.startsWith('--'))
  .map(value => { const [key, ...rest] = value.slice(2).split('='); return [key, rest.join('=') || 'true']; }));
const split = (value, fallback) => (value || fallback).split(',').map(part => part.trim()).filter(Boolean);
const routeAliases = new Map([['workshop', 'Crafting'], ['tree', 'Skill tree'], ['items', 'Item library']]);
const navRoutes = [
  { label: 'Character', id: 'character', ready: '.poe2-calc-metric' },
  { label: 'Crafting', id: 'crafting', ready: '.ws-board' },
  { label: 'Skill tree', id: 'tree', ready: '.poe2-tree-canvas' },
  { label: 'Skills', id: 'skills', ready: '.poe2-skill-detail-title' },
  { label: 'Theorycrafting', id: 'theorycrafting', ready: '.theory-skill-banner' },
  { label: 'Item library', id: 'items', ready: '.poe2-item-card-select' },
  { label: 'Compendium', id: 'compendium', ready: '.poe2-compendium-row' },
  { label: 'Market', id: 'market', ready: '.market-explorer' },
  { label: 'Build Studio', id: 'studio', ready: '.studio-tabs' },
  { label: 'Canvas', id: 'canvas', ready: '.canvas-title' },
  { label: 'Notes', id: 'notes', ready: '.journal-mast' },
  { label: 'Settings', id: 'settings' },
];
const wantedRoutes = split(args.routes, navRoutes.map(route => route.label).join(',')).map(route => routeAliases.get(route.toLowerCase()) || route);
const themes = split(args.themes, 'carbon,ink');
const workspaceColors = {
  carbon: 'rgb(17, 19, 20)',
  ink: 'rgb(9, 9, 11)',
  emberforge: 'rgb(33, 26, 24)',
  'orchid-nocturne': 'rgb(25, 23, 32)',
};
const widths = split(args.widths, '1440,390').map(Number);
const criticalWidths = [1920, 1366, 1280, 1100, 768];
const reportProgress = process.env.DESIGN_QA_PROGRESS === '1';
const captureAll = args['no-screenshots'] !== 'true';
const port = Number(process.env.DESIGN_QA_PORT || 4341);
const origin = `http://127.0.0.1:${port}/`;
const captureDir = process.env.DESIGN_QA_DIR || path.join(os.tmpdir(), `poe-companion-design-qa-${Date.now()}`);
const marketDir = process.env.DESIGN_QA_MARKET_DIR || path.join(captureDir, `market-fixtures-${Date.now()}`);
const require = createRequire(import.meta.url);
const moduleName = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = require(moduleName);

for (const theme of themes) assert.ok(interfaceChoices.includes(theme), `Unknown interface theme: ${theme}`);
for (const route of wantedRoutes) assert.ok(navRoutes.some(item => item.label.toLowerCase() === route.toLowerCase()), `Unknown route: ${route}`);
assert.ok(widths.length > 0 && widths.every(width => Number.isInteger(width) && width >= 320), 'Widths must be integer CSS pixel widths.');
await mkdir(captureDir, { recursive: true });
await mkdir(marketDir, { recursive: true });
const market = openStore(marketDir);
const marketNow = Date.now();
const marketRates = { 'exalted-orb': 1, 'divine-orb': 120, 'chaos-orb': 4 };
market.set('leagues', [{ id: 'Design QA', archived: false }, { id: 'Archived QA', archived: true }]);
market.set('league', 'Design QA');
market.set('feeds:Design QA', Object.fromEntries(categories.map(({ type }) => [type, { data: marketNow, success: marketNow, checked: marketNow }])));
market.set('feeds:Archived QA', { Currency: { success: marketNow, empty: true } });
market.save('Archived QA', 'Currency', { items: [], rates: {}, primary: 'exalted-orb', time: marketNow, fetched: marketNow });
for (const category of categories) {
  const items = category.type === 'Currency'
    ? [
        ['divine-orb', 'Divine Orb', 120, 900], ['chaos-orb', 'Chaos Orb', 4, 1200],
        ['mirror-of-kalandra', 'Mirror of Kalandra', 12000, 40], ['exalted-orb', 'Exalted Orb', 1, 800],
      ].map(([id, name, price, volume]) => ({
        id, type: category.type, name, baseType: name, price, primary: 'exalted-orb',
        volume, listings: 12, volumeUnit: 'exalted-orb', trend: [5, 6, 5.5, 7, 8, 7.5, 9],
        time: marketNow, fetched: marketNow,
      }))
    : [{
        id: `design-${category.type.toLowerCase()}`, type: category.type,
        name: `${category.label} QA Item`, baseType: category.label, price: 7,
        primary: 'exalted-orb', volume: 720, listings: 12, volumeUnit: 'exalted-orb',
        trend: [5, 6, 5.5, 7, 8, 7.5, 9], time: marketNow, fetched: marketNow,
      }];
  for (let hour = 1; hour <= 24; hour++) {
    const time = marketNow - (24 - hour) * 3_600_000;
    market.save('Design QA', category.type, {
      items: items.map(item => ({ ...item, price: item.price * (0.55 + hour / 60), time, fetched: time })),
      primary: 'exalted-orb', rates: marketRates, time, fetched: time,
    });
  }
  market.save('Design QA', category.type, { items, primary: 'exalted-orb', rates: marketRates, time: marketNow, fetched: marketNow });
}
market.db.close();

const server = spawn(process.execPath, ['renderer/server.mjs'], {
  env: { ...process.env, RENDERER_PORT: String(port), POE_MARKET_DIR: marketDir }, stdio: 'ignore',
});
let browser;
const results = [];
const errors = [];
const externalRequests = [];
const contrastFailures = [];
const layoutFailures = [];
const resultPath = path.join(captureDir, 'results.json');

async function record(row) {
  results.push(row);
  if (reportProgress) await writeFile(resultPath, JSON.stringify({results, layoutFailures, contrastFailures}));
}

async function waitForWorkspace(page) {
  await page.locator('#workspace-content').waitFor();
  const loading = page.getByText('Opening workspace…', { exact: true });
  if (await loading.count()) await loading.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(230);
}

async function saveScreenshot(page, file) {
  if (!file) return;
  await mkdir(path.dirname(file), { recursive: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: file, fullPage: false });
}

async function settings(page) {
  await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.waitFor();
  return dialog;
}

async function chooseTheme(page, theme, leaveOpen = false) {
  const dialog = await settings(page);
  const picker = dialog.getByLabel('Interface theme', { exact: true });
  const savedTheme = await page.evaluate(() => localStorage.getItem('poe-companion.theme.v1'));
  const savedUserData = await page.evaluate(() => Object.fromEntries(['poe-companion.poe2.build.v1', 'poe-companion.poe2.item-vault.v1'].map(key => [key, localStorage.getItem(key)])));
  await picker.selectOption(theme);
  await page.waitForFunction(themeName => document.documentElement.dataset.interface === themeName, theme);
  assert.equal(await picker.inputValue(), theme, `Settings selector applies ${theme}`);
  const previews = dialog.locator('.interface-theme-previews');
  assert.equal(await previews.locator('.preview-pane:visible').count(), interfaceChoices.length);
  assert.equal(await previews.locator('[aria-pressed=true]').count(), 1);
  assert.ok(await previews.locator('.interface-preview-' + theme).getAttribute('aria-pressed') === 'true');
  assert.equal(await page.evaluate(() => localStorage.getItem('poe-companion.theme.v1')), savedTheme, 'Interface change preserves saved palette and font overrides');
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(['poe-companion.poe2.build.v1', 'poe-companion.poe2.item-vault.v1'].map(key => [key, localStorage.getItem(key)]))), savedUserData, 'Interface change preserves build and item vault saves');
  if (!leaveOpen) {
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await waitForWorkspace(page);
  }
  return dialog;
}

async function openThemeAwareMenu(page, game, theme) {
  const selector = page.getByLabel('Select active build', { exact: true });
  await selector.waitFor();
  await selector.click();
  const list = page.locator('.spring-dropdown-menu:popover-open').getByRole('listbox');
  await list.waitFor();
  const menu = page.locator('.spring-dropdown-menu:popover-open');
  await menu.waitFor();
  const selected = list.getByRole('option', { selected: true });
  const current = await selector.evaluate(el => {
    const option = el.selectedOptions[0];
    return { name: option.textContent, detail: option.dataset.meta };
  });
  assert.equal(await selected.getAttribute('title'), current.name, 'Long build names remain available in full');
  if (current.detail) {
    assert.equal(await selected.getAttribute('aria-description'), current.detail);
    assert.equal(await selected.locator('.spring-dropdown-option-meta').innerText(), current.detail);
  }
  const background = await menu.evaluate(element => getComputedStyle(element).backgroundColor);
  assert.match(background, /^rgb\(/, `${game}/${theme}: portaled build menu has an opaque surface`);
  assert.equal(await page.locator('html').getAttribute('data-interface'), theme, 'Portaled control inherits current theme');
  if (captureAll) await saveScreenshot(page, path.join(captureDir, game, theme, `active-build-menu-${theme}.png`));
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
}

async function checkStorageBoundaries() {
  const malformed = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const malformedPage = await malformed.newPage();
  await malformedPage.addInitScript(() => {
    if (sessionStorage.getItem('malformed-fixture')) return;
    sessionStorage.setItem('malformed-fixture', 'initialized');
    localStorage.setItem('poe-companion.interface.v1', 'not-a-theme');
    localStorage.setItem('poe-companion.theme.v1', '{"version":4}');
    localStorage.setItem('poe-companion.settings.v1', '{malformed');
  });
  await malformedPage.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(malformedPage);
  assert.equal(await malformedPage.locator('html').getAttribute('data-interface'), 'carbon', 'Malformed saved appearance safely falls back to Carbon');
  const malformedSettings = await settings(malformedPage);
  assert.equal(await malformedSettings.locator('#colorTheme').inputValue(), 'ayu-aurora', 'Malformed palette data resets to no color overrides');
  assert.equal(await malformedSettings.getByLabel('Display density', { exact: true }).inputValue(), 'standard', 'Malformed settings reset to standard preferences');
  await malformedSettings.locator('#colorTheme').selectOption('dracula');
  await malformedSettings.getByRole('button', { name: 'Clear saved colors', exact: true }).click();
  await malformedPage.keyboard.press('Escape');
  await malformedSettings.waitFor({ state: 'hidden' });
  await chooseTheme(malformedPage, 'ink');
  await malformedPage.reload({ waitUntil: 'domcontentloaded' });
  await waitForWorkspace(malformedPage);
  assert.equal(await malformedPage.evaluate(() => localStorage.getItem('poe-companion.interface.v1')), 'ink');
  assert.equal(await malformedPage.locator('html').getAttribute('data-interface'), 'ink', 'Theme choice after malformed data persists');
  await malformed.close();

  const denied = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const deniedPage = await denied.newPage();
  await deniedPage.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'poe-companion.interface.v1') throw new DOMException('blocked', 'SecurityError');
      return original.call(this, key, value);
    };
  });
  await deniedPage.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(deniedPage);
  const deniedDialog = await chooseTheme(deniedPage, 'ink', true);
  assert.equal(await deniedPage.locator('html').getAttribute('data-interface'), 'ink', 'Theme applies during storage denial');
  assert.match(await deniedDialog.getByRole('status').allInnerTexts().then(values => values.join(' ')), /Storage unavailable|session only/i, 'Denied storage reports session-only appearance');
  await denied.close();
}

async function snapshot(page, game, theme, route, width, label = route) {
  await page.setViewportSize({ width, height: width === 1920 ? 1080 : width === 1366 ? 768 : width <= 390 ? 844 : width <= 1280 ? 800 : 900 });
  const nav = page.getByRole('navigation', { name: 'App sections' });
  if (route === 'Settings') {
    const dialog = await settings(page);
    await dialog.locator('.settings-live-appearance').waitFor();
    await dialog.evaluate(async element => {
      await document.fonts.ready;
      await Promise.all([...element.getAnimations()].map(animation => animation.finished.catch(() => {})));
      await Promise.all([...element.querySelectorAll('img')].map(image => image.decode().catch(() => {})));
    });
    const file = captureAll ? path.join(captureDir, game, theme, `${label}-${width}.png`) : undefined;
    await saveScreenshot(page, file);
    await page.keyboard.press('Tab');
    const audit = await inspect(page, `${game}/${theme}/${label}/${width}`);
    await record({ game, theme, route: label, width, ...audit, screenshot: file });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    return;
  }
  await nav.getByRole('button', { name: route, exact: true }).click();
  // Route selection can precede both the lazy component and its data request.
  const { id, ready } = navRoutes.find(item => item.label === route);
  const view = page.locator(`.poe2-page[data-page="${id}"]`);
  await view.waitFor();
  await view.locator(ready).first().waitFor({ state: 'attached' });
  await waitForWorkspace(page);
  const file = captureAll ? path.join(captureDir, game, theme, `${label}-${width}.png`) : undefined;
  await saveScreenshot(page, file);
  await page.keyboard.press('Tab');
  const audit = await inspect(page, `${game}/${theme}/${label}/${width}`);
  await record({ game, theme, route: label, width, ...audit, screenshot: file });
}

async function captureCurrent(page, game, theme, label, width) {
  await page.setViewportSize({ width, height: width === 1920 ? 1080 : width === 1366 ? 768 : width <= 390 ? 844 : width <= 1280 ? 800 : 900 });
  await waitForWorkspace(page);
  const file = captureAll ? path.join(captureDir, game, theme, `${label}-${width}.png`) : undefined;
  await saveScreenshot(page, file);
  await page.keyboard.press('Tab');
  const audit = await inspect(page, `${game}/${theme}/${label}/${width}`);
  await record({ game, theme, route: label, width, ...audit, screenshot: file });
}

async function inspect(page, label) {
  const metrics = await page.evaluate(() => {
    const visible = element => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return box.width > 0 && box.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const root = document.documentElement;
    const controls = [...document.querySelectorAll('button,input,select,textarea,[role="button"],[role="combobox"]')].filter(visible);
    const missingNames = controls.filter(element => !((element.getAttribute('aria-label') || '').trim() || element.getAttribute('aria-labelledby') || element.innerText?.trim() || element.textContent?.trim() || element.getAttribute('title') || element.labels?.length)).slice(0, 8).map(element => element.outerHTML.slice(0, 160));
    // Record inline game definitions too, but evaluate the 28–34px target on shared form controls.
    const standard = controls.filter(element => element.matches('.ui-button, .ui-input, .nav-item') && !element.closest('.gem-card, .unique-card, .design-card'));
    const targets = standard.map(element => element.getBoundingClientRect().height).sort((a,b) => a-b);
    const heights = controls.map(element => Math.round(element.getBoundingClientRect().height)).sort((a, b) => a - b);
    const rgb = value => {
      const match = value.match(/rgba?\((\d+(?:\.\d+)?)[, ]+\s*(\d+(?:\.\d+)?)[, ]+\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\)/);
      return match ? [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])] : null;
    };
    const composite = (front, back) => {
      const alpha = front[3] + back[3] * (1 - front[3]);
      return alpha ? [0, 1, 2].map(index => (front[index] * front[3] + back[index] * back[3] * (1 - front[3])) / alpha).concat(alpha) : back;
    };
    const luminance = color => {
      const channels = color.slice(0, 3).map(channel => channel / 255).map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const contrastPairs = [...document.querySelectorAll('p,span,strong,em,button,label,h1,h2,h3,h4,td,th,small,a,summary,li')].filter(element => visible(element) && element.childElementCount < 4 && element.innerText?.trim()).map(element => {
      const style = getComputedStyle(element);
      const foreground = rgb(style.color);
      if (!foreground || foreground[3] < 0.99) return null;
      let background = rgb(getComputedStyle(document.documentElement).backgroundColor) || [17, 19, 20, 1];
      const stack = [];
      for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
        const color = rgb(getComputedStyle(node).backgroundColor);
        if (color && color[3] > 0) stack.push(color);
      }
      for (const color of stack.reverse()) background = composite(color, background);
      const l1 = luminance(foreground), l2 = luminance(background);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const large = Number.parseFloat(style.fontSize) >= 24 || (Number.parseFloat(style.fontSize) >= 18.67 && Number.parseInt(style.fontWeight) >= 700);
      return { text: element.innerText.trim().slice(0, 48), ratio: Number(ratio.toFixed(2)), required: large ? 3 : 4.5, color: style.color, background: `rgb(${background.slice(0, 3).map(Math.round).join(', ')})` };
    }).filter(pair => pair && pair.ratio < pair.required).slice(0, 12);
    const focus = document.activeElement && document.activeElement !== document.body ? (() => {
      const style = getComputedStyle(document.activeElement);
      return { tag: document.activeElement.tagName, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth, outlineColor: style.outlineColor, boxShadow: style.boxShadow };
    })() : null;
    const backdrop = [...document.querySelectorAll('body *')].filter(visible).map(element => getComputedStyle(element).backdropFilter).filter(value => value && value !== 'none');
    const glass = document.querySelectorAll('.liquid-glass-layer,.glass-surface,[data-glass-layer]').length;
    return {
      viewport: { width: innerWidth, height: innerHeight },
      document: { width: root.scrollWidth, height: root.scrollHeight },
      interface: root.dataset.interface || null,
      activeRoute: document.querySelector('.app-shell')?.dataset.route || null,
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      surfaceBackground: (() => {
        const surface = [...document.querySelectorAll('.app-sidebar,.workspace-content,.panel,.Panel,.ws-board,.market-explorer,.poe2-craft-item')].find(visible);
        return surface ? getComputedStyle(surface).backgroundColor : null;
      })(),
      visibleControlCount: controls.length,
      medianControlHeight: targets[Math.floor(targets.length / 2)],
      unnamedControls: missingNames,
      controlHeight: heights.length ? { min: heights[0], median: heights[Math.floor(heights.length / 2)], max: heights.at(-1) } : null,
      contrastIssues: contrastPairs,
      activeFocus: focus,
      hasVisibleFocus: Boolean(focus && ((focus.outlineStyle !== 'none' && focus.outlineWidth !== '0px') || focus.boxShadow !== 'none')),
      backdropFilters: [...new Set(backdrop)],
      glassLayerCount: glass,
    };
  });
  try {
    assert.equal(metrics.document.width <= metrics.viewport.width, true, `${label}: document horizontal overflow ${metrics.document.width}px > ${metrics.viewport.width}px`);
    assert.equal(metrics.unnamedControls.length, 0, `${label}: visible controls lack accessible names: ${metrics.unnamedControls.join(' ')}`);
    assert.deepEqual(metrics.backdropFilters, [], `${label}: visible backdrop filter remains`);
    assert.equal(metrics.glassLayerCount, 0, `${label}: live glass layer remains`);
    assert.ok(metrics.medianControlHeight >= 28, label + ': median standard control height under 28px');
    assert.equal(metrics.interface, label.split('/')[1], label + ': wrong inherited interface');
    assert.equal(metrics.bodyBackground, workspaceColors[metrics.interface], label + ': wrong workspace color');
    assert.equal(metrics.hasVisibleFocus, true, `${label}: keyboard focus indicator is not visible`);

  } catch (error) {
    layoutFailures.push(error.message);
  }
  if (metrics.contrastIssues.length) contrastFailures.push({ label, pairs: metrics.contrastIssues });
  return metrics;
}

try {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try { const response = await fetch(origin); if (response.ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  await checkStorageBoundaries();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!request.url().startsWith(origin)) externalRequests.push(request.url()); });
  await page.route(url => url.origin !== new URL(origin).origin, route => route.abort());
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'carbon', 'fresh isolated profile starts in Carbon');

  // Keep prior user palette and font preferences intact through both interface changes.
  assert.match(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /^Georgia,/);
  const preferences = await settings(page);
  const sections = preferences.getByRole('navigation', { name: 'Settings sections' });
  for (const name of ['Display', 'Build transfer', 'Workspace backup', 'Appearance']) {
    const jump = sections.getByRole('button', { name, exact: true });
    await jump.press('Enter');
    const heading = await jump.getAttribute('aria-controls');
    assert.equal(await preferences.evaluate(() => document.activeElement.id), heading,
      `Keyboard navigation focuses the ${name} heading`);
    assert.equal(await jump.getAttribute('aria-current'), 'location');
  }
  await preferences.locator('#colorTheme').selectOption('dracula');
  await preferences.locator('#themeFont').selectOption('mono');
  const savedOverrides = await page.evaluate(() => localStorage.getItem('poe-companion.theme.v1'));
  await page.keyboard.press('Escape');
  await preferences.waitFor({ state: 'hidden' });
  const secondTab = await context.newPage();
  await secondTab.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(secondTab);
  await chooseTheme(page, 'ink');
  await secondTab.waitForFunction(() => document.documentElement.dataset.interface === 'ink');
  const syncedSettings = await settings(secondTab);
  assert.equal(await syncedSettings.getByLabel('Interface theme', { exact: true }).inputValue(), 'ink', 'Cross-tab Settings state follows interface changes');
  await secondTab.keyboard.press('Escape');
  await syncedSettings.waitFor({ state: 'hidden' });
  await chooseTheme(page, 'carbon');
  await secondTab.waitForFunction(() => document.documentElement.dataset.interface === 'carbon');
  await secondTab.close();
  await chooseTheme(page, 'ink');
  await chooseTheme(page, 'carbon');
  await chooseTheme(page, 'ink');
  assert.equal(await page.evaluate(() => localStorage.getItem('poe-companion.theme.v1')), savedOverrides, 'Prior palette and font preferences survive rapid theme switching');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'ink', 'Ink persists after reload');
  const reset = await settings(page);
  assert.equal(await reset.locator('#themeFont').inputValue(), 'mono', 'Saved font preference survives reload');
  await reset.getByRole('button', { name: 'Clear saved colors', exact: true }).click();
  assert.equal(await reset.locator('#themeFont').inputValue(), 'mono', 'Clearing colors preserves font preference');
  await reset.locator('#themeFont').selectOption('theme');
  assert.equal(await reset.locator('#themeFont').inputValue(), 'theme', 'Visual route sweep uses the saved theme default font');
  await page.keyboard.press('Escape');
  await reset.waitFor({ state: 'hidden' });
  await chooseTheme(page, 'carbon');
  await openThemeAwareMenu(page, 'poe2', 'carbon');

  const game = 'poe2';
  for (const theme of themes) {
      await chooseTheme(page, theme);
      await openThemeAwareMenu(page, game, theme);
      for (const routeName of wantedRoutes) {
        const route = navRoutes.find(item => item.label.toLowerCase() === routeName.toLowerCase());
        if (route.id === 'crafting') {
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: route.label, exact: true }).click();
          const workshop = workshopControls(page);
          await workshop.panel.locator('.ws-board').waitFor();
          await workshop.inspect('Preserved Collarbone');
          await workshop.search.clear();
          const seed = await workshop.panel.innerText();
          assert.match(seed, /Rawhide Belt/i, 'PoE2 Workshop opens its seeded Rawhide Belt session');
          assert.match(seed, /85/, 'PoE2 Workshop seeded item level');
          assert.equal(await workshop.panel.getByLabel('Craft seed', { exact: true }).inputValue(), '42', 'PoE2 Workshop seeded craft seed');
          assert.match(await page.locator('.ws-inspector').innerText(), /Preserved Collarbone/i, 'PoE2 Workshop seeded Abyss currency choice');
        }
        for (const width of widths) await snapshot(page, game, theme, route.label, width);
        if (route.id === 'crafting' && widths.includes(390)) {
          await page.setViewportSize({width: 390, height: 844});
          const views = page.getByRole('navigation', { name: 'Workshop views' });
          await views.getByRole('button', { name: 'Action', exact: true }).click();
          assert.equal(await page.locator('.ws-inspector').isVisible(), true, 'Narrow Workshop Action pane is selectable and visible');
          await captureCurrent(page, game, theme, 'Workshop-Action', 390);
          await views.getByRole('button', { name: 'Library', exact: true }).click();
          assert.equal(await page.locator('.ws-library').isVisible(), true, 'Narrow Workshop Library pane is selectable and visible');
          await captureCurrent(page, game, theme, 'Workshop-Library', 390);
          await views.getByRole('button', { name: 'Item', exact: true }).click();
        }
        if (route.id === 'market') {
          await page.getByRole('region', { name: 'Market explorer' }).waitFor();
          for (const view of ['Watchlist', 'Converter']) {
            await page.getByRole('button', { name: view, exact: true }).click();
            for (const width of widths) await captureCurrent(page, game, theme, `Market-${view}`, width);
          }
          await page.getByLabel('League', { exact: true }).selectOption({ value: 'Archived QA' });
          await page.getByText('No cached results', { exact: true }).waitFor();
          for (const width of widths) await captureCurrent(page, game, theme, 'Market-Archived-empty', width);
          for (const width of criticalWidths) if (!widths.includes(width)) await captureCurrent(page, game, theme, 'Market-Archived-empty', width);
          await page.getByLabel('League', { exact: true }).selectOption({ value: 'Design QA' });
          for (const width of criticalWidths) if (!widths.includes(width)) await snapshot(page, game, theme, route.label, width, 'market-critical');
        }
        if (route.id === 'crafting') for (const width of criticalWidths) if (!widths.includes(width)) await snapshot(page, game, theme, route.label, width, `${route.id}-critical`);
        if (['Character', 'Skill tree'].includes(route.label)) {
          for (const width of criticalWidths) if (!widths.includes(width)) await snapshot(page, game, theme, route.label, width, `${route.id}-critical`);
        }
        if (route.id === 'character') {
          // Details stay available by keyboard even when the technical notes are collapsed.
          const life = page.locator('.poe2-calc-metric').filter({ has: page.getByText('Life', { exact: true }) });
          const summary = life.locator('.poe2-metric-details > summary');
          await summary.waitFor();
          const total = life.locator(':scope > strong');
          const value = await total.innerText();
          const breakdown = life.locator('.metric-evidence > dl');
          assert.equal(await breakdown.isVisible(), false);
          await summary.focus();
          await page.keyboard.press('Enter');
          await breakdown.waitFor();
          const stage = label => breakdown.locator('div')
            .filter({ has: page.getByText(label, { exact: true }) }).locator('dd').innerText();
          assert.match(await stage('Base with flat modifiers'), /^-?\d/);
          assert.match(await stage('Increased modifier pool'), /^-?\d.*%$/);
          assert.match(await stage('More multiplier'), /^\d.*×$/);
          assert.equal(await stage('Rounded to nearest point'), value.replaceAll(',', ''));
          assert.equal(await total.innerText(), value);
          await page.keyboard.press('Space');
          await breakdown.waitFor({ state: 'hidden' });
          await page.evaluate(() => window.scrollTo(0, 0));
        }
      }
  }
  assert.deepEqual(errors, [], `Browser errors: ${errors.join('; ')}`);
  assert.deepEqual(externalRequests, [], `Unexpected external requests: ${externalRequests.join(', ')}`);
  if (themes.length > 1) {
    const palettes = new Map();
    for (const result of results) {
      const key = `${result.game}/${result.route}/${result.width}`;
      palettes.set(key, new Set([...(palettes.get(key) || []), result.surfaceBackground]));
    }
    for (const [key, backgrounds] of palettes) assert.ok(backgrounds.size > 1, `${key}: shared surface does not change between interface themes`);
  }
  await writeFile(resultPath, JSON.stringify({ origin, themes, widths, routes: wantedRoutes, results, contrastFailures, layoutFailures }, null, 2));
  const rows = ['Game Theme  Surface              Widths (CSS px)'].concat(
    [...new Set(results.map(row => [row.game, row.theme, row.route].join('/')))].map(key => {
      const [game, theme, route] = key.split('/');
      const sizes = results.filter(r => r.game === game && r.theme === theme && r.route === route);
      return [game, theme.padEnd(6), route.padEnd(20), sizes.map(row => row.width).join(', ')].join(' ');
    })
  ).join('\n');
  assert.deepEqual(layoutFailures, []);
  if (contrastFailures.length) {
    console.error(`FAIL text contrast: ${contrastFailures.length} route/viewport checks; first findings: ${JSON.stringify(contrastFailures.slice(0, 12))}\nResults: ${resultPath}`);
    throw new Error('Text contrast checks failed.');
  }
  console.log(`PASS design QA: ${results.length} route/theme/width captures; no overflow, unnamed controls, glass/backdrop layers, browser errors or external requests.\n${rows}\nResults: ${resultPath}`);
} finally {
  await browser?.close();
  server.kill();
}
