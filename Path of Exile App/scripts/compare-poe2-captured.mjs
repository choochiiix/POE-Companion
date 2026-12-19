import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluateBuild } from '../renderer/src/features/poe2/evaluation.ts';
import { resolvePoe2ReportDestination } from '../calculation-engine/poe2/validation/report-output.ts';
import { poe2RuleRegistry } from '../calculation-engine/poe2/rules.ts';
import { data, fixtures } from './pob2-fixture-inputs.mjs';

const validation = new URL('../calculation-engine/poe2/validation/', import.meta.url);
const validationPath = realpathSync(new URL('../calculation-engine/poe2/validation/', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('fixtures.json', validation), 'utf8'));
const captured = JSON.parse(readFileSync(new URL('whole-build-reference.json', validation), 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
const metrics = {
  Life: { read: result => result.resources.life.value, unit: 'Life points', semantics: 'Displayed maximum Life total; captured campaign and character context must match.' },
  Mana: { read: result => result.resources.mana.value, unit: 'Mana points', semantics: 'Displayed maximum Mana total; captured campaign and character context must match.' },
  Spirit: { read: result => result.resources.spirit.value, unit: 'Spirit points', semantics: 'Maximum Spirit capacity, before persistent reservations.' },
  EnergyShield: { read: result => result.resources.energyShield.value, unit: 'Energy Shield points', semantics: 'Maximum Energy Shield rating before damage routing.' },
  Armour: { read: result => result.resources.armour.value, unit: 'Armour rating points', semantics: 'Aggregated player Armour rating, before per-hit mitigation.' },
  Evasion: { read: result => result.resources.evasion.value, unit: 'Evasion rating points', semantics: 'Aggregated player Evasion rating.' },
  FireResist: { read: result => result.resistances.fire.effective, unit: 'percentage points', semantics: 'Capped player Fire Resistance after explicit penalty.' },
  ColdResist: { read: result => result.resistances.cold.effective, unit: 'percentage points', semantics: 'Capped player Cold Resistance after explicit penalty.' },
  LightningResist: { read: result => result.resistances.lightning.effective, unit: 'percentage points', semantics: 'Capped player Lightning Resistance after explicit penalty.' },
  ChaosResist: { read: result => result.resistances.chaos.effective, unit: 'percentage points', semantics: 'Capped player Chaos Resistance after explicit penalty.' },
};
const metricTrustIds = {
  Life: 'resources.life', Mana: 'resources.mana', Spirit: 'resources.spirit',
  EnergyShield: 'resources.energyShield', Armour: 'resources.armour', Evasion: 'resources.evasion',
  FireResist: 'resistances.fire', ColdResist: 'resistances.cold',
  LightningResist: 'resistances.lightning', ChaosResist: 'resistances.chaos',
};
const nonComparable = [
  'Str', 'Dex', 'Int', 'SpiritUnreserved', 'Speed', 'CritChance', 'CritMultiplier',
  'HitChance', 'AverageHit', 'AverageDamage', 'TotalDPS', 'Accuracy', 'MainHandAccuracy',
  'MainHandAverageHit', 'Weapon1PhysicalMin', 'Weapon1PhysicalMax',
];

const destination = resolvePoe2ReportDestination(process.argv.slice(2), validationPath);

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
  const selectedSkill = Array.isArray(fixture.build.poe2Skills)
    ? fixture.build.poe2Skills.find(row => row.selected === true && (row.weaponSet ?? 1) === fixture.context.weaponSet)
    : undefined;
  const comparisons = Object.entries(metrics).map(([metric, definition]) => {
    const expectedValue = expected.metrics[metric];
    const actual = definition.read(evaluation.result);
    const validity = evaluation.result.validity[metricTrustIds[metric]];
    const tolerance = Math.max(manifest.tolerances.defaultAbsolute, Math.abs(expectedValue ?? 0) * manifest.tolerances.defaultRelative);
    const status = typeof expectedValue !== 'number' || !Number.isFinite(expectedValue) ||
      typeof actual !== 'number' || !Number.isFinite(actual)
      ? 'unavailable'
      : Math.abs(actual - expectedValue) <= tolerance ? 'match' : 'mismatch';
    counts[status]++;
    const resourceKey = ({ Life: 'life', Mana: 'mana', Spirit: 'spirit', EnergyShield: 'energyShield', Armour: 'armour', Evasion: 'evasion' })[metric];
    const unavailableReason = resourceKey
      ? evaluation.result.resources[resourceKey]?.reason ?? evaluation.result.validity[`resources.${resourceKey}`]?.reasons.join(' ')
      : null;
    return {
      metric,
      unit: definition.unit,
      semantics: definition.semantics,
      expected: typeof expectedValue === 'number' ? expectedValue : null,
      actual,
      delta: typeof expectedValue === 'number' && typeof actual === 'number' ? actual - expectedValue : null,
      tolerance,
      status,
      actualTrust: validity?.status ?? 'unavailable',
      actualTrustReasons: validity?.reasons ?? ['No metric trust record was produced.'],
      ...(status === 'unavailable' ? { reason: typeof expectedValue !== 'number'
        ? 'Captured reference has no numeric expected value.'
        : unavailableReason ?? evaluation.result.validity[`resistances.${metric.replace('Resist', '').toLowerCase()}`]?.reasons.join(' ')
          ?? 'The independent evaluator did not produce a finite numeric value.' } : {}),
      ...(status === 'mismatch' ? { reason: 'The absolute delta exceeds the established tolerance; see the Phase 3.1 discrepancy ledger for source and context investigation.' } : {}),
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
      targetPatch: 'poe2-1.0.0-hotfix9',
      className: fixture.build.className ?? evaluation.input.character?.className ?? null,
      level: fixture.build.level ?? evaluation.input.character?.level ?? null,
      weaponSet: fixture.context.weaponSet,
      skillId: selectedSkill?.skillId ?? evaluation.input.skill?.id ?? null,
      skillPart: selectedSkill?.skillPart ?? evaluation.input.skill?.skillPart ?? null,
      skillLevel: selectedSkill?.level ?? null,
      resistancePenalty: fixture.context.resistancePenalty,
      enemyResistance: fixture.context.enemyResistance,
      campaignRewards: fixture.build.calculation?.campaignRewards ?? null,
      campaignRewardContext: fixture.build.calculation?.campaignRewards
        ? 'explicit per-reward states; omitted IDs are unknown' : 'unknown; fixture provides no explicit reward state',
      buildSha256: expectedInput.buildSha256,
      xmlSha256: expectedInput.xmlSha256,
    },
    typescript: {
      provider: evaluation.provider.id,
      providerVersion: evaluation.provider.version,
      engineVersion: evaluation.provider.version,
      ruleset: evaluation.result.ruleset,
      ruleRegistryVersion: poe2RuleRegistry.version,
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
  schemaVersion: 2,
  generatedBy: 'scripts/compare-poe2-captured.mjs',
  verified: true,
  generatedAt: new Date().toISOString(),
  verifiedMeaning: 'Pinned capture archive, fixture identity, XML/build hashes, and capture tooling hashes passed integrity checks.',
  corpus: {
    id: 'pob2-v0.26.0-whole-build-10-fixture',
    fixtureCount: fixtures.length,
    fixtureManifestSha256: hash(readFileSync(new URL('fixtures.json', validation))),
    capturedReferenceSha256: hash(readFileSync(new URL('whole-build-reference.json', validation))),
  },
  reference: {
    kind: 'external-development-reference-only',
    name: manifest.upstream.name,
    version: manifest.upstream.version,
    commit: manifest.upstream.commit,
    archiveSha256: manifest.upstream.archiveSha256,
    gameData: 'poe2-1.0.0-hotfix9',
    tolerance: 'greater of 0.05 absolute units or 1% relative error',
    toleranceAbsolute: manifest.tolerances.defaultAbsolute,
    toleranceRelative: manifest.tolerances.defaultRelative,
    captureFile: 'whole-build-reference.json',
    historicalNativeReport: 'whole-build-report.json (historical production mapping/worker measurements; not current application output)',
  },
  scope: {
    comparableFields: Object.keys(metrics),
    metricDefinitions: Object.fromEntries(Object.entries(metrics).map(([id, definition]) => [id, {
      unit: definition.unit, semantics: definition.semantics,
    }])),
    excludedFields: nonComparable,
    note: 'Reference values are used only as expected values in this offline report. They are never inputs to production calculations.',
  },
  counts,
  fixtures: report,
};
writeFileSync(destination, JSON.stringify(output, null, 2) + '\n');
console.log(`${report.length} fixtures · ${counts.match} matches · ${counts.mismatch} mismatches · ${counts.unavailable} unavailable · ${counts['not-comparable']} not comparable`);
console.log(`Reference hashes verified. Report: ${path.relative(process.cwd(), destination)}`);
