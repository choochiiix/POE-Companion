import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { GuardedMarketStore } from './guarded-store.ts';

test('independent views cannot silently replace newer market records', () => {
  const values = new Map<string, string>();
  const disk = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const parse = (value: unknown) => value === null ? [] : value as string[];
  const a = new GuardedMarketStore(disk, 'cross-tab', parse, () => []);
  const b = new GuardedMarketStore(disk, 'cross-tab', parse, () => []);
  assert.equal(a.write(['first run']), 'saved');
  assert.equal(b.write(['second run']), 'conflict');
  assert.deepEqual(JSON.parse(values.get('cross-tab')!), ['first run']);
  assert.equal(b.reload(), true);
  assert.equal(b.write([...b.value, 'second run']), 'saved');
  assert.deepEqual(JSON.parse(values.get('cross-tab')!), ['first run', 'second run']);
});

test('denied and unreadable saves stay in session without replacing disk data', () => {
  let raw = '{broken';
  const disk = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } };
  const parse = (value: unknown) => value === null ? [] : value as string[];
  const a = new GuardedMarketStore(disk, 'invalid-save', parse, () => []);
  assert.equal(a.write(['session']), 'session');
  assert.equal(raw, '{broken');
  const b = new GuardedMarketStore(disk, 'invalid-save', parse, () => []);
  assert.deepEqual(b.value, ['session']);
  const denied = { getItem: () => { throw Error('denied'); }, setItem: () => { throw Error('denied'); } };
  const c = new GuardedMarketStore(denied, 'denied-save', parse, () => []);
  assert.equal(c.write(['session']), 'session');
  assert.deepEqual(new GuardedMarketStore(denied, 'denied-save', parse, () => []).value, ['session']);
  const full = { getItem: () => null, setItem: () => { throw Error('quota'); } };
  const d = new GuardedMarketStore(full, 'quota-save', parse, () => []);
  assert.equal(d.write(['one']), 'session');
  assert.equal(d.write(['one', 'two']), 'session');
  assert.deepEqual(new GuardedMarketStore(full, 'quota-save', parse, () => []).value, ['one', 'two']);
});
