import { useSyncExternalStore } from 'react';
import { readSave, writeSave } from '@/adapters/storage';
import { checkedExistingShopping, makeNoteBasket } from './notes-basket-model';
import type { NoteBasketEntry } from './notes-basket-model';

type Handoff = { league: string; basketId: string; name: string };
let request: Handoff | undefined;
const listeners = new Set<() => void>();
const snapshot = () => request;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function notify() { for (const listener of listeners) listener(); }

if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  if (location.hash !== '#market' && request) { request = undefined; notify(); }
});

function readUnmodified(league: string) {
  const key = 'poe-companion:market-shopping:v1:' + encodeURIComponent(league);
  const raw = readSave<unknown>(key, (value) => value);
  if (raw === null) {
    // readSave falls back on malformed JSON as well as absent storage.
    // A malformed durable copy must never be replaced by this import.
    let stored: string | null = null;
    try { stored = localStorage.getItem(key); } catch { /* Session storage fallback remains available. */ }
    if (stored !== null) throw Error('Existing Market basket data could not be read safely. Open Market to review it.');
  }
  return { key, save: checkedExistingShopping(raw, league) };
}

export function createNoteBasket(league: string, quote: string, name: string, entries: NoteBasketEntry[]) {
  const current = readUnmodified(league);
  const { save, basket } = makeNoteBasket(current.save, league, quote, name, entries, crypto.randomUUID());
  const warning = writeSave(current.key, save);
  window.dispatchEvent(new CustomEvent('poe-companion:shopping-basket-created', { detail: { league } }));
  return { league, basketId: basket.id, name: basket.name, warning };
}

export function openNoteBasket(handoff: Handoff) {
  request = handoff;
  location.hash = 'market';
  notify();
}

export function useNoteBasketHandoff() {
  return useSyncExternalStore(subscribe, snapshot, () => undefined);
}

export function dismissNoteBasketHandoff(handoff: Handoff) {
  if (request === handoff) { request = undefined; notify(); }
}
