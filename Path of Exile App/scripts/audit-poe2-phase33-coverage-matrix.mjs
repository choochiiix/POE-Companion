import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkDispositionInventory, checkNumericEvidence } from './poe2-phase33-evidence.mjs';
import { poe2RuleRegistry } from '../calculation-engine/poe2/rules.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
function run(script, args = []) {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', script, ...args], {
    cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return { passed: result.status === 0, stdout: result.stdout, stderr: result.stderr };
}
function inventory(script) {
  const result = run(script, ['--summary']);
  if (!result.passed) throw new Error(script + ': ' + result.stderr);
  return JSON.parse(result.stdout);
}
const components = inventory('scripts/audit-poe2-phase33-components.mjs');
const skills = inventory('scripts/audit-poe2-phase33-skills.mjs');
const skillComponents = inventory('scripts/audit-poe2-phase33-skill-components.mjs');
const tree = inventory('scripts/audit-poe2-phase33-tree.mjs');
const numeric = read('calculation-engine/poe2/validation/reference-driven/phase33-mixed-numerical-evidence.json');
const numericCheck = run('scripts/report-poe2-phase33-mixed-evidence.mjs', ['--check']);
const quality = read('calculation-engine/poe2/validation/reference-driven/phase33-quality-v8-evidence.json');
const qualityCheck = run('scripts/report-poe2-phase33-quality-v8.mjs', ['--check']);
const numericCounts = {};
const numericFailures = [];
for (const row of numeric.cases) {
  for (const comparison of row.comparisons) {
    numericCounts[comparison.status] = (numericCounts[comparison.status] ?? 0) + 1;
    if (comparison.status !== 'match') numericFailures.push({ id: row.id, metric: comparison.metric,
      authoritative: comparison.authoritative, disposition: row.disposition });
  }
}
// A matching scalar alone does not establish a rule family. Require explicit
// source and rule provenance and eligibility for each family.
const requiredFamilies = [
  'progression.attributes', 'progression.life', 'progression.mana',
  'equipment.local-weapon', 'equipment.local-defence', 'equipment.global',
  'passives.attributes', 'passives.scoped-damage', 'offence.attack', 'offence.spell',
  'offence.speed', 'offence.critical', 'offence.accuracy', 'skills.level',
  'supports.damage', 'supports.speed', 'resources.spirit-reservation',
  'equipment.local-weapon.physical', 'equipment.local-weapon.fire',
  'equipment.local-weapon.cold', 'equipment.local-weapon.lightning', 'equipment.local-weapon.chaos',
  'equipment.local-weapon.speed', 'equipment.local-weapon.critical', 'equipment.local-weapon.accuracy',
  'equipment.quality', 'passives.weapon-scope', 'skills.quality-speed', 'skills.quality-critical',
  'resources.spirit-local', 'resources.spirit-support',
];
const ruleIds = new Set(poe2RuleRegistry.rules.map(rule => rule.id));
const familyRows = numeric.cases.flatMap(row =>
  (row.familyEvidence ?? []).map(c => ({
    ...c, caseId: row.id, eligibility: c.eligibility,
  })));
