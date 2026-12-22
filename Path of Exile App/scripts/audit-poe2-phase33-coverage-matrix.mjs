import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkNumericEvidence } from './poe2-phase33-evidence.mjs';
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
const numeric = read('calculation-engine/poe2/validation/phase33-mixed-numerical-high-impact-evidence.json');
const numericCheck = run('scripts/report-poe2-phase33-mixed-evidence.mjs', ['--check']);
const quality = read('calculation-engine/poe2/validation/reference-driven/phase33-quality-v8-high-impact-evidence.json');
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
const familyMath = run('--test', ['scripts/test-poe2-phase33-family-math.mjs',
  'calculation-engine/test/poe2-added-damage-mapping.test.ts',
  'calculation-engine/test/poe2-spirit-reservation.test.ts',
  'calculation-engine/test/poe2-equipment-defence.test.ts',
  'calculation-engine/test/poe2-passive-stat-lines.test.ts',
  'calculation-engine/test/poe2-item-stat-mapping.test.ts',
  'renderer/src/features/poe2/active-spell-damage.test.ts',
  'renderer/src/features/poe2/attack-profile.test.ts',
  'renderer/src/features/poe2/support-effects.test.ts',
  'renderer/src/features/poe2/support-damage-effects.test.ts',
  'scripts/test-poe2-phase33-spirit-conversion.mjs',
  'scripts/test-poe2-phase33-active-numerics.mjs']);
const analyticalFamilies = [
  ['equipment.local-weapon.cold', 'pinned local cold and lightning rolls produce independent weapon ranges'],
  ['equipment.local-weapon.lightning', 'pinned local cold and lightning rolls produce independent weapon ranges'],
  ['equipment.quality', 'pinned weapon physical range receives quality once'],
  ['passives.weapon-scope', 'pinned bow passive applies only to the matching attack context'],
  ['resources.spirit-local', 'pinned sceptre local Spirit roll scales the base only'],
  ['equipment.local-weapon.chaos', 'pinned local chaos affix endpoints retain independent rolls'],
  ['resources.spirit-support', 'pinned Atziri conversion has a distinct life cost and cannot be treated as neutral'],
];
for (const [family, test] of analyticalFamilies) {
  if (familyMath.passed && familyMath.stdout.includes(test)) {
    familyCheck.problems = familyCheck.problems.filter(problem => problem !== 'Missing numeric family: ' + family);
    if (!familyCheck.covered.includes(family)) familyCheck.covered.push(family);
  }
}
// Quality probes establish individual rate/critical fields. They deliberately
// leave whole-skill DPS blocked, so they cannot supply whole-skill evidence.
for (const [family, statId, metric] of [
  ['skills.quality-speed', 'attack_speed_+%', 'rate'],
  ['skills.quality-critical', 'active_skill_critical_strike_chance_+%_final', 'critical chance'],
]) {
  const groups = new Map();
  for (const row of quality.cases.filter(c => c.qualityStatId === statId)) {
    const comparison = row.comparisons.find(c => c.metric === metric);
    if (!comparison || comparison.status !== 'match' ||
        !row.qualityLines.some(line => Number.isFinite(line.valuesById?.[statId]))) continue;
    const key = JSON.stringify([row.skillId, row.level]);
    const group = groups.get(key) ?? [];
    group.push({ quality: row.quality, ...comparison });
    groups.set(key, group);
  }
  const valid = qualityCheck.passed && [...groups.values()].some(group => {
    const zero = group.find(c => c.quality === 0);
    const changed = group.find(c => c.quality === 20);
    return zero && changed && zero.expected > 0 &&
      Math.abs(changed.expected - zero.expected) > changed.tolerance &&
      Math.abs((changed.actual - zero.actual) - (changed.expected - zero.expected)) <=
        Math.max(changed.tolerance, zero.tolerance);
  });
  if (valid) {
    familyCheck.problems = familyCheck.problems.filter(problem => problem !== 'Missing numeric family: ' + family);
    if (!familyCheck.covered.includes(family)) familyCheck.covered.push(family);
  }
}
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
  'renderer/src/features/poe2/phase33-weapon-set-regression.test.ts',
  'scripts/test-poe2-phase33-evidence.mjs',
]);
const consumerTest = run('--test', ['renderer/src/features/poe2/evaluation.test.ts']);
const doctorTest = run('scripts/test-poe2-doctor-consumer.mjs');
// Source inventories derive their families from production translation/profile
// behavior. A candidate disposition is not proof of complete applicability.
function familySweep(script, candidateDispositions) {
  const result = run(script, ['--families']);
  if (!result.passed) return { problems: ['Source sweep failed: ' + result.stderr], inventory: null };
  const inventory = JSON.parse(result.stdout).familyInventory;
  if (!inventory || inventory.members === 0) return { problems: ['Empty family sweep'], inventory };
  const problems = inventory.families.filter(family => family.problems.length ||
    candidateDispositions.some(pattern => pattern.test(JSON.stringify(family.key))))
    .map(family => ({ key: family.key, members: family.members, example: family.example,
      problems: family.problems.length ? family.problems : ['Applicability or rule evidence incomplete'] }));
  return { problems, inventory };
}
const itemSweep = familySweep('scripts/audit-poe2-phase33-components.mjs', [/unreviewed/]);
const skillSweep = familySweep('scripts/audit-poe2-phase33-skill-components.mjs',
  [/unreviewed/, /missing-/, /alternate-quality-unresolved/]);
