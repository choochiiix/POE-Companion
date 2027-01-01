/** Exercise the production workspace through the same controls available to a player. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function discoveryJourney({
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
}) {
  const modal = page.getByRole('dialog');
  const click = (label, root = ui) => button(label, root).click();
  const reset = async () => {
    await click('Clear');
    await ui.locator('.tc-starters').waitFor();
  };
  const verify = async (label) => {
    assert.equal(await read(), build, label + ' mutated the active build');
    console.log('Verified', label);
  };
  const summary = ui.locator('.tc-summary');
  const has = async (locator, pattern) => {
    await locator.filter({ hasText: pattern }).first().waitFor();
  };
  const control = (name, root = modal) => root.locator('select[aria-label="' + name + '"]');
  const status = async () => page.locator('.tc-progress').waitFor({ state: 'hidden' });
  const libraryKey = 'poe-companion.poe2.concepts.v1';
  const store = async () =>
    JSON.parse(await page.evaluate((k) => localStorage.getItem(k), libraryKey));
  const focus = async (locator) =>
    page.waitForFunction((el) => document.activeElement === el, await locator.elementHandle());
  const source = button('Inspect source · Beyond Reach', ui);
  await source.hover();
  await page.locator('.tc-item-peek').waitFor();
  assert.match(await page.locator('.tc-item-peek').innerText(), /Electrocute Buildup/i);
  const pieces = ui.locator('.tc-piece-line');
  const preview = page.locator('.tc-item-peek');
  const [row, cardBox] = await Promise.all([pieces.boundingBox(), preview.boundingBox()]);
  assert.ok(row && cardBox && (cardBox.y >= row.y + row.height || cardBox.y + cardBox.height <= row.y),
    'Hovering a piece must leave the other sources clickable');
  await capture('tooltip');
  await source.click();
  const card = modal.locator('.tc-card');
  assert.doesNotMatch(await card.innerText(), /Implicits: 1/);
  assert.equal((await card.innerText()).match(/increased Critical Hit Chance/gi)?.length, 1);
  await modal.locator('.tc-clauses li details summary').first().click();
  assert.match(await modal.locator('.tc-clauses').innerText(), /reviewed|structured|partial/i);
  await page.keyboard.press('Escape');
  await focus(source);
  // Wait past the hover delay to catch a preview reopened by dialog focus restoration.
  await page.waitForTimeout(500);
  assert.equal(await preview.isVisible(), false);
  await verify('native tooltip, evidence and focus restoration');

  const proof = ui.getByRole('button', { name: /^Show proof/ });
  assert.equal(await proof.getAttribute('aria-expanded'), 'false');
  assert.equal(await ui.locator('.tc-step').count(), 0);
  await proof.click();
  await ui.getByRole('button', { name: 'Hide proof' }).waitFor();
  const step = ui.locator('.tc-step');
  await has(step.locator('.tc-step-row'), /15.*20.*increased damage/i);
  await has(step.locator('.tc-step-row'), /Overlap at least 2/i);
  await has(step.locator('.tc-step-row'), /Tradeoff.*reduced Duration/i);
  assert.equal(await step.locator('blockquote').isVisible(), false);
  await step.locator('.tc-provenance summary').click();
  await has(step.locator('blockquote'), /Enemies take .* increased Damage/);
  await step.locator('.tc-provenance summary').click();
  const node = ui.locator('.tc-node').first();
  const position = () => node.evaluate((n) => n.style.left);
  const x = await position();
  await node.press('Shift+ArrowRight');
  await focus(ui.locator('.tc-node[aria-pressed="true"]'));
  assert.notEqual(await node.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Shift+ArrowLeft');
  await focus(node);
  await node.press('ArrowRight');
  assert.notEqual(await position(), x);
  await click('Undo move');
  assert.equal(await position(), x);
  await click('Zoom in');
  assert.match(await ui.locator('.tc-graph-tools').innerText(), /110%/);
  await click('Recenter graph');
  await ui.getByLabel('Group linked effects').uncheck();
  const count = await ui.locator('.tc-node').count();
  assert.ok(count >= 6);
  await ui.locator('.tc-node').nth(3).press('Enter');
  await ui.locator('.tc-list-button').click();
  assert.equal(await ui.locator('.tc-step-list li').count(), count);
  await ui.locator('.tc-step-list li').nth(3).locator('[aria-current=step]').waitFor();
  await ui.locator('.tc-step-list button').nth(6).press('Enter');
  await click('Graph');
  assert.equal(await ui.locator('.tc-node').nth(6).getAttribute('aria-pressed'), 'true');
  await ui.getByLabel('Group linked effects').check();
  await ui.locator('.tc-proof').scrollIntoViewIfNeeded();
  await capture('proof');
  await verify('keyboard move, zoom and synchronized graph and steps');

  await click('Try this idea');
  await click('Use level 1 and 0% quality', modal);
  const create = button('Create isolated trial step', modal);
  await create.click();
  await modal.locator('.poe2-plan-baseline').waitFor();
  await has(modal.locator('.poe2-plan-baseline'), /Hit DPS.*unavailable/i);
  await capture('staged');
  await click('Undo trial change', modal);
  assert.equal(await button('Save as Lab variant', modal).isDisabled(), true);
  await click('Redo trial change', modal);
  assert.equal(await button('Save as Lab variant', modal).isEnabled(), true);
  await click('Support advice', modal);
  assert.match(await modal.locator('.ca-rows article').first().innerText(), /Xoph.s Pyre/i);
  await modal.locator('select[aria-label="Support results"]').selectOption('conflicts', { force: true });
  await capture('support-conflicts');
  await has(modal.locator('.ca-rows article'), /Elemental Focus/i);
  await modal.locator('select[aria-label="Support results"]').selectOption('pairs', { force: true });
  const pair = modal
    .locator('.ca-rows [data-role=pair]')
    .filter({ hasText: /Xoph.s Pyre.*Eternal Flame|Eternal Flame.*Xoph.s Pyre/i })
    .first();
  await pair.locator('summary').click();
  await has(pair, /Needs 2 free sockets.*unlocked/);
  await capture('pair');
  await click('Try pair', pair);
  await has(modal.locator('.poe2-plan-list'), /Eternal Flame/);
  await has(
    modal.locator('.poe2-plan-warning'),
    /Confirm 2 free support sockets on Lightning Arrow/,
  );
  assert.equal(await modal.locator('.poe2-plan-support-controls').count(), 2);
  await create.click();
  await has(modal.locator('.poe2-plan-step'), /Staged step 2/);
  await click('Undo trial change', modal);
  assert.doesNotMatch(await modal.locator('.poe2-plan-step').innerText(), /Eternal Flame/i);
  await click('Redo trial change', modal);
  await has(modal.locator('.poe2-plan-step'), /Eternal Flame/i);
  await click('Discard trial', modal);
  assert.equal(await modal.locator('.poe2-plan-baseline').count(), 0);

  // A local encounter applies to comparison and support advice, never to the Lab.
  const dial = page.getByRole('dialog', { name: 'Trial encounter settings' });
  const target = modal.locator('.encounter-dial-trigger');
  assert.match(await target.innerText(), /Trial target.*0% penalty.*0% enemy/s);
  await target.click();
  await dial.getByLabel('Enemy elemental/chaos resistance (%)').fill('45');
  await dial.getByLabel('Campaign resistance penalty (%)').fill('-20');
  await click('Apply to trial', dial);
  await has(dial.getByRole('status'), /this trial only/);
  await capture('target');
  await click('Close encounter settings', dial);
  await dial.waitFor({ state: 'hidden' });
  await has(modal.locator('.tc-warning'), /The target changed/);
  assert.doesNotMatch(await modal.locator('.poe2-plan-list').innerText(), /Eternal Flame/);
  await click('Support advice', modal);
  await modal.locator('summary.ca-head').click();
  await modal.locator('.ca-context > summary').click();
  await has(modal.locator('.ca-context'), /Enemy resistance 45%.*trial penalty -20%/);
  await target.click();
  await click('Follow Lab', dial);
  await click('Close encounter settings', dial);
  await dial.waitFor({ state: 'hidden' });
  await has(target, /Lab target.*0% penalty.*0% enemy/);
  await has(modal.locator('.ca-context'), /Enemy resistance 0%.*trial penalty 0%/);
  await dismiss();
  await verify('pair explanation, conflict, staging, history, discard and isolated target changes');

  await click('Pin route');
  await heading.waitFor();
  assert.equal(await ui.locator('.tc-pins [aria-label^="Unpin "]').count(), 3);
  await ui.locator('.tc-result summary').filter({ hasText: 'Requirements and tradeoffs' }).click();
  await ui
    .getByRole('button', { name: /^Assume ·/ })
    .first()
    .click();
  await heading.waitFor();
  await has(ui.locator('.tc-notice'), /Hypothetical input/);
  await ui.locator('.is-assumed').first().click();
  await heading.waitFor();
  assert.equal(await ui.locator('.is-assumed').count(), 0);
  await click('Goals & limits');
  await modal
    .locator('label')
    .filter({ hasText: 'Enemy' })
    .filter({ has: page.locator('select') })
    .first()
    .locator('select')
    .selectOption('boss');
  await click('Apply to search', modal);
  await heading.waitFor();
  await ui.locator('.tc-result summary').filter({ hasText: 'Requirements and tradeoffs' }).click();
  assert.match(await ui.locator('.tc-result').innerText(), /boss/i);
  await capture('conditions');
  await source.click();
  await click('Exclude', modal);
  await has(ui.locator('.is-out'), /Beyond Reach/);
  await heading.waitFor();
  assert.doesNotMatch(await summary.innerText(), /Beyond Reach/);
  await click('Undo last query change');
  await has(summary, /Beyond Reach/);
  await source.click();
  await click('Swap piece', modal);
  await pick("Xoph's Pyre");
  await has(summary, /Xoph.s Pyre/);
  assert.doesNotMatch(await summary.innerText(), /Beyond Reach/);
  await verify('pinning, assumptions, boss context, exclusion and swap');

  await click('Save');
  await modal.locator('#concept-name').fill('Trial route');
  await click('Save as new concept', modal);
  await modal.getByRole('button', { name: 'Load query' }).waitFor();
  await modal.locator('textarea').fill('Test overlap · <b>plain text</b>');
  await click('Save notes', modal);
  const saved = await store();
  assert.equal(saved.concepts[0].notes, 'Test overlap · <b>plain text</b>');
  assert.equal(saved.concepts[0].query.options.encounter, 'boss');
  assert.equal(saved.concepts[0].pinnedIds.length, 3);
  await capture('library');
  const download = page.waitForEvent('download');
  await click('Export', modal);
  const copy = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.deepEqual(copy.concept, saved.concepts[0]);
  const file = modal.locator('input[type=file]');
  const importData = (value) =>
    file.setInputFiles({
      name: 'player.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(value)),
    });
  await importData({ format: 'no', version: 19, concept: { name: '<script>bad</script>' } });
  await has(modal.getByRole('status'), /version 1 concept/i);
  assert.deepEqual(await store(), saved);
  copy.concept.revision = 'older-index';
  await importData(copy);
  await button('Rebind to current revision', modal).waitFor();
  assert.equal(await button('Load query', modal).isDisabled(), true);
  await click('Rebind to current revision', modal);
  await click('Load query', modal);
  await has(summary, /Xoph.s Pyre/);
  await page.reload();
  await button('Discover').click();
  await search.waitFor();
  assert.equal(await heading.count(), 0);
  const recent = ui.getByRole('region', { name: 'Recent concepts' });
  const recentIdea = recent.getByRole('button', {
    name: 'Review concept · Trial route',
    exact: true,
  });
  await recentIdea.waitFor();
  await capture('recent');
  await recentIdea.press('Enter');
  await modal.locator('textarea').waitFor();
  assert.equal(await modal.locator('textarea').inputValue(), 'Test overlap · <b>plain text</b>');
  await dismiss();
  // Radix returns focus after the dialog leaves the DOM.
  await recentIdea.and(page.locator(':focus')).waitFor();
  assert.equal(await recentIdea.evaluate((el) => document.activeElement === el), true);
  await click('Saved concepts');
  await modal
    .getByRole('list', { name: 'Saved concepts' })
    .getByRole('button', { name: /^Trial route / })
    .first()
    .click();
  await modal.locator('textarea').waitFor();
  assert.equal(await modal.locator('textarea').inputValue(), 'Test overlap · <b>plain text</b>');
  await click('Load query', modal);
  await has(summary, /Xoph.s Pyre/);
  await verify('malformed import, stale copy, explicit rebinding, notes, reload and replay');

  await reset();
  await pick('Yoke of Suffering');
  assert.equal(await control('Search direction', ui).inputValue(), 'backward');
  await has(summary, /Beyond Reach/);
  assert.match(await summary.innerText(), /Voltaxic Rift/);
  await capture('reverse');
  await click('Inspect source · Yoke of Suffering');
  const bench = modal.locator('.tc-instill');
  await bench.locator(':scope > summary').click();
  const recipeTerm = bench.getByRole('searchbox');
  await recipeTerm.fill('Stormbreaker');
  await bench.locator('.tc-options button').filter({ hasText: 'Stormbreaker' }).first().click();
  await has(
    bench.locator('.tc-recipe-proof'),
    /increased Damage for each type of Elemental Ailment/i,
  );
  const tokens = await bench
    .locator('select')
    .evaluateAll((options) => options.map((s) => s.selectedOptions[0].textContent));
  assert.deepEqual(tokens, [
    'Concentrated Liquid Isolation',
    'Liquid Despair',
    'Diluted Liquid Guilt',
  ]);
  await click('Clear recipe', bench);
  for (const [i, label] of tokens.entries())
    await control('Liquid Emotion ' + (i + 1), bench).selectOption({ label });
  await has(bench.locator('.tc-recipe-proof'), /Stormbreaker/);
  await bench.scrollIntoViewIfNeeded();
  await capture('recipe');
  await click('Inspect passive', bench);
  await has(modal.locator('.tc-source-title'), /Stormbreaker/);
  await dismiss();
  await verify('amulet ingredient order, reverse lookup and passive evidence');
  await source.click();
  await modal
    .locator('.tc-clauses li')
    .filter({ hasText: /Freeze Buildup/i })
    .first()
    .getByRole('button', { name: 'Follow this modifier' })
    .click();
  await has(ui.locator('.tc-pins'), /One modifier/);
  await heading.waitFor();
  await verify('reverse search and exact modifier');
  await reset();
  await click('Find ideas');
  const cancel = button('Cancel search', ui);
  await cancel.waitFor();
  const start = performance.now();
  await cancel.click();
  await has(ui.locator('.tc-notice'), /Search cancelled/);
  console.log('Visible cancellation feedback', Math.round(performance.now() - start) + ' ms');
  await click('Find ideas');
  await heading.waitFor();
  assert.ok((await ui.locator('.tc-branch').count()) >= 3);
  await capture('ideas');
  const batches = new Set();
  const firstIdea = await heading.innerText();
  const progress = ui.locator('.tc-help[role=status]').filter({ hasText: /^Ideas / });
  const total = Number((await progress.innerText()).match(/of (\d+)/)?.[1]);
  assert.ok(total > 5);
  for (let start = 1; start <= total; start += 5) {
    if (start > 1) await click('Find ideas');
    await has(progress, new RegExp('Ideas ' + start + '–'));
    const pieces = await summary.locator('.tc-piece-line strong').allTextContents();
    const key = pieces.sort().join('|');
    assert.ok(!batches.has(key), 'Each batch should open with a new combination');
    batches.add(key);
  }
  await has(progress, /End of this search/);
  await click('Start over');
  assert.equal(await heading.innerText(), firstIdea);
  await search.fill(
    'I want melee hits to trigger Fire spells without manual casting, preferably with a unique weapon',
  );
  await ui.locator('.tc-parsed').waitFor();
  await search.press('Enter');
  await has(ui.locator('.tc-pins'), /Unique weapon preferred/);
  await heading.waitFor();
  await capture('phrasing');
  await verify('autonomous search, cancellation and structured phrasing');
  await reset();

  for (const [name, expected] of [
    ['Cyclone', /Fire|Strike|channel|Melee/i],
    ['Infernal Step', /Armour|Heatproof|mitigat|Fire/i],
    ['Ice Strike', /Pillar|Cold|Chaos/i],
    ['Sand of the Dunes', /Boneshatter|Heavy Stun/i],
  ]) {
    await pick(name);
    assert.match(await summary.innerText(), expected);
    await capture(name.replaceAll(' ', '-'));
    await click('Try this idea');
    await modal.locator('.poe2-plan-preview').waitFor();
    await overflow();
    await capture(name.replaceAll(' ', '-') + '-trial');
    await dismiss();
    if (name === 'Cyclone') {
      let fire = ui
        .locator('.tc-branch')
        .filter({ hasText: /Trigger Fireball/i })
        .first();
      if (!(await fire.isVisible())) await ui.locator('.tc-more').click();
      await fire.click();
      await click('Try this idea');
      const trigger = modal.locator('.tc-trigger-setup');
      await trigger.waitFor();
      await modal
        .locator('.tc-weapon-pick button')
        .filter({ hasText: 'Corroded Longsword' })
        .click();
      const tree = modal.locator('.tc-tree-setup');
      for (const [label, value] of [
        ['Level', 90],
        ['Strength', 240],
        ['Dexterity', 240],
        ['Intelligence', 240],
        ['Passive points', 99],
        ['Ascendancy points', 8],
        ['Per weapon set', 0],
      ]) {
        await tree.getByLabel(label, { exact: true }).fill(String(value));
      }
      await click('Use these budgets', modal);
      await click('Use level 1 and 0% quality', modal);
      await click('Try both at level 1 and 0% quality', modal);
      const available = control('Free spell sockets', trigger);
      const trial = button('Create isolated trial step', modal);
      assert.ok(await trial.isDisabled());
      await available.selectOption('0');
      await has(trigger, /No free trigger socket/);
      assert.ok(await trial.isDisabled());
      await available.selectOption('1');
      await has(trigger, /120 maximum Energy/);
      await trigger.scrollIntoViewIfNeeded();
      await capture('spell-choice');
      await trial.click();
      const step = modal.locator('.poe2-plan-step');
      await has(step, /120 maximum Energy/);
      await button('Save build only as Lab variant', modal).waitFor();
      await control('Spell level', trigger).selectOption('2');
      await trial.click();
      await has(step, /Staged step 2/);
      await click('Undo trial change', modal);
      await step.locator('.tc-trigger-summary summary').click();
      assert.match(await step.innerText(), /Fireball.*level 1/i);
      await click('Redo trial change', modal);
      if (!(await step.locator('.tc-trigger-summary li').first().isVisible()))
        await step.locator('.tc-trigger-summary summary').click();
      assert.match(await step.innerText(), /Fireball.*level 2/i);
      await step.scrollIntoViewIfNeeded();
      await capture('spell-step');
      await overflow();
      await click('Discard trial', modal);
      await dismiss();
      await verify('exact Fire spell trial, zero sockets, maximum Energy, undo and discard');
    }
    await reset();
  }
  await verify('benchmark skills and candidate plans');

  await search.fill('Can I mitigate self damage?');
  await search.press('Enter');
  const draw = ui.locator('.tc-cause');
  await draw.waitFor();
  assert.equal(await heading.count(), 0, 'generic damage should not choose a particular source');
  await has(draw, /400 Fire Damage/);
  await capture('drawback');
  await draw.getByRole('button', { name: /Infernal Step/ }).click();
  await heading.waitFor();
  assert.equal(await control('Search direction', ui).inputValue(), 'solve');
  await reset();
  await verify('broad self-damage question and deliberate source choice');

  const sources = ui
    .locator('.tc-boundary > details')
    .filter({ has: page.locator('.tc-coverage') });
  await sources.locator(':scope > summary').click();
  await sources.locator('.tc-coverage > summary').click();
  const family = sources
    .locator('.tc-coverage-grid > details')
    .filter({ has: page.getByRole('button', { name: /^Inspect /, includeHidden: true }) })
    .first();
  await family.locator('summary').click();
  assert.match(await family.innerText(), /mapped clauses/);
  const sample = family.getByRole('button', { name: /^Inspect / });
  await sample.scrollIntoViewIfNeeded();
  await capture('rule-coverage');
  await sample.click();
  await modal.locator('.tc-source').waitFor();
  await dismiss();
  await focus(sample);
  await sources.locator(':scope > summary').click();
  await verify('on-demand rule counts, examples and source focus');

  await pick('Stormbreaker');
  await click('Try this idea');
  const routeSetup = modal.locator('.tc-tree-setup');
  await routeSetup.locator('select').first().selectOption('Ranger');
  for (const [label, value] of [
    ['Level', 90],
    ['Strength', 240],
    ['Dexterity', 240],
    ['Intelligence', 240],
    ['Passive points', 99],
    ['Ascendancy points', 8],
    ['Per weapon set', 0],
  ]) {
    await routeSetup.getByLabel(label, { exact: true }).fill(String(value));
  }
  await click('Use these budgets', modal);
  const route = modal.locator('.tc-passive-plan');
  await has(route, /27 passive/);
  const common = control('Set all travel nodes', route);
  assert.equal(await common.inputValue(), '');
  await common.selectOption('dexterity');
  await route.locator('summary').first().click();
  const choices = route.locator('select[aria-label^="Travel choice for node "]');
  assert.ok((await choices.count()) > 1);
  assert.equal(await choices.first().inputValue(), 'dexterity');
  await choices.first().selectOption('strength');
  assert.equal(await choices.first().inputValue(), 'strength');
  assert.equal(await choices.last().inputValue(), 'dexterity');
  await route.locator('header').scrollIntoViewIfNeeded();
  await capture('travel');
  await overflow();
  await dismiss();
  await reset();
  await verify('class-based route cost and individual travel attribute choices');
  await pick('Voltaxic Rift');
  await click('Board');
  await modal.locator('.concept-transfer').waitFor();
  const checked = modal.getByRole('checkbox');
  assert.equal(await checked.count(), 3);
  await checked.last().uncheck();
  await capture('board');
  await click('Stage selected pins', modal);
  await heading.waitFor();
  assert.equal(await ui.locator('.tc-pins [aria-label^="Unpin "]').count(), 2);
  await click('Board');
  await click('Stage in Canvas', modal);
  await page.waitForURL('**/#canvas');
  await page.locator('.canvas-card').first().waitFor();
  assert.equal(await page.locator('.canvas-card').count(), 3);
  await verify('explicit board subset and separate Canvas board');
  await page.goBack();
  await button('Discover').click();
  await search.waitFor();
  if (await button('Clear', ui).isVisible()) await reset();
  await control('Starting character', ui).selectOption('current');
  await pick('Voltaxic Rift');
  await click('Try this idea');
  await modal.locator('.poe2-plan-preview').waitFor();
  await verify('current build captured');
  const changed = JSON.stringify({
    ...JSON.parse(build),
    name: 'Different character',
    className: 'Warrior',
  });
  // Use a real cross-tab storage event. The platform owns build-change notifications.
  const other = await page.context().newPage();
  await other.goto(new URL('/poe2/character/classes.json', page.url()).href);
  await other.evaluate(([key, value]) => localStorage.setItem(key, value), [buildKey, changed]);
  await other.close();
  await has(modal.getByRole('alert'), /active build changed/);
  assert.equal(await modal.locator('[inert] .poe2-plan-preview').count(), 1);
  await dismiss();
  await status();
  assert.equal(await read(), changed);
  console.log('Verified active character switch during an open trial');
}
