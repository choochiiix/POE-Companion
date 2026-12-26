import assert from 'node:assert/strict';
import test from 'node:test';
import { intersectPatchChanges, patchCopyPreview, reviewRecords } from './model.ts';
import { poe2VersionManifest } from './manifest.generated.ts';

test('manifest is tied to active provenance and reports unresolved topology mappings', () => {
  assert.equal(poe2VersionManifest.active.patch, '1.0.0 Hotfix 9');
  assert.equal(poe2VersionManifest.active.snapshotVersion, 'poe2-1.0.0-hotfix9');
  const shaper = poe2VersionManifest.changes.find((change) => change.id === 'shaper-of-storms-merge');
  assert.deepEqual(shaper?.unresolvedIds, ['18849', '39640']);
  assert.ok(shaper?.sourceIdsPresentInPinnedTree.includes('18849'));
});

test('intersection finds exact IDs through nested builds and preserves record paths', () => {
  const found = intersectPatchChanges({ tree: { allocated: ['passive:32905'] }, plan: { sourceId: '43250' } });
  assert.deepEqual(found.map((entry) => entry.change.id), [
    'entwined-realities-radius',
    'adaptive-skin-maximum-resistance',
  ]);
  assert.deepEqual(found[0]?.paths, ['tree.allocated[0]']);
  assert.equal(found.every((entry) => !entry.unresolved), true);
});

test('intersection does not match substrings or unrelated numeric values', () => {
  assert.deepEqual(intersectPatchChanges({ text: '329050', level: 18849.5, value: 432500, notes: '18849', name: 'passive:32905', itemLevel: '43250' }), []);
});

test('reviewRecords classifies generic saved items and only returns affected records', () => {
  const records = reviewRecords([
    { id: 'one', name: 'Mapped plan', kind: 'item plan', value: { source: '32905' } },
    { id: 'two', name: 'Unaffected', kind: 'build', value: { level: 80 } },
  ]);
  assert.equal(records.length, 1);
  assert.equal(records[0]?.kind, 'item plan');
  assert.equal(records[0]?.impacts[0]?.change.kind, 'effect');
});

test('copy preview never relabels an uninstalled patch snapshot', () => {
  const build = { tree: { allocated: ['32905'] } };
  const later = patchCopyPreview(build, '1.0.1');
  assert.equal(later.disposition, 'preview-only');
  assert.equal(later.sourceSnapshotVersion, 'poe2-1.0.0-hotfix9');
  assert.match(later.note, /No approved pinned target snapshot/);
  assert.equal(later.copy, undefined);
  const current = patchCopyPreview(build, '1.0.0 Hotfix 9');
  assert.equal(current.disposition, 'copy-ready');
  assert.notEqual(current.copy, build);
  assert.deepEqual(current.copy, build);
  assert.equal(current.impacts.length, 0);
});
