import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExactDraft } from './item-bridge.ts';
import { draftDiff, emptyHistory, presetRoll, recordDraft, stepDraft, type DraftLine } from './draft-lab-model.ts';

test('source presets use exact legal integer endpoints including negative and reversed ranges', () => {
  const line = { id: 'source', stats: [{ id: 'negative', min: -1, max: -6 }, { id: 'fixed', min: 4, max: 4 }] };
  assert.deepEqual(presetRoll(line, 'minimum').values, { negative: -6, fixed: 4 });
  assert.deepEqual(presetRoll(line, 'midpoint').values, { negative: -4, fixed: 4 });
  assert.deepEqual(presetRoll(line, 'maximum').values, { negative: -1, fixed: 4 });
  assert.throws(() => presetRoll({ id: 'unknown', stats: [{ id: 'a', min: null, max: 2 }] }, 'minimum'));
});

test('draft comparison distinguishes exact roll changes, source-family tier replacements, additions and removals', () => {
  const line = (id: string, family: string, side: string, value: number): DraftLine => ({ id, family, side, text: id, values: { amount: value } });
  const before = [line('oldtier', 'Life', 'prefix', 10), line('resist', 'Resistance', 'suffix', 5), line('removed', 'Other', 'prefix', 1)];
  const after = [line('resist', 'Resistance', 'suffix', 6), line('newtier', 'Life', 'prefix', 20), line('another', 'Other', 'suffix', 2)];
  assert.deepEqual(draftDiff(before, after).map(change => change.status), ['Roll change', 'Tier change', 'Removed', 'Added']);
});

test('undo and redo retain full drafts and a new edit clears redo', () => {
  const old = { baseId: 'source', quality: 0, modifiers: [] } as unknown as ExactDraft;
  const middle = { ...old, quality: 1 };
  const latest = { ...old, quality: 2 };
  const past = recordDraft(recordDraft(emptyHistory, old), middle);
  const undone = stepDraft(past, latest, 'undo')!;
  assert.equal(undone.next, middle);
  const redone = stepDraft(undone.history, middle, 'redo')!;
  assert.equal(redone.next, latest);
  assert.deepEqual(recordDraft(undone.history, middle).redo, []);
});
