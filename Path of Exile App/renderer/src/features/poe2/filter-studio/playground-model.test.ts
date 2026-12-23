import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnoseRules, evaluateDrop, type DropSample } from './playground-model.ts';
import type { LootRule } from './model.ts';

const rule = (id: string, bases: string[], minLevel: number, border: LootRule['border'], enabled = true): LootRule =>
  ({ id, label: id, bases, minLevel, border, enabled });
const sample: DropSample = { id: 'x', base: 'Ruby', itemLevel: 79, areaLevel: 80, rarity: 'Rare' };

test('drop trace follows first generated Show match, with explicit remainder assumption only', () => {
  const rules = [rule('disabled',['Ruby'],1,1,false), rule('strict',['Ruby'],80,3), rule('other',['Gold Ring'],1,2), rule('broad',['Ruby'],50,2), rule('later',['Ruby'],1,1)];
  const result = evaluateDrop(rules, sample);
  assert.equal(result.winner?.id, 'broad');
  assert.equal(result.visibility, 'visible');
  assert.deepEqual(result.trace.map(trace => trace.status), ['disabled','below-level','different-base','winner','unreached']);
  assert.equal(evaluateDrop(rules, { ...sample, rarity: 'Normal', areaLevel: 1 }).winner?.id, 'broad');
  assert.equal(evaluateDrop(rules, { ...sample, base: 'Unmatched' }).visibility, 'unknown');
  assert.equal(evaluateDrop(rules, { ...sample, base: 'Unmatched' }, 'hide').visibility, 'hidden');
  assert.equal(evaluateDrop(rules, sample, 'hide').visibility, 'visible');
});

test('all-level proof distinguishes full shadowing, partial overlaps, and same-color redundancy', () => {
  const rules = [
    rule('strict',['Ruby'],80,3),
    rule('broad',['Ruby','Gold Ring'],50,2),
    rule('covered',['Ruby'],90,1),
    rule('backup',['Gold Ring'],10,2),
    rule('same',['Coral Ring'],50,1),
    rule('same-backup',['Coral Ring'],10,1),
  ];
  const result = diagnoseRules(rules, new Set(['Ruby','Gold Ring','Coral Ring']));
  assert.equal(result.get('covered')?.fullyShadowed, true);
  assert.deepEqual(result.get('broad')?.overlappingBases, ['Ruby']);
  assert.equal(result.get('broad')?.fullyShadowed, false);
  assert.equal(result.get('broad')?.sameStyleRedundant, false);
  assert.equal(result.get('same')?.sameStyleRedundant, true);
  assert.equal(result.get('same-backup')?.sameStyleRedundant, false);
});
