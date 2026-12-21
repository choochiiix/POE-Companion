import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = JSON.parse(await readFile(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
const build = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
const gem = name => {
  const found = catalog.gems.find(row => row.name === name && row.selectable);
  assert.ok(found, 'Missing source gem: ' + name);
  return found;
};
const blasphemy = gem('Blasphemy');
const legacy = gem('Enduring Legacy');
const curse = gem('Despair');
const banner = gem('War Banner');
build.poe2Skills = [blasphemy, legacy].map((row, index) => ({
  groupId: 'qa-' + index, name: row.name, skillId: row.id, level: 1, quality: 0,
  supports: [], selected: index === 0, weaponSet: 1, enabled: true,
}));
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const origin = 'http://127.0.0.1:' + server.address().port;
  await page.goto(origin);
  await page.evaluate(value => {
    localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value));
    localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe2'));
  }, build);
  await page.reload();
  await page.getByRole('button', { name: 'Skills', exact: true }).click();
  const configure = async (parent, child) => {
    await page.getByLabel('Search gems').fill(parent);
    await page.getByRole('button', { name: new RegExp(parent) }).first().click();
    await page.getByRole('region', { name: 'Saved skill groups' }).getByRole('button', { name: parent, exact: true }).click();
    const section = page.getByText(/Socketed (curse|banner) skills/);
    await section.waitFor();
    const button = page.getByRole('button', { name: 'Configure socketed skills' });
    if (await button.isVisible()) await button.click();
    await page.getByLabel(child, { exact: true }).check();
  };
  await configure('Blasphemy', curse.name);
  await configure('Enduring Legacy', banner.name);
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || '{}');
    return saved.poe2Skills?.every(group => group.socketedSkillIds?.length === 1);
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')));
  assert.deepEqual(saved.poe2Skills.map(row => row.socketedSkillIds), [[curse.id], [banner.id]]);
  await page.reload();
  await page.getByRole('button', { name: 'Skills', exact: true }).click();
  await page.getByLabel('Search gems').fill('Enduring Legacy');
  await page.getByRole('button', { name: /Enduring Legacy/ }).first().click();
  await page.getByRole('region', { name: 'Saved skill groups' }).getByRole('button', { name: 'Enduring Legacy', exact: true }).click();
  assert.equal(await page.getByLabel(banner.name, { exact: true }).isChecked(), true);
  const groups = page.getByRole('region', { name: 'Saved skill groups' });
  await groups.getByRole('button', { name: 'Duplicate Enduring Legacy' }).click();
  await page.getByLabel(banner.name, { exact: true }).uncheck();
  await page.waitForFunction(() => {
    const rows = JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).poe2Skills;
    return rows.length === 3 && rows[2].socketedSkillIds?.length === 0;
  });
  const duplicated = await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).poe2Skills);
  assert.deepEqual(duplicated[1].socketedSkillIds, [banner.id]);
  await groups.getByRole('button', { name: /Remove Enduring Legacy copy/ }).click();
  await groups.getByRole('button', { name: 'Enduring Legacy', exact: true }).click();
  await groups.getByRole('checkbox', { name: 'Enabled' }).uncheck();
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  const reservation = page.getByText('Spirit reservation', { exact: true }).locator('..');
  await reservation.waitFor();
  await page.getByText(/Blasphemy · level 1 · 60 Spirit/).waitFor({ timeout: 60000 });
  const text = await reservation.innerText();
  assert.match(text, /Blasphemy.*60 Spirit/);
  assert.doesNotMatch(text, /Enduring Legacy · level 1/);
  await page.getByRole('group', { name: 'Active weapon set' }).getByRole('button', { name: 'Set 2' }).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).weaponSet === 2);
  await page.getByText(/Blasphemy · level 1 · 60 Spirit/).waitFor({ state: 'detached' });
  await page.getByRole('group', { name: 'Active weapon set' }).getByRole('button', { name: 'Set 1' }).click();
  await page.getByText(/Blasphemy · level 1 · 60 Spirit/).waitFor({ timeout: 60000 });
  // Import an invalid relationship and verify the cost is unavailable.
  await page.evaluate(() => {
    const key = 'poe-companion.poe2.build.v1';
    const value = JSON.parse(localStorage.getItem(key));
    value.poe2Skills[0].socketedSkillIds = ['unknown-gem'];
    localStorage.setItem(key, JSON.stringify(value));
  });
  await page.reload();
  await page.getByText(/Blasphemy · level 1 · — Spirit/).waitFor({ timeout: 60000 });
  assert.equal(await page.getByText(/Blasphemy · level 1 · 60 Spirit/).count(), 0);
  await page.setViewportSize({ width: 390, height: 960 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('PASS socketed relationships, duplication, disable, weapon sets and invalid import');
} finally {
  await browser?.close();
  server.close();
}