const familyCheck = checkNumericEvidence(requiredFamilies, familyRows);
for (const row of familyRows) {
  if (!ruleIds.has(row.ruleId)) familyCheck.problems.push('Unknown rule: ' + row.ruleId);
}
const candidateProblems = [];
for (const metric of ['armour', 'dexterity', 'average damage']) {
  const candidates = (numeric.candidateComparisons ?? []).filter(row => row.metric === metric);
  const valid = candidates.some(row => {
    const before = numeric.cases.find(candidate => candidate.id === row.beforeId);
    const after = numeric.cases.find(candidate => candidate.id === row.afterId);
    const a = before?.comparisons.find(comparison => comparison.metric === metric);
    const b = after?.comparisons.find(comparison => comparison.metric === metric);
    return before?.disposition === 'positive' && after?.disposition === 'positive' &&
      a?.status === 'match' && b?.status === 'match' && Number.isFinite(row.expectedDelta) &&
      Number.isFinite(row.actualDelta) && Math.abs(row.expectedDelta) > 1e-6 &&
      Math.abs(row.actualDelta - row.expectedDelta) <= Math.max(a.tolerance, b.tolerance) &&
      Math.abs((b.expected - a.expected) - row.expectedDelta) <= Math.max(a.tolerance, b.tolerance);
  });
  if (!valid) candidateProblems.push('Missing verified candidate change: ' + metric);
}
const dependencyTest = run('--test', [
  'calculation-engine/test/poe2-calculation.test.ts', 'calculation-engine/test/poe2-eligibility.test.ts',
  'renderer/src/features/poe2/build-legality.test.ts', 'renderer/src/features/poe2/evaluation.test.ts',
  'scripts/test-poe2-phase33-evidence.mjs',
]);
const consumerTest = run('--test', ['renderer/src/features/poe2/evaluation.test.ts']);
const evidenceRoot = 'calculation-engine/poe2/validation/';
function optionalEvidence(name) {
  return existsSync(new URL('../' + evidenceRoot + name, import.meta.url)) ? read(evidenceRoot + name) : null;
}
function sourceProof(name, auditScript) {
  const proof = optionalEvidence(name);
  if (!proof || !Array.isArray(proof.rows)) return ['Verified source dispositions are missing.'];
  const audit = run(auditScript);
  if (!audit.passed) return ['Source inventory execution failed.'];
  const rows = JSON.parse(audit.stdout).components;
  const expected = rows.map(row => row.id);
  const checked = checkDispositionInventory(expected, proof.rows);
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const row of proof.rows) {
    if (row.sourceDisposition !== byId.get(row.id)?.disposition)
      checked.problems.push('Source disposition changed: ' + row.id);
    if (/^unreviewed/.test(byId.get(row.id)?.disposition ?? ''))
      checked.problems.push('Unreviewed source component: ' + row.id);
    if (['supported', 'context-required'].includes(row.status) &&
        (!ruleIds.has(row.ruleId) || !familyRows.some(evidence =>
          evidence.family === row.family && evidence.ruleId === row.ruleId)))
      checked.problems.push('Missing numerical rule evidence: ' + row.id);
  }
  // Safety tests must actually execute and contain the named passing test.
  const tests = Array.isArray(proof.testFiles) && proof.testFiles.every(file =>
    typeof file === 'string' && /^(?:calculation-engine\/test|renderer\/src\/features\/poe2|scripts)\/[\w./-]+\.test\.(?:ts|mjs)$/.test(file) &&
    !file.includes('..')) && proof.testFiles.length ? run('--test', proof.testFiles) : null;
  if (!tests?.passed) checked.problems.push('Source evidence tests did not pass.');
  for (const row of proof.rows) {
    if (row.safetyTest && !tests?.stdout.includes('✔ ' + row.safetyTest + ' ('))
      checked.problems.push('Safety test did not pass: ' + row.safetyTest);
  }
  return checked.problems;
}
const itemProblems = sourceProof('phase33-item-tree-dispositions.json', 'scripts/audit-poe2-phase33-components.mjs');
const skillProblems = sourceProof('phase33-skill-dispositions.json', 'scripts/audit-poe2-phase33-skill-components.mjs');
const legalityProof = optionalEvidence('phase33-legality-evidence.json');
const consumerProof = optionalEvidence('phase33-consumer-evidence.json');
function executedCoverage(proof, required) {
  if (!proof || !Array.isArray(proof.rows) || !Array.isArray(proof.testFiles) || !proof.testFiles.length)
    return ['Executed coverage evidence is missing.'];
  if (!proof.testFiles.every(file => typeof file === 'string' && !file.includes('..') &&
    /^(?:calculation-engine\/test|renderer\/src\/features\/poe2|scripts)\/[\w./-]+\.test\.(?:ts|mjs)$/.test(file)))
    return ['Invalid test paths.'];
  const tests = run('--test', proof.testFiles);
  const problems = tests.passed ? [] : ['Evidence tests failed.'];
  for (const id of required) {
    const row = proof.rows.find(candidate => candidate.id === id);
    if (!row?.test || !tests.stdout.includes('✔ ' + row.test + ' (')) problems.push('Missing passing test: ' + id);
  }
  return problems;
}
const legalityProblems = executedCoverage(legalityProof, ['attributes', 'equipment', 'passives',
  'skill', 'supports', 'reservation', 'dependency-closure', 'encounter-context']);
