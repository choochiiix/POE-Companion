/** An isolated, explicitly synthetic update. Never write a source snapshot
 * or change an installed catalog to exercise the historical comparison UI. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';

export async function historyJourney({ browser, origin, dir, buildKey, build, errors }) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 800 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const ui = page.locator('.tc');
  const modal = page.getByRole('dialog');
  const button = (name, root = ui) => root.getByRole('button', { name, exact: true });
  const capture = async (name) =>
    page.screenshot({ path: resolve(dir, 'carbon-1366-' + name + '.png'), animations: 'disabled' });
  const open = async () => {
    await page.goto(origin + '/#theorycrafting');
    await button('Discover', page).click();
    await ui.locator('.tc-starters button').first().waitFor();
  };
  const snapshot = () =>
    page.evaluate(
      (k) => [localStorage.getItem(k), localStorage.getItem('poe-companion.poe2.concepts.v1')],
      buildKey,
    );
  let changed = false;
  const log = (s) => {
    errors.push('History · ' + s);
    console.error(s);
  };
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (!url.startsWith(origin + '/')) {
      log('External request ' + url);
      return route.abort();
    }
    if (changed && new URL(url).pathname === '/poe2/items/items.json') {
      const items = JSON.parse(
        await readFile(
          new URL('../renderer/public/poe2/items/items.json', import.meta.url),
          'utf8',
        ),
      );
      const sourceCount = items.uniques.length;
      items.uniques = items.uniques.filter((row) => row.name !== 'Yoke of Suffering');
      assert.ok(items.uniques.length < sourceCount);
      return route.fulfill({ json: items });
    }
    await route.continue();
  });
  page.on('pageerror', (e) => log(e.stack ?? e.message));
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) log(msg.text().slice(0, 350));
  });
  page.on('response', (r) => {
    if (r.status() >= 400) log(r.status() + ' ' + r.url());
  });
  await page.addInitScript(
    ({ buildKey, build }) => {
      if (localStorage.getItem(buildKey) === null) localStorage.setItem(buildKey, build);
    },
    { buildKey, build },
  );
  try {
    await open();
    await ui.locator('.tc-starters button').filter({ hasText: 'Voltaxic Rift' }).click();
    await ui.locator('.tc-summary').filter({ hasText: 'Yoke of Suffering' }).waitFor();
    await button('Save').click();
    await modal.locator('#concept-name').fill('Ailment route');
    await button('Save as new concept', modal).click();
    await button('Load query', modal).waitFor();
    const stored = await snapshot();
    assert.equal(stored[0], build);
    await button('Catalog changes', modal).click();
    await modal.getByText('No earlier snapshot is available.').waitFor();
    await button('Keep current catalog', modal).click();
    await modal.getByText('Catalog baseline saved on this device.').waitFor();
    await capture('baseline');
    await page.reload();
    await button('Discover', page).click();
    await button('Catalog changes').click();
    await modal.getByText('Baseline matches this catalog').waitFor();
    await button('Compare records', modal).click();
    await button('Cancel check', modal).click();
    await modal.getByText(/Cancelled.*unchanged/).waitFor();
    assert.deepEqual(await snapshot(), stored);
    changed = true;
    await page.reload();
    await button('Discover', page).click();
    await button('Catalog changes').click();
    await modal.getByText('Earlier baseline available').waitFor();
    await button('Compare records', modal).click();
    await modal
      .locator('.tc-diff summary')
      .filter({ hasText: /Yoke of Suffering.*removed/i })
      .first()
      .waitFor();
    await modal
      .locator('select[aria-label="Choose a query to replay"]')
      .selectOption({ label: 'Ailment route' });
    await button('Replay both', modal).click();
    await modal.locator('.tc-diff-paths summary').filter({ hasText: 'No longer found' }).waitFor();
    await modal
      .locator('.tc-diff-paths summary')
      .filter({ hasText: 'New in these results' })
      .waitFor();
    assert.equal(
      await modal.locator('.tc-diff-paths summary').filter({ hasText: 'New connections' }).count(),
      0,
    );
    assert.match(await modal.locator('.tc-replayed').innerText(), /Yoke of Suffering/);
    await capture('changed-fixture');
    assert.deepEqual(await snapshot(), stored);
    console.log(
      'Verified on-device catalog snapshot, reload, cancellation and saved query replay against a synthetic removed item.',
    );
  } catch (error) {
    await capture('history-failure').catch(() => {});
    console.log((await page.locator('body').innerText()).slice(-1300));
    throw error;
  } finally {
    await context.close();
  }
}
