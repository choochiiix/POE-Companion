import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateBuild } from '../renderer/src/features/poe2/evaluation.ts';
import { data, fixtures } from './pob2-fixture-inputs.mjs';

const validation = new URL('../calculation-engine/poe2/validation/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('fixtures.json', validation), 'utf8'));
const captured = JSON.parse(readFileSync(new URL('whole-build-reference.json', validation), 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
const metrics = {
  Life: result => result.resources.life.value,
  Mana: result => result.resources.mana.value,
  Spirit: result => result.resources.spirit.value,
  EnergyShield: result => result.resources.energyShield.value,
  Armour: result => result.resources.armour.value,
  Evasion: result => result.resources.evasion.value,
  FireResist: result => result.resistances.fire.effective,
  ColdResist: result => result.resistances.cold.effective,
  LightningResist: result => result.resistances.lightning.effective,
  ChaosResist: result => result.resistances.chaos.effective,
};
const nonComparable = [
  'Str', 'Dex', 'Int', 'SpiritUnreserved', 'Speed', 'CritChance', 'CritMultiplier',
  'HitChance', 'AverageHit', 'AverageDamage', 'TotalDPS', 'Accuracy', 'MainHandAccuracy',
  'MainHandAverageHit', 'Weapon1PhysicalMin', 'Weapon1PhysicalMax',
];

if (manifest.schemaVersion !== 1 || captured.schemaVersion !== 1 ||
    manifest.upstream?.archiveSha256 !== captured.archiveSha256) {
  throw Error('Reference archive pin or schema does not match the captured evidence.');
}
const referenceScript = readFileSync(new URL('./pob2-reference.lua', import.meta.url));
const referenceRunner = readFileSync(new URL('./probe-poe2.py', import.meta.url));
if (hash(referenceScript) !== captured.trialScriptSha256 || hash(referenceRunner) !== captured.runnerSha256) {
  throw Error('Reference capture tooling changed since the recorded capture; comparison is unverified.');
}

const counts = { match: 0, mismatch: 0, unavailable: 0, 'not-comparable': 0 };
const report = fixtures.map(fixture => {
  const expectedInput = captured.fixtures?.find(row => row.id === fixture.id);
  const expected = captured.result?.[fixture.id];
  if (!expectedInput || !expected || expectedInput.buildSha256 !== hash(JSON.stringify(fixture.build)) ||
      expectedInput.xmlSha256 !== hash(fixture.referenceXml) ||
      fixture.context.weaponSet !== (fixture.build.weaponSet ?? 1)) {
    throw Error(`Fixture or reference input hash/context mismatch: ${fixture.id}`);
  }

  const evaluation = evaluateBuild(fixture.build, data, fixture.context.resistancePenalty, fixture.context.enemyResistance);
  const comparisons = Object.entries(metrics).map(([metric, read]) => {
    const expectedValue = expected.metrics[metric];
    const actual = read(evaluation.result);
    const tolerance = Math.max(manifest.tolerances.defaultAbsolute, Math.abs(expectedValue ?? 0) * manifest.tolerances.defaultRelative);
    const status = typeof expectedValue !== 'number' || !Number.isFinite(expectedValue) ||
      typeof actual !== 'number' || !Number.isFinite(actual)
      ? 'unavailable'
      : Math.abs(actual - expectedValue) <= tolerance ? 'match' : 'mismatch';
    counts[status]++;
    return {
      metric,
      unit: metric.endsWith('Resist') ? 'percentage points' : 'points',
      expected: typeof expectedValue === 'number' ? expectedValue : null,
      actual,
      delta: typeof expectedValue === 'number' && typeof actual === 'number' ? actual - expectedValue : null,
      tolerance,
      status,
      provenance: {
        reference: `${manifest.upstream.name} ${manifest.upstream.version}@${manifest.upstream.commit}`,
        gameData: 'poe2-1.0.0-hotfix9',
        buildSha256: expectedInput.buildSha256,
        xmlSha256: expectedInput.xmlSha256,
      },
    };
  });
  const excluded = nonComparable.map(metric => {
    counts['not-comparable']++;
    return {
      metric,
      expected: typeof expected.metrics[metric] === 'number' ? expected.metrics[metric] : null,
      actual: null,
      delta: null,
      tolerance: null,
      status: 'not-comparable',
      reason: 'The independent TypeScript subset does not establish an equivalent definition and full input coverage for this field.',
    };
  });
  return {
    id: fixture.id,
    input: {
      weaponSet: fixture.context.weaponSet,
      resistancePenalty: fixture.context.resistancePenalty,
      enemyResistance: fixture.context.enemyResistance,
      buildSha256: expectedInput.buildSha256,
      xmlSha256: expectedInput.xmlSha256,
    },
    typescript: {
      provider: evaluation.provider.id,
      version: evaluation.provider.version,
      status: evaluation.result.status,
      diagnostics: evaluation.result.diagnostics,
      resources: evaluation.result.resources,
      resistances: evaluation.result.resistances,
      offence: evaluation.result.offence,
    },
    comparisons,
    excludedMetrics: excluded,
  };
});

const output = {
  schemaVersion: 1,
  generatedBy: 'scripts/compare-poe2-captured.mjs',
  verified: true,
  reference: {
    kind: 'external-development-reference-only',
    name: manifest.upstream.name,
    version: manifest.upstream.version,
    commit: manifest.upstream.commit,
    archiveSha256: manifest.upstream.archiveSha256,
    gameData: 'poe2-1.0.0-hotfix9',
    tolerance: 'greater of 0.05 absolute units or 1% relative error',
    captureFile: 'whole-build-reference.json',
    historicalNativeReport: 'whole-build-report.json (historical production mapping/worker measurements; not current application output)',
  },
  scope: {
    comparableFields: Object.keys(metrics),
    excludedFields: nonComparable,
    note: 'Reference values are used only as expected values in this offline report. They are never inputs to production calculations.',
  },
  counts,
  fixtures: report,
};
writeFileSync(new URL('whole-build-typescript-report.json', validation), JSON.stringify(output, null, 2) + '\n');
console.log(`${report.length} fixtures · ${counts.match} matches · ${counts.mismatch} mismatches · ${counts.unavailable} unavailable · ${counts['not-comparable']} not comparable`);
console.log('Reference hashes verified. See calculation-engine/poe2/validation/whole-build-typescript-report.json');
