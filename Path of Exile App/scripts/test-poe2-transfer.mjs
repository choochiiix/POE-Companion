import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
const errors = [];
const key = 'poe-companion.poe2.build.v1';
let browser;
try {
  // Never attach to an existing server, browser, profile or user tab.
  server.listen(process.argv.includes('--production-port') ? 4317 : 0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({channel: 'msedge', headless: true});
  const page = await browser.newPage({ viewport: {width: 1440, height: 950}, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  const button = name => page.getByRole('button', {name, exact: true});
  const build = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  await page.goto(origin);
  await button('PoE2').click();
  const character = page.locator('.poe2-page[data-page=character]');
  const level = character.getByLabel('Character level', {exact: true});
  await character.locator('select[aria-label="PoE 2 character class"] option').first().waitFor({state: 'attached'});
  await level.fill('48');
  await level.blur();
  assert.equal((await build()).level, 48);
  await button('Settings').click();
  const download = page.waitForEvent('download');
  await button('Export build').click();
  const original = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(original.game, 'poe2');
  assert.equal(original.build.level, 48);
  const upload = data => page.locator('.settings-card input[type=file]').setInputFiles({
    name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await upload({...original, game: 'poe1'});
  await page.getByText(/This build is for POE1/i).waitFor();
  assert.equal((await build()).level, 48);
  await upload({...original, build: {...original.build, level: 56}});
  await button('Replace PoE2 build').click();
  await page.keyboard.press('Escape');
  assert.equal((await build()).level, 56);
  for (let i = 0; i < 3; i++) {
    await button('PoE1').click();
    await button('PoE2').click();
  }
  await page.reload();
  await level.waitFor();
  assert.equal(await level.inputValue(), '56');
  assert.deepEqual(errors, []);
  console.log('Passed production server build edit, export, cross-game rejection, import, switches and reload at ' + origin);
} finally {
  await browser?.close();
  server.close();
}
