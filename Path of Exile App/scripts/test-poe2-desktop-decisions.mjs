import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const args = process.argv.slice(2);
const option = name => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};
const has = name => args.includes(name);
const exePath = option('--exe') && path.resolve(option('--exe'));
const development = has('--dev');
const keepProfile = has('--keep-profile');
const outputRoot = path.resolve(option('--output') || path.join(tmpdir(), 'poe2-desktop-decisions'));

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage:
  node scripts/test-poe2-desktop-decisions.mjs --exe <absolute-path-to-packaged-exe> [--output <dir>] [--keep-profile]
  node scripts/test-poe2-desktop-decisions.mjs --dev [--output <dir>] [--keep-profile]

The runner creates a temporary Electron user-data profile, blocks renderer requests outside
the local app origin, writes one synthetic import fixture, and removes the profile on exit
unless --keep-profile is supplied. Missing workflows fail the check.`);
  process.exit(0);
}
if (development === Boolean(exePath)) {
  console.error('Choose exactly one launch target: --exe <packaged-exe> or --dev.');
  process.exit(2);
}

const profile = await mkdtemp(path.join(tmpdir(), 'poe2-desktop-decisions-'));
const userData = path.join(profile, 'electron-user-data');
const fixturePath = path.join(profile, 'qa-monk-build.json');
const reportPath = path.join(profile, 'measurements.json');
const measurements = { mode: development ? 'development' : 'packaged', startedAt: new Date().toISOString(), phases: {} };
const failures = [];
const unavailable = [];
let app;
let page;
let localOrigin;
let port;

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const address = server.address();
  await new Promise(resolve => server.close(resolve));
  return address.port;
}

function elapsed(start) { return Math.round(performance.now() - start); }

async function memorySnapshot(label) {
  const result = await page.evaluate(() => {
    const memory = performance.memory;
    return {
      jsHeapUsedBytes: memory?.usedJSHeapSize ?? null,
      jsHeapTotalBytes: memory?.totalJSHeapSize ?? null,
      domNodes: document.getElementsByTagName('*').length,
      route: document.querySelector('.app-shell')?.getAttribute('data-route') ?? null,
    };
  });
  const electronProcesses = await app.evaluate(({ app }) => app.getAppMetrics().map(row => ({
    type: row.type,
    pid: row.pid,
    workingSetSizeKb: row.memory?.workingSetSize ?? null,
    privateBytesKb: row.memory?.privateBytes ?? null,
  })));
  measurements.phases.memory ??= [];
  measurements.phases.memory.push({ label, ...result, electronProcesses });
}

async function openRoute(label) {
  const navigation = page.getByRole('navigation', { name: 'App sections' });
  const target = navigation.getByRole('button', { name: label, exact: true });
  if (await target.count()) {
    await target.click();
  } else {
    const route = ({ 'Build Studio': 'studio', Character: 'character', Skills: 'skills',
      'Skill tree': 'tree', Items: 'items', Settings: 'settings' })[label];
    if (!route) throw new Error(`No route mapping exists for ${label}.`);
    await page.evaluate(next => { location.hash = next; }, route);
    await page.waitForFunction(next => document.querySelector('.app-shell')?.getAttribute('data-route') === next, route);
  }
}

try {
  await mkdir(outputRoot, { recursive: true });
  port = development ? await freePort() : 4317;
  localOrigin = `http://127.0.0.1:${port}`;
  const electronExecutable = development
    ? require('electron')
    : exePath;
  if (!development) {
    const executableStat = await stat(electronExecutable).catch(() => undefined);
    assert.ok(executableStat?.isFile(), `Packaged executable does not exist: ${electronExecutable}`);
  }
  if (!development) {
    const probe = createServer();
    await new Promise((ok, reject) => probe.once('error', () => reject(Error('Port 4317 is occupied. Close the existing local app before packaged QA.')))
      .listen(port, '127.0.0.1', ok));
    await new Promise(resolve => probe.close(resolve));
  }
  const launchArgs = [`--user-data-dir=${userData}`, '--no-first-run'];
  if (development) launchArgs.push('desktop/main.cjs');
  const launchEnv = {
    ...process.env,
    ...(development ? { POE_COMPANION_TEST_PORT: String(port) } : {}),
    POE_MARKET_DIR: path.join(profile, 'market'),
  };
  // Electron's own server child uses this flag; it must not leak into the GUI parent.
  delete launchEnv.ELECTRON_RUN_AS_NODE;
  const launched = performance.now();
  app = await _electron.launch({
    executablePath: electronExecutable,
    args: launchArgs,
    cwd: appRoot,
    env: launchEnv,
    timeout: 45_000,
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(12_000);
  const pageErrors = [];
  const outsideRequests = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(localOrigin + '/')) return route.continue();
    outsideRequests.push(url);
    return route.abort();
  });
  await page.waitForURL(`${localOrigin}/**`, { timeout: 25_000 });
  await page.locator('.app-shell[data-game="poe2"]').waitFor();
  const effectiveUserData = await app.evaluate(({ app }) => app.getPath('userData'));
  assert.equal(path.resolve(effectiveUserData), path.resolve(userData), 'Electron did not use the isolated profile');
  measurements.origin = localOrigin;
  measurements.profileIsolated = true;
  measurements.executable = development ? 'local Electron development target' : electronExecutable;

  // Capture the first selector before import or any other route can warm its data requests.
  await openRoute('Build Studio');
  const studio = page.locator('.build-studio');
  await studio.waitFor();
  const newBuild = studio.getByRole('button', { name: 'New build', exact: true });
  if (await newBuild.count()) {
    let start = performance.now();
    await newBuild.click();
    const classButtons = studio.getByRole('group', { name: 'Starting class' }).getByRole('button');
    await classButtons.first().waitFor();
    measurements.phases.firstSelectionColdMs = elapsed(launched);
    measurements.phases.selectionAfterStudioMs = elapsed(start);
    start = performance.now();
    await classButtons.filter({ hasText: 'Monk' }).click();
    await studio.getByRole('group', { name: 'Starting skill' }).getByRole('button').first().waitFor();
    measurements.phases.firstSelectionWarmMs = elapsed(start);
    await memorySnapshot('studio-start-selection');
  } else {
    unavailable.push('first selection: New build control not present');
  }

  // Keep the fixture under the temporary profile and import it through the visible transfer UI.
  const fixture = JSON.parse(await readFile(path.join(appRoot,
    'renderer/src/features/poe2/intelligence/doctor-supported-fixture.json'), 'utf8'));
  const fixtureEnvelope = {
    format: 'poe-companion-build', formatVersion: 1, game: 'poe2', schemaVersion: 1,
    snapshotVersion: 'poe2-1.0.0-hotfix9', patch: '1.0.0 Hotfix 9', build: fixture,
  };
  await writeFile(fixturePath, JSON.stringify(fixtureEnvelope, null, 2));
  // Studio can review a file in place. Keep Settings as the separate-variant commit path.
  const savedBuilds = () => page.evaluate(() => ({
    working: localStorage.getItem('poe-companion.poe2.build.v1'),
    variants: localStorage.getItem('poe-companion.poe2.lab.v1'),
  }));
  const beforeReview = await savedBuilds();
  const workflow = studio.getByRole('group', { name: 'Start a Studio workflow' });
  await workflow.getByRole('button', { name: 'Import my character', exact: true }).click();
  await studio.getByLabel('Local build, guidance or PoB2 file').setInputFiles(fixturePath);
  await studio.getByRole('button', { name: 'Review import', exact: true }).click();
  const preview = studio.getByRole('region', { name: 'Review imported build' });
  await preview.getByText('File validated', { exact: true }).waitFor();
  await preview.getByText('Monk · Level 100', { exact: true }).waitFor();
  await workflow.getByRole('button', { name: 'Start fresh', exact: true }).click();
  await studio.getByRole('button', { name: 'Monk', exact: true, pressed: true }).waitFor();
  assert.deepEqual(await savedBuilds(), beforeReview, 'Reviewing a Studio import changed saved builds');

  await openRoute('Settings');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.waitFor();
  const importButton = settings.getByRole('button', { name: 'Import build JSON', exact: true });
  if (await importButton.count()) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), importButton.click()]);
    assert.equal(await chooser.element().getAttribute('aria-label'), 'Choose a PoE2 build JSON file');
    await chooser.setFiles(fixturePath);
    const importedReview = settings.getByRole('region', { name: 'Imported build review' });
    await importedReview.waitFor();
    const createCopy = importedReview.getByRole('button', { name: 'Create separate variant', exact: true });
    await createCopy.click();
    await page.getByText('Imported build created as a separate variant.', { exact: true }).waitFor();
    measurements.phases.import = { status: 'passed', method: 'validated build JSON created as separate variant' };
  } else {
    unavailable.push('import: Build transfer import control not present');
  }
  await page.keyboard.press('Escape');
  await settings.waitFor({ state: 'hidden' });

  // Add a synthetic full ring text through the actual clipboard inbox, then wait for its slot comparison.
  await openRoute('Items');
  const itemTools = page.getByRole('button', { name: 'Item tools', exact: true });
  await itemTools.waitFor();
  await itemTools.click();
  const toolMenu = page.getByRole('group', { name: 'Item tools', exact: true });
  await toolMenu.getByRole('button', { name: 'Library', exact: true }).waitFor();
  await toolMenu.getByRole('button', { name: 'Rare editor', exact: true }).waitFor();
  await toolMenu.getByRole('button', { name: 'Item vault', exact: true }).waitFor();
  await toolMenu.getByRole('button', { name: 'Library', exact: true }).click();
  const pasteItem = page.locator('[data-page="items"]').getByRole('button', { name: 'Paste item', exact: true });
  if (await pasteItem.count()) {
    const start = performance.now();
    await pasteItem.click();
    const inbox = page.getByRole('dialog').filter({ has: page.getByRole('region', { name: 'Clipboard inbox' }) });
    await inbox.waitFor();
    await inbox.getByRole('textbox', { name: 'English item text' }).fill(
      ['Item Class: Rings', 'Rarity: Rare', 'Swift Loop', 'Iron Ring', '--------', 'Item Level: 82', '--------',
        'Adds 1 to 4 Physical Damage to Attacks (implicit)', '--------',
        '+120 to maximum Life', '+28 to Strength', '+31% to Cold Resistance'].join('\n'),
    );
    await inbox.getByRole('button', { name: 'Add to batch', exact: true }).click();
    await inbox.locator('.clipboard-loot-comparison').waitFor({ state: 'visible' });
    const comparison = inbox.getByRole('region', { name: 'Goal comparison' });
    const slots = comparison.getByRole('group', { name: 'Destination slot' });
    await slots.getByRole('button', { name: /^Replace Ring 2\b/, pressed: true }).waitFor();
    await comparison.getByRole('heading', { name: 'Ring 2 meets your goals', exact: true }).waitFor();
    const compareAll = comparison.getByRole('button', { name: 'Compare all slots', exact: true });
    await compareAll.waitFor();
    if (await compareAll.count()) {
      await compareAll.click();
      const result = comparison.getByRole('region', { name: 'Slot results' });
      await result.waitFor({ state: 'visible' });
      await result.getByText('Ring 2 meets every selected goal.', { exact: true }).waitFor();
      measurements.phases.firstComparisonMs = elapsed(start);
      measurements.phases.firstComparisonStatus = 'ring 2 meets all three resistance floors';
      const table = result.getByRole('table', { name: 'Build goals by replacement slot' });
      const ringTwo = table.getByRole('button', { name: /^Replace Ring 2\b/, pressed: true });
      await ringTwo.waitFor();
      for (const stat of ['fire', 'cold', 'lightning']) {
        const cell = table.locator(`tr[data-stat="${stat}"] .swap-result[data-selected=true]`);
        assert.equal(await cell.getAttribute('data-result'), 'met', stat + ' floor in Ring 2');
      }
      const warm = performance.now();
      await comparison.getByLabel('Campaign penalty (%)', { exact: true }).fill('-30');
      await table.locator('.decision-reasons').getByText('Cold short by 4 points.', { exact: true }).waitFor();
      const minimum = comparison.locator('.swap-minimum');
      await minimum.getByText('Minimum roll for Ring 2', { exact: true }).waitFor();
      await minimum.getByText('+35% Cold', { exact: true }).waitFor();
      measurements.phases.repeatComparisonMs = elapsed(warm);
      await ringTwo.waitFor();
      const cold = table.getByRole('row', { name: /^Cold\b/ });
      const selected = cold.locator('.swap-result[data-selected=true]');
      assert.equal(await selected.locator('.swap-reading b').innerText(), '71%');
      assert.equal(await selected.locator('.swap-shortfall').innerText(), '4 points short');
      assert.equal(await selected.locator('.swap-uncapped').innerText(), '71% uncapped · 75% cap');
      await inbox.getByRole('button', { name: 'Save item plan', exact: true }).click();
      await inbox.getByText(/Plan saved for .*Ring 2/).waitFor();
      measurements.phases.firstComparisonEntry = 'Paste item → Clipboard inbox → Compare all slots';
    } else unavailable.push('first comparison: all-slot comparison is not available for the synthetic pasted ring in this renderer');
  } else unavailable.push('first comparison: Paste item entry point not present');
  if (await page.getByRole('dialog').count()) {
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').last().waitFor({ state: 'hidden' }).catch(() => {});
  }

  // Workspace changes exercise lazy pages and record JS heap / DOM counts after each transition.
  for (const route of ['Character', 'Skills', 'Skill tree', 'Items', 'Build Studio']) {
    await openRoute(route);
    await page.waitForFunction(expected => document.querySelector('.app-shell')?.getAttribute('data-route') === expected,
      route === 'Build Studio' ? 'studio' : ({ Character: 'character', Skills: 'skills', 'Skill tree': 'tree', Items: 'items' })[route]);
    await page.waitForTimeout(150);
    await memorySnapshot(route);
  }

  await studio.getByRole('button', { name: 'Overview', exact: true }).click();
  const portrait = await studio.locator('.studio-hero > .studio-portrait').boundingBox();
  assert.ok(portrait && portrait.width > 0 && Math.abs(portrait.width - portrait.height) < 1,
    'Build Studio must preserve the square character portrait inside the wide desktop banner.');

  // Seed linked records only in the isolated source profile. The archive buttons, file validation,
  // confirmation, ID remapping and restore run through the production controls.
  const savedVault = JSON.parse(await readFile(path.join(appRoot,
    'renderer/src/features/poe2/item-vault/fixtures/previous-main-vault.json'), 'utf8'));
  const originalId = await page.evaluate(vault => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    const lab = read('poe-companion.poe2.lab.v1');
    const monk = lab.variants.find(entry => entry.build.className === 'Monk' && entry.build.level === 100);
    const plan = read('poe-companion.poe2.item-plan.v1:' + monk.id);
    monk.notes = 'Keep my detour';
    lab.variants.push({ ...monk, id: 'test-stage', name: 'Cold stage', notes: '' });
    save('poe-companion.poe2.lab.v1', lab);
    save('poe-companion.targets.v1.poe2', [[monk.id, 'test-stage']]);
    save('poe-companion.poe2.notes.v1', { format: 'poe-companion-poe2-notebook', version: 1,
      activeId: 'test-note', notes: [{ id: 'test-note', title: 'Ring goal', body: 'Find four cold',
        created: 1, updated: 1, links: [], starred: false, buildId: monk.id }] });
    save('poe-companion.poe2.item-vault.v1', vault);
    const piece = vault.entries[0];
    save('poe-companion.poe2.vault-loadouts.v1', { version: 1, loadouts: [
      { id: 'test-outfit', name: 'Monk set', pieces: { 'main-hand': { id: piece.id, updatedAt: piece.updatedAt } } },
    ] });
    save('poe-companion.poe2.recipe.v1', { version: 1, game: 'poe2', name: 'Ring plan',
      patch: '1.0.0.2.8', baseId: plan.baseId, itemLevel: plan.itemLevel, seed: 42,
      steps: [], targets: [], summarySpend: {} });
    save('poe-companion.poe2.loot-filter-sets.v1', [{ id: 'test-filter', name: 'Ring drops', rules: [
      { id: 'test-iron', label: 'Iron Ring', bases: ['Iron Ring'], enabled: true, minLevel: 82, border: 1 },
    ] }]);
    return monk.id;
  }, savedVault);
  // Back up the active Lab character and its exact roll goal into a second profile.
  await openRoute('Settings');
  const archive = page.locator('.workspace-archive');
  await archive.waitFor();
  if (await archive.count()) {
    await archive.scrollIntoViewIfNeeded();
    const exportArchive = page.getByRole('button', { name: /Download archive/i });
    const importArchive = page.getByLabel(/Select workspace archive JSON file/i);
    if (await exportArchive.count() && await importArchive.count()) {
      const archivePath = path.join(profile, 'workspace-backup.json');
      await app.evaluate(({ session }, file) => {
        session.defaultSession.once('will-download', (_event, download) => {
          download.setSavePath(file);
          download.once('done', (_, result) => { globalThis.backupState = result; });
        });
      }, archivePath);
      await exportArchive.first().click();
      await archive.locator('[role="status"], [role="alert"]').last().waitFor();
      const problem = await archive.locator('[role="alert"]').allTextContents();
      assert.deepEqual(problem, [], 'Workspace export failed · ' + problem.join(' '));
      const startDownload = performance.now();
      while (!await app.evaluate(() => globalThis.backupState) && elapsed(startDownload) < 12000)
        await new Promise(resolve => setTimeout(resolve, 100));
      assert.equal(await app.evaluate(() => globalThis.backupState), 'completed', 'Electron archive download');
      const backedUp = JSON.parse(await readFile(archivePath, 'utf8'));
      assert.ok(backedUp.entries.some(e => e.key.includes('item-plan') && e.value.rolls?.cold === 35),
        'Archive must contain the Ring 2 replacement minimum.');
    const archiveBytes = (await stat(archivePath)).size;

    // Close the source profile and restore into a second empty Electron user-data directory.
    await app.close();
    const recoveryUserData = path.join(profile, 'electron-recovery-user-data');
    const recoveryArgs = [`--user-data-dir=${recoveryUserData}`, '--no-first-run'];
    if (development) recoveryArgs.push('desktop/main.cjs');
    app = await _electron.launch({
      executablePath: electronExecutable, args: recoveryArgs, cwd: appRoot, timeout: 45_000,
      env: launchEnv,
    });
    page = await app.firstWindow();
    page.setDefaultTimeout(12_000);
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(localOrigin + '/')) return route.continue();
      outsideRequests.push(url);
      return route.abort();
    });
    await page.waitForURL(`${localOrigin}/**`, { timeout: 25_000 });
    await page.locator('.app-shell[data-game="poe2"]').waitFor();
    assert.equal(path.resolve(await app.evaluate(({ app }) => app.getPath('userData'))),
      path.resolve(recoveryUserData), 'Recovery launch did not use a clean second profile');
    await openRoute('Settings');
    const recoveryImport = page.getByLabel(/Select workspace archive JSON file/i);
    await recoveryImport.setInputFiles(archivePath);
    const restore = page.getByRole('button', { name: /Restore as copies|Restore workspace/i });
    await page.locator('.workspace-archive__consent input').check();
    await page.waitForFunction(() => !document.querySelector('.workspace-archive [role="alert"]')?.textContent.includes('Checking items'));
    assert.deepEqual(await page.locator('.workspace-archive [role="alert"]').allTextContents(), [], 'Restore validation blocked the file');
    await restore.click();
    await page.locator('.workspace-archive__status, .workspace-archive__error').last().waitFor();
    const restoreStatus = await page.locator('.workspace-archive__status, .workspace-archive__error').allTextContents();
    assert.match(restoreStatus.join(' '), /Restored/i);
    const recovered = await page.evaluate(() => {
      const lab = JSON.parse(localStorage.getItem('poe-companion.poe2.lab.v1'));
      return lab.variants.find(v => v.build.className === 'Monk' && v.build.level === 100);
    });
    assert.ok(recovered?.build.equipment['ring-two'], 'Restored character lost its second ring');
    assert.deepEqual(recovered.build.equipment['ring-two'], fixture.equipment['ring-two']);
    const plan = await page.evaluate(id => JSON.parse(localStorage.getItem('poe-companion.poe2.item-plan.v1:' + id)), recovered.id);
    assert.equal(plan?.buildId, recovered.id);
    assert.equal(plan?.rolls.cold, 35);
    assert.equal(plan?.slot, 'ring-two');
    assert.equal(plan.encounter.penalty, -30);
    assert.deepEqual(plan.goals, { fire: 75, cold: 75, lightning: 75 });
    assert.notEqual(recovered.id, originalId);
    assert.equal(recovered.notes, 'Keep my detour');
    const links = await page.evaluate(id => {
      const read = key => JSON.parse(localStorage.getItem(key));
      const guideId = read('poe-companion.targets.v1.poe2').find(pair => pair[0] === id)?.[1];
      const note = read('poe-companion.poe2.notes.v1').notes[0];
      const piece = read('poe-companion.poe2.vault-loadouts.v1').loadouts[0].pieces['main-hand'];
      return {
        guideId, guide: read('poe-companion.poe2.lab.v1').variants.find(row => row.id === guideId)?.name,
        note, piece, linked: read('poe-companion.poe2.item-vault.v1').entries.some(row => row.id === piece.id),
        recipe: read('poe-companion.poe2.recipe.v1'), rule: read('poe-companion.poe2.loot-filter-sets.v1')[0].rules[0],
      };
    }, recovered.id);
    assert.notEqual(links.guideId, 'test-stage');
    assert.equal(links.guide, 'Cold stage');
    assert.equal(links.note.buildId, recovered.id);
    assert.equal(links.note.body, 'Find four cold');
    assert.ok(links.linked);
    assert.notEqual(links.piece.id, savedVault.entries[0].id);
    assert.equal(links.recipe.baseId, plan.baseId);
    assert.equal(links.rule.minLevel, 82);
    assert.notEqual(links.rule.id, 'test-iron');
    measurements.phases.backupRecovery = { status: 'passed into a second empty profile', archiveBytes };
    } else unavailable.push('workspace backup and recovery: export or restore controls not present');
  } else unavailable.push('workspace backup and recovery: Workspace archive control not present');

  assert.deepEqual(pageErrors, [], 'Desktop renderer raised uncaught errors');
  assert.deepEqual(outsideRequests, [], 'Desktop renderer attempted requests outside its local origin');
  measurements.pageErrors = pageErrors;
  measurements.outsideRequests = outsideRequests;
  measurements.unavailable = unavailable;
  measurements.finishedAt = new Date().toISOString();
  measurements.elapsedSeconds = Math.round((Date.parse(measurements.finishedAt) - Date.parse(measurements.startedAt)) / 1000);
  await writeFile(reportPath, JSON.stringify(measurements, null, 2));
  const publicReport = path.join(outputRoot, `desktop-decisions-${Date.now()}.json`);
  await writeFile(publicReport, JSON.stringify(measurements, null, 2));
  console.log(`Report: ${publicReport}`);
  console.log(`Measurements: ${JSON.stringify(measurements.phases)}`);
  if (unavailable.length) {
    for (const row of unavailable) console.warn(`NOT AVAILABLE: ${row}`);
    failures.push(`${unavailable.length} expected workflow(s) are not available`);
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack || error.message : String(error));
} finally {
  await app?.close().catch(() => {});
  if (keepProfile) console.log(`Isolated profile and fixture retained at: ${profile}`);
  else if (path.dirname(profile) === path.resolve(tmpdir()) && path.basename(profile).startsWith('poe2-desktop-decisions-'))
    await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
}

if (failures.length) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exitCode = 1;
} else {
  console.log('PASS isolated Electron decision smoke and measurements');
}
