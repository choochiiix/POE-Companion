import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
const gems = new Map(catalog.gems.map(g => [g.id, g]));
const problems = [];
function run(script, args = []) {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', script, ...args],
    { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(script + ': ' + (result.error ?? result.stderr));
  return JSON.parse(result.stdout);
}
function validProfile(row, kind) {
  const gem = gems.get(row.gemId);
  const definition = gem?.skillDefinitions?.find(d => d.id === row.definitionId);
  const set = definition?.statSets?.find(s => s.id === row.statSetId);
  return gem?.selectable && gem.gemType === kind && definition &&
    set?.levels?.some(l => l.level === row.level) &&
    Number.isInteger(row.quality) && row.quality >= 0 && row.quality <= (gem.maxQuality ?? 0);
}
let activeIds = [], supportIds = [], activeProfiles = [], supportProfiles = [], sourceProblems = [], spirit;
try {
  const active = run('scripts/report-poe2-phase33-legal-coverage.mjs');
  activeProfiles = active.sweep.positiveDpsProfiles.filter(row =>
    validProfile(row, 'active') && row.manuallyCasted &&
    gems.get(row.gemId)?.skillDefinitions?.find(d => d.id === row.definitionId)?.manuallyCasted === true &&
    Number.isFinite(row.dps) && row.dps > 0 &&
    !row.gemId.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault'));
  activeIds = [...new Set(activeProfiles.map(row => row.gemId))].sort();
  const support = run('scripts/report-poe2-phase33-legal-supports.mjs');
  supportProfiles = support.positiveSupportProfiles.filter(row =>
    validProfile(row, 'support') && ['active', 'spirit'].includes(gems.get(row.activeGemId)?.gemType) &&
    ['offence.dps', 'offence.averageHit', 'reservation.used'].includes(row.metric) &&
    Number.isFinite(row.value) && (row.metric === 'reservation.used' ? row.value >= 0 : row.value > 0) && Number.isFinite(row.before) &&
    Math.abs(row.value - row.before) >= 1e-8);
  supportIds = [...new Set(supportProfiles.map(row => row.gemId))].sort();
  const inventory = run('scripts/audit-poe2-phase33-skill-components.mjs', ['--families']).familyInventory;
  sourceProblems = inventory.families.filter(f => f.problems.length ||
    /unreviewed|missing-|alternate-quality-unresolved|deferred-conversion-candidate/.test(String(f.key[3])))
    .map(f => ({ key: f.key, members: f.members, problems: f.problems }));
  const reservation = run('scripts/report-poe2-phase33-spirit-runtime.mjs');
  const minions = run('scripts/report-poe2-phase33-minion-reservation.mjs', ['--summary']);
  const spiritSource = run('scripts/audit-poe2-spirit-source-sets.mjs');
  const sourceKey = row => JSON.stringify([row.gemId, row.definitionId, row.statSetId]);
  const sourceSets = new Map(spiritSource.rows.map(row => [sourceKey(row), row]));
  const provenSocketCost = row => row.socketVerified === true &&
    sourceSets.get(sourceKey(row))?.classification === 'socket-count-required';
  const provenDisposition = row => {
    const source = sourceSets.get(sourceKey(row));
    if (row.disposition === 'support-only') return source?.sourceIsSupport === true && !source.sourceHasReservation;
    if (row.disposition === 'proxy-parent-accounted') return source?.sourceTypes.includes('UsedByProxy') &&
      !source.sourceHasReservation;
    if (row.disposition === 'runtime-nonpersistent') return source?.classification === 'no-reservation-evidence' &&
      Boolean(source.grantId) && source.sourceTypes.length > 0 && !source.sourceHasReservation && !row.persistent;
    return false;
  };
  const unresolvedCosts = reservation.missing.filter(row =>
    !provenSocketCost(row) && !provenDisposition(row));
  spirit = { sourceRows: reservation.rows.length,
    gems: new Set(reservation.rows.map(row => row.gemId)).size,
    costRows: reservation.rows.filter(row => row.sourceCost !== null).length,
    missingCostRows: unresolvedCosts.length,
    nonReservingRows: reservation.missing.filter(row =>
      ['support-only', 'proxy-parent-accounted', 'runtime-nonpersistent'].includes(row.disposition) &&
      provenDisposition(row)).length,
    socketConfiguredRows: reservation.missing.filter(provenSocketCost).length,
    sourceDispositionRows: reservation.missing.filter(provenDisposition).length,
    mismatches: reservation.mismatches.length,
    minionCases: minions.cases, minionMismatches: minions.mismatches.length,
    sourceSets: spiritSource.counts, costGems: spiritSource.costGems, costRowsBySource: spiritSource.costRows };
  if (reservation.mismatches.length) problems.push('Spirit runtime source cost mismatches');
  if (!minions.cases || minions.mismatches.length) problems.push('Multiple-minion reservation verification failed');
  if (unresolvedCosts.length) problems.push('Spirit source rows without a verified cost disposition');
} catch (error) { problems.push(String(error)); }
if (activeIds.length < 50) problems.push('Fewer than 50 legally demonstrated active DPS gems');
if (supportIds.length < 100) problems.push('Fewer than 100 legally demonstrated support gems');
if (sourceProblems.length) problems.push('Unresolved source families remain');
const result = { passed: problems.length === 0, activeIds, supportIds,
  activeProfiles, supportProfiles, spirit,
  unresolvedFamilies: sourceProblems.length, sourceProblems, problems };
console.log(JSON.stringify(result));
if (!result.passed) process.exitCode = 1;
