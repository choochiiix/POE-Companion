import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateBuild } from '../../../../renderer/src/features/poe2/evaluation.ts';

const here = new URL('.', import.meta.url);
const readText = path => readFileSync(new URL(path, here), 'utf8');
const read = path => JSON.parse(readText(path));
const publicData = path => JSON.parse(readFileSync(new URL(`../../../../renderer/public/poe2/${path}`, here), 'utf8'));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    : value;
const canonicalJson = value => JSON.stringify(canonical(value));
const fixtureInputs = read('phase32-reference-inputs.json');
const reference = read('phase32-reference-candidate.json');
const equivalence = read('manual-import-equivalence.json');
const pin = read('../fixtures.json').upstream;
const data = {
  characters: publicData('character/classes.json'),
  tree: publicData('tree/tree.json'),
  items: publicData('items/items.json'),
  skills: publicData('skills/data.json'),
};
const tolerance = { absolute: 1e-6, relative: 1e-9 };
const failures = [];
const counts = { progression: 0, offence: 0, incomingHit: 0, assertions: 0 };
const reportRows = [];
const fixtureById = new Map(fixtureInputs.fixtures.map(row => [row.id, row]));
function assertEqual(fixtureId, label, actual, expected, unit = '', evidenceType = 'pinned-external-reference') {
  counts.assertions += 1;
  const valid = typeof actual === 'number' && typeof expected === 'number' &&
    Number.isFinite(actual) && Number.isFinite(expected);
  const delta = valid ? actual - expected : NaN;
  const allowed = valid ? Math.max(tolerance.absolute, Math.abs(expected) * tolerance.relative) : 0;
  if (!valid || Math.abs(delta) > allowed) {
    failures.push(`${fixtureId} ${label}: actual ${actual}, expected ${expected}${unit ? ` ${unit}` : ''}; delta ${delta}.`);
  }
  reportRows.push({
    fixtureId,
    metric: label,
    actual,
    expected,
    ...(Number.isFinite(delta) ? { delta } : {}),
    unit,
    evidenceType,
    context: fixtureById.get(fixtureId)?.context ?? fixtureById.get(equivalence.referenceFixture)?.context,
  });
  return { actual, expected, delta, unit };
}

if (reference.kind !== 'poe2-phase32-reference-driven-candidate' || reference.fixtures.length !== fixtureInputs.fixtures.length) {
  throw new Error('Reference candidate kind or fixture count is not current.');
}
if (JSON.stringify(reference.reference) !== JSON.stringify(pin)) throw new Error('Candidate PoB2 pin differs from fixtures.json.');
if (sha256(readText('phase32-reference-inputs.json')) !== reference.inputSha256) throw new Error('Input JSON SHA-256 mismatch.');
const luaBytes = readText('reference.lua').replaceAll('\r\n', '\n');
if (sha256(luaBytes) !== reference.captureScriptSha256) throw new Error('Reference trace script SHA-256 mismatch.');
if (sha256(readFileSync(new URL('capture.py', here))) !== reference.runnerSha256) throw new Error('Reference capture runner SHA-256 mismatch.');
const archiveSha = sha256(readFileSync(new URL('../../../../node_modules/pob2.zip', here)));
if (archiveSha !== pin.archiveSha256) throw new Error('Staged reference archive SHA-256 mismatch.');

