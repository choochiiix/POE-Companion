import { emptyPins, parsePins, type PinCollection } from './map-pin-model.ts';

export type PinStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type StoredPins = { collection: PinCollection; temporary: boolean; warning: string; raw: string | null };

export function readPins(storage: PinStorage, key: string): StoredPins {
  let raw: string | null;
  try { raw = storage.getItem(key); }
  catch { return { collection: emptyPins, temporary: true, warning: 'Browser storage is unavailable. Map pins last for this session.', raw: null }; }
  try { return { collection: parsePins(raw), temporary: false, warning: '', raw }; }
  catch { return { collection: emptyPins, temporary: true, warning: 'Saved map pins could not be read. Original data is preserved and edits last for this session.', raw }; }
}

export function updatePins(storage: PinStorage, key: string, state: StoredPins, change: (collection: PinCollection) => PinCollection): StoredPins {
  const collection = change(state.collection);
  if (state.temporary) return { ...state, collection };
  let current: string | null;
  try { current = storage.getItem(key); }
  catch { return { ...state, collection, temporary: true, warning: 'Browser storage is unavailable. Map pins last for this session.' }; }
  if (current !== state.raw) throw new Error('Map pins changed in another tab. Reload to review them before editing.');
  const raw = JSON.stringify(collection);
  try { storage.setItem(key, raw); return { collection, temporary: false, warning: '', raw }; }
  catch { return { ...state, collection, temporary: true, warning: 'Browser storage is unavailable. Map pins last for this session.' }; }
}
