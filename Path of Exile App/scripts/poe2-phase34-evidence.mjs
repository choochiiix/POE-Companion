import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const validation = 'calculation-engine/poe2/validation/';
export const read = path => JSON.parse(readFileSync(root + path));
export const baseline = read(validation + 'phase34-baseline.json');
export const hash = data => createHash('sha256').update(data).digest('hex');
export const catalog = name => read('renderer/public/poe2/' + name + '.json');
export const keyOf = (...parts) => JSON.stringify(parts);
export function unique(rows, key, name) {
  const map = new Map();
  for (const row of rows) {
    const id = key(row);
    assert.ok(id && !map.has(id), 'Missing or duplicate ' + name + ' ' + id);
    map.set(id, row);
  }
  assert.ok(map.size, 'Empty ' + name);
  return map;
}

// Keep this list independent of the dispatcher. Removing a whole module must
// fail verification even if no remaining source line refers to it.
export const scenarioDomains = ['actors','ailment','benefits','events','exchange','impact','limits','resource','sequences','status','tempo','timing','trajectories','triggers'];
export const scenarioStatus = domain => 'supported-component-' + domain + '-scenario';

// A run returning zero for every sampled input is weak evidence for a
// numerical rule. Only these reviewed prohibitions and the explicit -100%
// damage modifier can certify an all-zero example for an entire group.
const zeroEffects = new Map([
  ['support_minion_damage_with_non_command_skills_+%_final', 'more'],
  ['no_cost', 'supported-skill-cost-zero'],
  ['returning_projectiles_cannot_trigger_mirror_nova', 'mirror-nova-copy-count'],
  ['attacks_do_not_cost_mana', 'attack-mana-cost-zero'],
  ['base_cannot_apply_parried', 'parried-application-block'],
  ['base_skill_cannot_generate_midnight_star_petals', 'petal-generation-block'],
  ['skill_cannot_gain_rage_during_use', 'rage-gain-while-using-skill'],
  ['minions_deal_no_damage', 'minion-damage-disabled'],
  ['cannot_pierce', 'pierce-disabled'],
  ['base_skill_cannot_generate_energy', 'no-energy-generation'],
  ['global_cannot_crit', 'critical-hit-disabled'],
  ['minions_cannot_be_damaged', 'minion-damage-immunity'],
  ['support_planned_trap_cannot_be_triggered_by_enemies', 'enemy-trigger-eligibility'],
  ['grenade_skill_does_not_bounce_off_ground', 'grenade-bounce-count'],
  ['cannot_be_empowered_by_warcries', 'warcry-empower-disabled'],
  ['active_skill_cannot_manually_reload', 'manual-reload-disabled'],
  ['display_cannot_gain_stone_ward_buildup_while_you_have_stone_ward_guard', 'stone-ward-buildup-gate'],
]);

export function checkZeroSample({ section, ids, sample }) {
  const operation = zeroEffects.get(ids[0]);
  const zero = sample.outputs.every(([,value]) => value === 0);
  if (!zero && !operation) return false;
  assert.ok(operation && section === 'static' && ids.length === 1 && sample.operation === operation,
    'Unexplained zero sample for ' + ids.join('+'));
  assert.deepEqual(sample.raw, [operation === 'more' ? -100 : 1]);
  assert.ok(sample.inputs.length === 1 && sample.inputs[0][1] > 0 && sample.outputs.length === 1 && zero,
    'Expected a positive input and a zero result for ' + ids[0]);
  return true;
}

export function keywordPin() {
  const source = read('data-sources/poe2/theory/provenance.json');
  const input = source.inputs.find(row => row.dataset === 'keywords');
  assert.equal(source.revision, baseline.sourcePins.gameData);
  assert.equal(source.snapshotVersion, baseline.targetPatch);
  assert.equal(input.path, 'raw/keywords.json');
  assert.equal(input.sha256, 'e1a31deb06ea8af13e2fcfcff0cb31c98271f889c05541edd37796220f1fcd05');
  const file = 'data-sources/poe2/theory/' + input.path;
  assert.equal(hash(readFileSync(root + file)), input.sha256);
  return { file, revision: source.revision, sha256: input.sha256 };
}

