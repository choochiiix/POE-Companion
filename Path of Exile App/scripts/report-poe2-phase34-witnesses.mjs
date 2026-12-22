import assert from 'node:assert/strict';
import { baseline, checkPins, evidence, hash, keyOf, read, runJson, unique, validation } from './poe2-phase34-evidence.mjs';

checkPins();
const before = read(validation + 'phase34-witnesses-baseline.json');
assert.equal(before.revision,baseline.revision);
const { sweep } = runJson('report-poe2-phase33-legal-coverage', '--details','--all-levels','--quality-boundaries');
const { positiveSupportProfiles, additionalSupportProfiles } = runJson('report-poe2-phase33-legal-supports');
const active = before.activeProfiles.flatMap(({values, ...key}) =>
  values.map(([level,quality,dps]) => ({ ...key, level, quality, dps })));
assert.equal(active.length, before.dps.rows);
const activeKey = r => keyOf(r.gemId,r.definitionId,r.statSetId,r.level,r.quality,r.scenario,r.manuallyCasted);
const supportKey = ({ before, value, ...r }) => JSON.stringify(r);
const change = (previous, next, key, values) => {
  const a = unique(previous,key,'baseline profile'), b = unique(next,key,'current profile');
  const lost = [...a.keys()].filter(k => !b.has(k));
  const gained = [...b.keys()].filter(k => !a.has(k));
  const changed = [...a.keys()].filter(k => b.has(k) && values.some(v => a.get(k)[v] !== b.get(k)[v]))
    .map(k => ({ previous:a.get(k),current:b.get(k) }));
  return { before: a.size, after: b.size, lost, gained, changed };
};
const counts = (a,b) => ({ before: [a.gems,a.sets,a.rows], after: [b.gems,b.sets,b.rows],
  gained: b.skillIds.filter(id => !a.skillIds.includes(id)), lost: a.skillIds.filter(id => !b.skillIds.includes(id)) });
assert.equal(sweep.rows,before.rows);
assert.equal(sweep.sets,before.sets);
const result = { schemaVersion:1, sourceRevision:before.revision, rows:sweep.rows, statSets:sweep.sets,
  counts:['gems','statSets','profiles'], hit:counts(before.hit,sweep.hit), dps:counts(before.dps,sweep.dps),
  damageProfiles:change(active,sweep.positiveDpsProfiles,activeKey,['dps']),
  supportProfiles:change(baseline.supportProfiles,positiveSupportProfiles,supportKey,['before','value']),
  additionalSupportProfiles,
  activeDigest:hash(JSON.stringify(sweep.positiveDpsProfiles)),supportDigest:hash(JSON.stringify(positiveSupportProfiles)) };
evidence('phase34-witnesses.json',JSON.stringify(result,null,2) + '\n');
console.log(JSON.stringify(result));
for (const evidence of [result.hit,result.dps,result.damageProfiles,result.supportProfiles]) {
  assert.deepEqual(evidence.lost, []);
  assert.deepEqual(evidence.changed ?? [], []);
}
