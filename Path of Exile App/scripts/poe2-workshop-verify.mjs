import assert from 'node:assert/strict';
import { milestoneArt } from './poe2-workshop-art-scope.mjs';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertArtwork, assertIdentities } from './poe2-workshop-guards.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const args = process.argv.slice(2);
if (args.length > 1 || !args.every(arg => ['--check', '--strict'].includes(arg)))
  throw Error('Usage: node scripts/poe2-workshop-verify.mjs [--check | --strict]');
const strict = !args.includes('--check');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const doc = name => read('docs/POE2-WORKSHOP-' + name + '.json');

let passed = 0;
function run(label, args) {
  process.stdout.write('Checking ' + label + ' ... ');
  const result = spawnSync(process.execPath, ['--experimental-strip-types', ...args], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0 || result.signal) {
    console.error('FAILED', result.status, result.signal || '');
    console.error(result.stdout.slice(-5000), result.stderr.slice(-5000));
    process.exit(result.status || 1);
  }
  passed++;
  console.log('passed');
  return result.stdout;
}

async function verifySources() {
  const zip = createHash('sha256');
  for await (const chunk of createReadStream('.validation/poe2-pinned.zip')) zip.update(chunk);
  const provenance = read('data-sources/poe2/items/provenance.json');
  const pin = provenance.sources.find(row => row.id === 'repoe-fork/poe2');
  assert.equal(zip.digest('hex'), pin.archiveSha256, 'Wrong staged RePoE archive');
  const expected = read('docs/POE2-SOURCES-MANIFEST.json');
  assert.ok(Number.isFinite(Date.parse(expected.generatedAt)), 'Missing source manifest timestamp');
  const fresh = JSON.parse(run('source manifest and hashes', ['scripts/poe2-manifest.mjs', '--strict']));
  assert.ok(fresh.files.length && fresh.coverage.fileCount === fresh.files.length);
  fresh.generatedAt = expected.generatedAt;
  assert.deepEqual(fresh, expected, 'Stale source manifest. Regenerate with the documented --strict --out command.');
}

function verifyEvidence() {
  const currency = read('renderer/public/poe2/currency/catalog.json').currencies;
  const augments = read('renderer/public/poe2/augments/index.json').entries;
  const inventory = doc('INVENTORY');
  const coverage = doc('COVERAGE');
  const stress = doc('STRESS');
  const sockets = doc('SOCKETS');
  const well = doc('WELL-AUDIT');
  const pools = doc('POOLS');
  const art = doc('ART');
  const browser = doc('BROWSER');
  const forge = doc('RUNEFORGING');
  const essence = read('crafting-engine/poe2/essence-runtime-audit.json');
  const raw = read('data-sources/poe2/items/raw/base_items.json');
  const rawCurrencyIds = Object.keys(raw).filter(id => id.startsWith('Metadata/Items/Currency/'));
  assert.deepEqual(inventory.entries.map(r => r.id).sort(), rawCurrencyIds.sort());
  assertIdentities(currency, inventory.entries.filter(r => r.disposition === 'catalogued'), 'inventory');
  assertIdentities(currency, coverage.rows, 'currency coverage');
  const guides = new Set(readdirSync('docs'));
  for (const row of coverage.rows)
    assert.ok(guides.has(row.guide), row.name + ' has a missing evidence guide: ' + row.guide);
  assertIdentities(augments, sockets.identityStatuses, 'augment coverage');
  assertIdentities([...currency, ...augments], art.entries, 'artwork');
  const executable = coverage.rows.filter(r => r.witnesses.length);
  const gaps = coverage.rows.filter(r => !r.witnesses.length);
  assert.equal(coverage.total.total, currency.length);
  assert.equal(coverage.total.executable, executable.length);
  assert.ok(executable.length && executable.every(r =>
    r.witnesses.every(w => w.baseId && w.target && w.costs.includes(r.id)) && r.rejection?.reason));
  assert.ok(gaps.every(r => ['unavailable', 'historical'].includes(r.status) && r.limitation));
  assert.deepEqual(stress.families.filter(row => row.currencyId).map(row => row.currencyId).sort(),
    executable.map(row => row.id).sort(), 'Stress test did not exercise every supported currency');
  const transitions = stress.families.reduce((n, row) => n + row.validated, 0);
  assert.ok(transitions >= 100000 && transitions === stress.summary.validated);
  assert.ok(stress.families.every(row => row.validated > 0 && row.validated === row.spendChecks &&
    row.attempts === row.validated && row.undos === row.validated && row.forks && row.replays &&
    row.redos && row.rejections && row.restorations && row.seedSet.length));
  assert.ok(!stress.failures.length && !stress.discovery.length && !stress.summary.missingFamilies.length);
  assert.ok(Object.keys(stress.negativeControls).length && Object.values(stress.negativeControls).every(Boolean));
  assert.ok(pools.bases.length && pools.summary.stateChecks && !pools.errors.length &&
    well.summary.baseBoneLevelSideCases && well.summary.rawDesecratedCandidates && !well.summary.errors);
  assert.ok(essence.summary.positiveSessionWitnesses && !essence.summary.failedWitnesses);
  assert.ok(sockets.counts.records === augments.length && sockets.witnesses.length &&
    sockets.specialMechanics.length && !sockets.gaps.length && !sockets.counts.gapWitnesses);
  assert.ok(forge.links.length === forge.total && forge.matched && forge.total ===
    forge.matched + forge.blocked + forge.excluded);
  assert.equal(art.mode, 'built');
  assert.ok(art.counts.verified && art.negativeControls.length && art.sheets.length &&
    !art.errors.length && !art.counts.invalid);
  const missing = art.entries.filter(r => r.status === 'missing');
  assert.equal(missing.length, art.counts.missing);
  const artwork = milestoneArt(art.entries);
  assert.deepEqual(art.milestone, artwork);
  assert.ok(artwork.required > 0 && !artwork.invalid.length);
  for (const row of art.entries) {
    if (row.status === 'missing') assert.ok(row.reason && row.provenance && row.icon === null, row.id);
    else assertArtwork(row);
  }
  assert.ok(browser.reducedMotion && browser.checks.length && browser.captures.length &&
    !browser.diagnostics.length && !browser.inventory.failures.length);
  assert.equal(browser.inventory.total, art.entries.length);
  assert.equal(browser.inventory.assets, art.counts.verified);
  assert.deepEqual(browser.inventory.missing.toSorted(), missing.map(row => row.id).sort());
  const partial = coverage.rows.filter(r => r.status === 'partial');
  const partialAugments = sockets.identityStatuses.filter(r => r.status !== 'supported');
  const candidates = inventory.entries.filter(r => r.disposition === 'candidate');
  const { missingArt: _allMissingArt, ...currencyResults } = coverage.total;
  console.log(JSON.stringify({
    checksPassed: passed, transitions, rejectedAttempts: stress.summary.rejectedAttempts,
    sourcePoolChecks: pools.summary.stateChecks, wellChecks: well.summary.baseBoneLevelSideCases,
    browserJourneys: browser.checks.length, currencies: currencyResults, augments: sockets.counts.identityStatusCounts,
    artwork, inventory: inventory.totals,
  }, null, 2));
  const issues = [];
  for (const row of gaps) console.log(row.status, row.id, row.name, row.limitation);
  const unavailable = gaps.filter(r => r.status !== 'historical');
  if (unavailable.length) issues.push(unavailable.length + ' currencies lack executable outcomes');
  if (partial.length) issues.push(partial.length + ' partial currency identities (see POE2-WORKSHOP-COVERAGE.json)');
  if (partialAugments.length) issues.push('partial augment targets for ' + partialAugments.map(r => r.name).join(', '));
  if (forge.blocked) issues.push(forge.blocked + ' blocked Runeforging rows');
  if (candidates.length) issues.push('unresolved candidates: ' + candidates.map(r => r.name).join(', '));
  if (inventory.totals.quarantined) issues.push(inventory.totals.quarantined + ' quarantined raw records');
  if (artwork.missing.length) issues.push(artwork.missing.length + ' new missing images (see POE2-WORKSHOP-ART.json)');
  return issues;
}

