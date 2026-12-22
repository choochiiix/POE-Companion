import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = file => readFileSync(new URL(file, ref));
const json = file => JSON.parse(read(file));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])) : value;
const data = Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],
 ['items','items/items.json'],['skills','skills/data.json']].map(([key,path]) =>
 [key,JSON.parse(readFileSync(new URL('../renderer/public/poe2/'+path,import.meta.url)))]));
const reports = [];
// Source-backed persistent effects are outside the current offensive calculation subset.
const persistentBlocked = {
 v4: new Set([2,3,5,8,9,10,11,12,14,15,16,17,18,19,21,22,23,24,25,26,27,28,29]),
 v6: new Set([2,3,5,8,9,10,11,12,14,15,16,17,18,19,22,23,24,25,26,27,28,29]),
 v7: new Set(),
};
for (const version of ['v4','v6','v7']) {
 const file = 'phase33-mixed-'+version;
 const input = json(file+'-inputs.json'), capture = json(file+'-candidate.json');
 if (hash(read(file+'-inputs.json')) !== capture.inputSha256 ||
     hash(read('reference.lua')) !== capture.captureScriptSha256 ||
     hash(read('capture.py')) !== capture.runnerSha256 ||
     JSON.stringify(capture.reference) !== JSON.stringify(json('../fixtures.json').upstream)) throw Error('Capture integrity');
 for (const row of input.fixtures) {
  const captured = capture.fixtures.find(x=>x.id===row.id);
  if (!captured || hash(row.referenceXml)!==captured.referenceXmlSha256 ||
      hash(JSON.stringify(canonical(row.companionBuild)))!==captured.companionBuildSha256 ||
      JSON.stringify(row.context)!==JSON.stringify(captured.context)) throw Error(row.id+' integrity');
  assert.equal(captured.reference.context.class,row.context.className,row.id);
  assert.equal(captured.reference.context.level,row.context.level,row.id);
  // PoB computes Power Siphon's selected hit without checking target life.
  // Compare that hit under its explicit targeting prerequisite.
  const companionScenario = row.context.selectedSkillGroup?.endsWith('/SkillGemPowerSiphon')
   ? { targetInCullingRange: true } : undefined;
  const evaluation = evaluateBuild(row.companionBuild,data,undefined,undefined,undefined,companionScenario),
   r=evaluation.result, o=r.offence, m=captured.reference.metrics;
  const eligibility = Object.fromEntries(['offence.dps','offence.averageHit','reservation.remaining']
    .map(metric=>[metric,evaluateBuildMetricEligibility(evaluation,metric)]));
  // These authored combinations deliberately retain their original level and gear.
  // Ice Nova level 2 requires 9 Intelligence. These characters have 7.
  const unmetIntelligence = new Set(['phase33-mixed-v6-01','phase33-mixed-v6-04','phase33-mixed-v6-21']);
  let disposition = 'positive';
  if (unmetIntelligence.has(row.id)) {
   disposition = 'illegal-attribute-requirement';
   assert.equal(r.attributes.intelligence.value,7,row.id);
   assert.ok(r.requirements.some(req=>req.itemId.endsWith('/SkillGemIceNova') &&
     req.status==='unmet' && req.deficits.intelligence===2),row.id);
   assert.equal(eligibility['offence.dps'].status,'rejected',row.id);
   assert.equal(eligibility['offence.dps'].runtimeStatus,'illegal',row.id);
  }
  if (persistentBlocked[version].has(Number(row.id.split('-').at(-1)))) {
   disposition = 'unsupported-persistent-offence';
   assert.ok(row.companionBuild.poe2Skills.slice(1).some(g=>g.enabled &&
     /\/(SkillGemArchmage|SkillGemHeraldOfThunder|SkillGemHeraldOfIce|SkillGemWitheringPresence)$/.test(g.skillId)),row.id);
   for (const metric of ['offence.dps','offence.averageHit']) {
    assert.equal(eligibility[metric].status,'unknown',row.id);
    assert.equal(eligibility[metric].runtimeStatus,'unsupported',row.id);
    assert.ok(eligibility[metric].reasons.some(reason=>reason.includes('Persistent skill')),row.id);
   }
   assert.equal(eligibility['reservation.remaining'].status,'eligible',row.id);
  }
  const zeroSpiritBase = version==='v7' && captured.reference.trace.spiritBase===0;
  if (zeroSpiritBase) {
   assert.deepEqual(captured.reference.trace.modifierSources.Spirit,[{source:'Base',type:'BASE',value:0}],row.id);
   assert.equal(r.reservation.used.value,0,row.id);
   assert.equal(row.companionBuild.poe2Skills.length,1,row.id);
  }
  const pairs = [
   ['strength','Str',r.attributes.strength.value,'attribute'],['dexterity','Dex',r.attributes.dexterity.value,'attribute'],
   ['intelligence','Int',r.attributes.intelligence.value,'attribute'],['life','Life',r.resources.life.value,'life'],
   ['mana','Mana',r.resources.mana.value,'mana'],['spirit','Spirit',r.reservation.capacity.value,'spirit'],
   ['remaining','SpiritUnreserved',r.reservation.remaining.value,'spirit'],
   ['crit chance','CritChance',o?.criticalChance,'critical'],['crit multiplier','CritMultiplier',o?.criticalMultiplier,'critical'],
   ['average damage','AverageDamage',o?.averageHit,'offence.averageHit'],
   ['rate','Speed',o?.rate,'rate'],['dps','TotalDPS',o?.dps,'offence.dps'],
   ['armour','Armour',r.resources.armour.value,'defence'],
   ['evasion','Evasion',r.resources.evasion.value,'defence'],
   ['energy shield','EnergyShield',r.resources.energyShield.value,'defence'],
   ...['fire','cold','lightning','chaos'].map(type=>[
    type+' resistance',type[0].toUpperCase()+type.slice(1)+'Resist',
    r.resistances[type].effective,'resistance']),
   ...(evaluation.input.skill?.kind === 'attack' && Number.isFinite(m.HitChance)
    ? [['chance to hit','HitChance',o?.chanceToHit,'accuracy']] : [])
  ].map(([metric,key,actual,family])=>{
   // Zero base is directly traced. Preserve the upstream displayed value separately.
   const tracedZero = zeroSpiritBase && (key==='Spirit' || key==='SpiritUnreserved');
   const expected=tracedZero?captured.reference.trace.spiritBase:m[key];
   const tolerance=Math.max(1e-6,Math.abs(expected)*1e-9);
   const delta=Number.isFinite(actual)&&Number.isFinite(expected)?actual-expected:null;
   return {metric,referenceField:tracedZero?'trace.spiritBase':key,
     ...(tracedZero?{rawOutput:m[key],semantics:'Zero base with no Spirit modifiers or enabled reservations'}:{}),
     family,expected,actual:actual??null,delta,tolerance,
     authoritative:disposition==='positive',
     status:delta===null?'unavailable':Math.abs(delta)<=tolerance?'match':'mismatch'};
  });
  const familyEvidence = [];
  function evidence(family, ruleId, metric, metricId, source) {
   const comparison = pairs.find(pair => pair.metric === metric);
   const state = evaluateBuildMetricEligibility(evaluation, metricId).status;
   if (!comparison || comparison.status!=='match' || state !== 'eligible' ||
       (disposition !== 'positive' && metricId !== 'reservation.remaining')) return;
   familyEvidence.push({ family, ruleId, metric, metricId, source, caseId: row.id,
    expected: comparison.expected, actual: comparison.actual, tolerance: comparison.tolerance,
    eligibility: state });
  }
  evidence('progression.attributes', 'progression.attributes.class-start', 'strength', 'attributes.strength', row.context.className);
  evidence('progression.life', 'progression.life', 'life', 'resources.life', row.context.className);
  evidence('progression.mana', 'progression.mana', 'mana', 'resources.mana', row.context.className);
  const skill = evaluation.input.skill;
  if (skill?.mechanicProfile) {
   evidence('offence.' + skill.kind, 'offence.hit-damage', 'average damage', 'offence.averageHit', skill.mechanicProfile.definitionId);
   evidence('offence.speed', 'offence.speed-crit', 'rate', 'offence.dps', skill.mechanicProfile.definitionId);
   evidence('offence.critical', 'offence.speed-crit', 'crit multiplier', 'offence.averageHit', skill.mechanicProfile.definitionId);
   evidence('skills.level', 'skills.level-scaling', 'average damage', 'offence.averageHit', skill.mechanicProfile.statSetId);
   if (skill.kind === 'attack') evidence('offence.accuracy', 'defence.accuracy-evasion', 'chance to hit', 'defences.outgoingChanceToHit', skill.mechanicProfile.definitionId);
  }
  if (r.reservation.used.value > 0)
   evidence('resources.spirit-reservation', 'resources.spirit-reservation', 'remaining', 'reservation.remaining',
    r.reservation.groups.map(group => group.skillId).join(','));
  for (const source of evaluation.input.sources) {
   if (source.kind === 'passive') for (const attribute of ['strength','dexterity','intelligence'])
    if (source.modifiers.some(mod => mod.stat === attribute && mod.value!==0))
     evidence('passives.attributes', 'progression.attributes.effects', attribute, 'attributes.' + attribute, source.id);
   if (source.kind === 'passive' && source.modifiers.some(mod => mod.skillKind===skill?.kind &&
       (mod.stat==='damage'||mod.stat.endsWith('Damage')) && (mod.value!==0 || mod.damageRange?.max>0)))
    evidence('passives.scoped-damage', 'offence.hit-damage', 'average damage', 'offence.averageHit', source.id);
   if (source.kind === 'equipment' && source.modifiers.some(mod => mod.scope==='global' &&
       (!mod.skillKind||mod.skillKind===skill?.kind) && (mod.stat==='damage'||mod.stat.endsWith('Damage')) &&
       (mod.value!==0 || mod.damageRange?.max>0)))
    evidence('equipment.global', 'modifiers.stacking', 'average damage', 'offence.averageHit', source.id);
   if (source.kind === 'equipment') for (const [stat,metric] of [
     ['armour','armour'],['evasion','evasion'],['energyShield','energy shield']])
    if (source.modifiers.some(mod=>mod.stat===stat && mod.value!==0 && mod.scope!=='global'))
     evidence('equipment.local-defence', 'equipment.local-properties', metric, 'resources.'+stat, source.id);
   if (source.kind === 'skill' && source.id.startsWith('support:')) {
    if (source.modifiers.some(mod => mod.stat === 'damage' || mod.stat.endsWith('Damage')))
     evidence('supports.damage', 'modifiers.stacking', 'average damage', 'offence.averageHit', source.id);
    if (source.modifiers.some(mod => ['attackSpeed','castSpeed','actionSpeed'].includes(mod.stat)))
     evidence('supports.speed', 'offence.speed-crit', 'rate', 'offence.dps', source.id);
   }
  }
  for (const item of row.context.equippedItems ?? []) {
   if (skill?.kind === 'attack' && item.rolls?.some(roll => /(?:Added|Adds|increased) Physical Damage/.test(roll)))
    evidence('equipment.local-weapon', 'equipment.local-properties', 'average damage', 'offence.averageHit', item.baseId);
   if (skill?.kind !== 'attack' || !item.baseId?.includes('/Weapons/')) continue;
   for (const roll of item.rolls ?? []) {
    const damage = /^Adds \d+ to \d+ (Physical|Fire|Cold|Lightning|Chaos) Damage$/.exec(roll);
    if (damage) evidence('equipment.local-weapon.' + damage[1].toLowerCase(), 'equipment.local-properties',
      'average damage', 'offence.averageHit', item.baseId + ' / ' + roll);
    if (/^\d+% increased Attack Speed$/.test(roll))
     evidence('equipment.local-weapon.speed', 'equipment.local-properties', 'rate', 'offence.dps', item.baseId + ' / ' + roll);
    if (/^\d+% increased (?:Critical Hit|Critical Strike) Chance$/.test(roll))
     evidence('equipment.local-weapon.critical', 'equipment.local-properties', 'crit chance', 'offence.averageHit', item.baseId + ' / ' + roll);
    if (/^\+\d+ to Accuracy Rating$/.test(roll))
     evidence('equipment.local-weapon.accuracy', 'equipment.local-properties', 'chance to hit', 'defences.outgoingChanceToHit', item.baseId + ' / ' + roll);
   }
  }
  reports.push({id:row.id,version,disposition,context:row.context,
   ...(companionScenario ? { companionScenario, scenarioBasis: 'Assumed target in Culling range to compare the reference hit; target life is not recorded.' } : {}),
   xmlSha256:captured.referenceXmlSha256,
   buildSha256:captured.companionBuildSha256,inputSha256:capture.inputSha256,
   captureScriptSha256:capture.captureScriptSha256,runnerSha256:capture.runnerSha256,
   archiveSha256:capture.reference.archiveSha256,referenceCommit:capture.reference.commit,
   legality:evaluation.legality,eligibility,comparisons:pairs,familyEvidence});
 }
}
const candidateComparisons = [];
for (const [beforeId,afterId,metric,ruleId] of [
 ['phase33-mixed-v7-00','phase33-mixed-v7-01','armour','equipment.local-properties'],
 ['phase33-mixed-v7-00','phase33-mixed-v7-01','dexterity','progression.attributes.effects'],
 ['phase33-mixed-v7-30','phase33-mixed-v7-31','average damage','offence.hit-damage'],
]) {
 const before=reports.find(c=>c.id===beforeId), after=reports.find(c=>c.id===afterId);
 assert.equal(before.disposition,'positive'); assert.equal(after.disposition,'positive');
 const a=before.comparisons.find(c=>c.metric===metric), b=after.comparisons.find(c=>c.metric===metric);
 assert.equal(a.status,'match'); assert.equal(b.status,'match');
 const expectedDelta=b.expected-a.expected, actualDelta=b.actual-a.actual;
 assert.ok(Math.abs(expectedDelta)>1e-6);
 assert.ok(Math.abs(actualDelta-expectedDelta)<=Math.max(a.tolerance,b.tolerance));
 candidateComparisons.push({beforeId,afterId,metric,ruleId,expectedDelta,actualDelta});
}
const output = new URL('../phase33-mixed-numerical-high-impact-evidence.json',ref);
// Shared provenance and complete contexts remain in the pinned input files.
// Keep one representative per rule/metric while retaining every numerical comparison.
const sources = Object.fromEntries(['v4','v6','v7'].map(version => {
 const row = reports.find(report => report.version === version);
 return [version, { input: 'reference-driven/phase33-mixed-' + version + '-inputs.json',
   capture: 'reference-driven/phase33-mixed-' + version + '-candidate.json',
   inputSha256: row.inputSha256, captureScriptSha256: row.captureScriptSha256,
   runnerSha256: row.runnerSha256, archiveSha256: row.archiveSha256, referenceCommit: row.referenceCommit }];
}));
const seenFamilies = new Set();
const cases = reports.map(row => {
 const familyEvidence = row.familyEvidence.filter(evidence => {
  const key = JSON.stringify([evidence.family, evidence.ruleId, evidence.metricId]);
  if (seenFamilies.has(key)) return false;
  seenFamilies.add(key);
  return true;
 });
 return { id: row.id, version: row.version, disposition: row.disposition,
  ...(row.companionScenario ? { companionScenario: row.companionScenario, scenarioBasis: row.scenarioBasis } : {}),
  xmlSha256: row.xmlSha256, buildSha256: row.buildSha256, legality: row.legality,
  eligibility: row.eligibility, comparisons: row.comparisons, familyEvidence };
});
const serialized = JSON.stringify({schemaVersion:2, sources, cases, candidateComparisons},null,2)+'\n';
if (process.argv.includes('--check')) {
 if (readFileSync(output,'utf8') !== serialized) throw Error('Stored evidence differs');
} else writeFileSync(output,serialized);
const counts = reports.flatMap(x=>x.comparisons).reduce((a,x)=>(a[x.status]=(a[x.status]??0)+1,a),{});
console.log(counts, 'cases',reports.length);
if (reports.some(x=>x.disposition==='positive' && (x.comparisons.some(y=>y.status!=='match') ||
 Object.values(x.eligibility).some(e=>e.status!=='eligible')))) process.exitCode=1;
