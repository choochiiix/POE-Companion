import { useSyncExternalStore } from 'react';
import { emptyPins, parsePins, saveTreePin, savePinFolder, removePinFolder } from './map-pin-model';
import type { PinCollection, PinFolder, TreePin } from './map-pin-model';

const prefix = 'poe-companion.poe2.tree-pins.v1.';
type Stored = { collection: PinCollection; temporary: boolean };
const cache = new Map<string, Stored>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function read(id: string): Stored {
  const stored = cache.get(id);
  if (stored) return stored;
  let value: Stored;
  try { value = { collection: parsePins(localStorage.getItem(prefix + id)), temporary: false }; }
  catch { value = { collection: emptyPins, temporary: true }; }
  cache.set(id, value);
  return value;
}

function update(id: string, change: (collection: PinCollection) => PinCollection) {
  if (!/^[\w-]{1,80}$/.test(id)) throw new Error('Build pin identity is unavailable.');
  const collection = change(read(id).collection);
  let temporary = false;
  try { localStorage.setItem(prefix + id, JSON.stringify(collection)); }
  catch { temporary = true; }
  cache.set(id, { collection, temporary });
  publish();
}

if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === null) {
    for (const [id, stored] of cache) if (!stored.temporary) cache.delete(id);
  } else if (event.key.startsWith(prefix)) {
    const id = event.key.slice(prefix.length);
    if (cache.get(id)?.temporary) return;
    cache.set(id, { collection: parsePins(event.newValue), temporary: false });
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
