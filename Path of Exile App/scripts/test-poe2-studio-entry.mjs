import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = JSON.parse(await readFile(new URL(
  '../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url,
), 'utf8'));
const payload = JSON.stringify({
  format: 'poe-companion-build', formatVersion: 1, game: 'poe2', schemaVersion: 1,
  snapshotVersion: 'poe2-1.0.0-hotfix9', patch: '1.0.0 Hotfix 9', build,
});
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const focused = el => el === document.activeElement;

// Hold only the next export's final stream close, after native compression has run.
async function pauseNextExport(page) {
  await page.evaluate(() => {
    const Native = window.CompressionStream;
    window.CompressionStream = class {
      constructor(format) {
        window.CompressionStream = Native;
        const stream = new Native(format);
        this.writable = stream.writable;
        this.readable = stream.readable.pipeThrough(new TransformStream({
          flush: () => new Promise(resolve => { window.releaseCompression = resolve; }),
        }));
      }
    };
  });
}

let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  await page.goto(origin + '/#studio');
  const studio = page.locator('.build-studio');
  const workflow = studio.getByRole('group', { name: 'Start a Studio workflow' });
  const monk = button(studio.getByRole('group', { name: 'Starting class' }), 'Monk');
  const choices = studio.getByRole('group', { name: 'Starting skill' });
  const preview = studio.getByRole('region', { name: 'Starter loadout' });
  await button(choices, 'Boneshatter').press('Enter');
  await preview.getByText(/Requires a Heavy Stun/).waitFor();
  await preview.locator('summary').press('Enter');
  assert.match(await preview.innerText(), /Endurance Charge/);
  await button(choices, 'Blank').press('Enter');
  assert.equal(await preview.locator('img').count(), 0);
  await monk.press('Enter');
  assert.equal(await preview.locator('img').count(), 2);
  const name = studio.getByLabel('Build name', { exact: true });
  await name.fill('Unfinished Monk');
  const saved = () => page.evaluate(() => ({
    working: localStorage.getItem('poe-companion.poe2.build.v1'),
    variants: localStorage.getItem('poe-companion.poe2.lab.v1'),
  }));
  const before = await saved();
  await page.route(origin + '/poe2/skills/data.json', route =>
    route.fulfill({ status: 503, body: 'Unavailable' }), { times: 1 });
  await button(workflow, 'Import my character').press('Enter');
  await studio.getByRole('alert').filter({ hasText: '503' }).waitFor();
  await button(studio, 'Retry catalog').press('Enter');
  const paste = studio.getByLabel('Guidance JSON, XML or local code');
  await paste.waitFor();
  assert.ok(await studio.locator('.studio-import details > summary').first().evaluate(focused));
  await paste.fill(payload);
  await button(studio, 'Review import').press('Enter');
  const review = studio.getByRole('region', { name: 'Review imported build' });
  await review.waitFor();
  await button(workflow, 'Start fresh').press('Enter');
  await monk.and(page.locator(':focus')).waitFor();
  assert.equal(await name.inputValue(), 'Unfinished Monk');
  await button(workflow, 'Import my character').press('Enter');
  await review.waitFor();
  assert.equal(await paste.inputValue(), payload);
  assert.deepEqual(await saved(), before, 'Reviewing an import must not apply it');

  await button(workflow, 'Compare with a guide').press('Enter');
  await studio.getByRole('region', { name: 'My character and guide stage' }).waitFor();
  assert.ok(await button(studio, 'Target').evaluate(focused));
  await button(studio, 'Planning').press('Enter');
  await page.getByRole('menuitem', { name: 'Guide', exact: true }).press('Enter');
  const index = studio.getByRole('navigation', { name: 'Jump to section' });
  await button(index, 'Skill gems').press('Enter');
  assert.ok(await studio.getByRole('region', { name: 'Skill gems', exact: true }).evaluate(focused));
  await button(studio, 'Back to top').press('Enter');
  assert.ok(await button(studio, 'Preview').evaluate(focused));

  const newBuild = button(studio, 'New build');
  async function switchCharacter(title) {
    await button(studio, 'Overview').press('Enter');
    await studio.locator('.studio-list button').filter({ hasText: title }).press('Enter');
    await studio.locator('.studio-hero-content').getByText(title).waitFor();
    await newBuild.press('Enter');
    await paste.waitFor();
  }

  await newBuild.press('Enter');
  await button(workflow, 'Start fresh').press('Enter');
  await button(studio, 'Create build').press('Enter');
  await studio.locator('.studio-hero-content').getByText('Unfinished Monk').waitFor();
  const library = studio.getByRole('region', { name: 'My builds' });
  const findBuild = library.getByRole('searchbox', { name: 'Filter my builds' });
  const activeSkill = await library.locator('[aria-pressed=true] .studio-build-gem').innerText();
  const savedBeforeFilter = await saved();
  await findBuild.fill('monk ' + activeSkill);
  assert.equal(await library.locator('.studio-list button').count(), 1);
  await findBuild.fill('qqq unmatched');
  await button(library, 'Clear search').press('Enter');
  assert.ok(await findBuild.evaluate(focused));
  assert.equal(await findBuild.inputValue(), '');
  assert.deepEqual(await saved(), savedBeforeFilter);
  await newBuild.press('Enter');
  await button(workflow, 'Import my character').press('Enter');
  assert.equal(await paste.inputValue(), payload, 'Changing characters preserves pasted text');
  const prepare = button(studio, 'Prepare PoB2 export');
  const xml = button(studio, 'Download XML');
  await prepare.press('Enter');
  await xml.waitFor();
  await button(workflow, 'Start fresh').press('Enter');
  await button(studio.getByRole('group', { name: 'Starting class' }), 'Warrior').press('Enter');
  await name.fill('Second Warrior');
  await button(studio, 'Create build').press('Enter');
  await studio.locator('.studio-hero-content').getByText('Second Warrior').waitFor();
  await newBuild.press('Enter');
  await button(workflow, 'Import my character').press('Enter');
  assert.equal(await xml.count(), 0, 'The Monk XML must not be offered for the Warrior');
  assert.equal(await button(studio, 'Download code').count(), 0);
  await prepare.press('Enter');
  const [download] = await Promise.all([page.waitForEvent('download'), xml.press('Enter')]);
  assert.match(await readFile(await download.path(), 'utf8'), /<Build className="Warrior"/);

  const fileText = JSON.stringify(JSON.parse(payload), null, 2);
  await studio.getByLabel('Local build, guidance or PoB2 file').setInputFiles({
    name: 'draft.json', mimeType: 'application/json', buffer: Buffer.from(fileText),
  });
  await page.waitForFunction(value => document.querySelector('.studio-import textarea')?.value === value, fileText);
  await button(studio, 'Prepare .build export').press('Enter');
  await button(studio, 'Download .build').waitFor();
  await switchCharacter('Unfinished Monk');
  assert.equal(await button(studio, 'Download .build').count(), 0);
  assert.equal(await paste.inputValue(), fileText, 'Changing characters preserves the loaded file');

  await pauseNextExport(page);
  await prepare.press('Enter');
  await page.waitForFunction(() => !!window.releaseCompression);
  await switchCharacter('Second Warrior');
  await page.evaluate(() => {
    window.releaseCompression();
    delete window.releaseCompression;
    // Let the stream finish and React paint any late result before checking the controls.
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await xml.count(), 0, 'A pending Monk export must not reappear for the Warrior');
  assert.equal(await button(studio, 'Download code').count(), 0);
  assert.equal(await paste.inputValue(), fileText);
  assert.deepEqual(errors, []);
  console.log('PASS Studio catalog retry, draft retention, import review, export isolation and guide navigation');
} finally {
  await browser?.close();
  server.close();
}