const capabilityAudit = run('scripts/audit-poe2-phase33-capabilities.mjs');
const capabilities = capabilityAudit.passed ? JSON.parse(capabilityAudit.stdout) : null;
const itemGateCheck = run('scripts/verify-poe2-phase33-item-passive.mjs');
const itemProblems = [...itemSweep.problems,
  ...(!itemGateCheck.passed ? ['Focused item/passive verification failed; run poe2:verify-phase33-item-passive.'] : [])];
const skillProblems = skillSweep.problems;
const completionRun = run('scripts/check-poe2-phase33-skill-completion.mjs');
let skillCompletion;
try {
  skillCompletion = JSON.parse(completionRun.stdout);
} catch {
  skillCompletion = { passed: false, problems: ['Skill completion check failed: ' + completionRun.stderr] };
}
function summarizeFamilies(inventory) {
  const summary = {};
  for (const family of inventory?.families ?? []) {
    const disposition = family.key[0] === 'skill' ? family.key[3] : family.key[1];
    const row = summary[disposition] ??= { families: 0, members: 0 };
    row.families++;
    row.members += family.members;
  }
  return summary;
}
// Execute the existing behavioral tests directly. Their assertions exercise the
// prerequisite families through the production interfaces.
const prerequisiteTests = {
  attributes: 'pinned gem requirement weights resolve exact active-gem and support-gem legality inputs',
  equipment: 'equipment legality checks active hand combinations without inspecting inactive sets',
  passives: 'passive legality rejects a tree belonging to a different character class',
  skill: 'skill legality checks the selected stat set and its exact level',
  supports: 'duplicate linked supports cannot establish legality when their source is unavailable',
  reservation: 'reservation legality checks persistent groups independently of the selected offensive skill',
  dependency: 'incomplete and illegal runtime outcomes cannot receive Phase 4 eligibility',
  encounter: 'comparison checks actual metric context even when the caller passes its default flag',
};
const legalityProblems = Object.entries(prerequisiteTests)
  .filter(([, name]) => !dependencyTest.stdout.includes(name))
  .map(([family]) => 'Missing executed prerequisite test: ' + family);
