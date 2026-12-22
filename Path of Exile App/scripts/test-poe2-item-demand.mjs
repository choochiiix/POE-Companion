import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { makeServer } from '../crafting-ui/server.mjs';
const baselineDir=process.env.P8_ITEM_BASELINE_DIR;
if(!baselineDir) throw Error('Set P8_ITEM_BASELINE_DIR to the built base renderer/dist copy.');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture=JSON.parse(await readFile(new URL('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json',import.meta.url)));
const base=makeServer(), handler=base.listeners('request')[0]; base.removeAllListeners('request');
base.on('request',async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;if(path==='/'||path==='/index.html'||/^\/assets\/[A-Za-z0-9._-]+\.(js|css|svg|jpg|png)$/.test(path)){try{const file=path==='/'?'index.html':path.slice(1),body=await readFile(join(baselineDir,file)),ext=file.split('.').pop();res.writeHead(200,{'Content-Type':({html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml'})[ext],'Cache-Control':'no-store'});res.end(body)}catch{res.writeHead(404);res.end()}}else handler(req,res)});
const candidate=makeServer();for(const server of [base,candidate]){server.listen(0,'127.0.0.1');await once(server,'listening')}
const origins={base:`http://127.0.0.1:${base.address().port}`,candidate:`http://127.0.0.1:${candidate.address().port}`};
async function seed(page){await page.addInitScript(value=>{localStorage.setItem('poe-companion.game.v1',JSON.stringify('poe2'));localStorage.setItem('poe-companion.poe2.build.v1',JSON.stringify(value));localStorage.setItem('p8-item-sentinel','unchanged');window.__longTasks=[];new PerformanceObserver(list=>window.__longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true})},fixture)}
async function sample(which){const browser=await chromium.launch({channel:'msedge',headless:true});try{const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(45000);const counts={};page.on('request',request=>{const path=new URL(request.url()).pathname;counts[path]=(counts[path]||0)+1});await seed(page);await page.goto(origins[which]+'/#tree',{waitUntil:'domcontentloaded'});await page.locator('.poe2-tree-recommendation-select').first().waitFor();const ready=await page.evaluate(()=>performance.now());await page.waitForTimeout(1000);const result=await page.evaluate(ready=>({ready,longMs:window.__longTasks.filter(e=>e.start<ready).reduce((s,e)=>s+e.duration,0),transferBytes:performance.getEntriesByType('resource').reduce((s,e)=>s+e.transferSize,0),paths:performance.getEntriesByType('resource').filter(e=>e.name.startsWith('http')).map(e=>new URL(e.name).pathname)}),ready);const has=path=>result.paths.includes(path);if(which==='candidate'){assert.equal(has('/poe2/items/items.json'),false);assert.equal(has('/poe2/augments/index.json'),false)}else{assert.ok(has('/poe2/items/items.json')&&has('/poe2/augments/index.json'))}const start=Date.now();await page.getByRole('navigation',{name:'App sections'}).getByRole('button',{name:'Item library',exact:true}).click();await page.getByRole('button',{name:'Rare Editor',exact:true}).click();await page.getByRole('region',{name:'Rare item editor'}).waitFor();result.itemsMs=Date.now()-start;assert.equal(counts['/poe2/items/items.json'],1,'Catalog request is coalesced');assert.equal(counts['/poe2/augments/index.json'],1,'Augment request is coalesced');assert.equal(await page.evaluate(()=>localStorage.getItem('p8-item-sentinel')),'unchanged');await context.close();return result}finally{await browser.close()}}
async function flows(){const browser=await chromium.launch({channel:'msedge',headless:true});try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();page.setDefaultTimeout(45000);await seed(page);const errors=[];page.on('pageerror',e=>errors.push(e.message));let release,started;const held=new Promise(r=>release=r),requested=new Promise(r=>started=r);await page.route('**/poe2/items/items.json',async route=>{started();await held;await route.continue()});await page.goto(origins.candidate+'/#tree',{waitUntil:'domcontentloaded'});await page.locator('.poe2-tree-recommendation-select').first().waitFor();await page.getByRole('navigation',{name:'App sections'}).getByRole('button',{name:'Character',exact:true}).click({noWaitAfter:true});await Promise.race([requested,new Promise((_,reject)=>setTimeout(()=>reject(Error('Item request did not start on Character')),15000))]);const character=page.getByRole('region',{name:'PoE 2 Character'});await character.evaluate(el=>el.dataset.p8Mount='same');await character.getByText(/Loading item data/).first().waitFor();assert.equal(await character.getByRole('button',{name:'Save to vault'}).count(),0);assert.equal(await character.getByRole('button',{name:'Change item'}).first().isDisabled(),true);release();await character.getByRole('button',{name:'Save to vault'}).first().waitFor();assert.equal(await character.getAttribute('data-p8-mount'),'same');assert.deepEqual(errors,[]);await context.close();
  const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();p.setDefaultTimeout(45000);await seed(p);let attempts=0;await p.route('**/poe2/items/items.json',route=>++attempts===1?route.fulfill({status:503,body:'unavailable'}):route.continue());await p.goto(origins.candidate+'/#tree',{waitUntil:'domcontentloaded'});await p.locator('.poe2-tree-recommendation-select').first().waitFor();await p.getByRole('navigation',{name:'App sections'}).getByRole('button',{name:'Item library',exact:true}).click();await p.getByRole('button',{name:'Rare Editor',exact:true}).click();await p.getByRole('button',{name:'Retry item data'}).click();await p.getByRole('region',{name:'Rare item editor'}).waitFor();assert.equal(attempts,2);await p.getByRole('button',{name:'Library',exact:true}).click();const libraryRetry=p.locator('.poe2-items-load').getByRole('button',{name:'Retry',exact:true});if(await libraryRetry.count())await libraryRetry.click();await p.getByText('Item filters',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>localStorage.getItem('p8-item-sentinel')),'unchanged');await c.close();console.log('PASS delayed Character capture, same mounted instance, failed fetch and retry');
  for(const [badPath,body,sibling] of [
    ['/poe2/augments/index.json','{"entries":[{}]}','/poe2/items/items.json'],
    ['/poe2/items/items.json','{}','/poe2/augments/index.json'],
  ]) {
    const invalidContext=await browser.newContext({viewport:{width:1440,height:1000}}), invalid=await invalidContext.newPage();
    invalid.setDefaultTimeout(45000);await seed(invalid);const counts={};
    invalid.on('request',request=>{const path=new URL(request.url()).pathname;counts[path]=(counts[path]||0)+1});
    let sent=0;await invalid.route('**'+badPath,route=>++sent===1?route.fulfill({status:200,contentType:'application/json',body}):route.continue());
    await invalid.goto(origins.candidate+'/#items',{waitUntil:'domcontentloaded'});
    if (badPath.includes('augments')) {
      await invalid.getByText('Item filters',{exact:true}).waitFor();
      assert.equal(await invalid.getByRole('button',{name:'Add to build'}).count(),0,'Library remains read-only without augments');
      await invalid.getByRole('button',{name:'Rare Editor',exact:true}).click();
      await invalid.getByRole('button',{name:'Retry item data'}).filter({visible:true}).first().click();
    } else {
      const load=invalid.locator('.poe2-items-load');
      await load.getByRole('button',{name:'Retry',exact:true}).waitFor();
      assert.equal(await invalid.getByRole('button',{name:'Add to build'}).count(),0,'Invalid catalog cannot enable actions');
      await load.getByRole('button',{name:'Retry',exact:true}).click();
    }
    await invalid.getByRole('button',{name:'Library',exact:true}).click();
    await invalid.getByText('Item filters',{exact:true}).waitFor();
    await invalid.getByRole('button',{name:'Rare Editor',exact:true}).click();
    await invalid.getByRole('region',{name:'Rare item editor'}).waitFor();
    assert.equal(counts[badPath],2,'Rejected data is freshly fetched on retry');
    assert.equal(counts[sibling],1,'Valid sibling remains coalesced and cached');
    await invalidContext.close();
  }
  console.log('PASS invalid catalog and augments recover with targeted retry and no usable invalid actions');
}finally{await browser.close()}}
try{if(process.env.P8_ITEM_FLOW_ONLY){await flows()}else{const samples=[];for(const which of ['base','candidate','candidate','base','base','candidate']){const row=await sample(which);samples.push({which,...row});console.log(JSON.stringify({which,...row,paths:undefined}))}await flows();console.log(JSON.stringify({samples},null,2))}}finally{base.close();candidate.close()}
