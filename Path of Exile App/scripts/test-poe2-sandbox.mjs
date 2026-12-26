/** Exercise the production renderer on a disposable origin, never the user's Lab. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const market = await mkdtemp(join(tmpdir(), 'poe-sandbox-'));
process.env.POE_MARKET_DIR = market;
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const key = 'poe-companion.poe2.build.v1';
const lab = 'poe-companion.poe2.lab.v1';
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(12000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const saved = () =>
      page.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), [key, lab]);
    const sandbox = page.locator('.sandbox');
    const input = (name) =>
      sandbox
        .getByRole('navigation', { name: 'Experiment inputs' })
        .getByText(name, { exact: true });
    const selectSkill = async (name) => {
      await page.locator('.theory-skill-chooser-trigger').click();
      await page.getByLabel('Search theorycrafting skills').fill(name);
      await button('Choose ' + name).click();
      await sandbox.locator('.sandbox-plan strong').filter({ hasText: name }).waitFor();
    };
    const check = async () => {
      assert.doesNotMatch(
        await sandbox.innerText(),
        /character level|active set has|missing weapon|saved level unavailable|insufficient attributes|character class is unspecified/i,
      );
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'page overflow',
      );
    };
    await page.goto(origin + '/#theorycrafting');
    await sandbox.waitFor();
    await check();
    await page.evaluate(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            level: 1,
            className: 'Warrior',
            weaponSet: 1,
            attributes: { strength: 1, dexterity: 1, intelligence: 1 },
            poe2Skills: [
              {
                groupId: 'other',
                skillId: 'Metadata/Items/Gem/SkillGemFrostbolt',
                name: 'Frostbolt',
                level: 1,
                quality: 0,
                supports: [],
                weaponSet: 1,
                selected: true,
              },
            ],
          }),
        ),
      key,
    );
    await page.reload();
    await sandbox.waitFor();
    const before = await saved();
    assert.equal(await button('Sandbox').getAttribute('aria-pressed'), 'true');
    assert.match(await sandbox.locator('.sandbox-plan').innerText(), /Fireball/);
    await selectSkill('Rolling Slam');
    await sandbox.locator('.theory-skill-context > summary').click();
    await sandbox.getByLabel('Skill level', { exact: true }).fill('15');
    await button('Stage skill context').click();
    await sandbox.locator('.theory-skill-context > summary').click();
    await sandbox.getByRole('button', { name: /^Try / }).first().waitFor();
    await check();
    await input('Links').click();
    await sandbox.locator('button[aria-label^="Link support "]:enabled').first().click();
    assert.match(await sandbox.locator('.trial-set').innerText(), /1 \/ 5/);
    for (const name of ['Passives', 'Uniques']) {
      await input(name).click();
      const rows = sandbox.locator('.sandbox-ideas');
      assert.match(await rows.innerText(), /Matches · [1-9]/);
      await rows
        .getByRole('button', { name: /^Shortlist / })
        .first()
        .click();
      await check();
    }
    const plan = await sandbox.locator('.sandbox-plan').innerText();
    assert.match(plan, /Shortlist · 2 \/ 24/);
    assert.match(plan, /Gem level 15/);
    await button('Undo sandbox change').click();
    assert.match(await sandbox.locator('.sandbox-plan').innerText(), /Shortlist · 1 \/ 24/);
    await button('Redo sandbox change').click();
    await input('Advisor').click();
    const focus = sandbox.locator('.sandbox-focus select');
    await focus.selectOption({ index: 1 }, { force: true });
    assert.ok(await focus.inputValue());
    await check();
    await button('Current build').click();
    await page.locator('.trial-impact').waitFor();
    await page
      .locator('.theory-trial')
      .getByText(/active set has Unarmed/i)
      .first()
      .waitFor({ state: 'attached' });
    await button('Discover').click();
    const scope = page.locator('select[aria-label="Starting character"]');
    assert.equal(await scope.inputValue(), 'current');
    await scope.selectOption('free', { force: true });
    await button('Skill first').click();
    assert.equal(await button('Sandbox').getAttribute('aria-pressed'), 'true');
    assert.equal(await sandbox.locator('.sandbox-plan').innerText(), plan);
    await button('Unique first').click();
    await selectSkill('Fireball');
    assert.match(await sandbox.locator('.sandbox-plan').innerText(), /Shortlist · 1 \/ 24/);
    await selectSkill('Rolling Slam');
    assert.equal(await sandbox.locator('.sandbox-plan').innerText(), plan);
    await button('Open plan in Canvas').click();
    await page.locator('.idea-canvas').waitFor();
    await page
      .locator('.idea-canvas')
      .getByText('Rolling Slam', { exact: true })
      .first()
      .waitFor({ state: 'attached' });
    assert.deepEqual(await saved(), before, 'sandbox wrote to the character or Lab');
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Sandbox passed at', width);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  await rm(market, { recursive: true, force: true });
}
