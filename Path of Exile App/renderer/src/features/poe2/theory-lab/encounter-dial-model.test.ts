import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDraft, presetDraft, signature, toDraft } from './encounter-dial-model.ts';

test('draft validation rejects invalid bounds without coercing blank required fields', () => {
  const draft = toDraft({ penalty: -60, enemy: 0, accuracy: 100 });
  assert.equal(parseDraft({ ...draft, penalty: '' }), null);
  assert.equal(parseDraft({ ...draft, enemy: '101' }), null);
  assert.equal(parseDraft({ ...draft, distanceMeters: '1001' }), null);
  assert.equal(parseDraft({ ...draft, accuracy: '' })?.accuracy, undefined);
  assert.equal(parseDraft(draft)?.penalty, -60);
});

test('loading a preset into a draft preserves ratings and copies matching scenario fields', () => {
  const live = { penalty: 0, enemy: 0, accuracy: 20, supportCombat: { enemyIgnited: true } };
  const preset = { id: 'x', name: 'X', penalty: -60, enemy: 25, noOtherTargets: false };
  const next = parseDraft(presetDraft(toDraft(live), preset))!;
  assert.equal(live.penalty, 0);
  assert.equal(next.accuracy, 20);
  assert.equal(next.penalty, -60);
  assert.equal(next.supportCombat, undefined);
  assert.equal(next.noOtherTargets, false);
  assert.notEqual(signature(next), signature(live));
});
