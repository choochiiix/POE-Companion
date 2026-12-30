import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
await mkdir('.validation', { recursive: true });
process.env.POE_MARKET_DIR = await mkdtemp(resolve('.validation/theorycrafting-market-'));
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const key = 'poe-companion.poe2.build.v1';
const labKey = 'poe-companion.poe2.lab.v1';
const fireball = 'Metadata/Items/Gem/SkillGemFireball';
const controlled = 'Metadata/Items/Gems/SupportGemControlledDestruction';
const fireAttunement = 'Metadata/Items/Gems/SupportGemFireInfusion';
const arcticHowl = 'Metadata/Items/Gem/SkillGemWolfArcticHowl';
const tireless = 'Metadata/Items/Gem/SupportGemTireless';
const fire = {
  groupId: 'fire', skillId: fireball, name: 'Custom Fireball', level: 6, quality: 12,
  supports: [controlled], supportMetadata: {
    [controlled]: { socket: 4, level: 3, quality: 5, enabled: false, verified: false, statSetId: 'source-saved' },
  },
  selected: true, weaponSet: 1, enabled: false, skillDefinitionId: 'fireball',
  skillPart: 2, statSetId: 'saved-part', skillInfusion: 'fire',
};
const validFire = {
  groupId: 'valid-fire', skillId: fireball, name: 'Validated Fireball', level: 6, quality: 12,
  supports: [], selected: true, weaponSet: 1, enabled: true,
  skillDefinitionId: 'fireball', skillPart: 2, statSetId: 'FireballExplosionPlayer',
};
const other = {
  groupId: 'other-set', skillId: fireball, name: 'Other Fireball', level: 2,
  quality: 0, supports: [], selected: true, weaponSet: 2,
};
const howl = {
  groupId: 'howl', name: 'Custom Arctic Howl', skillId: arcticHowl, level: 5,
  quality: 7, supports: [tireless], supportMetadata: { [tireless]: { socket: 5, level: 2 } },
  selected: false, weaponSet: 1,
};
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 960 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });
    page.setDefaultTimeout(15000);
    const section = name => page.getByRole('navigation', { name: 'App sections' })
      .getByRole('button', { name, exact: true });
    const read = name => page.evaluate(name => localStorage.getItem(name), name);
    const readGroups = async () => JSON.parse(await read(key)).poe2Skills;
    const sockets = page.getByRole('region', { name: 'Support sockets' }).locator('.socket-rack button');
    const active = page.locator('.poe2-page[data-page="theorycrafting"] .theory-skill-banner h2');
    await page.goto(origin + '/#skills');
    await page.evaluate(({ key, groups }) => localStorage.setItem(key, JSON.stringify({
      level: 60, className: 'Sorceress', weaponSet: 1, poe2Skills: groups,
    })), { key, groups: [fire, other, howl] });
    await page.reload();
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    const working = await read(key);
    await section('Theorycrafting').click();
    await page.getByRole('button', { name: 'Current build', exact: true }).click();
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).waitFor();
    await active.waitFor({ state: 'visible' });
    assert.equal((await active.innerText()).trim(), 'Fireball');
    const sourcePicks = page.getByRole('navigation', { name: 'Skill research' })
      .getByRole('button', { name: 'Source picks', exact: true });
    await sourcePicks.click();
    await page.getByRole('heading', { name: 'Supports listed by the skill source' }).waitFor();
    assert.equal(await sourcePicks.getAttribute('aria-pressed'), 'true');
    const supports = page.getByRole('region', { name: 'Supports listed by the skill source', exact: true });
    await supports.getByText('Fire Attunement', { exact: true }).waitFor();
    const unavailableAdd = supports.getByRole('button', {
      name: 'Add and inspect in Skills · Fire Attunement', exact: true,
    });
    assert.equal(await unavailableAdd.isDisabled(), true,
      'Theorycrafting accepted the fixture with an unavailable Fireball source stat set');
    assert.ok((await supports.innerText()).includes('The selected grant or source stat set is unavailable.'),
      'Theorycrafting did not explain the unavailable imported Fireball source stat set');
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).click();
    await page.waitForURL('**/#skills');
    assert.equal(await read(key), working);
    assert.deepEqual(await readGroups(), [fire, other, howl]);
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();

    const positiveGroups = [{ ...fire, selected: false }, validFire, other, howl];
    await page.evaluate(({ key, groups }) => localStorage.setItem(key, JSON.stringify({
      level: 60, className: 'Sorceress', weaponSet: 1, poe2Skills: groups,
    })), { key, groups: positiveGroups });
    await page.reload();
    await page.getByRole('button', { name: 'Custom Fireball', exact: true }).click();
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    const importedSelectedGroups = [{ ...fire, selected: true }, { ...validFire, selected: false }, other, howl];
    assert.deepEqual(await readGroups(), importedSelectedGroups);
    await page.getByRole('button', { name: 'Validated Fireball', exact: true }).click();
    assert.deepEqual(await readGroups(), positiveGroups);
    const positiveWorking = await read(key);

    await section('Theorycrafting').click();
    await page.getByRole('button', { name: 'Current build', exact: true }).click();
    await sourcePicks.click();
    await page.getByRole('heading', { name: 'Supports listed by the skill source' }).waitFor();
    assert.equal(await sourcePicks.getAttribute('aria-pressed'), 'true');
    await supports.getByText('Fire Attunement', { exact: true }).waitFor();
    const fireAttunementButton = supports.getByRole('button', {
      name: 'Add and inspect in Skills · Fire Attunement', exact: true,
    });
    assert.equal(await fireAttunementButton.isEnabled(), true,
      'Valid Fireball part 2 should permit the source-listed Fire Attunement handoff');
    await fireAttunementButton.click();
    await page.waitForURL('**/#skills');
    const expectedValidFire = {
      ...validFire, supports: [fireAttunement],
      supportMetadata: { [fireAttunement]: {
        socket: 1, level: 1, quality: 0, statSetId: 'SupportAddedFireDamagePlayer',
      } },
    };
    const expectedGroups = [{ ...fire, selected: false }, expectedValidFire, other, howl];
    assert.deepEqual(await readGroups(), expectedGroups);
    await sockets.nth(0).getByText('Fire Attunement').waitFor();
    const updatedWorking = await read(key);
    await page.reload();
    await sockets.nth(0).getByText('Fire Attunement').waitFor();
    assert.equal(await read(key), updatedWorking);
    assert.notEqual(updatedWorking, working);
    assert.notEqual(updatedWorking, positiveWorking);
    await page.getByRole('button', { name: 'Custom Fireball', exact: true }).click();
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    assert.deepEqual(await readGroups(), [
      { ...fire, selected: true }, { ...expectedValidFire, selected: false }, other, howl,
    ]);
    await page.getByRole('button', { name: 'Validated Fireball', exact: true }).click();
    await sockets.nth(0).getByText('Fire Attunement').waitFor();
    assert.equal(await read(key), updatedWorking);

    await section('Theorycrafting').click();
    await page.getByRole('button', { name: 'Current build', exact: true }).click();
    await page.locator('.theory-skill-banner h2').filter({ hasText: 'Fireball' }).waitFor();
    const committedStrip = page.locator('.theory-linked-supports[aria-label="Current build supports"]');
    await committedStrip.getByText('1 / 5 supports', { exact: true }).waitFor();
    await committedStrip.locator('.theory-linked-copy strong', { hasText: 'Fire Attunement' }).waitFor();
    assert.match(await committedStrip.innerText(), /Compatible/,
      'Theorycrafting should show the committed support and its verified compatibility');
    const beforeExplore = await read(key);
    await committedStrip.getByRole('button', { name: 'Edit links', exact: true }).click();
    assert.equal(await read(key), beforeExplore,
      'Opening the support editor must not write the active build');
    await page.getByRole('navigation', { name: 'Skill research' })
      .getByRole('button', { name: 'Experiment', exact: true }).click();
    await page.locator('.trial-preview-label').getByText('Character preview', { exact: true }).waitFor();
    assert.match(await page.locator('.trial-preview-heading').innerText(), /saving creates a Lab variant/i);
    await page.getByRole('button', { name: 'Mechanic first', exact: true }).click();
    await page.getByRole('button', { name: 'Create experiment variant', exact: true }).click();
    const lab = JSON.parse(await read(labKey));
    const variant = lab.variants.at(-1).build;
    assert.deepEqual(variant.poe2Skills, expectedGroups);
    assert.equal(variant.poe2MechanicDraft.id, 'freeze');
    assert.equal(await read(key), updatedWorking);
    // A new group at the archive limit must report a visible no-op, not throw.
    const fullBuild = JSON.stringify({
      level: 60, className: 'Sorceress', weaponSet: 1,
      poe2Skills: Array.from({ length: 100 }, (_, index) => ({
        groupId: 'full-' + index, skillId: fireball, name: 'Fireball ' + index,
        level: 1, quality: 0, supports: [], selected: index === 0, weaponSet: 1,
      })),
    });
    await page.evaluate(({ key, fullBuild }) => {
      localStorage.setItem(key, fullBuild);
      sessionStorage.removeItem('poe-companion.active-variant.v1.poe2');
    }, { key, fullBuild });
    await page.reload();
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).waitFor();
    await page.getByRole('button', { name: /^Change skill, current / }).click();
    const chooser = page.getByRole('dialog', { name: 'Choose a skill' });
    const search = chooser.getByRole('searchbox', { name: 'Search theorycrafting skills' });
    await search.fill('Frostbolt');
    const frostboltChoice = chooser.locator('.theory-skill-tile[aria-label^="Choose Frostbolt"]').first();
    await frostboltChoice.waitFor({ state: 'visible' });
    await frostboltChoice.click();
    await page.waitForFunction(() => document.querySelector(
      '.poe2-page[data-page="theorycrafting"] .theory-skill-banner h2',
    )?.textContent?.trim() === 'Frostbolt');
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Skill group limit reached (100).' }).waitFor();
    assert.equal(await read(key), fullBuild);

    assert.deepEqual(errors, []);
    await context.close();
    console.log('Theorycrafting handoff passed at', width);
  }
} finally {
  await browser?.close();
  server.close();
}
