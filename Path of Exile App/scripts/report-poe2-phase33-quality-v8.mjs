import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {evaluateBuild,evaluateBuildMetricEligibility} from '../renderer/src/features/poe2/evaluation.ts';
const ref=new URL('../calculation-engine/poe2/validation/reference-driven/',import.meta.url);
const read=f=>readFileSync(new URL(f,ref));
const json=f=>JSON.parse(read(f));
const hash=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?
 Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const input=json('phase33-quality-v8-inputs.json'), capture=json('phase33-quality-v8-candidate.json');
assert.equal(hash(read('phase33-quality-v8-inputs.json')),capture.inputSha256);
assert.equal(hash(read('reference.lua')),capture.captureScriptSha256);
assert.equal(hash(read('capture.py')),capture.runnerSha256);
assert.deepEqual(capture.reference,json('../fixtures.json').upstream);
const data=Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],
 ['items','items/items.json'],['skills','skills/data.json']].map(([k,p])=>[k,
 JSON.parse(readFileSync(new URL('../renderer/public/poe2/'+p,import.meta.url)))]));
const cases=[];
for (const row of input.fixtures) {
 const c=capture.fixtures.find(c=>c.id===row.id);
 assert.equal(hash(row.referenceXml),c.referenceXmlSha256);
 assert.equal(hash(JSON.stringify(canonical(row.companionBuild))),c.companionBuildSha256);
 assert.deepEqual(row.context,c.context);
 assert.equal(c.reference.context.class,row.context.className);
 assert.equal(c.reference.context.level,row.context.level);
 const gem=row.companionBuild.poe2Skills[0], source=data.skills.gems.find(g=>g.id===gem.skillId);
 const lines=source.skillDefinitions[0].statSets[0].qualityLines;
 const qualityId=gem.name==='Ice Strike'?'attack_speed_+%':'active_skill_critical_strike_chance_+%_final';
 assert.ok(lines.some(line=>line.valuesById[qualityId]===1000));
 const e=evaluateBuild(row.companionBuild,data), o=e.result.offence, m=c.reference.metrics;
 const comparisons=[['rate','Speed',o?.rate],['critical chance','CritChance',o?.criticalChance],
  ['average hit','AverageDamage',o?.averageHit],['dps','TotalDPS',o?.dps]].map(([metric,field,actual])=>{
  const expected=m[field], tolerance=Math.max(1e-6,Math.abs(expected)*1e-9);
  const delta=Number.isFinite(actual)&&Number.isFinite(expected)?actual-expected:null;
  return {metric,field,expected,actual:actual??null,delta,tolerance,
   status:delta===null?'unavailable':Math.abs(delta)<=tolerance?'match':'mismatch'};
 });
 for (const field of ['rate','critical chance'])
  assert.equal(comparisons.find(c=>c.metric===field).status,'match',row.id+' '+field);
 const eligibility=evaluateBuildMetricEligibility(e,'offence.dps');
 assert.equal(eligibility.status,'unknown',row.id);
 assert.ok(eligibility.reasons.length>0,row.id);
 // The selected Ice Strike hit now includes its physical-to-cold conversion.
 // Matching these scalar fields does not establish whole-skill eligibility.
 for (const comparison of comparisons) assert.equal(comparison.status,'match',row.id+' '+comparison.metric);
 cases.push({id:row.id,skillId:gem.skillId,level:gem.level,quality:gem.quality,
  authoritativeWholeSkill:false,qualityStatId:qualityId,
  qualityLines:lines,xmlSha256:c.referenceXmlSha256,buildSha256:c.companionBuildSha256,
  eligibility,comparisons});
}
for (const skill of ['Ice Strike','Flicker Strike']) for (const level of [1,2]) {
 const group=cases.filter(c=>c.skillId.endsWith('/SkillGem'+skill.replaceAll(' ','')) && c.level===level);
 assert.deepEqual(group.map(c=>c.quality),[0,1,20]);
 const field=skill==='Ice Strike'?'rate':'critical chance';
 const baseline=group[0].comparisons.find(c=>c.metric===field);
 const quality20=group[2].comparisons.find(c=>c.metric===field);
 assert.ok(Math.abs(quality20.expected/baseline.expected-1.2)<1e-9);
 assert.ok(Math.abs(quality20.actual/baseline.actual-1.2)<1e-9);
}
const report={schemaVersion:1,reference:capture.reference,inputSha256:capture.inputSha256,
 captureScriptSha256:capture.captureScriptSha256,runnerSha256:capture.runnerSha256,cases};
const output=new URL('phase33-quality-v8-high-impact-evidence.json',ref), serialized=JSON.stringify(report,null,2)+'\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(output,'utf8'),serialized);
else writeFileSync(output,serialized);
for (const c of cases) console.log(c.id,c.eligibility.status,c.comparisons.map(x=>x.metric+':'+x.status).join(', '));
