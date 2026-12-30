/** Run after a production build. All data, profiles and captures are disposable. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeItemInstance } from '../renderer/src/features/poe2/items-model.ts';
import { mkdir, mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { discoveryJourney } from './poe2-discovery-journeys.mjs';
import { recoveryJourney } from './poe2-discovery-recovery.mjs';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = resolve(process.env.POE_QA_ARTIFACT_DIR || '.validation', 'discovery-' + Date.now());
await mkdir(dir, { recursive: true });
const marketDir = await mkdtemp(resolve(dir, 'market-'));
process.env.POE_MARKET_DIR = marketDir;
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const buildKey = 'poe-companion.poe2.build.v1';
const build = JSON.stringify({
  className: 'Ranger',
  level: 80,
  weaponSet: 1,
  notes: 'Unchanged',
  poe2Skills: [],
  qa: 'isolated',
});
const { uniques } = JSON.parse(await readFile('renderer/public/poe2/items/items.json', 'utf8'));
const unique = id => makeItemInstance(uniques.find(item => item.id === id));
const errors = [];
let browser;
const smoke = process.argv.includes('--smoke');
const journey = process.argv.includes('--journey');
const recovery = process.argv.includes('--recovery');
const adviceOnly = process.argv.includes('--advice');
const historyOnly = process.argv.includes('--history');
const frames =
  recovery || adviceOnly || historyOnly
    ? []
    : journey
      ? [[1440, 960, 'carbon']]
      : smoke
        ? [
            [1440, 960, 'carbon'],
            [390, 844, 'ink'],
          ]
        : ['carbon', 'ink'].flatMap((theme) => [
            [1440, 960, theme],
            [1366, 768, theme],
            [768, 1024, theme],
            [390, 844, theme],
          ]);

// Sample the real composited surface under each label, including the Carbon
// gradient. Removing text paint for this one screenshot avoids sampling glyphs.
async function resultContrast(page, tag) {
  const pixels = await page.screenshot({
    style: '.tc-summary, .tc-summary * { -webkit-text-fill-color: transparent !important; }',
    scale: 'css',
  });
  const samples = await page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (value) => value.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const surface = document.createElement('canvas');
    surface.width = image.width;
    surface.height = image.height;
    const ctx = surface.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    image.close();
    function luminance(x, y) {
      const [r, g, b] = Array.from(ctx.getImageData(x, y, 1, 1).data).map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const summary = document.querySelector('.tc-summary');
    return [
      '.tc-eyebrow',
      '.tc-status',
      'h2',
      'p',
      '.tc-piece-line strong',
      '.tc-caveat span',
      '.tc-primary button',
    ].map((selector) => {
      const label = summary.querySelector(selector);
      const rect = label.getBoundingClientRect();
      const x = Math.floor(rect.x + rect.width / 2);
      const y = Math.floor(rect.y + rect.height / 2);
      if (!rect.width || x < 0 || x >= surface.width || y < 0 || y >= surface.height)
        throw Error('Expected first result in the viewport: ' + selector);
      const bg = luminance(x, y);
      ctx.fillStyle = getComputedStyle(label).color;
      ctx.fillRect(x, y, 1, 1);
      const fg = luminance(x, y);
      return [selector, (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)];
    });
  }, pixels.toString('base64'));
  for (const [label, ratio] of samples)
    assert.ok(ratio >= 4.5, tag + ' ' + label + ' contrast ' + ratio);
  console.log(
    tag,
    'minimum result contrast',
    Math.min(...samples.map(([, ratio]) => ratio)).toFixed(2),
  );
}

async function frame(width, height, theme) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const tag = theme + '-' + width;
  const capture = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: resolve(dir, tag + '-' + name + '.png'),
      animations: 'disabled',
    });
  };
  const log = (item) => {
    errors.push(tag + ' · ' + item);
    console.error(item);
  };
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(origin + '/')) {
      log('External request ' + url);
      return route.abort();
    }
    return route.continue();
  });
  page.on('pageerror', (err) => log(err.stack ?? err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') log(msg.text().slice(0, 350));
  });
  page.on('response', (response) => {
    if (response.status() >= 400) log(response.status() + ' ' + response.url());
  });
  await page.addInitScript(
    ({ buildKey, build, theme }) => {
      if (localStorage.getItem(buildKey) === null) localStorage.setItem(buildKey, build);
      localStorage.setItem('poe-companion.interface.v1', theme);
    },
    { buildKey, build, theme },
  );
  const button = (name, root = page) => root.getByRole('button', { name, exact: true });
  const ui = page.locator('.tc');
  const search = ui.getByRole('combobox', { name: 'Search mechanics or ask a build question' });
  const heading = ui.locator('.tc-summary h2');
  const dismiss = async () => {
    await button('Close dialog', page.getByRole('dialog')).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
  };
  const pick = async (value) => {
    await search.fill(value);
    await ui
      .getByRole('option', { name: new RegExp(value, 'i') })
      .first()
      .waitFor();
    await search.press('ArrowDown');
    await search.press('Enter');
    await heading.waitFor();
  };
  const read = () => page.evaluate((key) => localStorage.getItem(key), buildKey);
  const overflow = async () => {
    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - window.innerWidth,
      inside: [
        ...document.querySelectorAll(
          '.tc,.tc-entry,.tc-result,.tc-summary,.tc-dialog,.tc-sheet-body,.tc-proof,.tc-branches',
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.scrollWidth - e.clientWidth]),
    }));
    assert.deepEqual(overflow, { page: 0, inside: [] }, tag + ' layout');
  };
  try {
    await page.goto(origin + '/#theorycrafting');
    const start = performance.now();
    await button('Discover').click();
    await search.waitFor();
    console.log(tag, 'ready', Math.round(performance.now() - start) + 'ms');
    await page.locator('.tc-starters button').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-interface'), theme);
    await capture('landing');
    await overflow();
    if (width === 1440) {
      // Exercise the desktop controls while the viewport changes. Waiting for
      // a rerender here would miss the first frame of horizontal overflow.
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page
        .getByRole('button', { name: 'Split view', exact: true })
        .waitFor({ state: 'detached' });
      await overflow();
      await page.setViewportSize({ width, height });
      await page.getByRole('button', { name: 'Split view', exact: true }).waitFor();
    }
    const before = performance.now();
    await pick('Voltaxic Rift');
    console.log(
      tag,
      'first idea',
      Math.round(performance.now() - before) + 'ms',
      await heading.innerText(),
    );
    assert.match(await heading.innerText(), /chaos/i);
    assert.match(await ui.locator('.tc-summary').innerText(), /Beyond Reach/i);
    assert.match(await ui.locator('.tc-summary').innerText(), /Yoke of Suffering/);
    await capture('bow');
    await overflow();
    await resultContrast(page, tag);
    if (width === 768) {
      const key = page.locator('.utility-bar .utility-search kbd');
      assert.equal(
        await key.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getClientRects().length;
        }),
        1,
        'The tablet search shortcut must fit on one line.',
      );
    }
    console.log('first branches', await ui.locator('.tc-branch strong').allTextContents());
    await button('Try this idea', ui).click();
    await page.getByRole('region', { name: 'Candidate plan preview' }).waitFor();
    await capture('trial');
    await overflow();
    if (width === 390) {
      const review = page.locator('.tc-review-setup');
      const position = await review.boundingBox();
      assert.ok(
        position && position.y >= 0 && position.y + position.height <= height,
        'Readiness must be visible on opening a phone trial',
      );
      await review.click();
      assert.equal(await page.locator('.poe2-plan-setup').getAttribute('open'), '');
      await capture('setup');
    }
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await button('Supports', ui).click();
    await page.getByRole('dialog').waitFor();
    await capture('supports');
    if (width === 390) {
      const modal = page.getByRole('dialog');
      await modal.locator('select[aria-label="Support results"]').selectOption('pairs', { force: true });
      await modal.locator('.ca-pair-effects').last().evaluate(node => node.scrollIntoView({ block: 'start' }));
      const controls = await modal.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const close = el.querySelector('.dialog-dismiss').getBoundingClientRect();
        const title = el.querySelector('.dialog-header').getBoundingClientRect();
        return {
          scroll: el.querySelector('.tc-sheet-body').scrollTop,
          pinned: close.top >= rect.top && close.bottom <= title.bottom && title.top >= rect.top,
        };
      });
      assert.ok(controls.scroll > 0 && controls.pinned, 'Keep the trial title and Close visible');
      await capture('pair');
      await overflow();
    }
    await dismiss();
    await button('Inspect source · Beyond Reach', ui).click();
    await page.locator('.tc-clauses').waitFor();
    await capture('source');
    await dismiss();
    await button('Compare', ui).click();
    await page.locator('.tc-pair').waitFor();
    await capture('compare');
    await dismiss();
    if (width <= 768) {
      const modal = page.getByRole('dialog');
      await button('Save', ui).click();
      await modal
        .locator('#concept-name')
        .fill('Shock, Freeze and Electrocute with Chaos damage · keep the overlap on one target');
      await button('Save as new concept', modal).click();
      await button('Load query', modal).waitFor();
      await modal
        .locator('textarea')
        .fill('Check ailment duration after adding Yoke of Suffering.');
      await button('Save notes', modal).click();
      await overflow();
      await capture('library');
      await dismiss();
      await ui
        .locator('.tc-result summary')
        .filter({ hasText: 'Requirements and tradeoffs' })
        .click();
      await ui.locator('.tc-needed').first().scrollIntoViewIfNeeded();
      await capture('conditions');
      await overflow();
      if (width === 390) {
        await button('Clear', ui).click();
        const chooser = ui.locator('.tc-outcome-chooser select');
        const position = await ui.locator('.tc-outcome-chooser').boundingBox();
        assert.ok(
          position && position.y + position.height < height,
          'Phone outcome chooser must be above the fold',
        );
        await chooser.selectOption('trigger:fire');
        await heading.waitFor();
        assert.match(await heading.innerText(), /Trigger.*Fire/i);
        await capture('outcome');
        await overflow();
      }
    }
    assert.equal(await read(), build);
    if (!smoke && theme === 'carbon' && width === 1440)
      await discoveryJourney({
        page,
        ui,
        search,
        heading,
        button,
        capture,
        dismiss,
        pick,
        read,
        build,
        buildKey,
        overflow,
      });
    // Exercise a protected rule with the exact current variants, without modifying the trial build.
    const conflict = JSON.stringify({
      className: 'Ranger', level: 80, weaponSet: 1,
      equipment: { amulet: unique('unique:270') },
      weaponSets: { 1: { 'main-hand': unique('unique:345'), 'off-hand': unique('unique:254') } },
      poe2Skills: [{ weaponSet: 1, enabled: true, selected: true, name: 'Fireball',
        skillId: 'Metadata/Items/Gem/SkillGemFireball', supports: ['Metadata/Items/Gems/SupportGemElementalFocus'] }],
    });
    await page.evaluate(({buildKey, conflict}) => localStorage.setItem(buildKey, conflict), { buildKey, conflict });
    await page.evaluate(() => sessionStorage.setItem('poe-companion.active-variant.v1.poe2', 'working'));
    await page.goto(origin + '/#theorycrafting');
    await page.reload();
    await button('Discover').click();
    await search.waitFor();
    await pick('Voltaxic Rift');
    await button('Protect this interaction', ui).click();
    const checks = ui.getByRole('region', { name: 'Protected interactions' });
    await checks.getByText(/Elemental Focus linked to Fireball prevents elemental ailments/).waitFor();
    await checks.scrollIntoViewIfNeeded();
    await capture('conflict');
    await button('Test removing Elemental Focus', checks).press('Enter');
    const trial = checks.locator('aside');
    await trial.getByText(/Application, threshold and target overlap are unconfirmed/i).waitFor();
    await trial.scrollIntoViewIfNeeded();
    await capture('removed-focus');
    await button('Test restoring current sources', checks).click();
    assert.match(await trial.innerText(), /Elemental Focus linked to Fireball prevents/);
    assert.equal(await read(), conflict);
    console.log('Passed', tag);
  } catch (error) {
    await capture('failure').catch(() => {});
    console.error((await page.locator('body').innerText()).slice(-1900));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const options of frames) await frame(...options);
  const all = !smoke && !journey && !adviceOnly && !recovery && !historyOnly;
  if (all || recovery) await recoveryJourney({ browser, origin, dir, buildKey, build, errors });
  if (all || historyOnly) {
    const { historyJourney } = await import('./poe2-discovery-history.mjs');
    await historyJourney({ browser, origin, dir, buildKey, build, errors });
  }
  if (all || adviceOnly) {
    const { adviceJourney } = await import('./poe2-discovery-advice.mjs');
    await adviceJourney({ browser, origin, dir, buildKey, errors });
  }
  assert.deepEqual(errors, []);
  const checked = [
    frames.length && frames.length + ' layout' + (frames.length === 1 ? '' : 's'),
    (all || journey) && 'discovery journey',
    (all || recovery) && 'recovery',
    (all || adviceOnly) && 'Advisor workflows',
    (all || historyOnly) && 'catalog replay',
  ].filter(Boolean);
  console.log('Verified discovery in isolated Edge · ' + checked.join(', ') + '.');
} finally {
  await browser?.close();
  server.close();
  // The shared price status control initializes SQLite even when offline.
  for (const suffix of ['', '-wal', '-shm']) {
    await rm(resolve(marketDir, 'market.sqlite' + suffix), { force: true });
  }
  await rmdir(marketDir);
}
