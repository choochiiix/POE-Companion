import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { baseline, checkPins, evidence, hash, read, runJson, validation } from './poe2-phase34-evidence.mjs';
import { activeBaselineRows, activeProfileKey, compareProfiles, serializeHitBaseline,
  verifyHitProfiles } from './poe2-phase34-witness-profiles.mjs';

const hitBaselineFile = 'phase34-average-hit-baseline.json';
const sweepArgs = ['--details', '--all-levels', '--quality-boundaries', '--hit-profiles'];
const supportKey = ({ before, value, ...r }) => JSON.stringify(r);
const counts = (a, b) => ({ before: [a.gems, a.sets, a.rows], after: [b.gems, b.sets, b.rows],
  gained: b.skillIds.filter(id => !a.skillIds.includes(id)), lost: a.skillIds.filter(id => !b.skillIds.includes(id)) });

function captureHitBaseline(runtimeRoot, before) {
  const git = (...args) => execFileSync('git', ['-C', runtimeRoot, ...args], { encoding: 'utf8' });
  const files = ['--', '.', ':(exclude,glob)**/*.md'];
  git('diff', '--quiet', '--no-ext-diff', baseline.revision, ...files);
  assert.equal(git('ls-files', '--others', '--exclude-standard', ...files), '',
    'Unexpected untracked baseline runtime files');

  assert.ok(before.dps.skillIds.every(id => before.hit.skillIds.includes(id)), 'Pinned DPS gem outside the hit baseline');
  const { sweep } = runJson('report-poe2-phase33-legal-coverage', ...sweepArgs, '--runtime-root', runtimeRoot,
    '--gem-ids', JSON.stringify(before.hit.skillIds));
  process.stdout.write(serializeHitBaseline(before, sweep, { selectedGems: true }));
}

function main() {
  checkPins();
  const before = read(validation + 'phase34-witnesses-baseline.json');
  assert.equal(before.revision, baseline.revision);
  const active = activeBaselineRows(before);
  assert.equal(active.length, before.dps.rows);
  const [mode, path] = process.argv.slice(2);
  if (mode === '--capture-hit-baseline') {
    assert.ok(path, '--capture-hit-baseline requires the pinned checkout app directory');
    captureHitBaseline(path, before);
    return;
  }

  const hitOnly = mode === '--hit-only';
  const hitBaseline = hitOnly && path ? JSON.parse(readFileSync(path)) : read(validation + hitBaselineFile);
  const { sweep } = runJson('report-poe2-phase33-legal-coverage', ...sweepArgs);
  assert.equal(sweep.rows, before.rows);
  assert.equal(sweep.sets, before.sets);
  const { hitProfiles, hitDigest } = verifyHitProfiles(hitBaseline, sweep.positiveHitProfiles, before);
  if (hitOnly) {
    console.log(JSON.stringify({ hit: counts(before.hit, sweep.hit), hitProfiles, hitDigest }));
    return;
  }

  const { positiveSupportProfiles, additionalSupportProfiles } = runJson('report-poe2-phase33-legal-supports');
  const result = { schemaVersion: 2, sourceRevision: before.revision, rows: sweep.rows, statSets: sweep.sets,
    counts: ['gems', 'statSets', 'profiles'], hit: counts(before.hit, sweep.hit), dps: counts(before.dps, sweep.dps),
    hitProfiles, hitDigest,
    damageProfiles: compareProfiles(active, sweep.positiveDpsProfiles, activeProfileKey, ['dps']),
    supportProfiles: compareProfiles(baseline.supportProfiles, positiveSupportProfiles, supportKey, ['before', 'value']),
    additionalSupportProfiles,
    activeDigest: hash(JSON.stringify(sweep.positiveDpsProfiles)), supportDigest: hash(JSON.stringify(positiveSupportProfiles)) };
  for (const profiles of [result.hit, result.dps, result.damageProfiles, result.supportProfiles]) {
    assert.deepEqual(profiles.lost, []);
    assert.deepEqual(profiles.changed ?? [], []);
  }
  evidence('phase34-witnesses.json', JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
