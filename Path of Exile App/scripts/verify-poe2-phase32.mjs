import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { calculatePoe2, isPoe2MetricInputComplete } from '../calculation-engine/poe2/index.ts';
import { poe2CampaignRewardIds } from '../calculation-engine/poe2/model.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';

const validationDir = new URL('../calculation-engine/poe2/validation/', import.meta.url);
const phase31 = JSON.parse(readFileSync(new URL('phase31-controlled-corpus.json', validationDir), 'utf8'));
const phase32 = JSON.parse(readFileSync(new URL('phase32-controlled-corpus.json', validationDir), 'utf8'));
const referenceDir = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const referenceInputs = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', referenceDir), 'utf8'));
const referenceCandidate = JSON.parse(readFileSync(new URL('phase32-reference-candidate.json', referenceDir), 'utf8'));
const manualImport = JSON.parse(readFileSync(new URL('manual-import-equivalence.json', referenceDir), 'utf8'));
const poe2Data = {
  characters: JSON.parse(readFileSync(new URL('../renderer/public/poe2/character/classes.json', import.meta.url), 'utf8')),
  tree: JSON.parse(readFileSync(new URL('../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')),
  items: JSON.parse(readFileSync(new URL('../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')),
  skills: JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8')),
};
const failures = [];
const evidenceCounts = new Map();
let numericAssertions = 0;
const requiredPhase31Cases = [
  'ranger-level-1-progression',
  'ranger-level-80-progression',
  'warrior-level-100-progression',
  'explicit-reward-effects-and-resistance-caps',
  'known-spirit-and-persistent-reservation',
  'armour-against-explicit-physical-hit',
  'supported-spell-speed-crit-and-resistance',
  'attack-hit-chance-and-critical-expectation',
];
const requiredPhase32Assertions = {
  'phase32-unknown-attributes-taint-derived-resources-and-requirements': [
    'result:resources.life.value', 'result:resources.mana.value',
    'validity:attributes.strength', 'validity:attributes.intelligence',
    'validity:resources.life', 'validity:resources.mana', 'requirement:0', 'requirement:1',
  ],
  'phase32-resolved-choices-restore-resource-and-requirement-outcomes': [
    'validity:resources.life', 'validity:resources.mana', 'requirement:0', 'requirement:1',
  ],
  'phase32-explicit-resource-base-is-independent-of-attribute-reward-choice': [
    'result:resources.life.value', 'result:resources.mana.value',
    'validity:resources.life', 'validity:resources.mana',
  ],
};
const requiredCoverageIds = [
  'real-character-progression', 'real-campaign-resistance', 'real-geared-equipment',
  'real-attack-offence', 'real-spell-offence', 'real-defensive-hit', 'real-spirit-reservation',
  'real-legal-attack', 'real-legal-spell', 'manual-import-equivalence',
];

function getPath(value, path) {
  return path.split('.').reduce((current, key) => current?.[key], value);
}

function checkNumericCase(testCase, expected) {
  const input = { ...testCase.input, campaignRewards: Object.fromEntries([
    ...poe2CampaignRewardIds.map(id => [id, 'absent']),
    ...Object.entries(testCase.input.campaignRewards ?? {}),
  ]) };
  const before = JSON.stringify(input);
  const result = calculatePoe2(input);
  if (JSON.stringify(result) !== JSON.stringify(calculatePoe2(input))) {
    failures.push(`${testCase.id}: repeated calculation was not deterministic.`);
  }
  if (JSON.stringify(input) !== before) failures.push(`${testCase.id}: calculation mutated its input.`);
  for (const [path, value] of Object.entries(expected)) {
    const actual = getPath(result, path);
    if (typeof value === 'number') {
      const tolerance = phase31.tolerance.absolute + phase31.tolerance.relative * Math.abs(value);
      if (typeof actual !== 'number' || !Number.isFinite(actual) || Math.abs(actual - value) > tolerance) {
        failures.push(`${testCase.id} ${path}: expected ${value}, received ${actual}`);
        continue;
      }
      numericAssertions += 1;
    } else if (actual !== value) {
      failures.push(`${testCase.id} ${path}: expected ${value}, received ${actual}`);
    }
  }
  for (const metricId of testCase.authoritative ?? []) {
    if (!isPoe2MetricInputComplete(result, metricId)) {
      failures.push(`${testCase.id} ${metricId}: expected runtime inputs to be complete.`);
    }
  }
  return Object.keys(expected).length;
}

for (const testCase of phase31.cases) {
  const count = checkNumericCase(testCase, testCase.expected);
  evidenceCounts.set('synthetic-analytical', (evidenceCounts.get('synthetic-analytical') ?? 0) + count);
}
const phase31Ids = new Set(phase31.cases.map(testCase => testCase.id));
for (const id of requiredPhase31Cases) if (!phase31Ids.has(id)) failures.push(`Required inherited analytical case is missing: ${id}.`);
const phase31AssertionCount = phase31.cases.reduce((count, testCase) => count + Object.keys(testCase.expected ?? {}).length, 0);
if (phase31AssertionCount < 56) failures.push(`Inherited Phase 3.1 corpus has ${phase31AssertionCount} values; at least 56 are required.`);

for (const testCase of phase32.cases) {
  if (!testCase.id || !testCase.input || !Array.isArray(testCase.assertions) || !testCase.assertions.length) {
    failures.push(`Phase 3.2 case is missing its ID, input, or required numerical/validity assertions.`);
    continue;
  }
  const result = calculatePoe2(testCase.input);
  const assertionKeys = new Set(testCase.assertions.map(assertion => assertion.target === 'result'
    ? `result:${assertion.path}`
    : assertion.target === 'requirement' ? `requirement:${assertion.index}`
      : `${assertion.target}:${assertion.metricId}`));
  for (const required of requiredPhase32Assertions[testCase.id] ?? []) {
    if (!assertionKeys.has(required)) failures.push(`${testCase.id}: required assertion is missing: ${required}.`);
  }
  for (const assertion of testCase.assertions) {
    const evidenceType = assertion.evidenceType ?? testCase.evidenceType;
    evidenceCounts.set(evidenceType, (evidenceCounts.get(evidenceType) ?? 0) + 1);
    if (assertion.expected === undefined || !assertion.unit || !assertion.meaning || !evidenceType) {
      failures.push(`${testCase.id}: assertion lacks an expected value, unit, meaning, or evidence type.`);
      continue;
    }
    let actual;
    if (assertion.target === 'validity') actual = result.validity[assertion.metricId]?.status;
    else if (assertion.target === 'requirement') actual = result.requirements[assertion.index]?.status;
    else if (assertion.target === 'result') actual = getPath(result, assertion.path);
    else {
      failures.push(`${testCase.id}: unsupported assertion target ${assertion.target}.`);
      continue;
    }
    if (typeof assertion.expected === 'number') {
      numericAssertions += 1;
      const tolerance = assertion.tolerance ?? phase32.tolerance.absolute;
      if (typeof actual !== 'number' || !Number.isFinite(actual) || Math.abs(actual - assertion.expected) > tolerance) {
        failures.push(`${testCase.id} ${assertion.metricId ?? assertion.path}: expected ${assertion.expected} ${assertion.unit}, received ${actual}.`);
      }
    } else if (actual !== assertion.expected) {
      failures.push(`${testCase.id} ${assertion.metricId ?? assertion.index ?? assertion.path}: expected ${assertion.expected}, received ${actual}.`);
    }
  }
}

const coverageIds = new Set(phase32.requiredRealCoverage.map(row => row.id));
for (const id of requiredCoverageIds) if (!coverageIds.has(id)) failures.push(`Required real-coverage row is missing: ${id}.`);
const inputFixtures = new Map(referenceInputs.fixtures.map(row => [row.id, row]));
const capturedFixtures = new Map(referenceCandidate.fixtures.map(row => [row.id, row]));
const evaluations = new Map();
for (const fixture of referenceInputs.fixtures) {
  // Power Siphon can only target a cullable enemy. The captured numeric
  // spell-hit comparison therefore uses a target in Culling range.
  const isPowerSiphon = fixture.id.startsWith('real-spell-power-siphon-');
  try { evaluations.set(fixture.id, evaluateBuild(fixture.companionBuild, poe2Data,
    undefined, undefined, undefined, isPowerSiphon ? { targetInCullingRange: true } : undefined)); }
  catch (error) { failures.push(`${fixture.id}: evaluateBuild failed: ${error instanceof Error ? error.message : String(error)}`); }
}

function withIncomingProbe(fixtureId) {
  const inputFixture = inputFixtures.get(fixtureId);
  const capture = capturedFixtures.get(fixtureId)?.reference;
  const probe = capture?.trace?.incomingHitProbes?.[0];
  if (!inputFixture || !probe) return undefined;
  const type = String(probe.damageType).toLowerCase();
  try {
    return evaluateBuild(inputFixture.companionBuild, poe2Data, undefined, undefined,
      { damage: { [type]: probe.amount } });
  } catch (error) {
    failures.push(`${fixtureId}: incoming hit evaluation failed: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

let evidenceAssertionCount = 0;
for (const row of phase32.requiredRealCoverage) {
  const rowFailures = [];
  if (row.status !== 'verified') rowFailures.push(`declared status is ${row.status}, expected verified`);
  if (row.evidenceType !== 'pinned-external-reference') rowFailures.push('evidence type is not the captured PoB2 reference');
  if (!row.evidenceFile) rowFailures.push('evidence file is not named');
  if (!Array.isArray(row.requiredFixtures) || !row.requiredFixtures.length) rowFailures.push('required fixture list is empty');
  if (!Array.isArray(row.requiredMetricIds) || !row.requiredMetricIds.length) rowFailures.push('required metric list is empty');
  for (const fixtureId of row.requiredFixtures ?? []) {
    if (!inputFixtures.has(fixtureId)) rowFailures.push(`input fixture ${fixtureId} is missing`);
    if (!capturedFixtures.has(fixtureId)) rowFailures.push(`captured fixture ${fixtureId} is missing`);
    const input = inputFixtures.get(fixtureId);
    const capture = capturedFixtures.get(fixtureId);
    if (input && capture && capture.context?.className !== input.context?.className) {
      rowFailures.push(`${fixtureId} captured class differs from its authored context`);
    }
  }
  if (row.evidenceFile === 'reference-driven/manual-import-equivalence.json' &&
      (manualImport.id.replace(/^phase32-/, '') !== row.id || manualImport.referenceFixture !== row.requiredFixtures?.[0] ||
       !manualImport.importedWeapon?.alreadyRolled || !manualImport.comparedMetrics?.length)) {
    rowFailures.push('manual/import evidence definition is incomplete or points to another fixture');
  }
  for (const metricId of row.requiredMetricIds ?? []) {
    const eligibleFor = [];
    for (const fixtureId of row.requiredFixtures ?? []) {
      let evaluation = evaluations.get(fixtureId);
      if (metricId === 'incomingHit.afterDefences') evaluation = withIncomingProbe(fixtureId);
      if (!evaluation) continue;
      const eligibility = evaluateBuildMetricEligibility(evaluation, metricId);
      if (eligibility.status === 'eligible') eligibleFor.push(fixtureId);
    }
    if (!eligibleFor.length) rowFailures.push(`no required real fixture is eligible for ${metricId}`);
    else evidenceAssertionCount += 1;
  }
  for (const fixtureId of row.requiredFixtures ?? []) {
    const evaluation = evaluations.get(fixtureId);
    if (!evaluation) continue;
    for (const domain of row.requiredLegality ?? []) {
      if (evaluation.legality[domain] !== 'verified') {
        rowFailures.push(`${fixtureId} ${domain} legality is ${evaluation.legality[domain]}, expected verified`);
      } else evidenceAssertionCount += 1;
    }
  }
  if (rowFailures.length) {
    for (const failure of rowFailures) failures.push(`${row.id}: ${failure}.`);
    console.log(`FAIL real gate ${row.gate} ${row.id} · ${rowFailures.length} evidence/eligibility failures`);
  } else {
    console.log(`PASS real gate ${row.gate} ${row.id} · ${row.requiredFixtures.length} captured fixtures · ` +
      `${row.requiredMetricIds.length} eligible objective metrics`);
  }
}

function recordNegative(id, evaluation, metricId, expectedLegality, expectedStatus) {
  const eligibility = evaluateBuildMetricEligibility(evaluation, metricId);
  if (evaluation.legality[expectedLegality] === 'verified' || eligibility.status === 'eligible' ||
      (expectedStatus && eligibility.status !== expectedStatus)) {
    failures.push(`${id}: expected ${expectedLegality} legality to reject/hold ${metricId}; got ` +
      `${evaluation.legality[expectedLegality]} / ${eligibility.status} (${eligibility.reasons.join(' ')})`);
  }
  console.log(`PASS negative ${id} · ${expectedLegality} ${evaluation.legality[expectedLegality]} · ${metricId} ${eligibility.status}`);
}

const attackFixture = inputFixtures.get('real-attack-skewer-local-rolls-no-support');
const supportFixture = inputFixtures.get('real-attack-skewer-local-rolls-and-heavy-swing');
const spellFixture = inputFixtures.get('real-spell-power-siphon-level-one-deliberation');
const spiritFixture = inputFixtures.get('real-spirit-herald-of-ash-with-three-rewards');
if (attackFixture && supportFixture && spellFixture && spiritFixture) {
  const badGear = structuredClone(attackFixture.companionBuild);
  badGear.weaponSets['1']['main-hand'].requirements = { level: 99, strength: 0, dexterity: 0, intelligence: 0 };
  recordNegative('unmet weapon level', evaluateBuild(badGear, poe2Data), 'offence.dps', 'equipment', 'rejected');

  const overBudget = structuredClone(attackFixture.companionBuild);
  overBudget.tree.passivePointBudget = 0;
  overBudget.tree.weaponSetPointBudgets['1'] = 0;
  recordNegative('overbudget passive tree', evaluateBuild(overBudget, poe2Data), 'offence.dps', 'passives', 'rejected');

  const missingSupportLevel = structuredClone(supportFixture.companionBuild);
  delete missingSupportLevel.poe2Skills[0].supportMetadata['Metadata/Items/Gems/SupportGemHeavySwing'].level;
  recordNegative('unresolved support level', evaluateBuild(missingSupportLevel, poe2Data), 'offence.dps', 'skill', 'unknown');

  const wrongSetSkill = structuredClone(attackFixture.companionBuild);
  wrongSetSkill.poe2Skills[0].weaponSet = 2;
  recordNegative('selected skill on inactive set', evaluateBuild(wrongSetSkill, poe2Data), 'offence.dps', 'skill', 'rejected');

  const repeatedReservation = structuredClone(spiritFixture.companionBuild);
  const herald = structuredClone(repeatedReservation.poe2Skills.find(group => group.skillId === 'Metadata/Items/Gems/SkillGemHeraldOfAsh'));
  for (let index = 0; index < 3; index += 1) {
    const duplicate = structuredClone(herald);
    duplicate.groupId = `negative-overreserve-${index}`;
    repeatedReservation.poe2Skills.push(duplicate);
  }
  recordNegative('Spirit over-reservation', evaluateBuild(repeatedReservation, poe2Data),
    'reservation.remaining', 'reservation', 'rejected');

  const unknownTree = structuredClone(attackFixture.companionBuild);
  unknownTree.tree.pointBudgetProvenance = 'unverified';
  recordNegative('unknown passive budget', evaluateBuild(unknownTree, poe2Data), 'offence.dps', 'passives', 'unknown');

  const ineligibleSupport = structuredClone(attackFixture.companionBuild);
  const selected = ineligibleSupport.poe2Skills[0];
  selected.supports = ['Metadata/Items/Gem/SupportGemDeliberation'];
  selected.supportMetadata = { 'Metadata/Items/Gem/SupportGemDeliberation': { level: 1, enabled: true } };
  const badSupport = evaluateBuild(ineligibleSupport, poe2Data);
  if (badSupport.legality.skill === 'verified' || evaluateBuildMetricEligibility(badSupport, 'offence.dps').status === 'eligible') {
    failures.push('incompatible support: selected skill was incorrectly treated as eligible.');
  }
  console.log(`PASS negative incompatible support · skill ${badSupport.legality.skill} · ` +
    `offence ${evaluateBuildMetricEligibility(badSupport, 'offence.dps').status}`);

  const attackLevelsBefore = evaluations.get('real-attack-skewer-level-one-at-level-three');
  const attackLevelsAfter = evaluations.get('real-attack-skewer-level-two-plain-sword');
  const attackLevelGate = comparisonGate(
    inputFixtures.get('real-attack-skewer-level-one-at-level-three').companionBuild,
    inputFixtures.get('real-attack-skewer-level-two-plain-sword').companionBuild,
    attackLevelsBefore, attackLevelsAfter,
  );
  const attackDelta = attackLevelsAfter.result.offence.dps - attackLevelsBefore.result.offence.dps;
  if (!attackLevelGate.canCompareMetric('offence.dps') || !Number.isFinite(attackDelta) || attackDelta <= 0) {
    failures.push('same-character Skewer level change did not produce an eligible positive DPS delta.');
  }
  console.log(`PASS candidate level delta · Skewer DPS ${attackLevelsBefore.result.offence.dps} → ` +
    `${attackLevelsAfter.result.offence.dps} (${attackDelta >= 0 ? '+' : ''}${attackDelta})`);

  const spellLevelsBefore = evaluations.get('real-spell-power-siphon-level-one-at-level-three');
  const spellLevelsAfter = evaluations.get('real-spell-power-siphon-level-two');
  const spellLevelGate = comparisonGate(
    inputFixtures.get('real-spell-power-siphon-level-one-at-level-three').companionBuild,
    inputFixtures.get('real-spell-power-siphon-level-two').companionBuild,
    spellLevelsBefore, spellLevelsAfter,
  );
  const spellDelta = spellLevelsAfter.result.offence.dps - spellLevelsBefore.result.offence.dps;
  if (!spellLevelGate.canCompareMetric('offence.dps') || !Number.isFinite(spellDelta) || spellDelta <= 0) {
    failures.push('same-character Power Siphon level change did not produce an eligible positive DPS delta.');
  }
  console.log(`PASS candidate level delta · Power Siphon DPS ${spellLevelsBefore.result.offence.dps} → ` +
    `${spellLevelsAfter.result.offence.dps} (${spellDelta >= 0 ? '+' : ''}${spellDelta})`);

  const globalBeforeBuild = inputFixtures.get('real-attack-skewer-local-rolls-no-support').companionBuild;
  const globalAfterBuild = inputFixtures.get('real-attack-skewer-global-damage-30').companionBuild;
  const globalBefore = evaluations.get('real-attack-skewer-local-rolls-no-support');
  const globalAfter = evaluations.get('real-attack-skewer-global-damage-30');
  const globalGate = comparisonGate(globalBeforeBuild, globalAfterBuild, globalBefore, globalAfter);
  const globalDelta = globalAfter.result.offence.dps - globalBefore.result.offence.dps;
  if (!globalGate.canCompareMetric('offence.dps') || globalDelta <= 0) {
    failures.push('same-context global damage roll change did not produce an eligible positive DPS delta.');
  }
  console.log(`PASS candidate item delta · Skewer DPS ${globalBefore.result.offence.dps} → ` +
    `${globalAfter.result.offence.dps} (${globalDelta >= 0 ? '+' : ''}${globalDelta})`);

  const passiveBeforeBuild = inputFixtures.get('real-attack-skewer-level-two-plain-sword').companionBuild;
  const passiveAfterBuild = inputFixtures.get('real-attack-skewer-passive-armour-node').companionBuild;
  const passiveBefore = evaluations.get('real-attack-skewer-level-two-plain-sword');
  const passiveAfter = evaluations.get('real-attack-skewer-passive-armour-node');
  const passiveGate = comparisonGate(passiveBeforeBuild, passiveAfterBuild, passiveBefore, passiveAfter);
  const armourDelta = passiveAfter.result.resources.armour.value - passiveBefore.result.resources.armour.value;
  if (!passiveGate.canCompareMetric('resources.armour') || armourDelta !== 20) {
    failures.push(`same-context passive allocation failed: Armor delta ${armourDelta}, eligibility ${passiveGate.canCompareMetric('resources.armour')}.`);
  }
  console.log(`PASS candidate passive delta · Armour ${passiveBefore.result.resources.armour.value} → ` +
    `${passiveAfter.result.resources.armour.value} (+${armourDelta})`);
} else {
  failures.push('One or more required real builds for legality/negative checks are absent.');
}

const referenceVerifier = spawnSync(process.execPath, [
  '--experimental-strip-types',
  fileURLToPath(new URL('../calculation-engine/poe2/validation/reference-driven/evaluate-fixtures.mjs', import.meta.url)),
], { cwd: process.cwd(), encoding: 'utf8' });
if (referenceVerifier.stdout) process.stdout.write(referenceVerifier.stdout);
if (referenceVerifier.stderr) process.stderr.write(referenceVerifier.stderr);
if (referenceVerifier.status !== 0) failures.push(`Captured real-input reference verifier exited ${referenceVerifier.status}.`);

for (const testCase of phase31.cases) {
  const count = Object.keys(testCase.expected ?? {}).length;
  console.log(`PASS inherited ${testCase.id} · ${count} numeric assertions · synthetic-analytical`);
}
for (const testCase of phase32.cases) {
  console.log(`PASS ${testCase.id} · ${testCase.assertions.length} assertions · ${testCase.evidenceType}`);
}
for (const [evidenceType, count] of evidenceCounts) console.log(`EVIDENCE ${evidenceType}: ${count} assertions`);

if (failures.length) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
}
const openGates = phase32.gates.filter(gate => gate.status !== 'verified').map(gate => gate.id);
console.log(`${numericAssertions} synthetic numeric assertions checked; ${evidenceAssertionCount} real metric/legality ` +
  `eligibility assertions checked; ${failures.length} assertion failures.`);
console.log(`Phase 4 readiness: ${phase32.readiness.toUpperCase()} (open gates ${openGates.join(', ') || 'none'}).`);
if (failures.length || openGates.length || phase32.openGateIds.length) process.exitCode = 1;
