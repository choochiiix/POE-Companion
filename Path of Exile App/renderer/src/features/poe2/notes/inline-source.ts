import { useEffect, useSyncExternalStore } from 'react';
import { fetchJson } from '@/adapters/api';
import { isRecord } from '../character-model';
import { kinds, type BoardNode, type Sources } from '../canvas/types';
import { localArt, resolveCard, type BuildEntry, type ResolvedCard } from '../canvas/source-card-model';
import type { SourceInfo, TheoryTerm } from '../theory-data';
import type { NoteLink } from './types';

export type CurrencyReference = {
  id: string;
  name: string;
  category: string;
  description: string;
  icon?: string;
  availability?: string;
  targetFamilies: string[];
  source?: SourceInfo;
};
type CurrencyState = { status: 'idle' | 'loading' | 'ready' | 'error'; rows: ReadonlyMap<string, CurrencyReference> };
let currencies: CurrencyState = { status: 'idle', rows: new Map() };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const idleSubscribe = () => () => {};
const snapshot = () => currencies;
function publish(next: CurrencyState) {
  currencies = next;
  for (const listener of listeners) listener();
}
function loadCurrencies() {
  if (currencies.status === 'loading' || currencies.status === 'ready') return;
  publish({ status: 'loading', rows: new Map() });
  fetchJson<unknown>('/poe2/currency/catalog.json').then(value => {
    if (!isRecord(value) || !Array.isArray(value.currencies)) throw Error('Currency catalog unavailable');
    const rows = new Map<string, CurrencyReference>();
    for (const raw of value.currencies) {
      if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.category !== 'string') continue;
      rows.set(raw.id, {
        id: raw.id, name: raw.name, category: raw.category, description: typeof raw.description === 'string' ? raw.description : '',
        icon: localArt(raw.icon), availability: typeof raw.availability === 'string' ? raw.availability : undefined,
        targetFamilies: Array.isArray(raw.targetFamilies) ? raw.targetFamilies.filter((value): value is string => typeof value === 'string') : [],
        source: isRecord(raw.source) ? {
          dataset: typeof raw.source.dataset === 'string' ? raw.source.dataset : undefined,
          recordId: typeof raw.source.recordId === 'string' ? raw.source.recordId : undefined,
        } : undefined,
      });
    }
    publish({ status: 'ready', rows });
  }).catch(() => publish({ status: 'error', rows: new Map() }));
}
export function useCurrencyReference(enabled: boolean, id: string) {
  const state = useSyncExternalStore(enabled ? subscribe : idleSubscribe, snapshot);
  useEffect(() => { if (enabled && state.status === 'idle') loadCurrencies(); }, [enabled, state.status]);
  return { row: state.rows.get(id), status: state.status, retry: loadCurrencies };
}

export function canvasNode(link: NoteLink): BoardNode | undefined {
  const kind = link.kind === 'term' ? 'mechanic' : kinds.find(kind => kind === link.kind);
  return kind ? { kind, sourceId: link.sourceId, title: link.title || link.alias, id: 'note-reference', x: 0, y: 0 } : undefined;
}

export type InlineSource = ResolvedCard & { currency?: CurrencyReference; term?: TheoryTerm; loading?: boolean };
const cache = new WeakMap<Sources, Map<string, InlineSource>>();
export function resolveInline(link: NoteLink, data: Sources, builds: BuildEntry[], currency?: CurrencyReference, loading = false): InlineSource {
  if (link.kind === 'currency') return currency
    ? { title: currency.name, category: currency.category, art: currency.icon, detail: currency.description, currency }
    : { title: link.title || link.alias, category: 'Currency', detail: loading ? 'Loading local source…' : 'Currency source unavailable', loading, unavailable: !loading };
  if (link.kind === 'tag') return { title: '#' + link.sourceId, category: 'Tag', detail: 'Find other notes linked to this exact tag.' };
  if (link.kind === 'note') return { title: link.title || link.alias, category: 'Note', detail: 'Open linked notebook page.' };
  const node = canvasNode(link);
  if (!node) return { title: link.title || link.alias, category: link.kind, detail: 'Source unavailable', unavailable: true };
  if (link.kind === 'build') {
    const source = resolveCard({ ...node, title: '' }, data, builds);
    return source.unavailable ? { ...source, title: link.title || link.alias } : source;
  }
  let lookup = cache.get(data);
  if (!lookup) { lookup = new Map(); cache.set(data, lookup); }
  const key = JSON.stringify([link.kind, link.sourceId]);
  let source = lookup.get(key);
  if (!source) {
    if (link.kind === 'term') {
      const term = data.theory?.terms?.find(term => term.id === link.sourceId);
      source = term ? { title: term.name, category: term.category || 'Term', detail: term.definition, term }
        : { title: '', category: 'Term', detail: 'Term source unavailable', unavailable: true };
    } else source = resolveCard({ ...node, title: '' }, data, []);
    if (lookup.size >= 1500) lookup.clear();
    lookup.set(key, source);
  }
  return source.unavailable ? { ...source, title: link.title || link.alias } : source;
}
