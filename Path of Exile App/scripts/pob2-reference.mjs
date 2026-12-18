import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createPob2Runtime} from '../calculation-engine/poe2/native-runtime.mjs';
import {mapPob2Build} from '../renderer/src/features/poe2/pob2-mapping.ts';
import {evaluateBuild} from '../renderer/src/features/poe2/evaluation.ts';
import {nativeMetrics} from '../calculation-engine/poe2/native-contract.ts';
import {fixtures,data} from './pob2-fixture-inputs.mjs';
const root=new URL('../calculation-engine/poe2/validation/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const capture=new URL('whole-build-reference.json',root);
const sha=text=>createHash('sha256').update(text).digest('hex');
if(process.argv.includes('--capture')){
 writeFileSync('node_modules/pob2-reference-input.json',JSON.stringify(fixtures));
 const python=existsSync('node_modules/pob2-python/python.exe')?'node_modules/pob2-python/python.exe':'python';
 const run=spawnSync(python,['scripts/probe-poe2.py','--whole-build','--output','node_modules/pob2-reference-output.json'],{encoding:'utf8',maxBuffer:8_000_000});
 if(run.status!==0)throw Error(run.stderr||run.error?.message||'Reference capture failed');
 const output=JSON.parse(readFileSync('node_modules/pob2-reference-output.json','utf8'));
 if(output.archiveSha256!==manifest.upstream.archiveSha256)throw Error('Reference pin mismatch');
 writeFileSync(capture,JSON.stringify({...output,fixtures:fixtures.map(f=>({id:f.id,xmlSha256:sha(f.referenceXml),buildSha256:sha(JSON.stringify(f.build)),context:f.context}))},null,2)+'\n');
}
const expected=JSON.parse(readFileSync(capture,'utf8'));
const runtime=createPob2Runtime();
const report=[];let failures=0;
try{
 for(const f of fixtures){
  const ref=expected.fixtures.find(x=>x.id===f.id);
  if(ref?.xmlSha256!==sha(f.referenceXml)||ref?.buildSha256!==sha(JSON.stringify(f.build))||expected.archiveSha256!==manifest.upstream.archiveSha256)throw Error(`Stale reference ${f.id}`);
  const mapped=mapPob2Build(f.build,data,f.context);
  const observed=await runtime.evaluate({...mapped,requestId:f.id,weaponSet:f.context.weaponSet,encounter:f.context});
  const comparison=Object.entries(expected.result[f.id].metrics).map(([metric,value])=>{
   const actual=observed.metrics[metric]??null;
   const tolerance=Math.max(manifest.tolerances.defaultAbsolute,Math.abs(value??0)*manifest.tolerances.defaultRelative);
   const status=value===null&&actual===null?'unavailable':typeof value==='number'&&typeof actual==='number'&&Math.abs(actual-value)<=tolerance?'pass':'mismatch';
   if(status==='mismatch')failures++;
   return {metric,unit:nativeMetrics[metric]?.[1],expected:value,observed:actual,tolerance,status};
  });
  const subset=evaluateBuild(f.build,data,f.context.resistancePenalty,f.context.enemyResistance).result;
  const subsetMetrics={Life:subset.resources.life.value,Mana:subset.resources.mana.value,Spirit:subset.resources.spirit.value,EnergyShield:subset.resources.energyShield.value,Armour:subset.resources.armour.value,Evasion:subset.resources.evasion.value,FireResist:subset.resistances.fire.effective,ColdResist:subset.resistances.cold.effective,LightningResist:subset.resistances.lightning.effective,ChaosResist:subset.resistances.chaos.effective};
  const subsetComparison=Object.entries(subsetMetrics).map(([metric,actual])=>{
   const ref=expected.result[f.id].metrics[metric];const tolerance=Math.max(manifest.tolerances.defaultAbsolute,Math.abs(ref??0)*manifest.tolerances.defaultRelative);
   return {metric,expected:ref,observed:actual,tolerance,status:actual===null||ref===null?'unavailable':Math.abs(actual-ref)<=tolerance?'match':'difference'};
  });
  report.push({id:f.id,coverage:mapped.omissions,warnings:observed.warnings,comparison,typescriptSubset:{comparison:subsetComparison,offence:subset.offence,diagnostics:subset.diagnostics}});
  console.log(f.id,comparison.filter(x=>x.status==='pass').length,'passes',comparison.filter(x=>x.status==='mismatch').map(x=>`${x.metric}: ${x.expected} -> ${x.observed}`).join('; ')||'no mismatches',mapped.omissions);
 }
}finally{await runtime.close()}
writeFileSync(new URL('whole-build-report.json',root),JSON.stringify({upstream:manifest.upstream,tolerances:manifest.tolerances,failures,report},null,2)+'\n');
process.exitCode=failures?1:0;
