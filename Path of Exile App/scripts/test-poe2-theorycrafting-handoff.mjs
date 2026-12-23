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
    const active = page.getByLabel('Active skill gem', { exact: true });
    await page.goto(origin + '/#skills');
    await page.evaluate(({ key, groups }) => localStorage.setItem(key, JSON.stringify({
      level: 60, className: 'Sorceress', weaponSet: 1, poe2Skills: groups,
    })), { key, groups: [fire, other, howl] });
    await page.reload();
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    const working = await read(key);
    await section('Theorycrafting').click();
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).waitFor();
    assert.equal(await active.inputValue(), fireball);
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).click();
    await page.waitForURL('**/#skills');
    assert.deepEqual(await readGroups(), [fire, other, howl]);
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    await section('Theorycrafting').click();
    const supports = page.getByRole('region', { name: 'Recommended supports', exact: true });
    await supports.getByText('Fire Attunement', { exact: true }).waitFor();
    await supports.getByRole('button', { name: 'Add and inspect in Skills · Fire Attunement', exact: true }).click();
    await page.waitForURL('**/#skills');
    const expected = {
      ...fire, supports: [controlled, fireAttunement],
      supportMetadata: { ...fire.supportMetadata, [fireAttunement]: { socket: 1 } },
    };
    assert.deepEqual(await readGroups(), [expected, other, howl]);
    await sockets.nth(0).getByText('Fire Attunement').waitFor();
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    const updatedWorking = await read(key);
    await page.reload();
    await sockets.nth(0).getByText('Fire Attunement').waitFor();
    await sockets.nth(3).getByText('Controlled Destruction').waitFor();
    assert.equal(await read(key), updatedWorking);
    assert.notEqual(updatedWorking, working);

    await section('Theorycrafting').click();
    await page.getByRole('button', { name: 'Mechanic first', exact: true }).click();
    await page.getByRole('button', { name: 'Seed variant with Arctic Howl', exact: true }).click();
    const lab = JSON.parse(await read(labKey));
    const variant = lab.variants.at(-1).build;
    assert.deepEqual(variant.poe2Skills, [
      { ...expected, selected: false }, other, { ...howl, selected: true },
    ]);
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
    await page.evaluate(({ key, fullBuild }) => localStorage.setItem(key, fullBuild), { key, fullBuild });
    await page.reload();
    await page.getByRole('button', { name: 'Use in Skills', exact: true }).waitFor();
    await active.selectOption('Metadata/Items/Gems/SkillGemFrostbolt', { force: true });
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
