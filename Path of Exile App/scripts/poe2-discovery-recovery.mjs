/** Fault injection and navigation exercise through the local production shell. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

export async function recoveryJourney({ browser, origin, dir, buildKey, build, errors }) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const ui = page.locator('.tc');
  const modal = page.getByRole('dialog');
  const button = (name, root = ui) => root.getByRole('button', { name, exact: true });
  const question = ui.getByRole('combobox', { name: 'Search mechanics or ask a build question' });
  const title = ui.locator('.tc-summary h2');
  const capture = async (name) =>
    page.screenshot({ path: resolve(dir, 'ink-1366-' + name + '.png'), animations: 'disabled' });
  const verify = async (label) => {
    assert.equal(
      await page.evaluate((key) => localStorage.getItem(key), buildKey),
      build,
      'Active build · ' + label,
    );
    console.log('Passed', label);
  };
  const choose = async (name) => {
    await question.fill(name);
    await ui.getByRole('option').filter({ hasText: name }).first().waitFor();
    await question.press('ArrowDown');
    await question.press('Enter');
  };
  const augments = '/poe2/augments/index.json';
  const skills = '/poe2/skills/data.json';
  const local = new Set([
    skills,
    augments,
    '/poe2/items/items.json',
    '/poe2/theory/index.json',
    '/poe2/tree/tree.json',
    '/poe2/character/classes.json',
  ]);
  const reads = {};
  const gate = Promise.withResolvers();
  let inject = true,
    failures = 0;
  const log = (msg) => {
    errors.push('Recovery · ' + msg);
    console.error(msg);
  };
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (!url.startsWith(origin + '/')) {
      log('External request ' + url);
      return route.abort();
    }
    const path = new URL(url).pathname;
    if (!local.has(path)) return route.continue();
    const count = (reads[path] = (reads[path] ?? 0) + 1);
    if (inject && count === 1) {
      if (path === skills) await gate.promise;
      return route.fulfill({ json: {} });
    }
    if (inject && path === augments && count === 2) {
      failures++;
      return route.fulfill({ status: 503, body: 'Injected failure' });
    }
    return route.continue();
  });
  await page.addInitScript(
    ({ build, buildKey }) => {
      if (localStorage.getItem(buildKey) === null) localStorage.setItem(buildKey, build);
      localStorage.setItem('poe-companion.interface.v1', 'ink');
    },
    { build, buildKey },
  );
  page.on('pageerror', (error) => log(error.stack ?? error.message));
  page.on('response', (r) => {
    if (
      r.status() >= 400 &&
      !(r.status() === 503 && r.url() === origin + augments && failures === 1)
    )
      log(r.status() + ' ' + r.url());
  });
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    if (
      m.location().url === origin + augments &&
      failures === 1 &&
      /Failed to load resource.*503/.test(m.text())
    )
      return;
    log(m.text().slice(0, 300));
  });
  try {
    await page.goto(origin + '/?screen=theorycrafting', { waitUntil: 'domcontentloaded' });
    await button('Discover', page).click();
    await page.getByText(/Loading local PoE2 references/).waitFor();
    await button('Skill first', page).click();
    await button('Discover', page).click();
    gate.resolve();
    await page.getByRole('alert').filter({ hasText: 'No mechanics could be indexed' }).waitFor();
    await capture('empty');
    await button('Retry discovery', page).click();
    await question.waitFor();
    await ui.getByText(/Partial index.*augments/i).waitFor();
    assert.equal(failures, 1);
    await choose('Voltaxic Rift');
    await title.filter({ hasText: /Chaos/ }).waitFor();
    await capture('partial');
    inject = false;
    await button('Retry sources').click();
    await ui.getByText(/Partial index/i).waitFor({ state: 'hidden' });
    await title.filter({ hasText: /Chaos/ }).waitFor();
    assert.equal(reads[augments], 3);
    for (const path of local)
      if (path !== augments) assert.equal(reads[path], 2, path + ' coalescing');
    await verify('delayed use, empty data, partial data, exact retry and retained question');

    await button('Inspect source · Beyond Reach').click();
    await button('Item library', modal).click();
    await page.locator('.app-shell[data-route="items"]').waitFor();
    await page
      .locator('[data-page="items"]')
      .getByText('Beyond Reach', { exact: true })
      .first()
      .waitFor();
    await page.goBack();
    await title.filter({ hasText: /Chaos/ }).waitFor();
    await verify('source return and screen query alias');
    await ui.getByRole('button', { name: /^Show proof/ }).click();
    await button('What if removed?').click();
    await title.filter({ hasText: /Without Yoke of Suffering/ }).waitFor();
    assert.match(
      await ui.locator('.tc-summary').innerText(),
      /Conditional paths lost.*Enemy damage taken/,
    );
    assert.match(await ui.locator('.tc-summary').innerText(), /Still available.*Shock chance/);
    assert.equal(await button('Try this idea').count(), 0);
    await capture('remove');
    await button('Undo last query change').click();
    await title.filter({ hasText: /Chaos/ }).waitFor();
    await choose('Pillar of the Caged God');
    await ui.locator('.tc-no-result').waitFor();
    assert.match(await ui.locator('.tc-no-result').innerText(), /slot|weapon|hand|bow|staff/i);
    await capture('conflict');
    await button('Clear').click();
    await question.fill('zzz unmatched source zzz');
    await ui.getByText('No source matches.', { exact: false }).waitFor();
    await question.press('Escape');
    await verify('recomputed removal, undo, no-match recovery and weapon conflict');

    await choose('of the Brute');
    await button('Inspect of the Brute').click();
    const eligibility = modal.getByRole('region', { name: 'Modifier eligibility' });
    const pickBase = async (name, suffix) => {
      await eligibility.getByRole('searchbox').fill(name);
      const select = eligibility.locator('select[aria-label="Base for modifier"]');
      const id = await select
        .locator('option')
        .filter({ hasText: new RegExp('^' + name + ' · ') })
        .first()
        .getAttribute('value');
      assert.ok(id?.endsWith(suffix), name);
      await select.selectOption(id);
    };
    await pickBase('Crude Bow', 'FourBow1');
    await eligibility.getByText('No match · Crude Bow').waitFor();
    await pickBase('Shortsword', 'FourOneHandSword1');
    await eligibility.getByText('Check the item level · Shortsword').waitFor();
    await eligibility.getByRole('spinbutton').fill('1');
    await eligibility.getByText('Pool and level match · Shortsword').waitFor();
    await capture('affix');
    await button('Explore this base and modifier', modal).click();
    await ui.locator('.tc-pins').filter({ hasText: 'Shortsword' }).waitFor();
    await title.waitFor();
    await verify('base-specific affix and item level');

    await page.goto(origin + '/#catalog');
    await page.locator('.app-shell[data-route="items"]').waitFor();
    await page.keyboard.press('Control+k');
    const palette = modal.getByLabel('Search offline catalog');
    await palette.fill('Discover build ideas');
    await modal
      .locator('.discovery-hit')
      .filter({ hasText: 'Discover build ideas' })
      .first()
      .waitFor();
    await palette.press('Enter');
    await question.waitFor();
    if (await button('Clear').isVisible()) await button('Clear').click();
    await button('Find ideas').click();
    await button('Cancel search').waitFor();
    await choose('Yoke of Suffering');
    await title.filter({ hasText: /Chaos/ }).waitFor();
    await button('Clear').click();
    await choose('Cyclone');
    await title.filter({ hasText: /Eruption/i }).waitFor();
    await ui.locator('.tc-progress').waitFor({ state: 'hidden' });
    assert.doesNotMatch(await ui.locator('.tc-pins').innerText(), /Yoke/);
    await verify('catalog alias, command palette and fast switching during a scan');
  } catch (error) {
    console.error('Source reads', reads);
    console.error((await page.locator('body').innerText()).slice(-1250));
    await capture('recovery-failure').catch(() => {});
    throw error;
  } finally {
    gate.resolve();
    await context.close();
  }
}
