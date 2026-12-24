import assert from 'node:assert/strict';
import test from 'node:test';
import { collapseBases, compileRules, maxRules, type LootRule } from './model.ts';
import { compareImportedRules, parseFilterImport } from './filter-import-model.ts';

const bases = collapseBases(['Ruby', 'Gold Ring', 'Coral Ring'].map(name => ({ name, itemClass: 'Ring', icon: null, dropLevel: 1 })));
const available = new Set(bases.map(base => base.name));
const first: LootRule = { id:'first', label:'First', enabled:true, bases:['Ruby','Gold Ring'], minLevel:80, border:1 };
const second: LootRule = { ...first, id:'second', bases:['Ruby','Coral Ring'] };
const source = compileRules([first, second], available);

test('import round trips emitted order including repeated bases, CRLF and comments', () => {
  const result = parseFilterImport('\uFEFF# My filter\r\n' + source.replaceAll('\n', '\r\n') + '\r\n# end', available);
  assert.equal(result.complete, true);
  assert.equal(result.comments, 2);
  assert.equal(result.rules.length, 2);
  assert.equal(compileRules(result.rules, available), source);
});

test('mixed visibility and custom directives cannot become a complete import', () => {
  const text = 'Hide\n    Class == "Rings"\n\n' + source + '\n    Continue\n    SetTextColor 0 0 0';
  const result = parseFilterImport(text, available);
  assert.equal(result.complete, false);
  assert.equal(result.validBlocks, 3);
  assert.ok(result.diagnostics.some(d => d.block === 1 && d.line === 1 && d.source === 'Hide'));
  assert.ok(result.diagnostics.some(d => d.source.trim() === 'Continue' && d.kind === 'unsupported'));
  assert.ok(result.diagnostics.some(d => d.source.trim() === 'SetTextColor 0 0 0'));
});

test('invalid levels, unknown catalog names, malformed and missing directives are diagnosed', () => {
  const result = parseFilterImport('Unknown\nShow\n BaseType == "Missing"\n ItemLevel >= 101\nShow\n BaseType ==\n ItemLevel >=\n SetBorderColor 110 180 255 255', available);
  assert.equal(result.complete, false);
  assert.ok(result.diagnostics.some(d => d.line === 1 && d.block === undefined));
  assert.ok(result.diagnostics.some(d => d.line === 3 && d.kind === 'unsupported'));
  assert.ok(result.diagnostics.some(d => d.line === 4 && d.kind === 'invalid'));
  assert.ok(result.diagnostics.some(d => d.line === 6 && d.kind === 'invalid'));
  assert.ok(result.diagnostics.some(d => d.line === 8 && d.kind === 'unsupported'));
  assert.ok(result.diagnostics.some(d => d.block === 1 && d.message.includes('missing required SetBorderColor')));
});

test('compare identifies match additions, removals and winning style changes at sample level', () => {
  const imported = [{ ...second, minLevel:50, border:3 as const }];
  assert.deepEqual(compareImportedRules([first], imported, bases, 80), { added:['Coral Ring'], removed:['Gold Ring'], restyled:['Ruby'], unchanged:0 });
  assert.deepEqual(compareImportedRules([first], imported, bases, 49), { added:[], removed:[], restyled:[], unchanged:3 });
});

test('exceeding group capacity blocks import instead of silently truncating', () => {
  const block = compileRules([{ ...first, bases:['Ruby'] }], available);
  const result = parseFilterImport(Array(maxRules + 1).fill(block).join('\n'), available);
  assert.equal(result.complete, false);
  assert.ok(result.diagnostics.some(d => d.kind === 'limit'));
});
