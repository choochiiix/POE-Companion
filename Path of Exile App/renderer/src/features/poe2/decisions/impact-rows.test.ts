import assert from 'node:assert/strict';
import test from 'node:test';
import { impactRows } from './impact-rows.ts';
import type { Check, Decision } from './compare.ts';
import type { Impact } from './impact.ts';

function destination(slot: Decision['slot'], impact?: Impact[], checks: Check[] = []): Decision {
  return { slot, impact, checks, status: 'unknown', reasons: [] };
}

test('a stat ring compares the same ordered metrics even when only one destination changes', () => {
  const a = destination('ring-one', [
    { key: 'accuracy', before: 700, value: 700 },
    { key: 'dexterity', before: 50, value: 45 },
    { key: 'mana', before: 400, value: 500 },
  ]);
  const b = destination('ring-two', [
    { key: 'mana', before: 400, value: 400 },
    { key: 'accuracy', before: 700, value: 900 },
  ]);
  const { changes, unchanged, unverified } = impactRows([a, b]);
  assert.deepEqual(changes.map(row => row.key), ['mana', 'dexterity', 'accuracy']);
  assert.deepEqual(changes.map(row => row.cells.map(cell => cell.impact?.value)),
    [[500, 400], [45, undefined], [700, 900]]);
  assert.deepEqual(unchanged, []);
  assert.deepEqual(unverified, []);
});

test('retains the loss of overcap and changes to maximum resistance at identical effective values', () => {
  const stable = { before: 75, value: 75, beforeMaximum: 75, maximum: 75,
    beforeUncapped: 110, uncapped: 110 };
  const rows = impactRows([destination('ring-one', [
    { key: 'fire', ...stable, uncapped: 80 },
    { key: 'cold', ...stable },
    { key: 'lightning', ...stable, beforeUncapped: 75, uncapped: 75, maximum: 78 },
  ])]);
  assert.deepEqual(rows.changes.map(row => row.key), ['fire', 'lightning']);
});

test('keeps already missed goals distinct from unavailable checks and preserves zero goals', () => {
  const stable: Check = { key: 'life', before: 450, value: 450, goal: 500, status: 'miss' };
  const gated: Check = { key: 'chaos', before: 0, value: null, goal: 0, status: 'unknown' };
  const rows = impactRows([destination('ring-one', undefined, [stable, gated])]);
  assert.deepEqual(rows.changes, []);
  assert.deepEqual(rows.unchanged.map(row => row.key), ['life']);
  assert.deepEqual(rows.unverified.map(row => [row.key, row.goal]), [['chaos', 0]]);
  assert.equal(rows.unverified[0].cells[0].check?.value, null);
});

test('a missing destination never makes an unchanged goal look verified across all slots', () => {
  const goal: Check = { key: 'spirit', goal: 12, value: 14, before: 14, status: 'met' };
  const first = destination('ring-one', undefined, [goal]);
  const second = destination('ring-two');
  const rows = impactRows([first, second]);
  assert.deepEqual(rows.unverified.map(row => row.key), ['spirit']);
  assert.deepEqual(rows.unchanged, []);
  assert.deepEqual(impactRows([]), { changes: [], unchanged: [], unverified: [] });
});
