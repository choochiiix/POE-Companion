import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';

// Build the base into P8_BASELINE_DIR before building the candidate, then run this script.
const baselineDir = process.env.P8_BASELINE_DIR;
if (!baselineDir) throw Error('Set P8_BASELINE_DIR to a copy of the base renderer/dist.');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture = JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json', import.meta.url)));
const nova = JSON.parse(await readFile(new URL('../calculation-engine/poe2/validation/reference-driven/phase33-ice-nova-inputs.json', import.meta.url))).fixtures[0].companionBuild;
Object.assign(nova, { level: 10, ascendancy: '' });
Object.assign(nova.tree, { ascendancy: '', passivePointBudget: 9 });
Object.assign(nova.poe2Skills[0], { skillDefinitionId: 'ice_nova', skillInfusion: 'none', nearFrostbolt: false });
const baseServer = makeServer();
const handler = baseServer.listeners('request')[0]; baseServer.removeAllListeners('request');
baseServer.on('request', async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/' || path === '/index.html' || /^\/assets\/[A-Za-z0-9._-]+\.(js|css|svg|jpg|png)$/.test(path)) {
    try {
      const relative = path === '/' ? 'index.html' : path.slice(1);
      const body = await readFile(join(baselineDir, relative));
      const ext = relative.split('.').pop();
      res.writeHead(200, { 'Content-Type': ({html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml'})[ext], 'Cache-Control': 'no-store' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  } else handler(req,res);
});
const candidateServer = makeServer();
for (const server of [baseServer,candidateServer]) { server.listen(0,'127.0.0.1'); await once(server,'listening'); }
const origins = { baseline: `http://127.0.0.1:${baseServer.address().port}`, candidate: `http://127.0.0.1:${candidateServer.address().port}` };
const timings = [];
async function run(which, exercise, selectedFixture = fixture) {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const page = await context.newPage(); page.setDefaultTimeout(45000);
    const errors=[]; page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(value => {
      localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe2'));
      localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value));
      localStorage.setItem('p8-perf-sentinel','unchanged');
      window.__longTasks=[];
      new PerformanceObserver(list => window.__longTasks.push(...list.getEntries().map(entry=>({start:entry.startTime,duration:entry.duration})))).observe({type:'longtask', buffered:true});
    }, selectedFixture);
    await page.goto(origins[which]+'/#tree', { waitUntil:'domcontentloaded' });
    const cards=page.locator('.poe2-tree-recommendation-select');
    await cards.first().waitFor();
    const ready = await page.evaluate(() => performance.now());
    await page.waitForTimeout(1000);
    const evidence=await page.evaluate(ready=>({ready, longMs:window.__longTasks.filter(e=>e.start < ready).reduce((sum,e)=>sum+e.duration,0),
      transferBytes:performance.getEntriesByType('resource').reduce((sum,e)=>sum+e.transferSize,0), resources:performance.getEntriesByType('resource').filter(e=>e.name.includes('/poe2/')&&e.name.endsWith('.json')).map(e=>({path:new URL(e.name).pathname,bytes:e.encodedBodySize}))}),ready);
    const initial = await cards.allInnerTexts();
    assert.equal(initial.length,12, 'Fixture retains twelve suggestions');
    const initialSave=await page.evaluate(()=>localStorage.getItem('poe-companion.poe2.build.v1'));
    let life,hit,preview;
    if (exercise) {
      const choose=async name=>{await page.getByLabel('Path objective',{exact:true}).click();await page.getByRole('listbox',{name:'Path objective options'}).getByRole('option',{name,exact:true}).click();};
      await choose('Life'); await page.waitForTimeout(7000); life=await cards.allInnerTexts();
      await choose('Average hit'); await page.waitForTimeout(7000); hit=await cards.allInnerTexts();
      await page.getByRole('button',{name:'Show path'}).first().click();
      await page.locator('.poe2-tree-evaluation').waitFor(); await page.waitForTimeout(1000); preview=await page.locator('.poe2-tree-evaluation').innerText();
      assert.equal(await page.evaluate(()=>localStorage.getItem('poe-companion.poe2.build.v1')),initialSave);
      assert.equal(await page.evaluate(()=>localStorage.getItem('p8-perf-sentinel')),'unchanged');
    }
    assert.deepEqual(errors,[]);
    await context.close();
    return {which,evidence,initial,life,hit,preview};
  } finally { await browser.close(); }
}
async function costPreview(which) {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:1000}}), page=await context.newPage();
    page.setDefaultTimeout(45000);
    await page.addInitScript(value=>{localStorage.setItem('poe-companion.game.v1',JSON.stringify('poe2'));localStorage.setItem('poe-companion.poe2.build.v1',JSON.stringify(value));},nova);
    await page.goto(origins[which]+'/#tree');
    const before = await page.evaluate(()=>localStorage.getItem('poe-companion.poe2.build.v1'));
    await page.getByRole('button',{name:'Show path'}).first().click();
    await page.locator('.poe2-tree-evaluation').getByText(/evaluator diagnostics remain/).waitFor();
    const result=await page.locator('.poe2-tree-evaluation').innerText();
    assert.equal(await page.evaluate(()=>localStorage.getItem('poe-companion.poe2.build.v1')),before);
    await context.close(); return result;
  } finally { await browser.close(); }
}

