import { useSyncExternalStore } from 'react';
import { saveTreePin, savePinFolder, removePinFolder } from './map-pin-model';
import type { PinCollection, PinFolder, TreePin } from './map-pin-model';
import { readPins, updatePins, type StoredPins } from './pin-storage';

const prefix = 'poe-companion.poe2.tree-pins.v1.';
const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
};
const cache = new Map<string, StoredPins>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function read(id: string): StoredPins {
  const stored = cache.get(id);
  if (stored) return stored;
  const value = readPins(storage, prefix + id);
  cache.set(id, value);
  return value;
}

function update(id: string, change: (collection: PinCollection) => PinCollection) {
  if (!/^[\w-]{1,80}$/.test(id)) throw new Error('Build pin identity is unavailable.');
  try { cache.set(id, updatePins(storage, prefix + id, read(id), change)); }
  catch (error) {
    if (error instanceof Error && error.message.startsWith('Map pins changed')) { cache.delete(id); publish(); }
    throw error;
  }
  publish();
}

if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === null) {
    for (const [id, stored] of cache) if (!stored.temporary) cache.delete(id);
  } else if (event.key.startsWith(prefix)) {
    const id = event.key.slice(prefix.length);
    if (cache.get(id)?.temporary) return;
    cache.delete(id);
  } else return;
  publish();
});

export function useTreePins(id: string) {
  const state = useSyncExternalStore(subscribe, () => read(id));
  return {
    ...state,
    savePin: (pin: TreePin) => update(id, collection => saveTreePin(collection, pin)),
    removePin: (nodeId: string) => update(id, collection => ({ ...collection, pins: collection.pins.filter(pin => pin.nodeId !== nodeId) })),
    saveFolder: (folder: PinFolder) => update(id, collection => savePinFolder(collection, folder)),
    removeFolder: (folderId: string) => update(id, collection => removePinFolder(collection, folderId)),
  };
}
