import assert from 'node:assert/strict';
import test from 'node:test';
import { createGlossaryLookup } from './research-model.ts';
import { compareFields, compareGlossary, compareSourceLines, fieldText, type ComparisonRecord } from './comparison-model.ts';

function source(id: string, definition: string, metadata: Record<string, unknown> = {}): ComparisonRecord {
  return { id, name: id, kind: 'skill', aliases: [], relatedIds: [], tags: [], category: 'Skill', definition, metadata };
}

test('source comparison distinguishes lines and matches identical text despite whitespace differences', () => {
  const left = source('a', 'Common  line\nOnly left\nCommon line');
  const right = source('b', 'Common line\nOnly right');
  assert.deepEqual(compareSourceLines(left, right), { shared: ['Common line'], left: ['Only left'], right: ['Only right'] });
  assert.deepEqual(compareSourceLines({ ...left, referenceText: '' }, right).left, []);
});

test('glossary comparison uses explicit source IDs and shared/distinct links', () => {
  const left = source('a', '[Chill|Chilling] and [Slow]');
  const right = source('b', '[Slow|Slows] and [Freeze]');
  const chill = { ...source('keyword:Chill', ''), name: 'Chill', kind: 'keyword' };
  const freeze = { ...source('keyword:Freeze', ''), name: 'Freeze', kind: 'keyword' };
  const slow = { ...source('keyword:Slow', ''), name: 'Slow', kind: 'keyword' };
  const resolve = createGlossaryLookup([chill, freeze, slow]);
  assert.deepEqual(compareGlossary(left, right, resolve), { shared: [slow], left: [chill], right: [freeze] });
});

test('source fields preserve missing, false and numeric requirements with stable object comparison', () => {
  const left = source('a', '', { requirements: { dexterity: 30, strength: 10 }, selectable: false, maxLevel: 0 });
  const right = source('b', '', { requirements: { strength: 10, dexterity: 30 }, selectable: true });
  const result = compareFields(left, right);
  assert.equal(result.find(field => field.key === 'requirements')?.same, true);
  assert.equal(result.find(field => field.key === 'selectable')?.same, false);
  const maxLevel = result.find(field => field.key === 'maxLevel');
  assert.equal(fieldText(maxLevel?.left), '0');
  assert.equal(fieldText(maxLevel?.right), 'Not supplied');
  assert.equal(fieldText(false), 'No');
});
