import assert from 'node:assert/strict';
import test from 'node:test';
import { collapseBases, type LootRule } from './model.ts';
import { compareRehearsal, rehearsalSample } from './rehearsal-model.ts';
const bases = collapseBases(Array.from({ length:40 }, (_,i) => ({ name:'Ring '+i, itemClass:'Ring', icon:null, dropLevel:1 })));
const a: LootRule = { id:'a', label:'Selected', enabled:true, bases:['Ring 2'], minLevel:75, border:1 };
const b: LootRule = { ...a, id:'b', minLevel:74, border:3 };

test('hypothetical samples deterministic, include target names, and probe threshold pairs', () => {
  const first = rehearsalSample(bases,[a],[b],4,75,true);
  assert.deepEqual(first,rehearsalSample(bases,[a],[b],4,75,true));
  assert.notDeepEqual(first,rehearsalSample(bases,[a],[b],5,75,true));
  assert.deepEqual(first.filter(sample=>sample.base==='Ring 2').map(sample=>sample.itemLevel), [74,75]);
});

test('exact comparison distinguishes added Show matches, changed borders and an overlapping rule', () => {
  const sample = rehearsalSample(bases,[a],[b],4,75,true);
  const rows=compareRehearsal(sample,[a],[b,{...a,id:'later'}]).filter(row=>row.sample.base==='Ring 2');
  assert.equal(rows[0]!.change,'added');
  assert.equal(rows[1]!.change,'restyled');
  assert.equal(rows[1]!.b.winner?.id,'b');
  assert.equal(rows[1]!.overlap,true);
});
