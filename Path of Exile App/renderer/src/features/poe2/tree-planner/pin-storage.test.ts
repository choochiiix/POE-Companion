import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPins, updatePins } from './pin-storage.ts';
import { saveTreePin } from './map-pin-model.ts';

const pin = { nodeId: '123', title: 'Important', note: '', folderId: 'general' };
test('invalid persisted pins survive subsequent session edits', () => {
  let raw: string | null = '{broken';
  const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } };
  const initial = readPins(storage, 'pins');
  assert.equal(initial.temporary, true);
  assert.match(initial.warning, /Original data is preserved/);
  const edited = updatePins(storage, 'pins', initial, collection => saveTreePin(collection, pin));
  assert.equal(edited.collection.pins.length, 1);
  assert.equal(raw, '{broken');
  assert.equal(readPins(storage, 'pins').collection.pins.length, 0);
});

test('concurrent writes cannot replace changes from another tab', () => {
  let raw: string | null = null;
  const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } };
  const first = readPins(storage, 'pins');
  const second = readPins(storage, 'pins');
  updatePins(storage, 'pins', first, collection => saveTreePin(collection, pin));
  assert.throws(() => updatePins(storage, 'pins', second, collection => saveTreePin(collection, { ...pin, nodeId: '456' })), /changed in another tab/);
  assert.equal(readPins(storage, 'pins').collection.pins[0].nodeId, '123');
});

test('invalid individual rows and oversize records cannot be silently truncated', () => {
  for (const raw of ['x'.repeat(90001), JSON.stringify({ folders: [], pins: [{}] })]) {
    const storage = { getItem: () => raw, setItem: () => { throw Error('unexpected write'); } };
    assert.equal(readPins(storage, 'pins').temporary, true);
  }
});
