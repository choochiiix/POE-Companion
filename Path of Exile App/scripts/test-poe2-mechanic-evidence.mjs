import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = JSON.parse(await readFile(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const support = catalog.gems.find(row => row.id === 'Metadata/Items/Gem/SupportGemConsideredCasting');
const supportSet = support.skillDefinitions.find(row => row.id === 'SupportConsideredCastingPlayer').statSets.find(row => row.id === 'SupportConsideredCastingPlayer');
const supportStats = Object.assign({}, ...supportSet.staticLines.map(row => row.valuesById));
assert.equal(supportStats['support_slow_cast_spell_damage_+%_final'], 35);
assert.equal(supportStats['support_slow_cast_cast_speed_+%_final'], -15);
const server = makeServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.getByRole('button', { name: 'PoE2', exact: true }).click();
    await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Theorycrafting', exact: true }).click();
    await page.evaluate(() => localStorage.setItem('p6-sentinel', 'unchanged'));
    const saves = () => page.evaluate(() => [localStorage.getItem('poe-companion.poe2.build.v1'), localStorage.getItem('poe-companion.poe2.lab.v1'), localStorage.getItem('p6-sentinel')]);
    const before = await saves();
    await page.getByRole('button', { name: 'Mechanic first', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Cold spell evidence' });
    await panel.getByText('7.84 → 10.64', { exact: false }).waitFor();
    assert.match(await panel.innerText(), /Average hit:\s*7\.84 → 10\.64/);
    assert.match(await panel.innerText(), /Modeled hits DPS:\s*7\.84 → 9\.04/);
    const nova = panel.getByRole('button', { name: 'Ice Nova: player origin' });
    await nova.focus();
    await page.keyboard.press('Tab');
    const unspecified = panel.getByRole('button', { name: 'Ice Nova: unspecified' });
    assert.equal(await unspecified.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Enter');
    assert.equal(await unspecified.getAttribute('aria-pressed'), 'true');
    assert.match(await panel.innerText(), /Average hit:\s*Unavailable — Base Ice Nova requires no Cold Infusion and a player origin/);
    assert.match(await panel.innerText(), /Modeled hits DPS:\s*Unavailable — Base Ice Nova requires no Cold Infusion and a player origin/);
    await page.keyboard.press('Tab');
    const frost = panel.getByRole('button', { name: 'Frostbolt: primary projectile' });
    assert.equal(await frost.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Space');
    assert.equal(await frost.getAttribute('aria-pressed'), 'true');
    assert.match(await panel.innerText(), /Average hit:\s*7\.28 → 10\.08/);
    assert.match(await panel.innerText(), /Modeled hits DPS:\s*Unavailable — Separate damage over time or terrain explosions are unresolved/);
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Panel fits viewport');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page fits viewport');
    await panel.getByText('Source and scope').click();
    assert.match(await panel.innerText(), /SupportConsideredCastingPlayer/);
    assert.ok((await panel.innerText()).includes('App target: 1.0.0 Hotfix 9. The pinned RePoE skills export is source version 1.0.0.2.8, commit 5fd57bd592f1d08a9768e3283aa14ba7fbc71511.'));
    assert.ok((await panel.innerText()).includes('The values compare without Considered Casting to with Considered Casting.'));
    assert.ok(!(await panel.innerText()).includes('Before is unsupported'));
    assert.deepEqual(await saves(), before, 'Browsing evidence leaves build and Lab saves untouched');
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px gated values, blockers, keyboard, layout and save preservation`);
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
}
