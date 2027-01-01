// A second, independently pinned check for the catalogs shipped at 3179e492.
// It must reproduce the historical numerical witnesses byte-for-byte. This
// does not alter checkPins(), the original capture or either completion gate.
import assert from 'node:assert/strict';
import { baseline, checkPins, hash, read, runJson, validation } from './poe2-phase34-evidence.mjs';
import { activeBaselineRows, activeProfileKey, compareProfiles, verifyHitProfiles } from './poe2-phase34-witness-profiles.mjs';

const current = {
  ...baseline.snapshot,
  'renderer/public/poe2/skills/data.json': 'bf4945260222457393516537d729fcddfa5cb7eeace41e7fa195dca41ab81515',
  'renderer/public/poe2/items/items.json': '8b46a5ec5cede6ca6f0d71e0e78416cdd002eb969d83ada1708db092f55ccc3b',
  'renderer/public/poe2/augments/index.json': '3db4db6ab6b576d1979506129171f2330f7dbe213d48e1e4ac164891f96f8871',
  'data-sources/poe2/skills/provenance.json': 'd9dc9e17a48fe658b30b7c44ee74eb0534afbcd608e97702daedcd1dee702e1f',
};
checkPins(current);
const fixed = read(validation + 'phase34-witnesses.json');
const before = read(validation + 'phase34-witnesses-baseline.json');
const hits = read(validation + 'phase34-average-hit-baseline.json');
const { sweep } = runJson('report-poe2-phase33-legal-coverage',
  '--details', '--all-levels', '--quality-boundaries', '--hit-profiles');
assert.equal(sweep.rows, fixed.rows);
assert.equal(sweep.sets, fixed.statSets);
for (const metric of ['hit', 'dps']) {
  const { gems, sets, rows } = sweep[metric];
  assert.deepEqual([gems, sets, rows], fixed[metric].after);
}
const { hitProfiles, hitDigest } = verifyHitProfiles(hits, sweep.positiveHitProfiles, before);
assert.deepEqual(hitProfiles, fixed.hitProfiles);
assert.equal(hitDigest, fixed.hitDigest);
assert.deepEqual(compareProfiles(activeBaselineRows(before), sweep.positiveDpsProfiles, activeProfileKey, ['dps']),
  fixed.damageProfiles);
assert.equal(hash(JSON.stringify(sweep.positiveDpsProfiles)), fixed.activeDigest);
console.log('Matched all selected hit and DPS profiles', fixed.hit.after, fixed.dps.after);

const { positiveSupportProfiles, additionalSupportProfiles } = runJson('report-poe2-phase33-legal-supports');
const key = ({ before, value, ...identity }) => JSON.stringify(identity);
assert.deepEqual(compareProfiles(baseline.supportProfiles, positiveSupportProfiles, key, ['before', 'value']),
  fixed.supportProfiles);
assert.deepEqual(additionalSupportProfiles, fixed.additionalSupportProfiles);
assert.equal(hash(JSON.stringify(positiveSupportProfiles)), fixed.supportDigest);
const skewer = positiveSupportProfiles.find(row => row.gemId.endsWith('SupportGemDiallasDesire'));
assert.equal(skewer.activeDefinitionId, 'Skewer');
console.log('Matched original supports', positiveSupportProfiles.length, skewer);