for (const fixture of fixtureInputs.fixtures) {
  const captured = reference.fixtures.find(row => row.id === fixture.id);
  if (!captured) throw new Error(`No captured PoB2 result for ${fixture.id}.`);
  if (captured.referenceXmlSha256 !== sha256(fixture.referenceXml)) {
    failures.push(`${fixture.id} PoB2 XML SHA-256 does not match the captured input.`);
  }
  if (captured.companionBuildSha256 !== sha256(canonicalJson(fixture.companionBuild))) {
    failures.push(`${fixture.id} Companion build SHA-256 does not match the captured input.`);
  }
  if (canonicalJson(captured.context) !== canonicalJson(fixture.context)) {
    failures.push(`${fixture.id} resolved fixture context differs from its authored input.`);
  }
  const result = evaluateBuild(fixture.companionBuild, data).result;
  const { metrics, trace } = captured.reference;
  const attackOutput = trace.mainHandOutputScalars;
  const rootOutput = trace.outputScalars;
  const isAttack = result.offence?.chanceToHit !== null && result.offence?.chanceToHit !== undefined;
  const accuracyExpected = isAttack && Number.isFinite(attackOutput?.Accuracy)
    ? attackOutput.Accuracy
    : Number.isFinite(rootOutput?.Accuracy) ? rootOutput.Accuracy : trace.accuracyBase;
  const values = [
    ['Strength', result.attributes.strength.value, metrics.Str, 'attribute points'],
    ['Dexterity', result.attributes.dexterity.value, metrics.Dex, 'attribute points'],
    ['Intelligence', result.attributes.intelligence.value, metrics.Int, 'attribute points'],
    ['Life', result.resources.life.value, metrics.Life, 'Life'],
    ['Mana', result.resources.mana.value, metrics.Mana, 'Mana'],
    ['Accuracy (selected output context)', result.defences.playerAccuracy.value, accuracyExpected, 'rating'],
    ['Armour', result.resources.armour.value, metrics.Armour, 'rating'],
    ['Evasion', result.resources.evasion.value, metrics.Evasion, 'rating'],
    ['Energy Shield', result.resources.energyShield.value, metrics.EnergyShield, 'rating'],
    ['Fire resistance', result.resistances.fire.effective, metrics.FireResist, 'percentage points'],
    ['Cold resistance', result.resistances.cold.effective, metrics.ColdResist, 'percentage points'],
    ['Lightning resistance', result.resistances.lightning.effective, metrics.LightningResist, 'percentage points'],
    ['Chaos resistance', result.resistances.chaos.effective, metrics.ChaosResist, 'percentage points'],
    ['Spirit capacity (raw before PoB display floor)', result.resources.spirit.value, trace.spiritBase, 'Spirit'],
  ];
  for (const [label, actual, expected, unit] of values) {
    if (expected === null || expected === undefined) {
      failures.push(`${fixture.id} ${label}: captured source field is missing.`);
      continue;
    }
    assertEqual(fixture.id, label, actual, expected, unit);
    counts.progression += 1;
  }
  const spiritUnreserved = Number(trace.spiritBase) > 0 ? metrics.SpiritUnreserved : trace.spiritBase;
  assertEqual(fixture.id, 'Remaining Spirit', result.reservation.remaining.value, spiritUnreserved, 'Spirit');

  if (result.offence) {
    const output = isAttack ? attackOutput : rootOutput;
    const offenceRows = [
      ['AverageDamage (expected per activation)', result.offence.averageHit, metrics.AverageDamage, 'damage'],
      ['Activation rate', result.offence.rate, metrics.Speed, 'activations/s'],
      ['TotalDPS', result.offence.dps, metrics.TotalDPS, 'damage/s'],
      ['Critical chance', result.offence.criticalChance, metrics.CritChance, 'percent'],
      ['Critical multiplier', result.offence.criticalMultiplier, metrics.CritMultiplier, 'factor'],
    ];
    if (isAttack) offenceRows.push(['Attack hit chance', result.offence.chanceToHit, metrics.HitChance, 'percent']);
    else if (result.offence.chanceToHit !== null) failures.push(`${fixture.id} spell unexpectedly uses attack hit chance.`);
    for (const [label, actual, expected, unit] of offenceRows) {
      assertEqual(fixture.id, label, actual, expected, unit);
      counts.offence += 1;
    }
    for (const [type, prefix] of [['physical', 'Physical'], ['fire', 'Fire'], ['cold', 'Cold'],
      ['lightning', 'Lightning'], ['chaos', 'Chaos']]) {
      const rows = result.offence.damage[type];
      const source = isAttack ? attackOutput : output;
      const targetResistance = Number(fixture.companionBuild.calculation?.enemy?.[`${type}Resistance`] ?? 0);
      const resistanceMultiplier = 1 - targetResistance / 100;
      for (const [suffix, actual] of [['Min', rows.min], ['Max', rows.max]]) {
        const afterResistance = source?.[`${prefix}${suffix}`];
        const expected = Number.isFinite(afterResistance) && resistanceMultiplier > 0
          ? afterResistance / resistanceMultiplier : afterResistance;
        if (Number.isFinite(expected)) {
          assertEqual(fixture.id, `${type} ${suffix.toLowerCase()} damage range`, actual, expected, 'damage');
          counts.offence += 1;
        } else if (actual !== 0) {
          failures.push(`${fixture.id} ${type} damage has no corresponding captured source range.`);
        }
      }
      const landedAverage = source?.[`${prefix}HitAverage`];
      if (Number.isFinite(landedAverage)) {
        assertEqual(fixture.id, `${type} landed-hit average after resistance`, rows.afterResistance, landedAverage, 'damage');
        counts.offence += 1;
      }
    }
  }

  if (Array.isArray(trace.incomingHitProbes) && trace.incomingHitProbes.length) {
    for (const probe of trace.incomingHitProbes) {
      const type = String(probe.damageType).toLowerCase();
      const incoming = evaluateBuild(fixture.companionBuild, data, undefined, undefined,
        { damage: { [type]: probe.amount } });
      const expectedTaken = probe.taken?.byType?.[probe.damageType];
      assertEqual(fixture.id, `${probe.id} taken damage`, incoming.result.incomingHit?.byType[type]?.afterDefences,
        expectedTaken, 'damage');
      if (Number.isFinite(probe.incomingChanceToHit)) {
        assertEqual(fixture.id, `${probe.id} incoming hit chance`, incoming.result.defences.incomingChanceToHit.value,
          probe.incomingChanceToHit, 'percent');
      }
      counts.incomingHit += 1;
    }
  }
  console.log(`${fixture.id}: ${failures.some(failure => failure.startsWith(`${fixture.id} `)) ? 'FAIL' : 'PASS'} · ` +
    `${result.offence ? 'offence' : 'progression'} · ${result.requirements.length} requirement rows · ` +
    `${trace.incomingHitProbes?.length ?? 0} incoming probes`);
}

