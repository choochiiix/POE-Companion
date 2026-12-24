import { strict as assert } from 'node:assert';
import test from 'node:test';
import { VaultFolders, equippedMatches } from './organization.ts';
import type { VaultEntry } from './model.ts';

test('folder membership uses local preferences with conflict and session preservation', () => {
  let stored: string | null = null;
  const disk = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
  const store = new VaultFolders(disk);
  const id = store.create('Keep', ['one']);
  store.organize(id, ['two'], ['one','two'], true);
  assert.deepEqual(store.folders[0].items, ['one','two']);
  const other = new VaultFolders(disk);
  assert.deepEqual(other.folders, store.folders);
  other.organize(id, ['one'], ['one','two'], false);
  assert.throws(() => store.organize(id, ['two'], ['one','two'], false), /changed elsewhere/);
  const fallback = new VaultFolders({getItem() { throw Error('Denied'); }, setItem() {}});
  fallback.create('Plan', []);
  assert.equal(fallback.folders.length, 1);
  assert.match(fallback.warning, /session/);
});

test('current character checks matching roll evidence across weapon sets', () => {
  const item = {itemId:'axe',baseId:'axe-base',rarity:'Rare',modifiers:[{id:'life',text:'20 life'}]};
  const snapshot = {status:'reference' as const,item,warnings:[]};
  const entry: VaultEntry = {
    id: 'same', label: 'Axe', tags: [], notes: '', favorite: false, source: 'equipped',
    createdAt: 1, updatedAt: 1, snapshot,
  };
  const rows = [entry, { ...entry, id: 'different', snapshot: {
    ...snapshot, item: { ...item, modifiers: [{ id: 'life', text: '30 life' }] },
  } }];
  const result = equippedMatches({weaponSets:{'2':{'main-hand':item}}},rows);
  assert.equal(result.get('same')?.length,1);
  assert.match(result.get('same')![0],/Set 2/);
  assert.equal(result.get('different')?.length,0);
});
