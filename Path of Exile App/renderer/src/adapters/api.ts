import { cacheIdentity, poe2SnapshotVersion } from '@/features/poe2/platform';

const pending = new Map<string, Promise<unknown>>();

/** Keep offline resources scoped to their game snapshot and allow failed reads to retry. */
export function fetchJson<T>(path: string): Promise<T> {
  const key = path.startsWith('/poe2/')
    ? cacheIdentity('poe2', poe2SnapshotVersion, path)
    : cacheIdentity('poe1', '3.29', path);
  if (!pending.has(key)) {
    const request = fetch(path).then(response => {
      if (!response.ok) throw new Error('Unable to load ' + path + ' (' + response.status + ')');
      return response.json();
    }).catch(error => {
      pending.delete(key);
      throw error;
    });
    pending.set(key, request);
  }
  return pending.get(key) as Promise<T>;
}

/** Evict only the exact rejected catalog request, never its replacement. */
export function evictItemJsonIfSame(path: '/poe2/items/items.json' | '/poe2/augments/index.json', request: Promise<unknown>): boolean {
  const key = cacheIdentity('poe2', poe2SnapshotVersion, path);
  if (pending.get(key) !== request) return false;
  pending.delete(key);
  return true;
}
