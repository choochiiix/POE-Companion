import { makeServer } from '../crafting-ui/server.mjs';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { validateBuild } from '../renderer/src/features/poe2/platform.ts';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const build = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
const candidate = structuredClone(build);
candidate.equipment['ring-one'].explicit.push({
  id: 'qa:added-physical', text: 'Adds 10 to 20 Physical Damage to Attacks', stats: [],
});
validateBuild(candidate);
for (const set of Object.values(build.weaponSets)) {
  for (const item of Object.values(set)) {
    item.tags ??= [];
    item.level ??= 1;
    item.baseStats ??= {};
    for (const key of ['implicit', 'explicit', 'modifiers']) {
      if (typeof item[key] === 'string') item[key] = item[key] ? item[key].split('\n') : [];
      item[key] ??= [];
    }
  }
}
validateBuild(build);
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  await page.goto(origin);
  await page.evaluate(({ value, candidate }) => {
    localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value));
    localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe2'));
    localStorage.setItem('poe-companion.poe2.lab.v1', JSON.stringify({ schemaVersion: 1,
      variants: [{ id: 'qa-ring', name: 'Supported ring', build: candidate, updatedAt: 1,
        checkpoints: [], notes: '', milestones: [] }] }));
  }, { value: build, candidate });
  await page.reload();
  await button('Character').click();
  await page.getByRole('button', { name: 'Build Lab', exact: true }).click();
  await page.getByLabel('New variant name').fill('Reference variant');
  await button('Create from current').click();
  await page.getByText('Compare builds', { exact: true }).click();
  await page.getByLabel('Comparison baseline', { exact: true }).click();
  await page.getByRole('listbox', { name: 'Comparison baseline options' }).getByRole('option', { name: 'Working Character' }).click();
  if (!await page.getByText('Compare builds', { exact: true }).locator('..').evaluate(el => el.open)) {
    await page.getByText('Compare builds', { exact: true }).click();
  }
  await page.locator('th').getByText('Before', { exact: true }).waitFor();
  assert.ok(await page.getByRole('row', { name: /Hits model · DPS/ }).count());
  assert.match(await page.getByRole('row', { name: /Hits model · DPS/ }).innerText(), /\t0\t0%/);
  await page.getByText(/Combat Sandbox ·/).click();
  if (!await page.getByText(/Combat Sandbox ·/).locator('..').evaluate(el => el.open)) {
    await page.getByText(/Combat Sandbox ·/).click();
  }
  await button('Save preset').click();
  await page.getByText('Scenario preset saved.').waitFor();
  await page.getByText(/Build Doctor and sensitivity/).click();
  await page.getByRole('region', { name: 'Build Doctor' }).count();
  const doctor = page.locator('[aria-label="Build Doctor"]');
  await doctor.waitFor();
  await doctor.getByText('Find upgrades / hit DPS').click();
  await doctor.getByRole('button', { name: 'Check bounded upgrades' }).click();
  await doctor.getByRole('button', { name: 'Check bounded upgrades' }).waitFor();
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(b => b.textContent === 'Check bounded upgrades')?.disabled);
  const doctorResult = await doctor.innerText();
  assert.ok(Number(/(\d+) passed\./.exec(doctorResult)?.[1]) > 0, doctorResult);
  await doctor.getByText(/Ring 1 from Supported ring.*Pass/).click();
  await doctor.getByRole('button', { name: 'Open independent experiment' }).click();
  console.log('PASS supported Doctor ring upgrade, comparison and combat');
  await button('Item library').click();
  await button('Rare Editor').click();
  await page.getByLabel('Search bases').fill('Ruby Ring');
  await page.getByRole('button', { name: /Ruby Ring/ }).first().click();
  await page.getByRole('button', { name: 'Design as rare' }).click().catch(() => {});
  await button(/Preview ·/).first().click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Test in new variant' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  const saved = await page.evaluate(() => ({
    working: JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1')),
    lab: JSON.parse(localStorage.getItem('poe-companion.poe2.lab.v1')),
  }));
  assert.deepEqual(saved.working, build);
  assert.ok(saved.lab.variants.length >= 4, 'Preview creates an isolated variant');
  await page.setViewportSize({ width: 390, height: 960 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('PASS Rare Editor proposal comparison and isolated variant');
  console.log('CONSUMER_EVIDENCE ' + JSON.stringify({
    doctorApproved: Number(/(\d+) passed\./.exec(doctorResult)?.[1] ?? NaN),
  }));
} finally {
  await browser?.close();
  server.close();
}

