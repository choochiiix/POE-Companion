import assert from 'node:assert/strict';
import { loadPlayerData, playerBuilds } from './poe2-player-corpus.mjs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = spawn(process.execPath, ['renderer/server.mjs'], {
  cwd: appRoot,
  env: { ...process.env, RENDERER_PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
let context;
let serverUrl;
let stderr = '';

function waitForServer() {
  return new Promise((resolveReady, reject) => {
    let stdout = '';
    const timeout = setTimeout(() => reject(new Error(`Renderer startup timed out. ${stderr}`)), 15_000);
    server.stdout.on('data', chunk => {
      stdout += chunk.toString();
      const match = stdout.match(/React renderer: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) { clearTimeout(timeout); resolveReady(match[1]); }
    });
    server.stderr.on('data', chunk => { stderr += chunk.toString(); });
    server.on('error', error => { clearTimeout(timeout); reject(error); });
    server.on('exit', code => reject(new Error(`Renderer exited before becoming ready (${code}). ${stderr}`)));
  });
}

try {
  serverUrl = await waitForServer();
  const appTree = await fetch(`${serverUrl}/poe2/tree/tree.json`).then(response => response.json());
  const rootId = appTree.classStartNodeIds.Monk;
  const firstNodeId = appTree.nodes[rootId].links.find(id => appTree.nodes[id] &&
    appTree.nodes[id].type !== 'masteryMarker' && !appTree.nodes[id].ascendancyId);
  assert.ok(firstNodeId && firstNodeId !== rootId, 'Monk start has a reachable ordinary passive');
  const initialBuild = [...playerBuilds(loadPlayerData())].find(c => c.name === 'Monk/Falling Thunder').start;
  const absentRewards = initialBuild.calculation.campaignRewards;
  assert.equal(Object.keys(absentRewards).length, 18);
  assert.ok(Object.values(absentRewards).every(value => value === 'absent'));
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const width of [1440, 390]) {
    context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', error => { throw error; });
    await page.addInitScript(build => {
      if (localStorage.getItem('__progressionQaSeeded') === 'true') return;
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(build));
      localStorage.setItem('__progressionQaSeeded', 'true');
    }, initialBuild);
    await page.goto(serverUrl);
    await page.locator('.app-shell[data-game="poe2"]').waitFor();
    await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Character', exact: true }).click();
    await page.locator('.app-shell[data-route="character"]').waitFor();

    const level = page.getByRole('spinbutton', { name: 'Character level' });
    await level.fill('2');
    await level.blur();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || 'null')?.level === 2);
    assert.equal(await level.inputValue(), '2');
    await page.locator('.sheet-progression').getByText('1 passive point from levels', { exact: true }).waitFor();
    const identity = page.locator('.sheet-identity');
    assert.ok(await identity.evaluate(el => el.scrollWidth <= el.clientWidth), 'Character identity fits at ' + width);

    await page.evaluate(id => sessionStorage.setItem('poe2.tree.pendingNodeId', id), firstNodeId);
    await page.getByRole('navigation', { name: 'App sections' }).getByRole('button', { name: 'Skill tree', exact: true }).click();
    await page.locator('.app-shell[data-route="tree"]').waitFor();
    const allocate = page.getByRole('button', { name: 'Allocate shortest path', exact: true });
    await allocate.waitFor({ state: 'visible' });
    await allocate.click();
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || 'null')
      ?.tree?.allocatedNodeIds?.includes(id), firstNodeId);
    const refund = page.getByRole('button', { name: 'Refund node', exact: true });
    await refund.waitFor({ state: 'visible' });
    await refund.click();
    await page.waitForFunction(id => !JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || 'null')
      ?.tree?.allocatedNodeIds?.includes(id), firstNodeId);
    await page.reload();
    await page.locator('.app-shell[data-route="tree"]').waitFor();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('poe-companion.poe2.build.v1') || 'null'));
    assert.equal(saved.level, 2, 'level edit survives reload');
    assert.equal(saved.tree.allocatedNodeIds.includes(firstNodeId), false, 'refund survives reload');
    assert.deepEqual(saved.calculation.campaignRewards, absentRewards, 'level edit preserves explicit reward state');
    console.log(`PASS level edit, Monk first passive allocation, refund, and reload at ${width}px`);
    await context.close();
    context = undefined;
  }
} finally {
  await context?.close();
  await browser?.close();
  server.kill();
}
