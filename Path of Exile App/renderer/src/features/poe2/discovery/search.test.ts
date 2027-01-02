import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchParts } from './search.ts';

test('keeps the displayed spelling and merges adjacent or overlapping search terms', () => {
  assert.deepEqual(matchParts('Fireball', ['fire', 'ire', 'ball']), ['', 'Fireball', '']);
  assert.deepEqual(matchParts('Fire and cold', ['cold', 'fire']), ['', 'Fire', ' and ', 'cold', '']);
  assert.deepEqual(matchParts('Fl\u00e8che', ['fleche']), ['', 'Fl\u00e8che', '']);
  assert.deepEqual(matchParts('e\u0301clair +5%', ['eclair', '+5%']), ['', 'e\u0301clair', ' ', '+5%', '']);
  assert.deepEqual(matchParts('[A]* Shield', ['[a]*']), ['', '[A]*', ' Shield']);
});

test('surfaces the matching clause in a long effect without shortening names or unrelated details', () => {
  const line = 'Supported Skills have 30% more Area Damage';
  const parts = matchParts(line, ['damage'], true);
  assert.match(parts[0], /^\u2026 .*Area $/);
  assert.equal(parts[1], 'Damage');
  assert.equal(matchParts(line, ['damage']).join(''), line);
  assert.deepEqual(matchParts(line, ['cold'], true), [line]);
});
