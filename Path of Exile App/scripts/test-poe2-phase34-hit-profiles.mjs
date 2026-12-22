import assert from 'node:assert/strict';
import test from 'node:test';
import { assertAverageHitPreserved, averageHitKey, compareAverageHitProfiles, expandAverageHitProfiles,
  groupAverageHitProfiles, verifyHitProfiles } from './poe2-phase34-witness-profiles.mjs';

const hitOnly = {
  gemId: 'Metadata/Items/Gems/SkillGemHexblast',
  definitionId: 'hexblast',
  statSetId: 'HexblastPlayer',
  level: 20,
  quality: 0,
  scenario: { hexblastIsolatedTarget: true, hexblastCurseReapplied: true, hexblastCurseExpiredFraction: 0.5 },
  averageHit: 997.26675,
};
const otherQuality = { ...hitOnly, quality: 20, averageHit: 1163.70525 };
const baseline = [hitOnly, otherQuality];
const before = { revision: 'test baseline', hit: { rows: baseline.length } };
const evidence = { schemaVersion: 1, sourceRevision: before.revision, profiles: groupAverageHitProfiles(baseline) };

test('identifies a replaced hit-only profile even when gem, stat set and row counts are unchanged', () => {
  const replacement = { ...hitOnly, quality: 1 };
  const current = [otherQuality, replacement];
  const changes = compareAverageHitProfiles(baseline, current);
  assert.deepEqual(changes, {
    before: 2, after: 2, lost: [averageHitKey(hitOnly)], gained: [averageHitKey(replacement)], changed: [],
  });
  assert.throws(() => verifyHitProfiles(evidence, current, before), error =>
    error.message.includes('Lost average-hit profile ' + averageHitKey(hitOnly)));
});

test('identifies a hit-value change for a retained profile with the same key and count', () => {
  const adjusted = { ...hitOnly, averageHit: 998.26675 };
  const current = [adjusted, otherQuality];
  const changes = compareAverageHitProfiles(baseline, current);
  assert.deepEqual(changes, {
    before: 2, after: 2, lost: [], gained: [], changed: [{ previous: hitOnly, current: adjusted }],
  });
  assert.throws(() => verifyHitProfiles(evidence, current, before), error =>
    error.message.includes('Changed average-hit profile ' + averageHitKey(hitOnly) + ' from 997.26675 to 998.26675'));
});

test('preserves all profile identity dimensions and ignores scenario property order', () => {
  const original = { ...hitOnly, scenario: { supportCombat: { enemyImmobilised: true, targetArmourFullyBroken: false } } };
  const reordered = { ...original, scenario: { supportCombat: { targetArmourFullyBroken: false, enemyImmobilised: true } } };
  assert.equal(averageHitKey(original), averageHitKey(reordered));
  for (const identity of [
    { gemId: 'other-gem' }, { definitionId: 'other-definition' }, { statSetId: 'other-stat-set' },
    { level: 21 }, { quality: 10 }, { scenario: {} },
  ]) {
    assert.notEqual(averageHitKey(original), averageHitKey({ ...original, ...identity }));
  }
  assert.deepEqual(expandAverageHitProfiles(groupAverageHitProfiles(baseline)), baseline);
  assert.doesNotThrow(() => assertAverageHitPreserved(compareAverageHitProfiles([original], [reordered])));
});

test('rejects duplicate keys and nonpositive or nonfinite values in positive hit evidence', () => {
  assert.throws(() => compareAverageHitProfiles(baseline, [hitOnly, hitOnly]), /duplicate current profile/);
  for (const averageHit of [0, -1, NaN, Infinity]) {
    assert.throws(() => compareAverageHitProfiles(baseline, [hitOnly, { ...otherQuality, averageHit }]),
      /Expected positive average hit/);
  }
});
