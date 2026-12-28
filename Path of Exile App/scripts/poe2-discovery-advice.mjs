/** Production-browser advice journey for Theorycrafting and Link Studio. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

export async function adviceJourney({ browser, origin, dir, buildKey, errors }) {
  const log = (message) => {
    errors.push('Advice · ' + message);
    console.error(message);
  };
  const response = await fetch(origin + '/poe2/skills/data.json');
  assert.equal(response.ok, true, 'offline skill data is available');
  const catalog = await response.json();
  const skills = catalog.gems ?? catalog.skills ?? [];
  const itemResponse = await fetch(origin + '/poe2/items/items.json');
  assert.equal(itemResponse.ok, true, 'offline item data is available');
  const itemData = await itemResponse.json();
  const bow = (itemData.bases ?? []).find(
    (row) => row.itemClass === 'Bow' && row.allowedSlots?.includes('main-hand'),
  );
  assert.ok(bow, 'a normal main-hand Bow source is available for the test fixture');
  const skill =
    skills.find((row) => row.kind === 'active' && row.selectable && /^Arc$/i.test(row.name)) ??
    skills.find(
      (row) => row.kind === 'active' && row.selectable && row.recommendedSupportIds?.length,
    );
  assert.ok(skill, 'a selectable active skill with source recommendations is available');
  const definitions = (skill.skillDefinitions ?? []).filter(
    (row) => !row.supportRules && row.statSets?.length,
  );
  const primary = definitions.filter((row) => row.primary);
  const def =
    primary.length === 1 ? primary[0] : definitions.length === 1 ? definitions[0] : undefined;
  const statSet = def?.statSets?.[0];
  assert.ok(def && statSet, 'the fixture skill has one unambiguous active source grant');
  const fixture = JSON.stringify({
    className: 'Ranger',
    level: 100,
    baseStats: { strength: 600, dexterity: 600, intelligence: 600 },
    weaponSet: 1,
    notes: 'Advice journey fixture',
    calculation: { campaignRewards: { 'act4.tawhoa.dexterity': 'present' } },
    weaponSets: { 1: { 'main-hand': { ...bow, itemId: bow.id } } },
    poe2Skills: [
      {
        groupId: 'advice-browser-fixture',
        name: skill.name,
        skillId: skill.id,
        skillDefinitionId: def?.id,
        statSetId: statSet?.id,
        level: 20,
        quality: 0,
        selected: true,
        skillPart: 1,
        enabled: true,
        weaponSet: 1,
        supports: [],
        supportMetadata: {},
      },
    ],
    qa: 'isolated-advice',
  });
  let persisted = fixture;

  async function pass(width, height, tag) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const capture = (name) =>
      page.screenshot({ path: resolve(dir, `advice-${tag}-${name}.png`), animations: 'disabled' });
    const button = (name, root = page) => root.getByRole('button', { name, exact: true });
    const stored = () => page.evaluate((key) => localStorage.getItem(key), buildKey);
    const checkStored = async (label) =>
      assert.equal(await stored(), persisted, 'persistent character unchanged · ' + label);
    const studio = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: `Link studio · ${skill.name}` }) });
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (!url.startsWith(origin + '/')) {
        log(tag + ' external request ' + url);
        return route.abort();
      }
      return route.continue();
    });
    await page.addInitScript(
      ({ key, value }) => {
        localStorage.setItem(key, value);
        localStorage.setItem('poe-companion.interface.v1', 'carbon');
      },
      { key: buildKey, value: fixture },
    );
    page.on('pageerror', (error) => log(tag + ' ' + (error.stack ?? error.message)));
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning')
        log(tag + ' ' + message.text().slice(0, 350));
    });
    page.on('response', (result) => {
      if (result.status() >= 400) log(tag + ' ' + result.status() + ' ' + result.url());
    });
    try {
      await page.goto(origin + '/#theorycrafting', { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Theorycrafting' }).waitFor();
      persisted = await stored();
      await button('Skill first').click();
      await button('Current build').click();
      await button(/^(Choose a skill|Change skill)/).click();
      const chooser = page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: 'Choose a skill' }) });
      const skillSearch = chooser.getByRole('searchbox', { name: 'Search theorycrafting skills' });
      await skillSearch.fill(skill.name);
      await chooser
        .getByRole('button', { name: new RegExp(`^Choose ${skill.name}(?:, saved build skill)?$`) })
        .first()
        .click();
      await page.getByRole('heading', { name: skill.name, exact: true }).first().waitFor();
      await button('Source picks').click();
      const sourceList = page.getByRole('region', { name: 'Supports listed by the skill source' });
      const picks = sourceList.locator('.poe2-theory-support .poe2-artwork');
      await picks.first().waitFor();
      assert.equal(await picks.count(), new Set(skill.recommendedSupportIds).size);
      await button('Compare with advice').click();
      const side = page.locator('.theory-pick-advice .concept-advice');
      await side.waitFor();
      const listBox = await sourceList.boundingBox();
      const adviceBox = await side.boundingBox();
      assert.ok(listBox && adviceBox);
      if (width > 1000) assert.ok(adviceBox.x >= listBox.x + listBox.width, 'Parallel lists');
      else assert.ok(adviceBox.y + adviceBox.height <= listBox.y, 'Stacked on a phone');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await capture('source-advice');
      await button('Hide advice').click();
      await side.waitFor({ state: 'hidden' });
      await checkStored('source comparison');
      await button('Experiment').click();
      const advice = page.getByRole('region', { name: 'Support advice for this concept' });
      const payoff = page.getByRole('combobox', { name: 'Intended payoff' });
      await payoff.waitFor();
      await payoff.selectOption({ index: 1 });
      await button('Concept advice and support pairs').click();
      await advice.waitFor();
      await advice.locator('select[aria-label="Support results"]').selectOption('pairs', { force: true });
      await advice
        .locator('[data-role="pair"]')
        .first()
        .waitFor({ state: 'attached' })
        .catch(() => {});
      assert.ok(
        (await advice.innerText()).match(/Pairs|No checked pair/i),
        'pair view is rendered',
      );
      await capture('theory-pairs');
      await button(/Plan a package of two or three links/).click();
      const sequence = page.getByRole('region', { name: 'Support package builder' });
      await sequence.waitFor();
      await sequence.getByRole('button', { name: 'Damage', exact: true }).click();
      const choices = sequence.locator('.sequence-choice');
      let replayed = false;
      for (let index = 0; index < (await choices.count()); index++) {
        const card = choices.nth(index);
        await card.locator('.sequence-choice-summary').click();
        const chooseLink = card.getByRole('button', { name: 'Choose this link' });
        await chooseLink.waitFor();
        if (!(await chooseLink.isDisabled())) {
          await chooseLink.click();
          replayed = true;
          break;
        }
        await card.locator('.sequence-choice-summary').click();
      }
      if (replayed) {
        assert.match(
          await sequence.locator('.sequence-steps').innerText(),
          /Choose support/,
          'the first choice is replayed and the next package step is available',
        );
        await payoff.selectOption({ index: 2 });
        await sequence.getByRole('alert').filter({ hasText: 'trial build changed' }).waitFor();
      } else {
        assert.equal(
          await choices.count(),
          0,
          'no fit suggestions are reported when all exact checks are unavailable',
        );
      }
      await capture('theory-sequence');
      if (width <= 500) {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.equal(overflow, 0, 'narrow advice has no page overflow');
      }
      await checkStored('Theorycrafting advice and pair selection');

      await page.goto(origin + '/#skills', { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Skills', exact: true }).waitFor();
      const search = page.getByRole('searchbox', { name: 'Search gems' });
      await search.fill(skill.name);
      const result = page.locator('.poe2-skill-result').getByText(skill.name, { exact: true }).first();
      await result.waitFor();
      await result.click();
      const addSkill = button('Add to this set');
      if ((await addSkill.count()) && (await addSkill.isVisible())) await addSkill.click();
      const socketRack = page.locator('.socket-rack');
      await socketRack.waitFor();
      for (let index = 0; index < 2; index++) {
        const candidate = page
          .locator('.socket-results')
          .getByRole('button', { name: /^Add .* to socket / })
          .first();
        await candidate.waitFor();
        await candidate.click();
      }
      const settings = page.locator('.poe2-skill-detail').getByText(/^Support settings ·/);
      let configuredNames = [];
      if (await settings.count()) {
        await settings.click();
        const supportRows = page.locator('.poe2-skill-detail .poe2-skill-supports li');
        if (await supportRows.count()) {
          configuredNames = await supportRows.locator('strong').allTextContents();
          for (let index = 0; index < (await supportRows.count()); index++) {
            const row = supportRows.nth(index);
            if (await row.getByLabel('Level').count()) await row.getByLabel('Level').fill('1');
            if (await row.getByLabel('Quality').count()) await row.getByLabel('Quality').fill('0');
            const enabled = row.getByRole('checkbox', { name: 'Enabled' });
            if (index === 0 && (await enabled.isChecked())) await enabled.uncheck();
          }
        }
      }
      assert.equal(
        configuredNames.length,
        2,
        'two source-supported links are present for Link Studio checks',
      );
      persisted = await stored();
      await page.locator('.skills-tools-disclosure > summary').click();
      await button(/Link studio/).click();
      await page.getByRole('heading', { name: `Link studio · ${skill.name}` }).waitFor();
      const source = studio.getByRole('combobox', { name: 'Advise from' });
      await source.waitFor();
      const openAdvice = async () => {
        await studio.getByRole('button', { name: /^Concept advice and support pairs/ }).click();
        const panel = studio.getByRole('region', { name: 'Support advice for this concept' });
        await panel.waitFor();
        await panel.locator('.ca-settings > summary').click();
        return panel;
      };
      let panel = await openAdvice();
      await panel.getByRole('combobox', { name: 'Intended payoff' }).selectOption({ index: 2 });
      const currentColumn = studio.locator('.link-studio-current');
      await currentColumn.getByText('Disabled', { exact: true }).first().waitFor();
      await currentColumn.getByText(configuredNames[0], { exact: true }).first().waitFor();
      await currentColumn.getByText(configuredNames[1], { exact: true }).first().waitFor();
      await checkStored('Link Studio current source and goal change');
      await button('Use live as A', studio).click();
      await source.selectOption('pinned');
      panel = await openAdvice();
      await panel.getByRole('combobox', { name: 'Intended payoff' }).selectOption({ index: 2 });
      await source.selectOption('current');
      panel = await openAdvice();
      await panel.getByRole('combobox', { name: 'Intended payoff' }).selectOption({ index: 2 });
      const currentTry = panel.locator('.ca-rows article[data-status="eligible"] button').first();
      await currentTry.waitFor();
      await currentTry.click();
      const proposedCurrent = studio.locator('.link-studio-rack[aria-label="Concept 2 sockets"]');
      await proposedCurrent.waitFor();
      const currentProposal = await proposedCurrent
        .locator('select')
        .evaluateAll((rows) => rows.map((row) => row.value).filter(Boolean));
      assert.equal(currentProposal.length, 3, 'Try adds the checked link to a session-only draft');
      await checkStored('tried current advice in a session draft');
      await button('New from live', studio).click();
      const draftOption = source
        .locator('option')
        .filter({ hasText: /Variant 3/ })
        .first();
      const draftId = await draftOption.getAttribute('value');
      assert.ok(draftId?.startsWith('draft-'), 'copied current creates a selectable session draft');
      await source.selectOption(draftId);
      panel = await openAdvice();
      await panel.getByRole('combobox', { name: 'Intended payoff' }).selectOption({ index: 3 });
      await panel.getByText(/No Chaos hit yet/).waitFor();
      const firstFit = panel.locator('.ca-rows article[data-status="eligible"]').first();
      assert.match(await firstFit.innerText(), /Esh's Radiance/);
      assert.match(await firstFit.innerText(), /Adds Chaos to this hit/);
      assert.match(await firstFit.innerText(), /Shock counts once/);
      await capture('link-studio-draft-advice');
      await checkStored('current, pinned and draft advice sources');

      await button('Empty draft', studio).click();
      const empty = studio.locator('.link-studio-rack[aria-label="Variant 4 sockets"]');
      await empty.waitFor();
      for (let index = 0; index < 5; index++) {
        const socket = empty.getByRole('combobox', { name: `Variant 4 socket ${index + 1}` });
        const value = await socket.locator('option').nth(1).getAttribute('value');
        assert.ok(value, `draft socket ${index + 1} has a source-supported choice`);
        await socket.selectOption(value);
      }
      await source.selectOption('draft-4');
      const expanded = await openAdvice();
      const replace = expanded.getByRole('combobox', { name: 'Support socket to replace' });
      await replace.waitFor();
      assert.ok(
        (await replace.locator('option').count()) > 1,
        'full draft exposes a support replacement choice',
      );
      await replace.selectOption({ index: 1 });
      const replacedId = await replace.inputValue();
      await expanded.locator('select[aria-label="Support results"]').selectOption('pairs', { force: true });
      assert.ok(replacedId, 'an explicit source socket is selected for replacement');
      await expanded.getByText('Lost on replacement', { exact: true }).waitFor();
      assert.match(
        await expanded.innerText(),
        /Lost on replacement/,
        'replacement advice reports the effect removed with the chosen support',
      );
      await checkStored('draft-only advice trial');
      await capture('link-studio-drafts');
      if (width <= 500) {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.equal(overflow, 0, 'narrow Link Studio has no page overflow');
      }
      console.log(
        'Passed advice journey',
        tag,
        skill.name,
        'linked supports',
        configuredNames.length,
      );
    } catch (error) {
      await capture('failure').catch(() => {});
      console.error((await page.locator('body').innerText()).slice(-2000));
      throw error;
    } finally {
      await context.close();
    }
  }
  await pass(1366, 900, 'desktop');
  await pass(390, 844, 'narrow');
}
