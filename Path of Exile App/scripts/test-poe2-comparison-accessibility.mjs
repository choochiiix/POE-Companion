import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { poe2SnapshotVersion } from '../renderer/src/features/poe2/platform.ts';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
const entries = ['Amber ring', 'Azure ring'].map((label, index) => ({
  id: 'gearqa' + index, label, tags: [], notes: '', favorite: false, source: 'equipped', createdAt: 10, updatedAt: 10,
  snapshot: { status: 'reference', item: build.equipment[index ? 'ring-two' : 'ring-one'], warnings: [] },
}));
const vault = { format: 'poe-companion-poe2-item-vault', schemaVersion: 1, revision: 1, game: 'poe2', snapshot: poe2SnapshotVersion, entries };
const variants = [15, 25].map(max => {
  const next = structuredClone(build);
  Object.assign(next.weaponSets[1]['main-hand'], { fireDamageMin: 0, fireDamageMax: max });
  return { id: 'fire' + max, name: 'Fire ' + max, build: next, updatedAt: 1, checkpoints: [], notes: '', milestones: [] };
});

const lowerFire = structuredClone(variants[0]);
lowerFire.build.equipment['ring-one'].explicit.find(row => row.text.includes('Fire Resistance')).text = '+1% to Fire Resistance';
variants.push({ ...lowerFire, id: 'lowerFire', name: 'Lower Fire' });

async function checkTable(page, region, tableName) {
  const table = region.getByRole('table', { name: tableName });
  await table.waitFor();
  assert.equal(await region.getAttribute('tabindex'), '0');
  assert.equal(await table.locator('thead th:not([scope=col]), tbody th:not([scope=row])').count(), 0);
  assert.ok(await table.getByRole('columnheader').count() >= 3);
  assert.ok(await table.getByRole('rowheader').count() > 0);
  assert.equal(await table.locator('xpath=ancestor::*[@aria-live or @role="status"]').count(), 0);
  await region.focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await region.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none'));
  const overflow = await region.evaluate(el => el.scrollWidth > el.clientWidth);
  if (overflow) await page.waitForFunction(el => el.scrollLeft > 0, await region.elementHandle());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return overflow;
}

async function announcement(status, pattern) {
  await status.filter({ hasText: pattern }).waitFor({ state: 'attached' });
  assert.equal(await status.getAttribute('aria-live'), 'polite');
  assert.equal(await status.getAttribute('aria-atomic'), 'true');
  assert.match(await status.ariaSnapshot(), pattern);
  assert.ok((await status.textContent()).length < 160);
}

process.env.POE_MARKET_DIR = await mkdtemp(join(tmpdir(), 'poe-comparison-'));
process.env.POE_MARKET_RELAY = '';
const { makeServer } = await import('../crafting-ui/server.mjs');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const theme of ['carbon', 'ink']) for (const width of [390, 768, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 960 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.addInitScript(({ build, vault, variants, theme }) => {
      localStorage.setItem('poe-companion.interface.v1', theme);
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(build));
      localStorage.setItem('poe-companion.poe2.item-vault.v1', JSON.stringify(vault));
      localStorage.setItem('poe-companion.poe2.lab.v1', JSON.stringify({ schemaVersion: 1, variants }));
    }, { build, vault, variants, theme });
    await page.goto(origin + '/#character');
    await page.locator('.gear-board-slot[data-slot-id="ring-one"]').press('Enter');
    assert.equal(await page.locator('html').getAttribute('data-interface'), theme);
    const compare = page.getByRole('region', { name: 'Equipment inspection' }).getByRole('button', { name: 'Compare', exact: true });
    await compare.press('Enter');
    const dialog = page.getByRole('dialog', { name: /Compare Ring 1|Preview ring swap/ });
    const select = dialog.getByRole('combobox', { name: 'Compare Vault item for Ring 1' });
    const status = dialog.locator('.gear-swap > [role=status]');
    await announcement(status, /Ring 1.*Choose a Vault item/);
    await select.press('End');
    await page.keyboard.press('Enter');
    await announcement(status, /Ring 1.*Azure ring.*attribute changes/i);
    assert.ok(await select.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Tab');
    const requirements = dialog.getByRole('region', { name: 'Ring 1 item requirements' });
    for (let i = 0; i < 4 && !await requirements.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Tab');
    assert.ok(await requirements.evaluate(el => el === document.activeElement));
    await checkTable(page, requirements, /Requirements for Azure ring/);
    const attributes = dialog.getByRole('region', { name: 'Ring 1 attribute changes' });
    await checkTable(page, attributes, 'Build attributes with Azure ring');
    if (width === 390) {
      await dialog.locator('.gear-swap').evaluate(el => { el.style.zoom = '150%'; });
      assert.ok(await checkTable(page, attributes, 'Build attributes with Azure ring'));
    }
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await select.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await announcement(status, /Ring 1.*Amber ring.*attribute changes/i);
    assert.equal(await dialog.getByRole('alert').count(), 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(await compare.evaluate(el => el === document.activeElement));

    await page.getByRole('button', { name: 'Build Lab', exact: true }).press('Enter');
    const lab = page.locator('.poe2-lab-compare');
    await lab.locator(':scope > summary').press('Enter');
    const baseline = lab.getByLabel('Comparison baseline', { exact: true });
    const result = lab.getByRole('status');
    await baseline.selectOption('fire15', { force: true });
    await announcement(result, /Life unchanged.*Hit DPS down/);
    const rows = lab.locator('tbody').first();
    const previousRows = await rows.innerText();
    await baseline.focus();
    await baseline.selectOption('lowerFire', { force: true });
    await announcement(result, /Lower Fire.*Life unchanged.*Hit DPS down/);
    assert.notEqual(await rows.innerText(), previousRows);
    assert.ok(await baseline.evaluate(el => el === document.activeElement));
    const first = await result.textContent();
    await baseline.selectOption('fire25', { force: true });
    await page.waitForFunction(previous => document.querySelector('.poe2-lab-compare [role=status]')?.textContent !== previous, first);
    await announcement(result, /Life unchanged.*Hit DPS down/);
    const region = lab.getByRole('region', { name: 'Build comparison results' });
    const overflow = await checkTable(page, region, 'Build metrics before and after');
    if (width === 390) assert.ok(overflow, 'Narrow comparison exercises horizontal keyboard scrolling');
    if (width === 768) {
      await lab.evaluate(el => { el.style.zoom = '200%'; });
      await region.evaluate(el => { el.scrollLeft = 0; });
      assert.ok(await checkTable(page, region, 'Build metrics before and after'));
    }
    if (width === 390) {
      await page.evaluate(build => {
        delete build.calculation.campaignRewards;
        const key = 'poe-companion.poe2.build.v1', newValue = JSON.stringify(build);
        localStorage.setItem(key, newValue);
        window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
      }, build);
      await page.locator('.gear-board-slot[data-slot-id="ring-one"]').press('Enter');
      await compare.press('Enter');
      await select.press('End');
      await page.keyboard.press('Enter');
      await announcement(status, /Azure ring.*3 of 3 attribute changes blocked/);
      const blocked = attributes.locator('summary').first();
      await blocked.press('Enter');
      assert.match(await attributes.innerText(), /Campaign reward context is unknown/i);
      assert.ok(await blocked.evaluate(el => el === document.activeElement));
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    assert.deepEqual(errors, []);
    console.log('PASS keyboard, accessible results and overflow', theme, width);
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
}
