import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { baseline, checkBindings, checkChild, checkMatrix, checkPins, hash, read, reconcile,
  requiredGates, root, scenarioDomains, unique, validation } from './poe2-phase34-evidence.mjs';

const report = { schemaVersion: 1, patch: baseline.targetPatch, pins: baseline.sourcePins,
  checks: [], errors: [], required: {}, exclusions: {}, gates: {} };
const status = process.argv.includes('--require-complete');
function check(label, action) {
  try {
    return action();
  } catch (e) {
    const message = label + ' · ' + String(e.message).slice(0,400);
    report.errors.push(message);
    console.error('FAIL ' + message);
  }
}
function child(name, args, inspect = () => {}) {
  console.log('CHECK ' + name);
  const command = name === 'strict Phase 3.3' && process.env.npm_execpath
    ? [process.env.npm_execpath, 'run', 'poe2:verify-phase33', '--', '--require-complete']
    : ['--experimental-strip-types', ...args];
  const run = spawnSync(process.execPath, command,
    { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const record = { name, args: command[0] === process.env.npm_execpath ? ['npm', ...command.slice(1)] : args,
    exit: run.status, validated: false };
  report.checks.push(record);
  check(name, () => {
    checkChild(run, args.includes('--test'));
    inspect(run.stdout, record);
    record.validated = true;
  });
  if (!record.validated) console.error((run.stderr || run.stdout || String(run.error)).slice(-750));
  return run;
}
const path = validation + 'phase33-rule-family-coverage.json';
const previous = check('previous matrix', () => statSync(root + path, { bigint: true }).mtimeNs);
const start = Date.now();
const strict = child('strict Phase 3.3', ['scripts/verify-poe2-phase33.mjs','--require-complete']);
let matrix;
check('fresh strict matrix', () => {
  const file = statSync(root + path, { bigint: true });
  assert.ok(file.mtimeNs !== previous && file.mtimeMs >= BigInt(start), 'Stale matrix');
  assert.match(strict.stdout, /CHECK measured coverage and open-gate matrix/);
  assert.doesNotMatch(strict.stderr, /FAIL (?!Phase 3\.3 completion:)/);
  const m = read(path);
  checkMatrix(m);
  const skill = m.skillCompletion;
  report.matrixSha256 = hash(readFileSync(root + path));
  report.gates = Object.fromEntries(requiredGates.map(id => [id,!m.openCompletionGates.some(g => g.id === id)]));
  report.witnesses = { active: skill.activeIds.length, activeProfiles: skill.activeProfiles.length,
    supports: skill.supportIds.length, supportProfiles: skill.supportProfiles.length,
    dpsSupports: skill.supportProfiles.filter(p => p.metric === 'offence.dps').length,
    hitSupports: skill.supportProfiles.filter(p => p.metric === 'offence.averageHit').length,
    gained: [...skill.activeIds,...skill.supportIds].filter(id =>
      ![...baseline.activeProfiles,...baseline.supportProfiles].some(p => p.gemId === id)) };
  report.required.unresolvedFamilies = skill.unresolvedFamilies;
  report.required.originalMissingSpirit = skill.spirit.missingCostRows;
  report.spirit = skill.spirit;
  matrix = m;
  assert.ok(skill.passed && !m.openCompletionGates.length, 'Original completion gates remain open');
});
check('pinned hashes', () => checkPins());
child('inventory regeneration', ['scripts/audit-poe2-phase34.mjs','--check'], stdout => {
  const inventory = read(validation + 'phase34-inventory.json');
  assert.deepEqual(inventory.counts, JSON.parse(stdout));
  assert.deepEqual(inventory.hashes, baseline.snapshot);
  assert.equal(inventory.counts.unresolvedFamilies, matrix?.skillCompletion.unresolvedFamilies);
  assert.equal(inventory.counts.skillOccurrences, matrix.familyCoverage.skillsAndSupports.members);
  assert.equal(inventory.counts.itemPassiveOccurrences, matrix.familyCoverage.itemsAndPassives.members);
  const families = inventory.families;
  report.inventory = inventory.counts;
  report.required.unlinkedLegacyOperations = checkBindings(families);
  report.required.additionalSourcesAwaitingEvidence = inventory.additional.filter(() =>
    inventory.additionalState === 'missing mechanical evidence').length;
  report.required.supportChildren = families.filter(f => f.members.some(m => m[5] === 'deferred-support-child-actor')).length;
  report.exclusions.verifiedSentinels = families.reduce((n,f) => n + f.members.filter(m => m[5] === 'source-noop')
    .reduce((s,m) => s + m[4].length,0),0);
  const spirit = read(validation + 'phase34-spirit.json');
  assert.deepEqual(spirit.counts, inventory.counts.spirit);
  const originallyMissing = spirit.sets.filter(s => s.original && baseline.missingGrants.includes(s.grant));
  reconcile(baseline.missingGrants, originallyMissing.map(s => s.grant), 'original grant');
  for (const row of originallyMissing) {
    assert.ok(row.owners.length && row.rows.length && row.observation);
    assert.ok(row.rows.every(([,state,base,actual]) => state !== 'unresolved' || (base === null && actual === null)));
  }
  report.required.additionalSpiritEvidence = (spirit.counts['additional/missing-base-or-parent'] ?? 0)
    + (spirit.counts['additional/missing-context'] ?? 0);
  assert.equal(spirit.counts['additional/mismatch'] ?? 0,0);
});
child('source columns', ['scripts/generate-poe2-component-columns.mjs', '--check'], (stdout, record) => {
  const columns = JSON.parse(stdout);
  assert.equal(columns.levels, report.inventory.levels);
  assert.equal(columns.links, report.inventory.statSets);
  assert.deepEqual(columns, read(validation + 'phase34-inventory.json').skillColumns);
  record.columns = columns;
});
child('component scenarios', ['scripts/report-poe2-phase34-component-scenarios.mjs', '--check'], stdout => {
  const counts = JSON.parse(stdout);
  const results = read(validation + 'phase34-component-scenarios.json');
  assert.deepEqual(counts, results.counts);
  assert.equal(counts.openGroups, matrix.skillCompletion.unresolvedFamilies);
  assert.equal(counts.sourceLines + counts.levels, report.inventory.skillOccurrences);
  assert.equal(counts.quality10Unavailable, 0);
  assert.equal(counts.quality1Runs, counts.quality10Runs);
  assert.equal(counts.zeroResultSamples, results.groups.filter(g =>
    g.sample?.outputs?.every(([,value]) => value === 0)).length);
  assert.equal(counts.startingGroups, results.groups.length);
  assert.equal(counts.startingOccurrences, results.groups.reduce((n,g) => n + g.occurrences, 0));
  assert.equal(counts.scenarioOccurrences, Object.values(results.operationOccurrences).reduce((a,b) => a+b, 0));
  assert.ok(counts.scenarioGroups > 0 && counts.quality10Runs > 0 && counts.additionalOffChecks > 0);
  reconcile(scenarioDomains, Object.keys(results.domainTotals), 'exercised domain');
  report.scenarios = counts;
  report.exclusions.displayOnlyGroups = counts.displayOnlyGroups;
});
child('quality dispatch sweep', ['scripts/test-poe2-component-quality.mjs'], (stdout, record) => {
  const result = JSON.parse(stdout);
  assert.equal(result.kind, 'dispatch-only');
  assert.ok(result.occurrences > 0 && result.operations > 0);
  assert.equal(result.qualityMin, 1); assert.equal(result.qualityMax, 20);
  assert.equal(result.checked, result.occurrences * 20);
  record.dispatch = result;
});
child('component regressions', ['--test', '--test-reporter=tap',
  ...[...scenarioDomains, 'source', 'units'].map(name => 'calculation-engine/test/poe2-component-' + name + '.test.ts'),
  'renderer/src/features/poe2/dual-wield-phase34.test.ts',
  'renderer/src/features/poe2/phase34-socket-restrictions.test.ts',
  'renderer/src/features/poe2/support-quality-effects.test.ts',
  'renderer/src/features/poe2/skills-model.test.ts'], (stdout, record) => {
  record.passed = Number(/# pass (\d+)/.exec(stdout)?.[1]);
  assert.ok(record.passed >= 200);
});
child('extended active and support profiles', ['scripts/report-poe2-phase34-witnesses.mjs','--check'], (stdout, record) => {
  const result = JSON.parse(stdout);
  assert.deepEqual(result, read(validation + 'phase34-witnesses.json'));
  for (const metric of ['hit','dps','hitProfiles','damageProfiles','supportProfiles']) {
    assert.deepEqual(result[metric].lost, []);
    assert.deepEqual(result[metric].changed ?? [], []);
  }
  record.hit = result.hit;
  record.dps = result.dps;
  record.rows = result.rows;
});
child('offline source diff', ['scripts/diff-poe2-sources.mjs','--pinned-baseline','renderer/public/poe2'], (stdout, record) => {
  const result = JSON.parse(stdout);
  assert.ok(result.previous > 0 && result.current === result.previous && !result.changes.length);
  record.records = result.current;
});
child('numerical and failure controls', ['--test','--test-reporter=tap',
  'scripts/test-poe2-phase34-verifier.mjs','scripts/test-poe2-source-diff.mjs',
  'scripts/test-poe2-phase34-hit-profiles.mjs',
  'calculation-engine/test/poe2-phase34-delivery.test.ts',
  'calculation-engine/test/poe2-attack-sequence.test.ts',
  'calculation-engine/test/poe2-component-quality-composition.test.ts',
  'calculation-engine/test/poe2-gain-penetration.test.ts','renderer/src/features/poe2/phase34-components.test.ts',
  'renderer/src/features/poe2/phase34-conditional-hit.test.ts'], (stdout, record) => {
  record.passed = Number(/# pass (\d+)/.exec(stdout)?.[1]);
  assert.ok(record.passed >= 31);
});
child('seeded production builds', ['scripts/test-poe2-phase34-generated.mjs','--check'], (stdout, record) => {
  const result = JSON.parse(stdout);
  assert.ok(result.stratifiedLegal >= 10000 && result.crossed.legal >= 1600 &&
    Object.keys(result.crossed.pairs).length === 15);
  assert.ok(result.uniqueLegal >= 10000 && result.expectedRejections > 0 &&
    result.exceptions === 0 && result.unexpectedUnavailability === 0);
  record.uniqueLegal = result.uniqueLegal;
  record.rejections = result.expectedRejections;
});
child('component values', ['scripts/report-poe2-phase34-reference.mjs','--check'], (stdout, record) => {
  record.reference = JSON.parse(stdout);
  assert.ok(record.reference.comparisons > 0 && record.reference.mismatches === 0);
});
child('historical reference', ['scripts/compare-poe2-captured.mjs','--output=whole-build-typescript-report-phase3.4.json'],
  (stdout,record) => {
    assert.match(stdout, /Reference hashes verified/);
    record.historical = read(validation + 'whole-build-typescript-report-phase3.4.json').counts;
    assert.ok(record.historical.match > 0);
  });
child('encounter controls', ['scripts/test-poe2-phase34-encounter.mjs'], stdout => {
  for (const width of [1440,390]) assert.ok(stdout.includes('keyboard and reload at ' + width));
});
child('component preview and selected build', ['scripts/test-poe2-component-scenarios.mjs'], stdout => {
  for (const width of [1440,390]) assert.ok(stdout.includes('quality, isolation, keyboard and reload at ' + width));
});
child('consumer workflows', ['scripts/verify-poe2-phase33-consumer-workflows.mjs'], (stdout, record) => {
  const result = JSON.parse(stdout.split('CONSUMER_EVIDENCE ')[1]);
  const workflows = unique(result.workflows, w => w.workflow, 'consumer');
  assert.ok(result.doctorApproved > 0 && workflows.size >= 12 && result.workflows.every(w => w.passed === true));
  record.evidence = result;
});
child('independence', ['scripts/test-poe2-independence.mjs'], stdout => assert.match(stdout, /PASS offline Character/));
check('remaining required work', () => {
  const open = Object.entries(report.required).filter(([,n]) => n !== 0);
  assert.ok(!open.length, JSON.stringify(open));
});
report.strict = status;
report.complete = report.errors.length === 0 && report.checks.every(c => c.validated) &&
  requiredGates.every(id => report.gates[id] === true);
writeFileSync(root + validation + 'phase34-verification.json', JSON.stringify(report,null,2) + '\n');
console.log(JSON.stringify({ complete: report.complete, gates: report.gates, required: report.required }));
if (!report.complete) process.exitCode = strict.status || 1;