const consumerBrowser = run('scripts/verify-poe2-phase33-consumer-workflows.mjs');
const consumerLine = consumerBrowser.stdout.split(/\r?\n/).find(line => line.startsWith('CONSUMER_EVIDENCE '));
const consumerEvidence = consumerLine ? JSON.parse(consumerLine.slice('CONSUMER_EVIDENCE '.length)) : null;
const consumerProblems = [];
if (!consumerBrowser.passed || !consumerEvidence) consumerProblems.push('Isolated consumer browser checks did not complete.');
if (!consumerEvidence?.doctorApproved) consumerProblems.push('Doctor browser scenario has no approved upgrade.');
if (!consumerEvidence?.workflows?.length || consumerEvidence.workflows.some(row => !row.passed))
  consumerProblems.push('One or more required isolated consumer workflows did not pass.');
if (!consumerTest.passed) consumerProblems.push('Shared consumer evaluation tests failed.');
if (!doctorTest.passed) consumerProblems.push('Doctor positive and negative integration checks failed.');
const gates = [];
function open(id, gate, criterion, evidence) {
  gates.push({ id, gate, completionCriterion: criterion, evidence });
}
// Candidate mappings are inventory only. Unreviewed entries and unproven
// context mappings remain visible until source and executable evidence exist.
if (itemProblems.length || !familyMath.passed) open('item-and-passive-coverage', 'Structured item and passive interpretation',
  'All ordinary source families have implemented mappings and verified applicability.',
  { componentCounts: components.counts, unresolvedFamilies: itemProblems.length,
    problems: itemProblems.slice(0, 20), limitations: components.limitations });
if (skillProblems.length || !capabilityAudit.passed || !familyMath.passed || !completionRun.passed || !skillCompletion.passed) open('skill-support-spirit-coverage', 'Skill, support and Spirit interpretation',
  'All ordinary skill, support and Spirit families have complete mappings and verified applicability.',
  { totals: skills.totals, distinctCoverage: skills.distinctCoverage, componentCounts: skillComponents.counts,
    unreviewedSupportSourceIds: skills.distinctUnreviewedSupportSourceIds,
    unresolvedFamilies: skillProblems.length, problems: skillProblems.slice(0, 20),
    completionProblems: skillCompletion.problems });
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
    evaluationTestsPassed: consumerTest.passed, browserPassed: consumerBrowser.passed,
    browserEvidence: consumerEvidence, problems: consumerProblems });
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
  familyCoverage: Object.fromEntries([['itemsAndPassives', itemSweep], ['skillsAndSupports', skillSweep]]
    .map(([name, sweep]) => [name, { members: sweep.inventory?.members ?? 0,
      families: sweep.inventory?.families.length ?? 0, unresolvedFamilies: sweep.problems.length,
      dispositions: summarizeFamilies(sweep.inventory),
      unresolvedExamples: sweep.problems.slice(0, 50) }])),
  capabilityAudit: { passed: capabilityAudit.passed, ...capabilities },
  skillCompletion: { passed: completionRun.passed && skillCompletion.passed,
    activeIds: skillCompletion.activeIds ?? [], supportIds: skillCompletion.supportIds ?? [],
    activeProfiles: skillCompletion.activeProfiles ?? [], supportProfiles: skillCompletion.supportProfiles ?? [],
    spirit: skillCompletion.spirit, unresolvedFamilies: skillCompletion.unresolvedFamilies,
    problems: skillCompletion.problems },
  sourceDispositionCounts: { itemsAndPassives: components.counts, skillsAndSupports: skillComponents.counts },
  analyticalEvidence: { passed: familyMath.passed,
    sourceBackedFamilies: familyMath.passed ? analyticalFamilies.filter(([, test]) =>
      familyMath.stdout.includes(test)).map(([family, test]) => ({ family, test })) : [],
    reservationNote: 'Atziri converts Spirit to life reservation. Generic skill cost multipliers do not scale Spirit.' },
  completionGateIds: ['item-and-passive-coverage', 'skill-support-spirit-coverage', 'mixed-build-coverage',
    'legality-and-dependency-closure', 'consumer-source-correctness'], openCompletionGates: gates,
};
const output = new URL('../calculation-engine/poe2/validation/phase33-rule-family-coverage.json', import.meta.url);
writeFileSync(output, JSON.stringify(matrix, null, 2) + '\n');
console.log('Wrote Phase 3.3 measured coverage matrix.');
