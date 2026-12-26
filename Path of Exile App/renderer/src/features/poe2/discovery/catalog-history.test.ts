import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveCatalog, keepHistory, readHistory, unpackCatalog } from './catalog-history.ts';
import { normalizeCatalog } from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import { buildIndex } from '../../../../../calculation-engine/poe2/discovery/index.ts';

const catalog = normalizeCatalog({
  theory: { terms: [{ id: 'test', name: 'Term', definition: 'Mechanics line.' }] },
});
const index = buildIndex(catalog);
const signal = new AbortController().signal;

test('baseline round-trips only normalized records, rebuilds rules and honors cancellation', async () => {
  const source = Object.assign({}, index, {
    custom: 'not a record',
    playerData: { name: 'Private' },
  });
  const saved = await archiveCatalog(source, signal);
  const result = await unpackCatalog(saved, signal);
  assert.deepEqual(result.entities, JSON.parse(JSON.stringify(catalog.entities)));
  assert.equal(result.revision, catalog.revision);
  assert.equal(buildIndex(result).revision, index.revision);
  assert.ok(!JSON.stringify(result).includes('Private'));
  const cancelled = AbortSignal.abort();
  await assert.rejects(() => archiveCatalog(index, cancelled));
  await assert.rejects(() => unpackCatalog(saved, cancelled));
});
test('a corrupt, truncated, stale or duplicate record cannot masquerade as a baseline', async () => {
  const saved = await archiveCatalog(index, signal);
  const line = JSON.stringify(catalog.entities[0]) + '\n';
  await assert.rejects(() => unpackCatalog({ ...saved, count: 0 }, signal), /header/);
  await assert.rejects(
    () => unpackCatalog({ ...saved, encoding: 'plain', payload: new Blob([line.trim()]) }, signal),
    /incomplete/,
  );
  await assert.rejects(
    () =>
      unpackCatalog(
        { ...saved, count: 2, encoding: 'plain', payload: new Blob([line, line]) },
        signal,
      ),
    /duplicate/,
  );
  await assert.rejects(
    () =>
      unpackCatalog(
        { ...saved, encoding: 'plain', payload: new Blob([line.replace('Term', 'Changed')]) },
        signal,
      ),
    /revision/,
  );
});
test('sessions without IndexedDB can retain a baseline and detect out-of-date writes', async () => {
  const original = await readHistory();
  assert.equal(original.durable, false);
  const first = await archiveCatalog(index, signal);
  const next = await keepHistory(original, first);
  assert.equal(next.durable, false);
  assert.match(next.warning!, /session only/);
  await assert.rejects(() => keepHistory(original, first), /changed/);
  assert.equal((await readHistory()).archive, first);
});
