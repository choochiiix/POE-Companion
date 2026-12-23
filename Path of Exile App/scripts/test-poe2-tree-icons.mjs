import { createServer } from '../renderer/node_modules/vite/dist/node/index.js';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const vite = await createServer({ root: fileURLToPath(new URL('../renderer/', import.meta.url)),
  configFile: fileURLToPath(new URL('../renderer/vite.config.ts', import.meta.url)),
  server: { host:'127.0.0.1', port:0, strictPort:false }, logLevel:'error' });
await vite.listen(); const origin = vite.resolvedUrls.local[0]; let browser;
try {
  browser = await chromium.launch({ channel:'msedge', headless:true });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport:{width,height:900}, deviceScaleFactor:2 });
    const page = await context.newPage(); const requests=[];
    page.on('request', r => { if (r.url().includes('/poe2/tree/assets/')) requests.push(new URL(r.url()).pathname); });
    await page.route(origin, route => route.fulfill({ status:200, contentType:'text/html', body:'<!doctype html><title>Canvas atlas test</title>' }));
    await page.goto(origin);
    const result = await page.evaluate(async () => {
      const {loadPoe2TreeAssets} = await import('/src/features/poe2/tree-assets.ts');
      const {drawPoe2Tree} = await import('/src/features/poe2/tree-canvas.ts');
      const data = await (await fetch('/poe2/tree/tree.json')).json();
      const sprites = await loadPoe2TreeAssets();
      const sources = Object.values(data.nodes);
      const chosen = ['small','notable','keystone'].map(type => sources.find(n => n.type === type && n.icon &&
        sprites('skills', `${type === 'small' ? 'normal' : type}Active:${n.icon}`) &&
        sprites('skills-disabled', `${type === 'small' ? 'normal' : type}Inactive:${n.icon}`)));
      if (chosen.some(n=>!n)) throw Error('Pinned representative sprites unavailable');
      const canvas=document.createElement('canvas'); canvas.style.width='300px'; canvas.style.height='200px';document.body.append(canvas);
      const nodes=chosen.map((n,i)=>({...n,x:(i-1)*350,y:0,links:new Set(),search:''}));
      const map=new Map(nodes.map(n=>[n.id,n])); const camera={scale:.2,x:150,y:100};
      const original=CanvasRenderingContext2D.prototype.drawImage; const originalFill=CanvasRenderingContext2D.prototype.fill; let fills=0; const calls=[];
      CanvasRenderingContext2D.prototype.fill=function(...args){fills++;return originalFill.call(this,...args)};
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(image instanceof HTMLImageElement)calls.push({src:new URL(image.src).pathname,args});return original.call(this,image,...args)};
      const render=(allocated, lookup=sprites, scale=.2)=>drawPoe2Tree(canvas,nodes,map,new Set(allocated),new Set(),{...camera,scale},lookup);
      try {
        render([nodes[1].id]); const activeCalls=[...calls]; const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        const digest=Array.from(pixels).reduce((sum,v,i)=> (sum+v*((i%23)+1))%1000000007,0);
        calls.length=0; fills=0; render([nodes[1].id],()=>undefined); const fallbackCalls=[...calls], fallbackFills=fills; const fallback=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        const fallbackDigest=Array.from(fallback).reduce((sum,v,i)=> (sum+v*((i%23)+1))%1000000007,0);
        calls.length=0; fills=0; render([nodes[1].id],(atlas,key)=>atlas==='frame'?undefined:sprites(atlas,key)); const noFrameCalls=[...calls], noFrameFills=fills;
        calls.length=0; render(nodes.map(n=>n.id)); const allActiveCalls=[...calls];
        calls.length=0; render([]); const allInactiveCalls=[...calls];
        calls.length=0; render([nodes[1].id],sprites,.04); const coarseCalls=[...calls];
        // A route changes the connecting lines only, at both sprite and overview zoom.
        nodes[0].links.add(nodes[1].id);
        nodes[1].links.add(nodes[2].id);
        const ctx = canvas.getContext('2d');
        const stroke = ctx.stroke.bind(ctx);
        for (const scale of [.04, .2]) {
          let strokes = 0;
          ctx.stroke = (...args) => {
            if (!(args[0] instanceof Path2D)) strokes++;
            stroke(...args);
          };
          const drawRoute = route => drawPoe2Tree(canvas, nodes, map, new Set(), new Set(),
            {...camera, scale}, sprites, new Set(), nodes[2].id, route);
          drawRoute([]);
          const baseline = strokes;
          strokes = 0;
          drawRoute(nodes.map(n => n.id));
          if (strokes !== baseline) throw Error('Preview added intermediate node outlines');
        }
        ctx.stroke = stroke;
        // Ascendancy notables have padded frames. Keep the outline close to the visible rim.
        const notable = {...nodes[1], ascendancyId:'Warrior', isNotable:true};
        const arc = ctx.arc.bind(ctx);
        for (const scale of [.2, .45]) {
          for (const pinned of [false, true]) {
            let radius = 0;
            ctx.arc = (...args) => { radius = args[2]; arc(...args); };
            drawPoe2Tree(canvas, [notable], new Map([[notable.id, notable]]), new Set(), new Set(),
              {...camera, scale}, sprites, new Set(), pinned ? notable.id : undefined, [], undefined,
              pinned ? undefined : notable.id);
            const gap = radius - calls.at(-1).args[6] * .4;
            if (!(gap >= 1 && gap <= 3)) throw Error('Unexpected Ascendancy ring gap: ' + gap);
          }
        }
        ctx.arc = arc;
        const jewelSource = sources.find(n => n.type === 'jewelSocket');
        const jewel = {...jewelSource,x:0,y:0,isJewelSocket:true,links:new Set(),search:''};
        calls.length=0; drawPoe2Tree(canvas,[jewel],new Map([[jewel.id,jewel]]),new Set(),new Set(),camera,sprites);
        const jewelCalls=[...calls], jewelFrame=sprites('frame','JewelFrameUnallocated');
        return { nodes:nodes.map(n=>({id:n.id,icon:n.icon,type:n.type})),activeCalls,noFrameCalls,noFrameFills,allActiveCalls,allInactiveCalls,coarseCalls,jewelCalls,jewelRect:jewelFrame.rect,digest,fallbackDigest,fallbackCalls,fallbackFills,canvas:[canvas.width,canvas.height], expected:nodes.map((n,i)=>{const type=i===0?'normal':n.type;const on=i===1;const sprite=sprites(on?'skills':'skills-disabled',`${type}${on?'Active':'Inactive'}:${n.icon}`);return {src:new URL(sprite.image.src).pathname,rect:sprite.rect};}) };
      } finally {CanvasRenderingContext2D.prototype.drawImage=original;CanvasRenderingContext2D.prototype.fill=originalFill;canvas.remove()}
    });
    assert.deepEqual(result.canvas,[600,400]);
    for(const expected of result.expected) assert.ok(result.activeCalls.some(call=>call.src===expected.src && call.args.slice(0,4).join(',')===[expected.rect.x,expected.rect.y,expected.rect.w,expected.rect.h].join(',')),JSON.stringify(expected));
    assert.notEqual(result.digest,result.fallbackDigest);
    assert.equal(result.fallbackCalls.length,0, 'empty sprite lookup must not draw any images');
    assert.equal(result.fallbackFills,3, 'each representative node draws its neutral fallback');
    assert.equal(result.noFrameCalls.filter(row=>row.src.includes('/skills')).length,3);
    assert.equal(result.noFrameFills,0, 'missing frames must not cover valid icons');
    assert.equal(result.allActiveCalls.filter(row=>row.src.endsWith('/skills.webp')).length,3);
    assert.equal(result.allInactiveCalls.filter(row=>row.src.endsWith('/skills-disabled.webp')).length,3);
    assert.equal(result.coarseCalls.filter(row=>row.src.includes('/skills')).length,0);
    assert.ok(result.jewelCalls.some(call=>call.src.endsWith('/frame.webp') && call.args.slice(0,4).join(',') === [result.jewelRect.x,result.jewelRect.y,result.jewelRect.w,result.jewelRect.h].join(',')));
    assert.ok(requests.some(path=>path.endsWith('/skills-disabled.webp')));
    const failureContext = await browser.newContext({viewport:{width,height:900}, deviceScaleFactor:2});
    const failurePage = await failureContext.newPage();
    await failurePage.route(origin, route => route.fulfill({status:200, contentType:'text/html', body:'<!doctype html>'}));
    await failurePage.route('**/poe2/tree/assets/skills-disabled.webp', route=>route.abort());
    await failurePage.goto(origin);
    const partial = await failurePage.evaluate(async () => { const {loadPoe2TreeAssets}=await import('/src/features/poe2/tree-assets.ts'); const s=await loadPoe2TreeAssets(); return {active:!!s('skills','normalActive:Art/2DArt/SkillIcons/RangerShearingBolts.png'),inactive:!!s('skills-disabled','normalInactive:Art/2DArt/SkillIcons/RangerShearingBolts.png'),frame:!!s('frame','PSSkillFrame')}; });
    assert.deepEqual(partial,{active:true,inactive:false,frame:true});
    await failureContext.close();
    console.log(`PASS canvas atlas rendering, fallback and DPR 2 at ${width}px`);
    await context.close();
  }
} finally { await browser?.close(); await vite.close(); }
