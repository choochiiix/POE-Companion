import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';
import { validateBuild } from '../renderer/src/features/poe2/platform.ts';
import { catalog, read, validation } from './poe2-phase34-evidence.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const key = 'poe-companion.poe2.build.v1';
const build = read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
const mace = catalog('items/items').bases.find(b => b.id === build.weaponSets[1]['main-hand'].baseId);
Object.assign(build.weaponSets[1]['main-hand'], { implicit: [], modifiers: [], level: 1, tags: mace.tags, baseStats: mace.baseStats });
const support = catalog('skills/data').gems.find(g => g.name === 'Armour Demolisher I');
Object.assign(build.poe2Skills[0], { quality: 20, supports: [support.id],
  supportMetadata: { [support.id]: { enabled: true, level: 1, quality: 0 } } });
validateBuild(build);
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 940 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.evaluate(({ build, key }) => {
      localStorage.setItem(key, JSON.stringify(build));
    }, { build, key });
    const menu = name => page.getByRole('button', { name, exact: true });
    const enter = async locator => {
      await locator.focus();
      await page.keyboard.press('Enter');
    };
    const fits = async locator => {
      const size = await locator.evaluate(el => [el.scrollWidth, el.clientWidth]);
      assert.ok(size[1] > 0 && size[0] <= size[1] + 2, 'Component width ' + size.join(' vs '));
    };
    const choose = async (where, label, option) => {
      await where.getByLabel(label, { exact: true }).click();
      await page.getByRole('listbox', { name: label + ' options' })
        .getByRole('option', { name: option, exact: typeof option === 'string' }).click();
    };
    const open = async target => {
      const title = target.locator(':scope > summary');
      await enter(title);
      await target.getByText(/Each formula isolates one effect/).waitFor();
    };
    const rule = (target, pattern) => target.locator('.poe2-component-rule')
      .filter({ has: page.locator('summary', { hasText: pattern }) });
    const saved = () => page.evaluate(k => localStorage.getItem(k), key);
    await page.reload();
    await menu('Character').click();
    const selected = page.locator('.poe2-calculations .poe2-component')
      .filter({ hasText: 'Armour Breaker · component formulas' });
    await open(selected);
    await selected.getByText(/Selected build · ArmourBreakerPlayer · level 1 · 20% quality/).waitFor();
    await page.getByText('Armour Demolisher I · component formulas', { exact: true }).waitFor();
    const before = await saved();
    const rate = rule(selected, /30% more attack speed while Dual Wielding/);
    await enter(rate.locator(':scope > summary'));
    await rate.getByText(/Confirm the condition/).waitFor();
    await choose(rate, 'Apply this component', 'Yes');
    await rate.getByLabel(/Eligible subtotal/).fill('2');
    await rate.getByText('2.6', { exact: true }).waitFor();
    await fits(rate);
    await choose(rate, 'Apply this component', 'No');
    await rate.getByText('2.6', { exact: true }).waitFor({ state: 'detached' });
    await rate.getByText(/Inactive for this scenario/).waitFor();
    assert.equal(await saved(), before);
    await menu('Skills').click();
    const preview = page.locator('.poe2-skill-detail .gem-card .poe2-component');
    const pick = async (name, kind) => {
      await page.getByLabel('Search gems').fill(name);
      await page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
        .filter({ hasText: kind }).click();
      await open(preview);
    };
    await pick('Self Sacrifice', 'Active skill');
    await page.getByLabel('Quality (%)', { exact: true }).fill('20');
    const recovery = rule(preview, /Quality contribution .*Recovers 30% .* over 4 seconds/);
    await enter(recovery.locator(':scope > summary'));
    await choose(recovery, 'Apply this component', 'Yes');
    const sacrificed = recovery.getByLabel('Life sacrificed');
    await sacrificed.fill('-1');
    await recovery.getByText(/outside the supported range/).waitFor();
    await sacrificed.fill('200');
    await recovery.getByText('660', { exact: true }).waitFor();
    await enter(recovery.getByText('Source values', { exact: true }));
    await recovery.getByText(/truncate\(1500 × 20/).waitFor();
    await fits(recovery);
    await page.getByLabel('Preview level', { exact: true }).fill('30');
    await preview.getByText(/level 30 · 20% quality/).waitFor();
    assert.equal(await preview.locator('.poe2-component-result dd').count(), 0);
    await pick('Snipe', 'Active skill');
    await page.getByLabel('Quality (%)', { exact: true }).fill('20');
    const toggle = preview.getByLabel('Preview Advanced Thaumaturgy');
    await toggle.check();
    await preview.getByText(/Additional quality/).first().waitFor();
    await toggle.uncheck();
    assert.equal(await preview.getByText(/Additional quality/).count(), 0);
    await pick('Perforate', 'Active skill');
    await choose(preview, 'Formula source', /PerforateMiddleStrikesPlayer/);
    await preview.getByText(/Catalog preview · PerforateMiddleStrikesPlayer/).waitFor();
    const dialog = page.getByRole('dialog', { name: 'Support gem' });
    const supportPreview = dialog.locator('.poe2-component');
    const inspectSupport = async name => {
      await page.getByLabel('Search compatible supports').fill(name);
      const row = page.locator('.support-preview').filter({ has: page.getByText(name, { exact: true }) });
      if (!await row.evaluate(el => el.open)) await row.locator('summary').click();
      await row.getByRole('button', { name: 'View gem details' }).click();
      await dialog.getByRole('heading', { name, exact: true }).waitFor();
      await open(supportPreview);
    };
    await inspectSupport('Elemental Discharge');
    await supportPreview.getByText(/Catalog preview · SupportElementalDischargePlayer/).waitFor();
    await supportPreview.getByText(/Supported Skills Consume Freeze/).waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await inspectSupport('Deadly Resolve');
    // Visible parts use the gem tabs. Only hidden sets use the formula source selector.
    await dialog.getByRole('tab', { name: 'Deadly Resolve', exact: true }).click();
    await supportPreview.getByText(/Catalog preview · TriggeredDeadlyResolvePlayer/).waitFor();
    await dialog.getByRole('tab', { name: 'Support', exact: true }).click();
    await supportPreview.getByText(/Catalog preview · SupportDeadlyResolvePlayer/).waitFor();
    await supportPreview.getByText(/Can Trigger Deadly Resolve once/).waitFor();
    await fits(supportPreview);
    await page.keyboard.press('Escape');
    assert.equal(await saved(), before);
    await page.reload();
    await menu('Character').click();
    await open(selected);
    assert.equal(await selected.locator('.poe2-component-result dd').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log('PASS selected skill, support, quality, isolation, keyboard and reload at ' + width);
  }
} finally {
  await browser?.close();
  server.close();
}