async function testDemand() {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:1000}});
    const page = await context.newPage(); page.setDefaultTimeout(45000);
    await page.addInitScript(value => { localStorage.setItem('poe-companion.game.v1', JSON.stringify('poe2')); localStorage.setItem('poe-companion.poe2.build.v1', JSON.stringify(value)); }, nova);
    let release, started; const wait = new Promise(resolve => { release=resolve; }), requested = new Promise(resolve => { started=resolve; });
    await page.route('**/poe2/skills/data.json', async route => { started(); await wait; await route.continue(); });
    await page.goto(origins.candidate+'/#tree');
    const cards=page.locator('.poe2-tree-recommendation-select'); await cards.first().waitFor();
    const before=await page.evaluate(()=>localStorage.getItem('poe-companion.poe2.build.v1'));
    const choose=async name=>{await page.getByLabel('Path objective',{exact:true}).click();await page.getByRole('listbox',{name:'Path objective options'}).getByRole('option',{name,exact:true}).click();};
    await choose('Life'); await requested;
    await page.getByText('Loading modeled ranking data.').waitFor();
    await page.getByLabel('Path objective', {exact:true}).selectOption('cost', {force:true}); release();
    await page.waitForTimeout(1500);
    assert.equal(await page.getByText('Loading modeled ranking data.').count(), 0);
    assert.ok((await cards.allInnerTexts()).every(text => !text.includes('Unranked') && !text.includes('Loading model')), 'Old objective does not publish stale ranks');
    await page.getByLabel('Path objective', {exact:true}).selectOption('life', {force:true}); await page.waitForFunction(() => [...document.querySelectorAll('.poe2-tree-recommendation-select')].some(el => el.textContent.includes('Δ')));
    assert.equal(await page.evaluate(()=>localStorage.getItem('poe-companion.poe2.build.v1')),before);
    await context.close();
    const failed = await browser.newContext({viewport:{width:1440,height:1000}}), failingPage=await failed.newPage();
    failingPage.setDefaultTimeout(45000);
    await failingPage.addInitScript(value=>{localStorage.setItem('poe-companion.game.v1',JSON.stringify('poe2'));localStorage.setItem('poe-companion.poe2.build.v1',JSON.stringify(value));},nova);
    await failingPage.route('**/poe2/skills/data.json', route => route.fulfill({status:503,body:'unavailable'}));
    await failingPage.goto(origins.candidate+'/#tree');
    await failingPage.getByRole('button',{name:'Show path'}).first().click();
    await failingPage.locator('.poe2-tree-evaluation').getByText(/Calculation data unavailable/).waitFor();
    await failed.close();
    console.log('PASS deferred objective cancellation, reload, path-demand error handling and save preservation');
  } finally { await browser.close(); }
}

try {
  if (process.env.P8_DEMAND_ONLY) { await testDemand(); } else {
  let reference, candidate;
  for (const [i,which] of ['baseline','candidate','candidate','baseline','baseline','candidate'].entries()) {
    const result=await run(which,i<2); timings.push({which,...result.evidence}); console.log(JSON.stringify({sample:i,which,...result.evidence}));
    if(i===0)reference=result;if(i===1)candidate=result;
    assert.deepEqual(result.initial,reference.initial,'Default path order and costs are unchanged');
  }
  assert.deepEqual(candidate.life,reference.life,'Life ranking matches baseline');
  assert.deepEqual(candidate.hit,reference.hit,'Average-hit ranking matches baseline');
  assert.equal(candidate.preview,reference.preview,'Path preview and diagnostics match baseline');
  const modelBase = await run('baseline', true, nova), modelCandidate = await run('candidate', true, nova);
  assert.deepEqual(modelCandidate.initial, modelBase.initial);
  assert.deepEqual(modelCandidate.life, modelBase.life, 'Eligible Life ranks match');
  assert.deepEqual(modelCandidate.hit, modelBase.hit, 'Eligible Average hit ranks match');
  assert.equal(modelCandidate.preview, modelBase.preview, 'Eligible preview values and diagnostics match');
  assert.ok(modelBase.life.some(text => /Δ/.test(text)) && modelBase.hit.some(text => /Δ/.test(text)), 'Fixture exercises numeric rankings');
  console.log(JSON.stringify({ modeledLife: modelBase.life, modeledHit: modelBase.hit, modeledPreview: modelBase.preview }));
  const dataPaths=['/poe2/skills/data.json','/poe2/character/classes.json'];
  for(const row of timings){const requested=row.resources.map(r=>r.path); if(row.which==='baseline')assert.ok(dataPaths.every(path=>requested.includes(path)));else assert.ok(dataPaths.every(path=>!requested.includes(path)), 'Skills and character calculation data remain deferred');}
  assert.equal(await costPreview('candidate'), await costPreview('baseline'), 'Cost-mode Show path values and diagnostics match');
  await testDemand();
  console.log(JSON.stringify({timings, defaultPaths:reference.initial, life:reference.life, hit:reference.hit, preview:reference.preview},null,2));
  }
} finally { baseServer.close(); candidateServer.close(); }