const consumerProblems = executedCoverage(consumerProof, ['character', 'comparison', 'combat',
  'tree', 'equipment', 'lab', 'doctor', 'upgrades', 'proposal', 'rare-editor', 'vault', 'intelligence', 'imports']);
const gates = [];
function open(id, gate, criterion, evidence) {
  gates.push({ id, gate, completionCriterion: criterion, evidence });
}
// Candidate mappings are inventory only. Unreviewed entries and unproven
// context mappings remain visible until source and executable evidence exist.
if (itemProblems.length) open('item-and-passive-coverage', 'Structured item and passive interpretation',
  'Every source component has a verified disposition and applicable ordinary families have numeric evidence.',
  { componentCounts: components.counts, problems: itemProblems.slice(0, 20), limitations: components.limitations });
if (skillProblems.length) open('skill-support-spirit-coverage', 'Skill, support and Spirit interpretation',
  'Every selectable source row has a metric-specific disposition with verified applicability and safety evidence.',
  { totals: skills.totals, distinctCoverage: skills.distinctCoverage, componentCounts: skillComponents.counts,
    unreviewedSupportSourceIds: skills.distinctUnreviewedSupportSourceIds,
    problems: skillProblems.slice(0, 20) });
if (!numericCheck.passed || !qualityCheck.passed || numericFailures.some(row => row.authoritative) || familyCheck.problems.length || candidateProblems.length) open('mixed-build-coverage', 'Mixed-build numerical evidence',
  'Recomputed captures match and every required family has eligible, source-backed numeric evidence.',
  { builds: numeric.cases.length, counts: numericCounts,
    dispositions: numeric.cases.reduce((counts, row) => (counts[row.disposition] = (counts[row.disposition] ?? 0) + 1, counts), {}),
    failures: numericFailures,
    recomputationPassed: numericCheck.passed, missingEvidence: familyCheck.problems, candidateProblems,
    quality: { cases: quality.cases.length, recomputationPassed: qualityCheck.passed,
      wholeSkillAuthoritative: quality.cases.filter(row => row.authoritativeWholeSkill).length,
      note: 'Rate and critical comparisons are intermediate evidence for these deferred whole-skill mechanics.' } });
if (!dependencyTest.passed || legalityProblems.length) open('legality-and-dependency-closure', 'Legality and dependency closure',
  'All active prerequisite classes and comparison contexts have positive and negative evidence.',
  { focusedTestsPassed: dependencyTest.passed, masteryMarkers: tree.choices.masteryMarkers,
    problems: legalityProblems });
if (!consumerTest.passed || consumerProblems.length) open('consumer-source-correctness', 'Consumer and source correctness',
  'Every audited consumer has executed integration and browser evidence for positive and negative outcomes.',
  { audit: 'calculation-engine/poe2/validation/CONSUMER-AUDIT.md',
    evaluationTestsPassed: consumerTest.passed, problems: consumerProblems });
const matrix = {
  schemaVersion: 3, targetPatch: 'poe2-1.0.0-hotfix9',
  sourcePins: { gameData: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511',
    tree: '73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18',
    reference: '3d6df1a6600976d50131baa5698e606f31e51db5' },
  baseline: { itemRecords: 3108, statIds: 911, unresolvedItemRecords: 494,
    contextRequiredItemRecords: 480, treeNodes: 5592, treeLines: 6443,
    unrecognizedTreeLines: 5165, masteryMarkers: 435, activeGems: 632,
    dpsCleanGems: 4, supportGems: 717, reviewedSupports: 14, spiritGems: 49,
    explicitSpiritGems: 21, mixedBuilds: 30, mixedMatches: 360 },
  inventories: { components, tree, skills, skillComponents },
  completionGateIds: ['item-and-passive-coverage', 'skill-support-spirit-coverage', 'mixed-build-coverage',
    'legality-and-dependency-closure', 'consumer-source-correctness'], openCompletionGates: gates,
};
const output = new URL('../calculation-engine/poe2/validation/phase33-coverage-matrix.json', import.meta.url);
writeFileSync(output, JSON.stringify(matrix, null, 2) + '\n');
console.log('Wrote Phase 3.3 measured coverage matrix.');
