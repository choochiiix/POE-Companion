import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dependencyChecklist, type DependencyInput } from './dependency-checklist-model.ts';

test('checklist retains exact stage and labels known, prerequisite, and unknown states', () => {
  const input: DependencyInput[] = [
    { id: 'ring', label: 'Equip the ring', kind: 'equipment', stage: '1 · Attribute ring', ready: true, reason: 'Exact Vault item fits ring-two.' },
    { id: 'gem', label: 'Equip the linked gem', kind: 'gem', stage: '2 · Linked gem', ready: false, prerequisite: 'Reach level 31 first.', reason: 'Saved character is level 28.' },
    { id: 'spirit', label: 'Enable reservation', kind: 'Spirit', stage: '3 · Enable skill', reason: 'The allocation and in-game reservation state are not verified.' },
  ];
  const rows = dependencyChecklist(input);
  assert.deepEqual(rows.map(row => row.state), ['ready', 'needs-prerequisite', 'check-in-game']);
  assert.equal(rows[1].prerequisite, 'Reach level 31 first.');
  assert.deepEqual(rows.map(row => row.stage), input.map(row => row.stage));
});

test('an unresolved dependency cannot be marked ready from a missing prerequisite', () => {
  const [row] = dependencyChecklist([{ id: 'passive', label: 'Allocate node', kind: 'passive', stage: 'level 40', ready: false, reason: 'Route unknown.' }]);
  assert.equal(row.state, 'check-in-game');
});
