import { catalogRevision } from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import { cooperatively } from '../../../../../calculation-engine/poe2/discovery/work.ts';
import type { Catalog, Entity } from '../../../../../calculation-engine/poe2/discovery/types.ts';

const key = 'baseline';
const databaseName = 'poe-companion.poe2.discovery-history.v1';
const maxBytes = 160 * 1024 * 1024;
const maxRecords = 60000;
export type Archive = {
  schema: 1;
  revision: string;
  savedAt: number;
  count: number;
  manifest: Catalog['manifest'];
  encoding: 'gzip' | 'plain';
  payload: Blob;
};
export type HistoryView = { archive?: Archive; durable: boolean; warning?: string };

function* recordLines(entities: Entity[]): Generator<void, Blob> {
  const chunks: string[] = [];
  let length = 0;
  for (let i = 0; i < entities.length; i += 48) {
    const chunk = entities
      .slice(i, i + 48)
      .map((e) => JSON.stringify(e) + '\n')
      .join('');
    length += chunk.length;
    if (length > maxBytes) throw Error('This catalog is too large for a local baseline.');
    chunks.push(chunk);
    yield;
  }
  return new Blob(chunks);
}

/** Only the normalized public records are captured. No saved queries,
 * character data, precomputed scores or game assets enter this database. */
export async function archiveCatalog(current: Catalog, signal: AbortSignal): Promise<Archive> {
  if (!current.entities.length || current.entities.length > maxRecords)
    throw Error('This catalog cannot be saved as a baseline.');
  const rows = await cooperatively(recordLines(current.entities), signal);
  if (rows.size > maxBytes) throw Error('This catalog is too large for a local baseline.');
  const encoding =
    typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'
      ? 'gzip'
      : 'plain';
  const payload =
    encoding === 'gzip'
      ? await new Response(
          rows.stream().pipeThrough(new CompressionStream('gzip'), { signal }),
        ).blob()
      : rows;
  signal.throwIfAborted();
  return {
    schema: 1,
    revision: current.revision,
    savedAt: Date.now(),
    manifest: { ...current.manifest },
    count: current.entities.length,
    encoding,
    payload,
  };
}

function header(value: unknown): Archive {
  const a = value as Partial<Archive> | undefined;
  if (
    !a ||
    a.schema !== 1 ||
    typeof a.revision !== 'string' ||
    !/(?:^|@)fnv1a64-[0-9a-f]{16}$/.test(a.revision) ||
    !Number.isSafeInteger(a.savedAt) ||
    !Number.isSafeInteger(a.count) ||
    a.count! < 1 ||
    a.count! > maxRecords ||
    !(a.payload instanceof Blob) ||
    a.payload.size > maxBytes ||
    !a.payload.size ||
    (a.encoding !== 'gzip' && a.encoding !== 'plain') ||
    !a.manifest ||
    typeof a.manifest !== 'object' ||
    Array.isArray(a.manifest) ||
    Object.values(a.manifest).some((v) => typeof v !== 'string')
  )
    throw Error('The saved catalog has an invalid header. It was left untouched.');
  return a as Archive;
}

function verifiedEntity(line: string, previous?: string): Entity {
  const row = JSON.parse(line) as Entity;
  if (
    !row ||
    typeof row.id !== 'string' ||
    !row.id ||
    (previous !== undefined && previous >= row.id) ||
    typeof row.rawId !== 'string' ||
    typeof row.kind !== 'string' ||
    !row.id.startsWith(row.kind + ':') ||
    typeof row.name !== 'string' ||
    typeof row.revision !== 'string' ||
    typeof row.artifact !== 'string' ||
    !Array.isArray(row.clauses) ||
    row.clauses.some(
      (c) =>
        !c ||
        typeof c.id !== 'string' ||
        typeof c.text !== 'string' ||
        !Array.isArray(c.refs) ||
        !Array.isArray(c.statIds) ||
        !c.stats,
    )
  )
    throw Error('Invalid or duplicate catalog record. The baseline was left untouched.');
  return row;
}

/** Recheck the normalized source fingerprint, then rebuild all rule indexes.
 * Decode incrementally so cancellation can interrupt a full-catalog read. */
export async function unpackCatalog(input: Archive, signal: AbortSignal): Promise<Catalog> {
  const a = header(input);
  const stream =
    a.encoding === 'gzip'
      ? a.payload.stream().pipeThrough(new DecompressionStream('gzip'), { signal })
      : a.payload.stream();
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const entities: Entity[] = [];
  let bytes = 0,
    tail = '',
    since = performance.now();
  try {
    for (;;) {
      signal.throwIfAborted();
      const block = await reader.read();
      if (block.done) break;
      bytes += block.value.byteLength;
      if (bytes > maxBytes) throw Error('This baseline exceeds the catalog size limit.');
      const lines = (tail + decoder.decode(block.value, { stream: true })).split('\n');
      tail = lines.pop()!;
      for (const line of lines) {
        if (entities.length >= a.count)
          throw Error('The baseline contains more records than declared.');
        entities.push(verifiedEntity(line, entities.at(-1)?.id));
        if (performance.now() - since >= 13) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          signal.throwIfAborted();
          since = performance.now();
        }
      }
    }
    if (tail + decoder.decode() || entities.length !== a.count)
      throw Error('The saved baseline is incomplete.');
  } finally {
    await reader.cancel().catch(() => {});
  }
  const revision = await cooperatively(catalogRevision(entities, a.manifest), signal);
  if (a.revision.split('@').at(-1) !== revision)
    throw Error('The saved records do not match the baseline revision. They were left untouched.');
  return { entities, manifest: a.manifest, issues: [], revision };
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('catalogs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Another window has the catalog open.'));
  });
}

let session: Archive | undefined;
const temporary = 'Catalog storage is unavailable. A baseline can be kept in this session only.';
function version(a?: Archive) {
  return a && a.revision + '|' + a.savedAt;
}

export async function readHistory(): Promise<HistoryView> {
  if (session) return { archive: session, durable: false, warning: temporary };
  let db: IDBDatabase | undefined;
  let value: unknown;
  try {
    db = await openDatabase();
    const request = db.transaction('catalogs').objectStore('catalogs').get(key);
    value = await new Promise<unknown>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return { durable: false, warning: temporary };
  } finally {
    db?.close();
  }
  return value === undefined ? { durable: true } : { archive: header(value), durable: true };
}

export async function keepHistory(view: HistoryView, archive: Archive): Promise<HistoryView> {
  header(archive);
  const changed =
    'The catalog baseline changed in another window. Reopen Catalog changes to review it.';
  if (!view.durable || session) {
    if (version(view.archive) !== version(session)) throw Error(changed);
    session = archive;
    return { archive, durable: false, warning: temporary };
  }
  let db: IDBDatabase | undefined;
  let conflict = false;
  try {
    db = await openDatabase();
    const tx = db.transaction('catalogs', 'readwrite');
    const store = tx.objectStore('catalogs');
    const request = store.get(key);
    await new Promise<void>((resolve, reject) => {
      request.onsuccess = () => {
        try {
          const current = request.result === undefined ? undefined : header(request.result);
          if (version(current) !== version(view.archive)) {
            conflict = true;
            tx.abort();
            return;
          }
          store.put(archive, key);
        } catch {
          conflict = true;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    return { archive, durable: true };
  } catch {
    if (conflict) throw Error(changed);
    session = archive;
    return { archive, durable: false, warning: temporary };
  } finally {
    db?.close();
  }
}
