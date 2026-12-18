import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fixtures, data } from './pob2-fixture-inputs.mjs';
import { mapPob2Build } from '../renderer/src/features/poe2/pob2-mapping.ts';

async function freePort(){
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));return port;
}
const fixture=fixtures[1];
const payload={...mapPob2Build(fixture.build,data,fixture.context),schemaVersion:1,requestId:'entrypoint',weaponSet:1,encounter:fixture.context};
async function evaluate(port){
 const response=await fetch(`http://127.0.0.1:${port}/api/poe2/calculate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 assert.equal(response.status,200,await response.clone().text());
 assert.equal((await response.json()).metrics.Life,1061);
}
async function waitReady(port){for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/poe2/status`)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error(`Server ${port} failed to start`);}
async function stopped(port){for(let i=0;i<50;i++){try{await fetch(`http://127.0.0.1:${port}/api/poe2/status`);}catch{return;}await new Promise(r=>setTimeout(r,100));}throw Error(`Server ${port} remained running`);}

const previewPort=await freePort();
const preview=spawn(process.execPath,['renderer/server.mjs'],{env:{...process.env,RENDERER_PORT:String(previewPort)},stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
let vite;
try{
 await waitReady(previewPort);await evaluate(previewPort);console.log('PASS built preview native calculation');
 const vitePort=await freePort();
 vite=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(vitePort),'--strictPort'],{cwd:resolve('renderer'),env:{...process.env,POE_COMPANION_PREVIEW_ORIGIN:`http://127.0.0.1:${previewPort}`},stdio:'ignore',windowsHide:true});
 await waitReady(vitePort);await evaluate(vitePort);console.log('PASS Vite development proxy native calculation');
}finally{vite?.kill();preview.send('shutdown');await stopped(previewPort);}

const { _electron }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const desktopPort=await freePort();
const profile=await mkdtemp(resolve('node_modules','pob2-desktop-qa-'));
let desktop;
try{
 desktop=await _electron.launch({executablePath:resolve('node_modules/electron/dist/electron.exe'),args:['desktop/main.cjs',`--user-data-dir=${profile}`],env:{...process.env,POE_COMPANION_TEST_PORT:String(desktopPort)},timeout:40_000});
 const window=await desktop.firstWindow();
 await window.getByRole('button',{name:'PoE2',exact:true}).click();
 await window.getByRole('region',{name:'Native PoB2 results'}).waitFor({timeout:40_000});
 await evaluate(desktopPort);
 console.log('PASS isolated Electron startup, native renderer and transport');
}finally{await desktop?.close();await stopped(desktopPort);if(profile.startsWith(resolve('node_modules')+sep))await rm(profile,{recursive:true,force:true,maxRetries:3});}
console.log('PASS Electron-owned server shutdown');
