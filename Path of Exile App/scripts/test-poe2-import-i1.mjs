import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';
import { makeServer } from '../crafting-ui/server.mjs';
import { workshopControls } from './poe2-workshop-browser.mjs';

// Synthetic data only. Exercise the built renderer in a fresh, disposable browser profile.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
const failures = [];
const check = (name, fn) => {
  try { fn(); console.log('PASS ' + name); }
  catch (error) { failures.push(name + ': ' + error.message); console.error('FAIL ' + name + ': ' + error.message); }
};
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const build = () => page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')));
  const storage = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).sort()));
  await page.goto(origin + '/#character');
  const gem = (await (await page.request.get(origin + '/poe2/skills/data.json')).json()).gems
    .find(row => row.selectable && row.kind === 'active' && !row.tags.includes('meta'));
  assert.ok(gem);
  const helmet = readFileSync(new URL('../renderer/src/features/poe2/interop/helmet.fixture.txt', import.meta.url), 'utf8').trim();
  const xml = `<PathOfBuilding2><Build className="Warrior" ascendClassName="None" level="80" mainSocketGroup="1"/><Skills><Skill set1="true"><Gem gemId="${gem.id}" level="1" quality="0"/></Skill></Skills><Items><Item id="1">Rarity: RARE
Test Band
Iron Ring
Item Level: 80
Requires Level 10, 20 Str
Sockets: S
Implicits: 0
+60 to maximum Life
Synthetic unresolved effect</Item><Item id="2">${helmet}</Item><ItemSet id="1"><Slot name="Helmet" itemId="2"/><Slot name="Ring 1" itemId="1"/><Slot name="Ring 3" itemId="0"/></ItemSet></Items><Config><Input name="syntheticReference" value="yes"/></Config></PathOfBuilding2>`;
  const code = deflateSync(Buffer.from(xml)).toString('base64url');
  await button('Settings').click();
  await page.getByRole('dialog').getByText('Other formats · native build JSON, GGG .build and PoB2', { exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Guidance JSON, XML or local code' });
  const review = page.getByRole('region', { name: 'Review imported build' });
  const preview = async value => {
    await input.fill(value);
    await button('Review import').click();
    await review.waitFor();
    await review.getByRole('button', { name: 'Source details', exact: true }).click();
    await review.getByText('Inspect validated build JSON', { exact: true }).click();
    return { candidate: JSON.parse(await review.locator('.import-review-source pre').innerText()),
      visible: await review.innerText() };
  };
  const fromXml = await preview(xml);
  const fromCode = await preview(code);
  check('XML and code yield equivalent candidate and report', () => assert.deepEqual(fromCode, fromXml));
  check('occupied ring and skill survive', () => {
    assert.match(JSON.stringify(fromXml.candidate), /ring-one/);
    assert.match(JSON.stringify(fromXml.candidate), /60 to maximum Life/);
    assert.ok(fromXml.candidate.poe2Skills.length);
  });
  check('reference-only encounter coverage is zero', () => assert.deepEqual(fromXml.candidate.pobSource.report.counts.encounter, { mapped: 0, total: 1 }));
  check('empty Ring 3 does not warn', () => assert.equal(/Ring 3 is inactive/i.test(fromXml.visible), false));
  check('unresolved item and socket are visible', () => {
    assert.match(fromXml.visible, /Synthetic unresolved effect/i);
    assert.match(fromXml.visible, /socket/i);
  });

  // Populate the working character so failed imports must preserve occupied equipment.
  await button('Re-import into current character…').click();
  await button('Confirm re-import').click();
  await page.waitForFunction(() => localStorage.getItem('poe-companion.poe2.build.v1')?.includes('ring-one'));
  assert.match(JSON.stringify(await build()), /ring-one/);
  const original = await build();
  const backups = () => page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.lab.v1')).variants
    .filter(row => row.name.endsWith('before re-import')).map(row => row.build));
  const before = await backups();
  const updatedXml = xml.replace('level="80"', 'level="81"');
  await preview(updatedXml);
  await button('Re-import into current character…').click();
  await button('Keep current plan').click();
  assert.deepEqual(await build(), original);
  assert.deepEqual(await backups(), before);
  await button('Re-import into current character…').click();
  await button('Confirm re-import').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).level === 81);
  const after = await backups();
  assert.equal(after.length, before.length + 1);
  assert.deepEqual(after.at(-1), original);
  await button('Undo re-import').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).level === 80);
  assert.deepEqual(await build(), original);
  assert.equal((await backups()).at(-1).level, 81);
  await page.getByText('Original PoB2 source', { exact:true }).click();
  await button('Review with current data').click();
  await review.waitFor();
  assert.deepEqual(await build(), original);
  await preview(updatedXml);
  await button('Re-import into current character…').click();
  await button('Confirm re-import').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).level === 81);
  console.log('PASS immediate rollback, source recheck and repeat import');
  await page.reload();
  assert.equal((await build()).level, 81);
  assert.deepEqual((await backups()).at(-1), original);
  await button('Settings').click();
  const formats = page.getByRole('dialog').getByText('Other formats · native build JSON, GGG .build and PoB2', { exact: true });
  if (!await input.isVisible()) await formats.click();
  const { exportBuild } = await import('../renderer/src/features/poe2/platform.ts');
  await input.fill(exportBuild(after.at(-1)));
  await button('Review import').click();
  await review.waitFor();
  await button('Re-import into current character…').click();
  await button('Confirm re-import').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).level === 80);
  assert.deepEqual(await build(), original);
  assert.equal((await backups()).at(-1).level, 81);
  console.log('PASS cancel, reimport, persistent backup and exact restore');
  await page.keyboard.press('Escape');
  const saved = await build();
  assert.equal(saved.equipment.helmet.rawExplicitRolls.length, 6);
  for (const theme of ['carbon', 'ink']) {
    const inspection = await browser.newPage({ reducedMotion: 'reduce' });
    await inspection.addInitScript(({ theme, saved }) => {
      localStorage.setItem('poe-companion.interface.v1', theme);
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(saved));
    }, { theme, saved });
    await inspection.goto(origin + '/#character');
    await inspection.locator('.gear-board-slot[data-slot-id="helmet"]').press('Enter');
    const panel = inspection.locator('.gear-board-inspector');
    await panel.getByText('Dragon Visor', { exact: true }).first().waitFor();
    await panel.getByText(/Evasion Rating 635.*Energy Shield 194/).first().waitFor();
    const tiers = panel.getByText('Affix tiers and ranges', { exact: true });
    await tiers.press('Enter');
    assert.equal(await tiers.locator('..').locator('strong').count(), 6);
    await tiers.press('Enter');
    assert.equal(await inspection.locator('html').getAttribute('data-interface'), theme);
    for (const width of [390,768,1440]) {
      await inspection.setViewportSize({ width, height: 960 });
      const rolls = await panel.locator('.gear-rolls').first().innerText();
      for (const value of ['96%', '36%', '33%', '+31', '+35', '30%', '45%']) assert.ok(rolls.includes(value), value);
      assert.doesNotMatch(await panel.innerText(), /\{range:|Synthetic unresolved effect/);
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    const adjust = panel.getByText('Adjust imported rolls', { exact: true });
    await adjust.press('Enter');
    const slider = panel.locator('.gear-imported-rolls input[type=range]').first();
    await slider.press(Number(await slider.inputValue()) > 50 ? 'Home' : 'End');
    await panel.getByRole('button', { name:'Apply roll', exact:true }).first().click();
    await inspection.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).equipment.helmet.priorRollSource);
    const updated = await inspection.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')));
    assert.notDeepEqual(updated.equipment.helmet.rawExplicitRolls, saved.equipment.helmet.rawExplicitRolls);
    assert.deepEqual(updated.pobSource.xml, saved.pobSource.xml);
    await panel.getByRole('button', { name:'Undo last roll' }).click();
    await inspection.waitForFunction(() => !JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')).equipment.helmet.priorRollSource);
    const restored = await inspection.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')));
    assert.deepEqual(restored.equipment.helmet, saved.equipment.helmet);
    await panel.getByText('Import and effect details', { exact: true }).press('Enter');
    await panel.getByText('Technical source', { exact: true }).press('Enter');
    await panel.locator('pre.gear-technical').waitFor();
    await inspection.close();
    console.log('PASS ' + theme + ' helmet rolls, keyboard details and widths 390, 768, 1440');
  }
  await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Crafting', exact: true }).click();
  const ws = workshopControls(page);
  await ws.start({ base: 'Rawhide Belt', rarity: 'rare', level: 80, seed: 2718 });
  const itemBefore = await ws.item.innerText();
  const buildBefore = await build();
  const storageBefore = await storage();
  await button('Settings').click();
  await page.getByRole('dialog').getByText('Other formats · native build JSON, GGG .build and PoB2', { exact: true }).click();
  const invalid = [
    ['corrupt code', 'not-a-valid-compressed-code', /error|invalid|failed/i],
    ['oversized expansion', deflateSync(Buffer.from('x'.repeat(2_097_153))).toString('base64url'), /exceeds|size|limit|large/i],
    ['forbidden XML', '<!DOCTYPE x><PathOfBuilding2><Build/></PathOfBuilding2>', /unsafe|oversized/i],
    ['missing parent', xml.replace('</Skills>', '<Gem/></Skills>'), /parent/i],
    ['invalid root', '<PathOfBuilding><Build/></PathOfBuilding>', /Expected a PoB2 build document/i],
    ['duplicate item IDs', xml.replace('<ItemSet id="1">', '<Item id="1">duplicate</Item><ItemSet id="1">'), /duplicate item ID/i],
    ['non-finite level', xml.replace('level="80"', 'level="NaN"'), /class or level/i],
  ];
  for (const [name, value, message] of invalid) {
    await input.fill(value);
    await button('Review import').click();
    await page.locator('.poe2-foreign-message').filter({ hasText: message }).waitFor();
    assert.equal(await review.count(), 0, name + ' left an import proposal');
    assert.deepEqual(await build(), buildBefore, name + ' changed the build');
    assert.deepEqual(await storage(), storageBefore, name + ' changed saved state');
    console.log('PASS ' + name + ' leaves no proposal or saved changes');
  }
  await page.keyboard.press('Escape');
  assert.equal(await ws.item.innerText(), itemBefore, 'failed imports changed the crafting session');
  assert.deepEqual(errors, []);
  console.log('PASS invalid imports preserve occupied build, storage and crafting session');
  if (failures.length) throw Error(failures.length + ' I1 regression(s):\n' + failures.join('\n'));
} finally {
  await browser?.close();
  server.close();
}