export function checkPins(expected = baseline.snapshot) {
  assert.ok(Object.keys(expected).length);
  for (const [path, digest] of Object.entries(expected)) {
    assert.equal(hash(readFileSync(root + path)), digest, 'Unreviewed source drift at ' + path);
  }
}
export function runJson(script, ...args) {
  const child = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/' + script + '.mjs', ...args],
    { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, script + ': ' + child.stderr.slice(-1024));
  return JSON.parse(child.stdout);
}
export function evidence(name, contents) {
  const path = root + validation + name;
  if (process.argv.includes('--write') && !process.argv.includes('--check')) writeFileSync(path, contents);
  else checkFresh(readFileSync(path, 'utf8'), contents, name);
}
export function checkFresh(actual, expected, name) {
  assert.ok(expected.trim() && actual.replaceAll('\r\n','\n') === expected, 'Stale evidence: ' + name);
}
export function reconcile(expected, actual, name) {
  const ids = unique(expected, x => x, name);
  for (const id of actual) assert.ok(ids.delete(id), 'Unexpected or duplicate ' + name + ' ' + id);
  assert.equal(ids.size, 0, 'Orphaned ' + name + ': ' + ids.keys().next().value);
}
export function checkWitnesses(skill) {
  for (const field of ['activeProfiles','supportProfiles']) {
    const key = ({dps, before, value, ...identity}) => JSON.stringify(identity);
    const present = unique(skill[field], key, field);
    for (const row of skill[field]) {
      if (field === 'activeProfiles') assert.ok(row.manuallyCasted && Number.isFinite(row.dps) && row.dps > 0);
      else assert.ok(Number.isFinite(row.before) && Number.isFinite(row.value) && row.value !== row.before);
    }
    for (const row of baseline[field]) assert.ok(present.has(key(row)), 'Lost ' + field + ' ' + key(row));
  }
}
export function reconcileSpirit(rows, original = baseline.missingGrants) {
  const seen = new Set();
  for (const row of rows) {
    if (row.sourceCost !== null) {
      assert.ok(Number.isFinite(row.sourceCost) && row.sourceCost >= 0);
      assert.equal(row.runtimeCost, row.sourceCost, 'Spirit mismatch ' + row.statSetId);
    } else if (row.disposition === 'unresolved') {
      assert.equal(row.runtimeCost, null, 'Unproven Spirit cost ' + row.statSetId);
      assert.ok(row.unresolved.length, 'No evidence for missing reservation');
      seen.add(row.statSetId);
    } else {
      assert.ok(['proxy-parent-accounted','runtime-nonpersistent','support-only'].includes(row.disposition)
        || (row.disposition === 'socket-configured' && row.socketVerified === true), 'Unverified disposition');
    }
  }
  for (const id of original) assert.ok(seen.has(id) || rows.some(r => r.statSetId === id &&
    Number.isFinite(r.sourceCost) && r.sourceCost > 0), 'Missing original grant ' + id);
}
export const requiredGates = ['item-and-passive-coverage','skill-support-spirit-coverage',
  'mixed-build-coverage','legality-and-dependency-closure','consumer-source-correctness'];
export function checkMatrix(matrix) {
  assert.equal(matrix.schemaVersion, 3);
  reconcile(requiredGates, matrix.completionGateIds, 'gate');
  assert.deepEqual(matrix.sourcePins, baseline.sourcePins);
  assert.equal(matrix.targetPatch, baseline.targetPatch);
  checkWitnesses(matrix.skillCompletion);
  const skill = matrix.skillCompletion;
  assert.equal(typeof skill.passed, 'boolean');
  assert.ok(Number.isSafeInteger(skill.unresolvedFamilies) && skill.unresolvedFamilies >= 0);
  for (const domain of ['active','support']) {
    const ids = new Set(skill[domain + 'Profiles'].map(r => r.gemId));
    reconcile([...ids], skill[domain + 'Ids'], domain + ' identity');
  }
  assert.ok(skill.activeIds.length >= 50 && skill.supportIds.length >= 100);
  assert.equal(skill.spirit.mismatches, 0);
  assert.equal(skill.spirit.minionMismatches, 0);
  assert.equal(skill.spirit.costRows + skill.spirit.socketConfiguredRows +
    skill.spirit.nonReservingRows + skill.spirit.missingCostRows, skill.spirit.sourceRows);
  assert.ok(skill.spirit.sourceRows >= baseline.spirit.sourceRows && !skill.spirit.mismatches);
  assert.ok(matrix.openCompletionGates.every(g => requiredGates.includes(g.id)));
  if (skill.passed) {
    assert.deepEqual(skill.problems, []);
    assert.equal(skill.spirit.missingCostRows, 0);
    assert.equal(skill.unresolvedFamilies, 0);
  }
  assert.equal(matrix.openCompletionGates.some(g => g.id === 'skill-support-spirit-coverage'), !skill.passed);
}

export function checkChild(child, tests = false) {
  assert.ok(!child.error && !child.signal && child.status === 0, 'Child failed or absent');
  assert.ok(child.stdout?.trim(), 'Child gave no evidence');
  assert.doesNotMatch(child.stdout, /(?:^|\n)(?:#|ℹ) (?:skipped|todo|cancelled|fail) [1-9]|(?:^|\n)\s*(?:not )?ok [^\n]*# (?:SKIP|TODO)\b/i);
  if (tests) assert.match(child.stdout, /(?:^|\n)# pass [1-9]/);
}

export function checkBindings(families) {
  const bound = new Set();
  const texts = new Map();
  function content(path) {
    if (!texts.has(path)) texts.set(path, readFileSync(root + path, 'utf8'));
    return texts.get(path);
  }
  const expected = ['supported-conditional-gem-level', ...scenarioDomains.map(scenarioStatus), 'supported-release-window','supported-debuff-window','supported-poison-window',
    'supported-armour-break','supported-armour-break-support',
    'supported-component-timing','supported-attack-conversion-context','supported-action-limit',
    'supported-conditional-hit-context','supported-energy-component','supported-population-component'];
  let unmapped = 0;
  for (const family of families) {
    assert.ok(family.id && family.members.length && family.metrics.length);
    assert.equal(family.occurrences, family.members.reduce((n, member) => n + member[4].length, 0));
    for (const status of new Set(family.members.map(member => member[5]))) {
      assert.ok(status);
      if (status === 'source-noop' || status === 'proven-display-only') {
        const reason = family.reasons?.[status];
        assert.ok(typeof reason === 'string' && reason.trim(), 'Missing reason ' + status);
      }
      if (expected.includes(status)) {
        const link = family.bindings?.[status];
        assert.ok(link?.operation && link.metric && link.dependency && link.tests, 'Missing rule ' + status);
        assert.ok(content(link.module).includes('function ' + link.operation + '('));
        assert.ok(content(link.tests).includes('test('));
        bound.add(status);
      } else if (status.startsWith('supported-')) unmapped++;
    }
  }
  reconcile(expected, [...bound], 'operation');
  return unmapped;
}
