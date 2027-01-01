import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');

test('isolated ring comparison', async t => {
  const browser = await chromium.launch({ channel: 'msedge' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) errors.push(request.url());
  });
  const url = new URL('./index.html', import.meta.url).href;
  await page.goto(url);
  console.log('Edge', browser.version());

  await t.test('metric gates, units and zero baseline', async () => {
    const results = await page.evaluate(() => {
      const success = sample('Life', 2891, 2902, { goal: 2900 });
      const invalid = [null, undefined, NaN, Infinity, -Infinity].flatMap(value =>
        [sample('Life', value, 1), sample('Life', 1, value)]);
      for (const side of ['before', 'after']) {
        const row = sample('Life', 1, 2);
        row[side].eligible = false;
        invalid.push(row);
      }
      const mismatch = sample('Life', 1, 2);
      mismatch.after.context = 'other';
      const failures = [...invalid, mismatch].map(row => compare(row));
      failures.push(compare(success, 'Denied'));
      return [
        compare(success).delta, compare(success).met,
        compare(sample('Life', 0, 24)),
        compare(sample('Fire', 75, 75, { resistance: true })),
        failures.every(row => row.blocked && !('delta' in row || 'met' in row || 'rank' in row)),
      ];
    });
    assert.deepEqual(results, [11, true, { delta: 24 }, { delta: 0 }, true]);
  });

  for (const width of [320, 390, 480, 768, 860, 1440]) {
    await t.test(width + 'px keyboard navigation and layout', async () => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('about:blank');
      await page.goto(url);
      const key = name => page.keyboard.press(name);
      const status = page.getByRole('status');
      const rows = page.locator('tbody tr');
      const change = index => rows.nth(index).locator('[data-label=Change]');
      const checkLayout = async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('tbody td, tbody th')].every(cell =>
            cell.scrollWidth <= cell.clientWidth && cell.getBoundingClientRect().width > 0)));
      };
      await checkLayout();
      assert.equal(await page.getByRole('columnheader').count(), 5);
      assert.equal(await rows.first().evaluate(row => getComputedStyle(row).display),
        width <= 768 ? 'grid' : 'table-row');
      assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches &&
        document.getAnimations().length === 0));
      assert.match(await rows.first().textContent(), /2,902\+11/);
      assert.match(await change(1).textContent(), /-3 pp/);
      assert.match(await rows.nth(2).textContent(), /Cap 75%.*87% uncapped.*0 pp/);
      assert.equal(await change(3).textContent(), '0Unchanged');
      assert.equal(await change(4).textContent(), '+24');
      assert.match(await change(5).textContent(), /BlockedMissing skill part/);
      assert.match(await status.textContent(), /missed/);
      await key('Tab');
      assert.ok(await page.locator('select:focus-visible').count());
      await key('Tab');
      await key('ArrowRight');
      assert.ok(await page.locator('input:checked:focus-visible').count());
      assert.match(await status.textContent(), /Ring 2.*goals met.*DPS unavailable/);
      assert.equal(await change(0).textContent(), '0Unchanged');
      await checkLayout();
      await key('Shift+Tab');
      for (const reason of [/Campaign rewards/, /Requires level/]) {
        await key('ArrowDown');
        assert.match(await status.textContent(), reason);
        assert.deepEqual(await page.locator('[data-label=Change]').allTextContents(), Array(6).fill('Blocked'));
        await checkLayout();
      }
      await key('Tab');
      await key('Tab');
      await key('Enter');
      assert.equal(await page.locator('details[open]').count(), 1);
      await checkLayout();
    });
  }
  assert.deepEqual(errors, []);
});
