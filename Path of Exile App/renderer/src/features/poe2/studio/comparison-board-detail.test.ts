import test from 'node:test';
import assert from 'node:assert/strict';
import { exactAffixes, exactGemChanges, exactRequirements } from './comparison-board-detail.ts';
import { comparisonMarkdown } from './comparison-board-report.ts';

test('affix diff preserves duplicates and detects roll changes with identical text', () => {
  const line = { text: 'Life', stats: [{ id: 'maximum_life', value: 40 }] };
  const after = { text: 'Life', stats: [{ id: 'maximum_life', value: 45 }] };
  const differences = exactAffixes({ explicit: [line, line] }, { explicit: [line, after] }, true);
  assert.deepEqual(differences.map(row => row.status), ['Removed', 'Added']);
  assert.equal(differences[0].affix.source, line);
  assert.equal(differences[1].affix.source, after);
});

test('gem changes retain explicit socket positions and support metadata', () => {
  const differences = exactGemChanges({ level: 5, supports: ['A'], supportMetadata: { A: { socket: 4, quality: 10 } } },
    { level: 6, supports: ['A', 'B'], supportMetadata: { A: { socket: 4, quality: 20 } } }, true);
  assert.deepEqual(differences.fields, [{ label: 'level', before: 5, after: 6 }]);
  assert.equal(differences.links[0].status, 'Changed');
  assert.deepEqual(differences.links[0].fields, [{ label: 'quality', before: 10, after: 20 }]);
  assert.equal(differences.links[1].status, 'Added');
});

test('requirements and report describe recorded values, with unavailable calculation caveat', () => {
  const before = { requirements: { level: 20 } }, after = { requirements: { level: 30 } };
  assert.deepEqual(exactRequirements(before, after, undefined, undefined, 'helmet', true).saved, [
    { label: 'level', before: 20, after: 30 },
  ]);
  const report = comparisonMarkdown([{ id: 'a', name: 'A', build: { equipment: { helmet: before } } },
    { id: 'b', name: 'B', build: { equipment: { helmet: after } } }], undefined,
  { penalty: -60, enemy: 10 }, true);
  assert.match(report, /Calculation unavailable/);
  assert.match(report, /Saved requirement level: 20 → 30/);
  assert.match(report, /Direct saved-input differences do not establish a mechanical gain/);
});
