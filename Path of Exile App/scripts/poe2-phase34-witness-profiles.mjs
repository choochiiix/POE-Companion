import assert from 'node:assert/strict';
import { hash, keyOf, unique } from './poe2-phase34-evidence.mjs';

export const activeProfileKey = row => keyOf(row.gemId, row.definitionId, row.statSetId,
  row.level, row.quality, row.scenario, row.manuallyCasted);

export function compareProfiles(previous, current, key, fields) {
  const before = unique(previous, key, 'baseline profile');
  const after = unique(current, key, 'current profile');
  const lost = [...before.keys()].filter(id => !after.has(id));
  const gained = [...after.keys()].filter(id => !before.has(id));
  const changed = [];
  for (const [id, row] of before) {
    const currentRow = after.get(id);
    if (currentRow && fields.some(field => row[field] !== currentRow[field])) {
      changed.push({ previous: row, current: currentRow });
    }
  }
  return { before: before.size, after: after.size, lost, gained, changed };
}

function sortedScenarioEntries(_key, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
}

export function averageHitKey({ gemId, definitionId, statSetId, level, quality, scenario }) {
  return JSON.stringify([gemId, definitionId, statSetId, level, quality, scenario], sortedScenarioEntries);
}

export function compareAverageHitProfiles(previous, current) {
  for (const row of [...previous, ...current]) {
    assert.ok(Number.isFinite(row.averageHit) && row.averageHit > 0,
      'Expected positive average hit for ' + averageHitKey(row));
  }
  return compareProfiles(previous, current, averageHitKey, ['averageHit']);
}

export function assertAverageHitPreserved({ lost, changed }) {
  assert.equal(lost.length, 0, 'Lost average-hit profile ' + lost[0]);
  if (changed.length) {
    const { previous, current } = changed[0];
    assert.fail('Changed average-hit profile ' + averageHitKey(previous)
      + ' from ' + previous.averageHit + ' to ' + current.averageHit);
  }
}

export function groupAverageHitProfiles(rows) {
  const groups = new Map();
  for (const { level, quality, averageHit, ...identity } of rows) {
    const key = averageHitKey(identity);
    if (!groups.has(key)) groups.set(key, { ...identity, values: [] });
    groups.get(key).values.push([level, quality, averageHit]);
  }
  return [...groups.values()];
}

export function expandAverageHitProfiles(groups) {
  return groups.flatMap(({ values, ...identity }) =>
    values.map(([level, quality, averageHit]) => ({ ...identity, level, quality, averageHit })));
}

export function activeBaselineRows({ activeProfiles }) {
  return activeProfiles.flatMap(({ values, ...identity }) =>
    values.map(([level, quality, dps]) => ({ ...identity, level, quality, dps })));
}

export function serializeHitBaseline(before, sweep, { selectedGems = false } = {}) {
  // A targeted replay omits trials for gems that had no eligible hit or DPS rows.
  const fields = selectedGems ? ['hit', 'dps'] : ['rows', 'sets', 'noWeapon', 'hit', 'dps'];
  for (const field of fields) {
    assert.deepEqual(sweep[field], before[field], 'Pinned baseline sweep differs at ' + field);
  }
  const damage = compareProfiles(activeBaselineRows(before), sweep.positiveDpsProfiles, activeProfileKey, ['dps']);
  for (const field of ['lost', 'gained', 'changed']) {
    assert.deepEqual(damage[field], [], 'Pinned baseline DPS profiles differ at ' + field);
  }
  assert.equal(sweep.positiveHitProfiles.length, before.hit.rows);
  const groups = groupAverageHitProfiles(sweep.positiveHitProfiles);
  const rows = groups.map(profile => '    ' + JSON.stringify(profile));
  return ['{', '  "schemaVersion": 1,',
    '  "sourceRevision": ' + JSON.stringify(before.revision) + ',', '  "profiles": [',
    rows.join(',\n'), '  ]', '}'].join('\n') + '\n';
}

export function verifyHitProfiles(hitBaseline, current, before) {
  assert.equal(hitBaseline.schemaVersion, 1);
  assert.equal(hitBaseline.sourceRevision, before.revision);
  const previous = expandAverageHitProfiles(hitBaseline.profiles);
  assert.equal(previous.length, before.hit.rows, 'Incomplete pinned average-hit baseline');
  const hitProfiles = compareAverageHitProfiles(previous, current);
  assertAverageHitPreserved(hitProfiles);
  return { hitProfiles, hitDigest: hash(JSON.stringify(current)) };
}
