import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { presetFontStyles, themePresets } from '../crafting-ui/features/settings/theme-presets.js';

const server = spawn(process.execPath, ['renderer/server.mjs'], {
  env: { ...process.env, RENDERER_PORT: '4334' },
  stdio: 'ignore',
});
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
let browser;

try {
  await new Promise(resolve => setTimeout(resolve, 1000));
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:4334/')
    ? route.continue()
    : (external.push(route.request().url()), route.abort()));
  await page.goto('http://127.0.0.1:4334/');
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'carbon', 'Carbon is the first-frame default');
  const nav = page.getByRole('navigation', { name: 'App sections' });
  const openSettings = async () => {
    await nav.getByRole('button', { name: 'Settings', exact: true }).click();
    return page.getByRole('dialog', { name: 'Settings' });
  };
  let settings = await openSettings();
  await settings.locator('#interfaceTheme').selectOption('ink');
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'ink');
  await settings.locator('#interfaceTheme').selectOption('carbon');
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'carbon');
  for (const preset of themePresets) {
    await settings.locator('#colorTheme').selectOption(preset.id);
    assert.equal(await settings.locator('#colorTheme').inputValue(), preset.id, `palette override ${preset.id} is selectable`);
    assert.equal(await page.locator('html').getAttribute('data-interface'), 'carbon', `palette override ${preset.id} does not change the interface choice`);
  }

  await settings.locator('#colorTheme').selectOption('dracula');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg')), '#282a36');
  assert.equal(await settings.locator('#paletteOverridesEnabled').isChecked(), true);
  await settings.getByRole('button', { name: 'Restore original theme' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg')), '', 'disabling overrides restores the exact Carbon root token');
  assert.equal(await settings.locator('#colorTheme').inputValue(), 'dracula', 'saved palette remains available while disabled');
  await settings.locator('#paletteOverridesEnabled').check();
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg')), '#282a36', 'saved colors can be restored');
  await settings.getByRole('button', { name: 'Restore original theme' }).click();
  assert.equal(await settings.locator('#colorTheme').inputValue(), 'dracula', 'restoring base retains the selected saved colors');
  await settings.getByRole('button', { name: 'Clear saved colors' }).click();
  assert.equal(await settings.locator('#colorTheme').inputValue(), 'ayu-aurora');
  await settings.locator('#themeFont').selectOption('mono');
  await settings.locator('#interfaceTheme').selectOption('ink');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'ink', 'interface preference survives reload');
  settings = await openSettings();
  assert.equal(await settings.locator('#themeFont').inputValue(), 'mono', 'font choice survives reload');
  await settings.locator('#interfaceTheme').selectOption('carbon');

  const second = await context.newPage();
  await second.goto('http://127.0.0.1:4334/');
  await second.evaluate(() => localStorage.setItem('poe-companion.interface.v1', 'ink'));
  await page.waitForFunction(() => document.documentElement.dataset.interface === 'ink');
  await second.close();
  await settings.locator('#interfaceTheme').selectOption('carbon');
  assert.equal(await page.locator('html').getAttribute('data-interface'), 'carbon', 'same-tab switching still works after a cross-tab update');

  const denied = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await denied.addInitScript(() => {
    const nativeSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'poe-companion.interface.v1') throw new DOMException('Blocked', 'SecurityError');
      return nativeSetItem.call(this, key, value);
    };
  });
  await denied.goto('http://127.0.0.1:4334/');
  const deniedNav = denied.getByRole('navigation', { name: 'App sections' });
  await deniedNav.getByRole('button', { name: 'Settings', exact: true }).click();
  const deniedSettings = denied.getByRole('dialog', { name: 'Settings' });
  await deniedSettings.locator('#interfaceTheme').selectOption('ink');
  assert.equal(await denied.locator('html').getAttribute('data-interface'), 'ink');
  assert.match(await deniedSettings.getByRole('status').innerText(), /session only/i);

  async function verifyCard(locator, label, verifyAppTheme = true) {
    await locator.waitFor();
    const capture = () => locator.evaluate(element => {
      const style = node => {
        if (!node) return null;
        const computed = getComputedStyle(node);
        return {
          backgroundColor: computed.backgroundColor,
          backgroundImage: computed.backgroundImage,
          color: computed.color,
          borderColor: computed.borderColor,
          fontFamily: computed.fontFamily,
          fontSize: computed.fontSize,
        };
      };
      return {
        card: style(element),
        header: style(element.querySelector('header')),
        title: style(element.querySelector('header h4')),
        body: style(element.querySelector('.equipped-gear-body,.unique-card-body,.gem-card-body')),
        modifier: style(element.querySelector('.gear-mod-block p,.item-mod-normal,.gem-value')),
      };
    });
    const reference = await capture();
    const backgrounds = new Set();
    await nav.getByRole('button', { name: 'Settings', exact: true }).click();
    settings = page.getByRole('dialog', { name: 'Settings' });
    await settings.waitFor();
    for (const preset of themePresets) {
      await settings.locator('#colorTheme').selectOption(preset.id);
      assert.deepEqual(await capture(), reference, `${label} game-reference card stays fixed under ${preset.id}`);
      assert.equal(await page.locator('html').getAttribute('data-interface'), 'carbon');
      if (verifyAppTheme) {
        backgrounds.add(await page.locator('#workspace-content .ui-input:visible').first()
          .evaluate(element => getComputedStyle(element).backgroundColor));
      }
    }
    for (const font of ['theme', ...Object.keys(presetFontStyles)]) {
      await settings.locator('#themeFont').selectOption(font);
      assert.deepEqual(await capture(), reference, `${label} game-reference card stays fixed under font ${font}`);
    }
    if (verifyAppTheme) assert.ok(backgrounds.size > 1, 'saved palette overrides change shared workspace controls');
    await settings.getByRole('button', { name: 'Restore original theme' }).click();
    await settings.getByRole('button', { name: 'Clear saved colors' }).click();
    await page.keyboard.press('Escape');
    await settings.waitFor({ state: 'hidden' });
  }

  await denied.close();
  await page.keyboard.press('Escape');
  settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.waitFor({ state: 'hidden' });
  await nav.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Add helmet item' }).click();
  const gearDialog = page.getByRole('dialog');
  const equipmentBase = gearDialog.locator('select[aria-label="Equipment Base"]');
  await equipmentBase.selectOption(await equipmentBase.locator('option').nth(1).getAttribute('value'), { force: true });
  await gearDialog.getByRole('button', { name: 'Save and equip item' }).click();
  await page.locator('.gear-slot.helmet summary').click();
  await verifyCard(page.locator('.equipped-gear-card').first(), 'Equipped item', false);

  await nav.getByRole('button', { name: 'Item library', exact: true }).click();
  const uniqueCard = page.locator('article.unique-card').filter({ has: page.locator('.item-mod-normal') }).first();
  await verifyCard(uniqueCard, 'Unique item');
  await nav.getByRole('button', { name: 'Skills', exact: true }).click();
  await page.getByLabel('Search gems, tags, descriptions and effects', { exact: true }).fill('Fireball');
  const gemCard = page.locator('article.gem-card').filter({ hasText: 'Fireball' }).first();
  await verifyCard(gemCard, 'Gem');

  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(`PASS Carbon first-frame default, Ink/Carbon switching, ${themePresets.length} palette overrides, ${Object.keys(presetFontStyles).length} font styles, reversible overrides, reload, cross-tab sync, denied-storage warning, and fixed item/gem reference cards.`);
} finally {
  await browser?.close();
  server.kill();
}
