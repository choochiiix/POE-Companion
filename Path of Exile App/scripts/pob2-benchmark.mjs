import {performance} from 'node:perf_hooks';
import {writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import {fixtures,data} from './pob2-fixture-inputs.mjs';
import {mapPob2Build} from '../renderer/src/features/poe2/pob2-mapping.ts';
import {evaluateBuild} from '../renderer/src/features/poe2/evaluation.ts';
import {createPob2Runtime} from '../calculation-engine/poe2/native-runtime.mjs';
import {makeServer} from '../crafting-ui/server.mjs';
const samples=36;
const cold=[],warm=[],typescript=[],http=[];
const request=(f,i)=>({...mapPob2Build(f.build,data,f.context),schemaVersion:1,requestId:`bench-${i}`,weaponSet:f.context.weaponSet,encounter:f.context});
const elapsed=async(fn,list)=>{const start=performance.now();const result=await fn();list.push(performance.now()-start);return result;};
for(let i=0;i<3;i++){
 const runtime=createPob2Runtime();
 try{await elapsed(()=>runtime.evaluate(request(fixtures[i],i)),cold);}finally{await runtime.close();}
}
let nativeProcess, nativeMemory=null;
const runtime=createPob2Runtime({onSpawn:child=>{nativeProcess=child;}});
const server=makeServer({pob2Runtime:runtime});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
try{
 await runtime.evaluate(request(fixtures[0],0));
 for(let i=0;i<samples;i++){
  const f=fixtures[i%fixtures.length];
  await elapsed(()=>evaluateBuild(f.build,data,f.context.resistancePenalty,f.context.enemyResistance),typescript);
  await elapsed(()=>runtime.evaluate(request(f,i)),warm);
  await elapsed(async()=>{const response=await fetch(origin+'/api/poe2/calculate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request(f,i))});if(!response.ok)throw Error(await response.text());return response.json();},http);
 }
 const python=existsSync('node_modules/pob2-python/python.exe')?'node_modules/pob2-python/python.exe':'python';
 const memory=spawnSync(python,['-c',`import ctypes,json,sys
from ctypes import wintypes
kernel=ctypes.WinDLL('kernel32'); psapi=ctypes.WinDLL('psapi')
kernel.OpenProcess.restype=wintypes.HANDLE; kernel.OpenProcess.argtypes=[wintypes.DWORD,wintypes.BOOL,wintypes.DWORD]
kernel.CloseHandle.argtypes=[wintypes.HANDLE]
class Counters(ctypes.Structure):
 _fields_=[('cb',wintypes.DWORD),('PageFaultCount',wintypes.DWORD)]+[(name,ctypes.c_size_t) for name in ('PeakWorkingSetSize','WorkingSetSize','QuotaPeakPagedPoolUsage','QuotaPagedPoolUsage','QuotaPeakNonPagedPoolUsage','QuotaNonPagedPoolUsage','PagefileUsage','PeakPagefileUsage')]
psapi.GetProcessMemoryInfo.argtypes=[wintypes.HANDLE,ctypes.POINTER(Counters),wintypes.DWORD]
handle=kernel.OpenProcess(0x410,False,int(sys.argv[1])); counters=Counters(); counters.cb=ctypes.sizeof(counters)
if handle and psapi.GetProcessMemoryInfo(handle,ctypes.byref(counters),counters.cb): print(json.dumps({'workingSetBytes':counters.WorkingSetSize,'peakWorkingSetBytes':counters.PeakWorkingSetSize}))
if handle: kernel.CloseHandle(handle)`,String(nativeProcess?.pid)],{encoding:'utf8',windowsHide:true,timeout:2000});
 if(memory.status===0&&memory.stdout.trim())nativeMemory=JSON.parse(memory.stdout);
}finally{await runtime.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
const summarize=values=>{const sorted=[...values].sort((a,b)=>a-b);const total=values.reduce((a,b)=>a+b,0);const mid=Math.floor(sorted.length/2);const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;return {count:values.length,medianMs:median,p95Ms:sorted[Math.ceil(sorted.length*.95)-1],throughputPerSecond:1000*values.length/total,rawMs:values};};
const report={environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model,ramBytes:os.totalmem(),nodeMemory:process.memoryUsage(),nativeMemory},cold:summarize(cold),warm:summarize(warm),http:summarize(http),typescript:summarize(typescript)};
writeFileSync('node_modules/pob2-benchmark-report.json',JSON.stringify(report,null,2)+'\n');
for(const [key,value]of Object.entries(report))console.log(key,key==='environment'?value:{...value,rawMs:undefined});
