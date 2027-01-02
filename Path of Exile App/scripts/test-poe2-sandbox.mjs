/** Exercise the production renderer on a disposable origin, never the user's Lab. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fitWheel, layoutTree } from '../renderer/src/features/poe2/tree-layout.ts';
import { indexTree } from '../renderer/src/features/poe2/tree-model.ts';
import { interactions } from '../renderer/src/features/poe2/interactions.ts';
import { fitTree } from '../renderer/src/features/poe2/tree-canvas.ts';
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
    const input = async (name) => {
      const nav = sandbox.getByRole('navigation', { name: 'Experiment inputs' });
      await nav.getByRole('button', { name, exact: true }).click();
    };
    const selectSkill = async (name, keyboard = false) => {
      await page.locator('.theory-skill-chooser-trigger').click();
      const search = page.getByLabel('Search theorycrafting skills');
      await search.fill(name);
      if (keyboard) {
        assert.equal(await page.locator('.theory-skill-tile').count(), 1);
        await search.press('Enter');
      } else await button('Choose ' + name).click();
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
    const researchNav = page.getByRole('navigation', { name: 'Skill research' });
    const navBounds = await researchNav.boundingBox();
    assert.ok(navBounds && navBounds.height < 70, 'Research actions fit in a single row');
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
    const preview = sandbox.getByRole('slider', { name: 'Preview gem level' });
    const start = await sandbox.locator('.gem-preview-effects').innerText();
    await preview.press('ArrowRight');
    await button('Use level 2').waitFor();
    assert.notEqual(await sandbox.locator('.gem-preview-effects').innerText(), start);
    assert.match(await sandbox.locator('.sandbox-plan').innerText(), /Gem level 1 /);
    await sandbox.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await sandbox.locator('.gem-preview-effects').innerText(), start);
    await preview.press('ArrowRight');
    await button('Use level 2').click();
    assert.match(await sandbox.locator('.sandbox-plan').innerText(), /Gem level 2 /);
    await button('Undo sandbox change').click();
    assert.equal(await sandbox.locator('.gem-preview-effects').innerText(), start);
    await check();
    await button('Browse supports · socket 3').click();
    await selectSkill('Rolling Slam', true);
    assert.equal(await page.locator('.theory-sockets [data-selected=true]').count(), 0);
    assert.equal(await sandbox.locator('.socket-intent').count(), 0);
    await sandbox.locator('.theory-skill-context > summary').click();
    await sandbox.getByLabel('Skill level', { exact: true }).fill('15');
    await button('Stage skill context').click();
    await sandbox.locator('.theory-skill-context > summary').click();
    await sandbox.getByRole('button', { name: /^Try / }).first().waitFor();
    await check();
    const linkedStrip = page.locator('.theory-linked-supports[aria-label="Sandbox support plan"]');
    await button('Browse supports · socket 4').click();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Search trial supports');
    await sandbox.locator('button[aria-label^="Link support "]:enabled').first().click();
    assert.match(await linkedStrip.locator('.trial-set').innerText(), /1 \/ 5/);
    const slots = linkedStrip.locator('.theory-sockets button');
    assert.match(await slots.nth(3).getAttribute('aria-label'), /^Remove support /);
    assert.match(await slots.first().getAttribute('aria-label'), /socket 1/);
    await linkedStrip.getByText('1 / 5 supports', { exact: true }).waitFor();
    const sandboxSupport = await linkedStrip.locator('.theory-linked-copy strong').innerText();
    await linkedStrip.getByRole('button', { name: 'Remove support ' + sandboxSupport, exact: true }).click();
    await linkedStrip.getByText('0 / 5 supports', { exact: true }).waitFor();
    await input('Links');
    await sandbox.locator('button[aria-label^="Link support "]:enabled').first().click();
    await linkedStrip.getByText('1 / 5 supports', { exact: true }).waitFor();
    await input('Passives');
    const map = page.locator('.passive-map');
    const canvas = map.locator('canvas');
    const title = map.locator('.passive-detail h3');
    const count = async () => parseInt(await map.locator('.passive-key').first().innerText(), 10);
    await canvas.waitFor();
    const matches = await count();
    assert.ok(matches > 100, 'small matching passives missing');
    const first = await title.innerText();
    await canvas.press('ArrowRight');
    assert.notEqual(await title.innerText(), first);
    await button('Previous passive').click();
    assert.equal(await title.innerText(), first);
    await button('Fit passive tree').click();
    const filter = map.locator('select[aria-label="Passive highlights"]');
    // Pick a second match at its actual position on the main tree.
    await filter.selectOption('main', { force: true });
    const tree = await (await page.request.get(origin + '/poe2/tree/tree.json')).json();
    const { nodes } = tree;
    const main = Object.values(nodes).filter((node) => !node.ascendancyId);
    const target = main.find((node) => node.name === 'Agile Succession');
    const size = await canvas.evaluate((el) => ({
      clientWidth: el.clientWidth,
      clientHeight: el.clientHeight,
    }));
    const camera = fitTree(size, main);
    await canvas.click({
      position: { x: target.x * camera.scale + camera.x, y: target.y * camera.scale + camera.y },
    });
    assert.equal(await title.innerText(), target.name);
    await filter.selectOption('ascendancy', { force: true });
    assert.ok((await count()) > 0 && (await count()) < matches);
    const { gems } = await (await page.request.get(origin + '/poe2/skills/data.json')).json();
    const skill = gems.find((gem) => gem.name === 'Rolling Slam' && gem.selectable);
    const relations = interactions([skill], [], Object.values(nodes), skill.id, undefined, 'tree');
    const ids = new Set(relations.map((row) => nodes[row.targetId].ascendancyId).filter(Boolean));
    const { branches } = layoutTree(indexTree(tree, ''), tree.ascendancies, ids);
    const branch = branches.find((b) => b.name !== 'Master at Arms');
    const wheel = fitWheel(size);
    await canvas.click({
      position: {
        x: wheel.x + wheel.scale * branch.x,
        y: wheel.y + wheel.scale * branch.y,
      },
    });
    assert.equal(await map.locator('.passive-detail small').innerText(), branch.name);
    await button('Fit passive tree').click();
    await filter.selectOption('matches', { force: true });
    const search = map.getByRole('searchbox');
    await search.fill('no matching passive xyz');
    await map.getByText('No matching passives').waitFor();
    await search.fill(first);
    assert.equal(await count(), 1);
    await canvas.click();
    await search.clear();
    assert.equal(await count(), matches);
    await button('Expand passive tree').click();
    await page
      .getByRole('dialog', { name: /Rolling Slam/ })
      .locator('canvas')
      .waitFor();
    await button('Next passive').click();
    const highlighted = await title.innerText();
    await map.getByRole('button', { name: /^Shortlist / }).click();
    await map.getByText('1 shortlisted').waitFor();
    await page.keyboard.press('Escape');
    await sandbox.locator('.passive-map canvas').waitFor();
    assert.equal(await title.innerText(), highlighted);
    await check();
    await input('Uniques');
    const rows = sandbox.locator('.sandbox-ideas');
    assert.match(await rows.innerText(), /Matches · [1-9]/);
    await rows
      .getByRole('button', { name: /^Shortlist / })
      .first()
      .click();
    await check();
    const plan = await sandbox.locator('.sandbox-plan').innerText();
    assert.match(plan, /Shortlist · 2 \/ 24/);
    assert.match(plan, /Gem level 15/);
    await button('Undo sandbox change').click();
    assert.match(await sandbox.locator('.sandbox-plan').innerText(), /Shortlist · 1 \/ 24/);
    await button('Redo sandbox change').click();
    await input('Advisor');
    const focus = sandbox.locator('.sandbox-focus select');
    await focus.selectOption({ index: 1 }, { force: true });
    assert.ok(await focus.inputValue());
    await check();
    await button('Current build').click();
    await page.locator('.trial-impact').waitFor();
    await page.locator('.trial-preview-label').getByText('Character preview', { exact: true }).waitFor();
    assert.match(await page.locator('.trial-preview-heading').innerText(), /saving creates a Lab variant/i,
      'Character preview must say where the isolated result goes');
    await page
      .locator('.theory-trial')
      .getByText(/active set has Unarmed/i)
      .first()
      .waitFor({ state: 'attached' });
    await page.locator('.trial-options nav').getByText('Passives', { exact: true }).click();
    await canvas.waitFor();
    assert.equal(await count(), matches);
    await button('Next passive').click();
    await page.locator('.poe2-passive-trial-detail').waitFor();
    await button('Discover').click();
    const scope = page.locator('select[aria-label="Starting character"]');
    assert.equal(await scope.inputValue(), 'current');
    await scope.selectOption('free', { force: true });
    await button('Skill first').click();
    assert.equal(await button('Sandbox').getAttribute('aria-pressed'), 'true');
    assert.equal(await sandbox.locator('.sandbox-plan').innerText(), plan);
    await button('Unique first').click();
    const searchUnique = page.getByRole('searchbox', { name: 'Find a unique' });
    await searchUnique.fill('nonexistent unique xyz');
    await page.getByText('No uniques match this search.').waitFor();
    assert.equal(await page.locator('#theory-unique-card').count(), 0, 'stale item after empty search');
    await searchUnique.fill('Quill Rain');
    await page.locator('#theory-unique-card').getByText('Quill Rain', { exact: true }).first().waitFor();
    await searchUnique.press('ArrowDown');
    assert.equal(await page.locator('.unique-list button:focus').count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'unique picker overflow');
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
    const draft = page.getByRole('region', { name: 'Wild draft' });
    const openDraft = async () => {
      await button('New board').press('Enter');
      await page.getByRole('menuitem', { name: 'Wild Draft' }).press('Enter');
      await draft.waitFor();
    };
    await openDraft();
    const recent = draft.getByRole('button', { name: 'Recent deals' });
    const initialSeed = await draft.getByLabel('Draft seed or code').inputValue();
    assert.ok(await recent.isDisabled());
    await button('Lock Active skill').press('Enter');
    await page.keyboard.press('r');
    await draft.getByRole('status').filter({ hasText: 'New cards dealt' }).waitFor();
    const secondSeed = await draft.getByLabel('Draft seed or code').inputValue();
    await button('Unlock Active skill').press('Enter');
    await recent.press('Enter');
    const restore = draft.getByRole('button', { name: /^Restore deal 1,/ });
    await restore.press('Enter');
    assert.equal(await draft.getByLabel('Draft seed or code').inputValue(), initialSeed);
    assert.ok(await recent.evaluate(el => document.activeElement === el));
    await button('Unlock Active skill').waitFor();
    await recent.press('Enter');
    await restore.press('Enter');
    assert.equal(await draft.getByLabel('Draft seed or code').inputValue(), secondSeed);
    await button('Lock Active skill').waitFor();
    await recent.press('Enter');
    await page.keyboard.press('Escape');
    assert.equal(await recent.getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Escape');
    await draft.waitFor({ state: 'hidden' });
    await openDraft();
    const code = draft.getByLabel('Draft seed or code');
    const apply = async (value) => {
      await code.fill(value);
      await code.press('Enter');
    };
    // A held support's original note must not establish a connection to a different skill.
    await apply('wild1:' + JSON.stringify({
      seed: 'ember',
      locks: {
        skill: { kind: 'skill', title: 'Incorrect ticket title', sourceId: 'Metadata/Items/Gems/SkillGemSunder' },
        support: {
          kind: 'support', title: 'Zenith II', sourceId: 'Metadata/Items/Gem/SupportGemZenithTwo',
          note: 'Pinned source type rules allow pairing with Hexblast.',
        },
      },
    }));
    const support = draft.getByRole('article', { name: 'Support gem: Zenith II' });
    await draft.getByRole('heading', { name: 'Sunder', exact: true }).waitFor();
    await support.getByText('Pairing unverified').waitFor();
    await support.locator('summary').press('Enter');
    await support.getByText('Original card note').waitFor();
    await draft.getByText('4 cards · 2 connections').waitFor();
    await apply('wild1:{invalid');
    assert.equal(await code.getAttribute('aria-invalid'), 'true');
    await draft.getByRole('alert').waitFor();
    await button('Unlock Active skill').press('r');
    await draft.getByRole('status').filter({ hasText: 'New cards dealt' }).waitFor();
    assert.equal(await code.getAttribute('aria-invalid'), 'false');
    await draft.getByRole('article', { name: 'Active skill: Sunder' }).getByText('Gem level').waitFor();
    await support.getByText('Pairing unverified').waitFor();
    assert.deepEqual(await saved(), before, 'Draft previews must leave the character and Lab alone');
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
