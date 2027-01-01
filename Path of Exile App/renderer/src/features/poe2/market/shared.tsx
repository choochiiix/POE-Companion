import { createContext, useContext, useEffect, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import type { Item } from '@legacy/market/model.ts';

export const Revision = createContext('');
export { marketNumber as format } from './market-format.ts';

function CurrencyArt({ item, size }: { item: Item; size: number }) {
  const [icon, setIcon] = useState('');
  useEffect(() => {
    let live = true;
    fetchJson<{ currencies: { name: string; icon?: string }[] }>('/poe2/currency/catalog.json')
      .then(({ currencies }) => {
        const local = currencies.find(row => row.name === item.name)?.icon;
        if (live && local?.startsWith('/poe2/') && local !== item.art) setIcon(local);
      })
      .catch(() => { /* The fallback still names the currency if the catalog is offline. */ });
    return () => { live = false; };
  }, [item.name, item.art]);
  return icon ? (
    <img alt="" loading="lazy" src={icon} style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }}
      onError={() => setIcon('')} />
  ) : <MissingArt name={item.name} size={size} />;
}

function MissingArt({ name, size }: { name: string; size: number }) {
  return (
    <span className="market-missing" style={{ width: size, height: size, flexShrink: 0 }} aria-label="Artwork unavailable">
      {name?.[0] || '?'}
    </span>
  );
}

export function Art({ item, size = 40 }: { item: Item; size?: number }) {
  const [failed, setFailed] = useState('');
  const style = { width: size, height: size, flexShrink: 0 };
  return item.art && item.art !== failed ? (
    <img
      loading="lazy"
      style={{ ...style, objectFit: 'contain' }}
      alt=""
      src={item.art}
      onError={() => setFailed(item.art!)}
    />
  ) : item.type === 'Currency' ? (
    <CurrencyArt key={item.name} item={item} size={size} />
  ) : <MissingArt name={item.name} size={size} />;
}

export async function read<T>(url: string, options: RequestInit): Promise<T> {
  const response = await fetch('/api/market/' + url, options);
  const json = await response.json();
  if (!response.ok) throw Error(json.error || 'Market unavailable');
  return json;
}

type Entry = {
  promise: Promise<unknown>;
  controller: AbortController;
  users: number;
  expires: number;
};
const entries = new Map<string, Entry>();
type Result<T> = { url: string; data?: T; error?: string; loading: boolean };
export function useMarket<T>(path: string, params: Record<string, string>, snapshot = '') {
  const revision = useContext(Revision) + snapshot;
  const url = path + '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => !!v));
  const [result, set] = useState<Result<T>>({ url, loading: true });
  useEffect(() => {
    if (!path || !params.league) return;
    const key = revision + url;
    let entry = entries.get(key);
    if (!entry || entry.expires < Date.now()) {
      const controller = new AbortController();
      const promise = read<T>(url, { signal: controller.signal });
      entry = { promise, controller, users: 0, expires: Date.now() + 3000 };
      entries.set(key, entry);
    }
    const current = entry;
    current.users++;
    let live = true;
    current.promise.then(
      (data) => {
        if (live) set({ url, loading: false, data: data as T });
      },
      (error) => {
        if (live) set({ url, loading: false, error: error.message });
        if (entries.get(key) === current) entries.delete(key);
      },
    );
    return () => {
      live = false;
      current.users--;
      queueMicrotask(() => {
        if (!current.users && entries.get(key) === current) {
          current.controller.abort();
          entries.delete(key);
        }
      });
    };
  }, [url, revision]);
  return result.url === url ? result : ({ url, loading: true } as Result<T>);
}

export function unitName(id?: string) {
  if (!id) return '—';
  if (/^(divine|exalted|chaos)$/.test(id)) return id[0].toUpperCase() + id.slice(1) + ' Orb';
  return id.replace(/\b(?:exalted|divine|chaos)-orb\b|mirror-of-kalandra/g, (value) =>
    value
      .split('-')
      .map((w) => (w === 'of' ? w : w[0].toUpperCase() + w.slice(1)))
      .join(' '),
  );
}