const sourceFixture = fixtureInputs.fixtures.find(row => row.id === equivalence.referenceFixture);
const sourceCapture = reference.fixtures.find(row => row.id === equivalence.referenceFixture);
if (!sourceFixture || !sourceCapture || !sourceCapture.companionBuildSha256) {
  throw new Error('Manual/import equivalence fixture is missing its captured source build.');
}
const sourceBuildBefore = canonicalJson(sourceFixture.companionBuild);
const manual = evaluateBuild(sourceFixture.companionBuild, data);
const importedBuild = structuredClone(sourceFixture.companionBuild);
const importedWeapon = importedBuild.weaponSets['1']['main-hand'];
importedWeapon.explicit = [];
importedWeapon.weapon = { ...equivalence.importedWeapon };
const imported = evaluateBuild(importedBuild, data);
const referenceRows = [
  ['physical minimum', manual.result.offence?.damage.physical.min, imported.result.offence?.damage.physical.min],
  ['physical maximum', manual.result.offence?.damage.physical.max, imported.result.offence?.damage.physical.max],
  ['fire minimum', manual.result.offence?.damage.fire.min, imported.result.offence?.damage.fire.min],
  ['fire maximum', manual.result.offence?.damage.fire.max, imported.result.offence?.damage.fire.max],
  ['activation rate', manual.result.offence?.rate, imported.result.offence?.rate],
  ['critical chance', manual.result.offence?.criticalChance, imported.result.offence?.criticalChance],
  ['expected damage per activation', manual.result.offence?.averageHit, imported.result.offence?.averageHit],
  ['DPS', manual.result.offence?.dps, imported.result.offence?.dps],
  ['selected Accuracy', manual.result.defences.playerAccuracy.value, imported.result.defences.playerAccuracy.value],
];
for (const [metric, left, right] of referenceRows) {
  assertEqual(equivalence.id, metric, right, left, 'same-input equivalence', 'manual-import-equivalence');
}
const expected = sourceCapture.reference.metrics;
for (const [metric, actual, target] of [
  ['imported raw physical minimum', imported.input.skill?.weaponDamage?.physical?.min, sourceCapture.reference.trace.weaponData1Scalars.PhysicalMin],
  ['imported raw physical maximum', imported.input.skill?.weaponDamage?.physical?.max, sourceCapture.reference.trace.weaponData1Scalars.PhysicalMax],
  ['imported raw fire minimum', imported.input.skill?.weaponDamage?.fire?.min, sourceCapture.reference.trace.weaponData1Scalars.FireMin],
  ['imported raw fire maximum', imported.input.skill?.weaponDamage?.fire?.max, sourceCapture.reference.trace.weaponData1Scalars.FireMax],
  ['imported local attack rate', 1 / imported.input.skill.baseTime, sourceCapture.reference.trace.weaponData1Scalars.AttackRate],
  ['imported local critical chance', imported.input.skill?.baseCritChance, sourceCapture.reference.trace.weaponData1Scalars.CritChance],
  ['source activation rate', imported.result.offence?.rate, expected.Speed],
  ['source critical chance', imported.result.offence?.criticalChance, expected.CritChance],
  ['source expected damage per activation', imported.result.offence?.averageHit, expected.AverageDamage],
  ['source DPS', imported.result.offence?.dps, expected.TotalDPS],
  ['source selected Accuracy', imported.result.defences.playerAccuracy.value, sourceCapture.reference.trace.mainHandOutputScalars.Accuracy],
]) {
  assertEqual(equivalence.id, metric, actual, target, 'PoB2 reference');
}
const inactiveSetBuild = structuredClone(sourceFixture.companionBuild);
inactiveSetBuild.weaponSets['2'] = { 'main-hand': { weapon: { ...equivalence.inactiveSetProperties } } };
const inactiveSet = evaluateBuild(inactiveSetBuild, data);
for (const [metric, actual, target] of [
  ['inactive set damage', inactiveSet.result.offence?.dps, manual.result.offence?.dps],
  ['inactive set Accuracy', inactiveSet.result.defences.playerAccuracy.value, manual.result.defences.playerAccuracy.value],
  ['inactive set physical minimum', inactiveSet.result.offence?.damage.physical.min, manual.result.offence?.damage.physical.min],
]) {
  assertEqual(equivalence.id, metric, actual, target, 'inactive weapon-set isolation', 'weapon-set-isolation');
}
if (canonicalJson(sourceFixture.companionBuild) !== sourceBuildBefore) {
  failures.push(`${equivalence.id} evaluation mutated the source fixture.`);
}
console.log(`${equivalence.id}: ${failures.some(failure => failure.startsWith(`${equivalence.id} `)) ? 'FAIL' : 'PASS'} · ` +
  `${referenceRows.length} manual/import pairs · 3 inactive-set checks`);

