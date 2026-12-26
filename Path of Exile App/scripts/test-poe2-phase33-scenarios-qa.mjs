import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = JSON.parse(await readFile(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
const build = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
const names = ['Frostbolt', 'Flicker Strike', 'Lightning Spear', 'Freezing Shards', 'Skeletal Warrior'];
build.poe2Skills = names.map((name, index) => {
  const gem = catalog.gems.find(row => row.name === name && row.selectable);
  assert.ok(gem, 'Missing pinned gem ' + name);
  return { groupId: 'scenario-qa-' + index, name, skillId: gem.id, level: 1, quality: 0,
    supports: [], selected: index === 0, weaponSet: 1, enabled: true };
});
// Invalid imported context should remain unknown in the UI.
build.poe2Skills[0].firstEnemyHit = 'yes';
const support = catalog.gems.find(row => row.name === 'Pinpoint Critical' && row.kind === 'support');
assert.ok(support);
build.poe2Skills[0].supports = [support.id];
build.poe2Skills[0].supportMetadata = { [support.id]: { level: 1, quality: 0, verified: false } };
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const key = 'poe-companion.poe2.build.v1';
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.evaluate(({ key, build }) => {
    localStorage.setItem(key, JSON.stringify(build));
  }, { key, build });
  await page.reload();
  const openSkills = async () => page.getByRole('button', { name: 'Skills', exact: true }).click();
  await openSkills();
  const selectSkill = async name => {
    await page.getByLabel('Search gems').fill(name);
    await page.getByRole('listitem').filter({ hasText: name }).first().click();
    await page.getByRole('region', { name: 'Saved skill groups' })
      .getByRole('button', { name, exact: true }).click();
  };
  const select = async (label, option) => {
    await page.getByLabel(label, { exact: true }).click();
    await page.getByRole('listbox', { name: label + ' options' })
      .getByRole('option', { name: option, exact: true }).click();
  };
  const saved = async (index, values) => {
    await page.waitForFunction(({ key, index, values }) => {
      const group = JSON.parse(localStorage.getItem(key) || '{}').poe2Skills?.[index];
      return group && Object.entries(values).every(([field, value]) => JSON.stringify(group[field]) === JSON.stringify(value));
    }, { key, index, values });
  };
  await selectSkill('Frostbolt');
  assert.equal(await page.getByLabel('First enemy hit by Frostbolt', { exact: true }).inputValue(), '');
  const enabled = page.getByRole('region', { name: 'Saved skill groups' }).getByRole('checkbox', { name: 'Enabled' });
  await enabled.uncheck();
  await saved(0, { enabled: false });
  assert.equal(await enabled.isChecked(), false);
  await enabled.check();
  await saved(0, { enabled: true });
  await page.getByText('Support settings · 1 linked', { exact: true }).click();
  await page.getByText('Imported compatibility is unverified; effects are excluded.', { exact: true }).waitFor();
  await page.getByText('Pinpoint Critical', { exact: true }).locator('..').locator('..')
    .getByRole('button', { name: 'Remove', exact: true }).click();
  await saved(0, { supports: [] });
  await select('First enemy hit by Frostbolt', 'Yes');
  await select('Terrain explosion hits target', 'No');
  await saved(0, { firstEnemyHit: true, terrainExplosionHitsTarget: false });
  await selectSkill('Flicker Strike');
  assert.equal(await page.getByLabel('Power Charges before use').inputValue(), '');
  await page.getByLabel('Power Charges before use').fill('0');
  await saved(1, { powerCharges: 0 });
  await selectSkill('Lightning Spear');
  await page.getByLabel('Frenzy Charges before use').fill('0');
  await saved(2, { frenzyCharges: 0 });
  await selectSkill('Freezing Shards');
  await select('Projectile hits', '3');
  await saved(3, { projectileHits: 3 });
  await selectSkill('Skeletal Warrior');
  await page.getByLabel('Active minions').fill('2');
  await saved(4, { activeMinionCount: 2 });
  const quality = page.getByLabel('Quality (%)', { exact: true });
  await quality.fill('10');
  await saved(4, { quality: 10 });
  await page.reload();
  await openSkills();
  await selectSkill('Skeletal Warrior');
  assert.equal(await page.getByLabel('Active minions').inputValue(), '2');
  assert.equal(await quality.inputValue(), '10');
  await selectSkill('Frostbolt');
  assert.equal(await page.getByLabel('First enemy hit by Frostbolt', { exact: true }).inputValue(), 'yes');
  assert.equal(await page.getByLabel('Terrain explosion hits target', { exact: true }).inputValue(), 'no');
  await selectSkill('Flicker Strike');
  assert.equal(await page.getByLabel('Power Charges before use').inputValue(), '0');
  await selectSkill('Lightning Spear');
  assert.equal(await page.getByLabel('Frenzy Charges before use').inputValue(), '0');
  await selectSkill('Freezing Shards');
  assert.equal(await page.getByLabel('Projectile hits', { exact: true }).inputValue(), '3');
  await page.setViewportSize({ width: 390, height: 960 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('PASS isolated skill scenario controls, unknown context and persistence');
} finally {
  await browser?.close();
  server.close();
}