await verifySources();
for (const name of ['items', 'augments', 'crafting-art', 'conversion-mods']) {
  run(name, ['scripts/poe2-' + name + '.mjs', '--check']);
}
run('crafting catalog audit', ['scripts/poe2-crafting-audit.mjs']);
for (const name of [
  'targets', 'provenance', 'identities', 'abyss', 'artifice', 'bloodforged', 'corruption', 'cultivation',
  'distillation', 'essence-hysteria-mod', 'essences', 'influence', 'unique-evidence',
  'grants', 'special', 'chance-audit', 'runeforging', 'inventory', 'pools', 'well-audit', 'sockets',
  'essence-audit', 'coverage', 'performance', 'stress',
]) {
  run(name, ['scripts/poe2-workshop-' + name + '.mjs', '--check']);
}
const engineTests = readdirSync('crafting-engine/test').filter(file => /^poe2.*\.test\.ts$/.test(file));
assert.ok(engineTests.length);
run('engine and isolated negative controls', ['--test',
  ...engineTests.map(file => 'crafting-engine/test/' + file),
  'crafting-ui/test/poe2-workshop-verifier.test.mjs',
  ...['augments.test.mjs', 'equipment-source-rolls.test.ts', 'item-card-model.test.ts', 'items.test.mjs',
    'workshop-transfer.test.mjs'].map(name => 'renderer/src/features/poe2/' + name),
]);
run('in-memory production build', ['scripts/poe2-workshop-bundle.mjs']);
run('offline artwork', ['scripts/poe2-workshop-art-audit.mjs', '--check']);
run('built Workshop', ['scripts/test-poe2-workshop.mjs', '--check']);
run('item transfers', ['scripts/test-poe2-workshop-transfer.mjs']);
run('calculator independence', ['scripts/test-poe2-independence.mjs']);
const issues = verifyEvidence();
if (issues.length) {
  console.log('Workshop evidence checked. Milestone INCOMPLETE');
  for (const issue of issues) console.log(' -', issue);
  if (strict) process.exitCode = 1;
} else {
  console.log('Workshop evidence and completeness checks passed.');
}
