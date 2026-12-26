import { cacheIdentity, poe2SnapshotVersion } from '@/features/poe2/platform';

const pending = new Map<string, Promise<unknown>>();

/** Keep offline resources scoped to their game snapshot and allow failed reads to retry. */
export function fetchJson<T>(path: string): Promise<T> {
  const key = cacheIdentity('poe2', poe2SnapshotVersion, path);
  if (!pending.has(key)) {
    const request = fetch(path).then(response => {
      if (!response.ok) throw new Error('Unable to load ' + path + ' (' + response.status + ')');
      return response.json();
    }).catch(error => {
      if (pending.get(key) === request) pending.delete(key);
      throw error;
    });
    pending.set(key, request);
  }
  return pending.get(key) as Promise<T>;
}

/** A malformed successful response must not poison future attempts or evict a newer read. */
export function evictJsonIfSame(path: string, request: Promise<unknown>): boolean {
  const key = cacheIdentity('poe2', poe2SnapshotVersion, path);
  if (pending.get(key) !== request) return false;
  pending.delete(key);
  return true;
}

export function evictItemJsonIfSame(path: '/poe2/items/items.json' | '/poe2/augments/index.json', request: Promise<unknown>): boolean {
  return evictJsonIfSame(path, request);
}
