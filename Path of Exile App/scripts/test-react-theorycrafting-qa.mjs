import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { makeServer } from '../crafting-ui/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const outputDir = join(tmpdir(), 'poe-companion-theorycrafting-qa', `${new Date().toISOString().replaceAll(':', '-')}-${randomUUID().slice(0, 8)}`);
await mkdir(outputDir, { recursive: true });
const server = makeServer();
let browser;

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  const badResponses = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`); });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(`${origin}/`)) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });

  // Seed non-Theorycrafting data to prove the exploratory screen is read-only.
  await page.addInitScript(() => {
    const sentinel = JSON.stringify({ theorycraftingQa: true, untouched: true });
    for (const key of [
      'poe-companion.character.v1',
      'poe-companion.equipment.v1',
      'poe-companion.skills.v1',
      'poe.tree.3_29.Witch.',
      'theorycrafting-qa-sentinel',
    ]) localStorage.setItem(key, sentinel);
  });
  await page.goto(`${origin}/#theorycrafting`);
  const panel = page.locator('#theorycraftingPanel');
  await panel.waitFor({ state: 'visible' });
  await page.getByLabel('Active skill gem', { exact: true }).waitFor({ state: 'visible' });
  assert.equal(await page.getByLabel('Active skill gem', { exact: true }).inputValue(), 'Metadata/Items/Gems/SkillGemFireball', 'Fireball remains the starter gem after local data loads');
  const activeGemOptions = await page.getByLabel('Active skill gem', { exact: true }).locator('option').allTextContents();
  assert.equal(activeGemOptions.length, 559, 'All pinned active gems remain selectable');
  assert.equal(new Set(activeGemOptions).size, activeGemOptions.length, 'Active gem selector labels remain distinct');
  assert.equal(activeGemOptions.some(label => /exposure-source|ignite-hit-synergy|spell-hit scaling/i.test(label)), false, 'Active gem selector contains names, not relation boilerplate');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Fireball' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-results')?.textContent?.trim() || document.querySelector('.theorycrafting-page [role="alert"]')?.textContent);
  assert.match(await panel.innerText(), /Fireball|connected suggestions|No supported connections/);
  assert.equal(await page.locator('#theorycrafting-result-summary h2').innerText(), 'Fireball', 'Selected gem is the prominent result heading');
  assert.equal(await page.getByText('Heart of Flame', { exact: false }).count() > 0, true, 'Fireball surfaces Heart of Flame when indexed');
  assert.equal(await page.getByText(/30%.*Fire|6%.*penetration/i).count() > 0, true, 'Fireball shows sourced Heart of Flame explanation');
  assert.equal(await page.getByText('Mastermind of Discord', { exact: false }).count() > 0, true, 'Fireball exposes an ascendancy relation when indexed');
  assert.equal(await page.getByText('Shaper of Flames', { exact: false }).count() > 0, true, 'Fireball exposes its source-backed Ignite ascendancy option');
  assert.equal(await page.locator('#theorycrafting-mastery h3').count(), 1, 'Only the directly modeled Fire Mastery effect is shown');
  assert.equal(await page.getByText('Compatible supports', { exact: true }).count(), 0, 'Conditional support rows are not presented as universally compatible');
  const supportGroup = page.locator('#theorycrafting-support');
  assert.match(await supportGroup.innerText(), /Support options.*one link at a time/s, 'Support rows are alternatives');
  await supportGroup.getByRole('group', { name: 'Hit damage' }).waitFor();
  await supportGroup.getByRole('group', { name: 'Clear and coverage' }).waitFor();
  const firePenCard = supportGroup.locator('article').filter({ has: page.getByRole('heading', { name: 'Fire Penetration', exact: true }) });
  assert.ok(await page.locator('.theorycrafting-card h3').evaluateAll(headings => headings.every(heading => Boolean(heading.textContent?.trim()))), 'Every recommendation card has a scannable name heading');
  assert.equal(await firePenCard.locator('h3').innerText(), 'Fire Penetration', 'Support name is the card heading');
  assert.equal(await firePenCard.locator('.theorycrafting-relation').count(), 0, 'Machine relation labels are omitted from support cards');
  assert.match(await firePenCard.locator('.theorycrafting-summary').innerText(), /penetrat.*fire resistance/i, 'Support card leads with its source stat effect');
  assert.doesNotMatch(await firePenCard.innerText(), /Supports are shortlisted by tags|No imported type-rule conflict|Full compatibility is not verified/i, 'Generic compatibility caveats stay out of the compact card face');
  assert.equal(await supportGroup.getByRole('heading', { name: 'Added Fire Damage', exact: true }).count(), 0, 'A link with no physical damage to scale is omitted');
  const cardSummaries = await page.locator('.theorycrafting-summary').allTextContents();
  assert.ok(cardSummaries.length > 0 && cardSummaries.every(text => text.trim().length <= 135), 'Result cards expose concise mechanic summaries');
  const supportSummaries = await supportGroup.locator('.theorycrafting-summary').allTextContents();
  assert.equal(new Set(supportSummaries).size, supportSummaries.length, 'Support rows describe different effects');
  const compactCardFaces = await page.locator('.theorycrafting-card').evaluateAll(cards => cards.map(card => {
    const face = card.cloneNode(true);
    face.querySelectorAll('details').forEach(details => details.remove());
    return face.textContent || '';
  }));
  assert.equal(compactCardFaces.some(text => /exposure-source|ignite-hit-synergy|spell-hit scaling/i.test(text)), false, 'Machine-readable relations stay out of compact card faces');
  const relationSubtitles = await page.locator('.theorycrafting-relation').allTextContents();
  assert.equal(relationSubtitles.some(text => /,|mastery effect|synergy|compatibility|spell-hit setup|projectile scaling|area scaling/i.test(text.trim())), false, 'Composite and taxonomy-only relation labels stay out of compact card faces');
  const heartOfFlameCard = page.locator('.theorycrafting-card').filter({ has: page.getByRole('heading', { name: 'Heart of Flame' }) }).first();
  assert.match(await heartOfFlameCard.locator('.theorycrafting-summary').innerText(), /fire damage|penetration/i, 'Heart of Flame keeps its meaningful mechanic summary on the compact card face');
  assert.ok(await heartOfFlameCard.locator('.theorycrafting-cost').count() > 0, 'Passive point cost remains visible on the compact card face');
  const startingTags = await page.locator('.theorycrafting-result-tags li').allTextContents();
  assert.equal(startingTags.some(tag => /grants|intelligence|strength|dexterity/i.test(tag)), false, 'Starting skill identity omits metadata and attribute tags');
  const mastermindCard = page.locator('.theorycrafting-card').filter({ has: page.getByRole('heading', { name: 'Mastermind of Discord' }) }).first();
  const mechanicDetails = mastermindCard.locator('.theorycrafting-card-details');
  assert.ok(await mechanicDetails.count() > 0, 'Mechanic explanation and source remain available in an accessible disclosure');
  const detailsSummary = mechanicDetails.locator('summary');
  await detailsSummary.focus();
  assert.equal(await detailsSummary.evaluate(element => element === document.activeElement), true, 'Mechanic disclosure can receive keyboard focus');
  await detailsSummary.press('Enter');
  assert.equal(await mechanicDetails.evaluate(element => element.open), true, 'Mechanic disclosure opens from the keyboard');
  assert.match(await mechanicDetails.innerText(), /Exposure/i, 'The disclosure preserves the ascendancy condition');
  await detailsSummary.press('Enter');
  await page.getByText('Evidence and pinned sources').click();
  assert.equal(await page.getByText(/PoB 3\.29|Path of Building 2\.67\.2|RePoE 3\.29\.3\.6/).count() > 0, true, 'Pinned source versions are disclosed');

  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Lightning Conduit' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Lightning Conduit'));
  assert.equal(await page.locator('.theorycrafting-setup-notes li').count() <= 2, true, 'Selected skill setup notes stay bounded');
  assert.match(await page.locator('.theorycrafting-result-summary').innerText(), /Apply Shock with a separate skill/i, 'Selected skill identity surfaces an action-relevant setup note');

  // Righteous Fire is a real local active gem, but it is damage-over-time rather
  // than a direct hit. The milestone must explain that its hit-based index is
  // intentionally unsupported instead of presenting hit suggestions.
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Righteous Fire' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Righteous Fire'));
  await page.waitForFunction(() => /direct.hit|damage.over.time|No supported connections|unsupported/i.test(document.querySelector('#theorycraftingPanel')?.textContent || ''));
  assert.match(await panel.innerText(), /direct.hit|damage.over.time|No supported connections|unsupported/i, 'Unsupported DoT skill explains direct-hit scope');

  // Representative non-spell and actor/utility records should either produce
  // a bounded hit shortlist or explain why this milestone is conservative.
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Lightning Tendrils of Eccentricity' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Lightning Tendrils of Eccentricity'));
  assert.ok(await page.locator('.theorycrafting-card').count() > 0, 'Lightning direct-hit spell has connected cards');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Heavy Strike' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Heavy Strike'));
  assert.match(await panel.innerText(), /Heavy Strike|connected suggestions|No supported connections/);
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Absolution' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Absolution'));
  assert.match(await panel.innerText(), /minion|secondary/i, 'Minion actor is explicitly unsupported');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Explosive Trap' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Explosive Trap'));
  assert.match(await panel.innerText(), /proxy|trap/i, 'Trap proxy delivery is explicitly unsupported');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Holy Flame Totem' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Holy Flame Totem'));
  assert.match(await panel.innerText(), /proxy|totem/i, 'Totem proxy delivery is explicitly unsupported');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Wrath' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Wrath'));
  assert.match(await panel.innerText(), /direct.hit|No supported connections|unsupported/i, 'Utility aura has an explicit empty state');

  const before = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  await page.getByLabel('Theorycrafting starting point', { exact: true }).selectOption('unique');
  await page.getByLabel('Find a unique').fill('Replica Blood Thorn');
  await page.getByLabel('Unique weapon or armour', { exact: true }).selectOption({ index: 0 });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Replica Blood Thorn'));
  await page.waitForFunction(() => /Calculated/.test(document.querySelector('.theorycrafting-results')?.textContent || ''));
  assert.ok(await page.locator('#theorycrafting-skill h3').count() > 0, 'Replica Blood Thorn has source-matched Fire skill candidates');
  assert.equal(await page.locator('#theorycrafting-skill h3').filter({ hasText: /^Arc$/ }).count(), 0, 'Replica Blood Thorn rejects Lightning-only Arc');
  assert.match(await panel.innerText(), /hit DPS.*\+|without versus with Replica Blood Thorn/i, 'Numeric unique comparison renders with a finite delta');
  await page.getByLabel('Theorycrafting starting point', { exact: true }).selectOption('skill');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Righteous Fire' });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary')?.textContent?.includes('Righteous Fire'));
  await page.waitForFunction(() => document.querySelectorAll('.theorycrafting-group').length === 0);
  assert.match(await panel.innerText(), /outside this milestone's direct.hit scope because its damage is over time/i, 'DoT-only gem is an explicit unsupported empty state');
  await page.getByLabel('Theorycrafting starting point', { exact: true }).selectOption('unique');
  await page.getByLabel('Find a unique').fill("Doryani's Prototype");
  assert.ok(await page.getByLabel('Unique weapon or armour', { exact: true }).locator('option').count() <= 5, 'Unique picker is limited to indexed rule-backed variants');
  await page.getByLabel('Unique weapon or armour', { exact: true }).selectOption({ index: 0 });
  await page.waitForFunction(() => document.querySelector('.theorycrafting-result-summary h2')?.textContent === "Doryani's Prototype");
  await page.locator('#theorycrafting-skill article').first().locator('summary').click();
  const doryaniText = await panel.innerText();
  assert.match(doryaniText, /(?:deal no|no) non-lightning damage/i, 'Doryani states its non-Lightning restriction');
  assert.match(doryaniText, /nearby enemies.*lightning resistance.*yours/i, 'Doryani states the nearby enemy resistance interaction');
  assert.match(doryaniText, /Damage Over Time/i, 'Doryani distinguishes hit damage from damage over time');
  assert.match(doryaniText, /Numeric result suppressed/i, 'Doryani suppresses unsupported numeric comparisons');
  assert.equal(await page.locator('.theorycrafting-comparison').count(), 0, 'No numeric comparison is rendered for Doryani');
  assert.equal(await page.locator('#theorycrafting-skill h3').filter({ hasText: /^Righteous Fire$/ }).count(), 0, 'Doryani rejects a non-hit DoT skill');
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.entries(localStorage))), before, 'Changing selection leaves all saves untouched');

  // Keyboard focus and narrow layout are part of the feature contract.
  await page.locator('.theorycrafting-scenario summary').press('Enter');
  await page.getByLabel('Scenario level').focus();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Scenario level');
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width}px`);
    if (width === 390 || width === 1440) await page.screenshot({ path: join(outputDir, `theorycrafting-${width}.png`), fullPage: true });
  }
  await page.screenshot({ path: join(outputDir, 'theorycrafting-result.png'), fullPage: true });

  // Empty/unsupported states should remain understandable when the model reports no connection.
  await page.getByLabel('Theorycrafting starting point', { exact: true }).selectOption('skill');
  await page.getByLabel('Active skill gem', { exact: true }).selectOption({ label: 'Fireball' });
  await page.locator('#theorycrafting-support').waitFor();
  await page.locator('.theorycrafting-scenario summary').click();
  await page.screenshot({ path: join(outputDir, 'theorycrafting-fireball.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Skill-first support rows fit narrow screens');
  await page.screenshot({ path: join(outputDir, 'theorycrafting-fireball-narrow.png') });
  assert.deepEqual(errors, [], 'No uncaught page errors');
  assert.deepEqual(external, [], 'No external requests');
  assert.deepEqual(badResponses, [], 'No failed local data responses');
  console.log(`PASS Theorycrafting QA: skill/unique flows, keyboard mode activation, immutable saves, unsupported/empty messaging and 390/768/1440px layouts. Screenshots: ${outputDir}`);
} finally {
  await browser?.close();
  server.close();
}