if (failures.length) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  process.exitCode = 1;
} else {
  const report = {
    schemaVersion: 1,
    id: 'poe2-phase3.2-reference-driven-comparison',
    result: 'pass',
    targetPatch: fixtureInputs.targetPatch,
    sourceIdentity: fixtureInputs.sourceIdentity,
    referenceArtifacts: {
      inputFile: 'reference-driven/phase32-reference-inputs.json',
      inputSha256: reference.inputSha256,
      outputCandidate: 'reference-driven/phase32-reference-candidate.json',
      captureScriptSha256: reference.captureScriptSha256,
      runnerSha256: reference.runnerSha256,
      archiveSha256: reference.reference.archiveSha256,
      manualImportDefinition: 'reference-driven/manual-import-equivalence.json',
      tolerance,
    },
    summary: {
      fixtureCount: fixtureInputs.fixtures.length,
      comparisonCount: reportRows.length,
      failureCount: 0,
      incomingHitProbeCount: counts.incomingHit,
      manualImportComparisonCount: referenceRows.length,
      inactiveWeaponSetComparisonCount: 3,
    },
    comparisons: reportRows,
    interpretation: [
      'Companion offence.averageHit maps to PoB2 AverageDamage (expected damage per activation after crits, target resistance, and attack hit chance).',
      'Companion offence.damage ranges are compared with the reference output ranges before target resistance; captured PoB2 output ranges are inverted by the explicitly captured resistance multiplier.',
      'PoB2 AverageHit and root output HitChance are retained as trace fields but are not substituted for AverageDamage or the attack-only Companion chanceToHit field.',
      'A raw zero Spirit pool is compared with PoB2 trace.spiritBase because the PoB2 display metric floors an empty pool to 1.',
    ],
  };
  writeFileSync(new URL('../whole-build-typescript-report-phase3.2-reference-driven.json', here),
    `${JSON.stringify(report, null, 2)}\n`);
  console.log(`PASS ${fixtureInputs.fixtures.length} captured inputs; ${counts.progression} character/defence assertions; ` +
    `${counts.offence} offence assertions; ${counts.incomingHit} incoming-hit probes; ` +
    `${referenceRows.length} manual/import pairs and 3 inactive-set checks; tolerance ` +
    `abs ${tolerance.absolute} / rel ${tolerance.relative}.`);
}
