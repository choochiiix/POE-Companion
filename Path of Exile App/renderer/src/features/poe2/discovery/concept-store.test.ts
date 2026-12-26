import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendConceptToLatestStore,
  createConceptRepository,
  parseConceptExport,
  rebindConceptOption,
  rebindConceptReference,
  removeConcept,
  replaceConcept,
  serializeConcept,
  validateConceptStore,
  validateQuery,
  type SavedConcept,
} from './concept-store.ts';

const query = {
  seeds: ['unique:Voltaxic@v2'],
  exclude: ['support:bad'],
  assume: ['passive:node'],
  intent: 'Discover',
  mode: 'forward',
  goal: 'Shock',
  question: '',
  free: true,
  options: { variant: 'v2' },
};
const concept: SavedConcept = {
  id: 'c1',
  name: 'Chaos ailments',
  query,
  pinnedIds: ['unique:Voltaxic@v2'],
  variants: { weapon: 'v2' },
  assumptions: ['passive:node'],
  exclusions: ['support:bad'],
  notes: 'Check boss uptime.',
  revision: 'snapshot-4',
  savedAt: 100,
};

test('concept v1 export round-trips safe query identity, annotations and variants', () => {
  assert.deepEqual(parseConceptExport(serializeConcept(concept)), concept);
  const withUntrustedEvidence = JSON.stringify({
    format: 'poe-companion-poe2-concepts',
    version: 1,
    concept: { ...concept, evidence: '<img src=x onerror=alert(1)>' },
  });
  assert.equal('evidence' in parseConceptExport(withUntrustedEvidence), false);
});

test('concept validation rejects malformed, duplicate and oversized references', () => {
  assert.throws(() => validateQuery({ ...query, seeds: ['skill:a', 'skill:a'] }), /duplicate/i);
  assert.throws(
    () => validateQuery({ ...query, seeds: Array.from({ length: 201 }, (_, i) => `term:${i}`) }),
    /limit/i,
  );
  assert.throws(
    () => parseConceptExport('{"format":"poe-companion-poe2-concepts","version":2}'),
    /version/i,
  );
  assert.throws(
    () =>
      parseConceptExport(
        '{"format":"poe-companion-poe2-concepts","version":1,"concept":{"__proto__":{}}}',
      ),
    /unsafe/i,
  );
  assert.throws(
    () => validateConceptStore({ version: 1, concepts: [concept, concept] }),
    /duplicate/i,
  );
  assert.throws(() => validateQuery({ ...query, intent: 'Optimize-ish' }), /intent/i);
  assert.throws(() => validateQuery({ ...query, mode: 'invented' }), /mode/i);
  assert.throws(() => validateQuery({ ...query, options: { branch0: 'raw-id' } }), /namespaced/i);
  assert.throws(() => validateQuery({ ...query, options: { sockets: '99' } }), /sockets/i);
  assert.throws(
    () => validateQuery({ ...query, options: { closedSlots: 'belt,imaginary' } }),
    /slot/i,
  );
  assert.throws(() => validateQuery({ ...query, options: { forgiveAllRules: 'yes' } }), /unknown/i);
  assert.throws(() => parseConceptExport(' '.repeat(1024 * 1024 + 1)), /1 MB/i);
  assert.throws(
    () =>
      validateConceptStore({
        version: 1,
        concepts: Array.from({ length: 101 }, (_, index) => ({ ...concept, id: `c${index}` })),
      }),
    /version or size/i,
  );
});

test('saved branch, variant and scope options are retained under known bounds', () => {
  const checked = validateQuery({
    ...query,
    options: {
      branch0: 'unique:345@variant-2',
      branch1: 'passive:3781@63530',
      variant: 'variant-2',
      part: 'hit',
      definition: 'skill.fireball',
      set: '2',
      points: '120',
      sockets: '3',
      closedSlots: 'belt,off-hand',
      forbid: 'state:ignite,state:shock',
    },
  });
  assert.equal(checked.options?.branch0, 'unique:345@variant-2');
  assert.equal(checked.options?.part, 'hit');
  assert.equal(checked.options?.points, '120');
});

test('concept replacement and deletion are isolated by stable ID', () => {
  const first = validateConceptStore({ version: 1, concepts: [concept] });
  const changed = replaceConcept(first, { ...concept, name: 'Revised name' });
  assert.equal(changed.concepts.length, 1);
  assert.equal(changed.concepts[0]?.name, 'Revised name');
  assert.deepEqual(removeConcept(changed, 'c1'), { version: 1, concepts: [] });
  assert.equal(first.concepts[0]?.name, 'Chaos ailments');
});

test('deliberate rebinding updates every reference mirror and preserves user annotations', () => {
  const value = {
    ...concept,
    query: {
      ...concept.query,
      seeds: ['unique:old'],
      exclude: ['unique:old'],
      skillId: 'skill:old',
      options: { branch0: 'unique:old', chosenDelivery: 'skill:old' },
    },
    pinnedIds: ['unique:old'],
    variants: { branch0: 'unique:old' },
    assumptions: ['unique:old'],
    exclusions: ['unique:old'],
    notes: 'Retain this note.',
  };
  const rebound = rebindConceptReference(value, 'unique:old', 'unique:new');
  assert.deepEqual(rebound.query.seeds, ['unique:new']);
  assert.deepEqual(rebound.query.exclude, ['unique:new']);
  assert.equal(rebound.query.skillId, 'skill:old');
  assert.equal(
    rebindConceptReference(rebound, 'skill:old', 'skill:new').query.skillId,
    'skill:new',
  );
  assert.equal(rebound.query.options?.branch0, 'unique:new');
  assert.equal(rebound.variants.branch0, 'unique:new');
  assert.equal(rebound.notes, 'Retain this note.');
});

test('rule assumption rebinding accepts safe fact IDs and preserves unrelated references and notes', () => {
  const value = {
    ...concept,
    query: { ...concept.query, assume: ['event:old-fact'], seeds: ['unique:kept'] },
    assumptions: ['event:old-fact'],
    notes: 'Keep this annotation.',
  };
  const rebound = rebindConceptReference(value, 'event:old-fact', 'condition:current-fact');
  assert.deepEqual(rebound.query.assume, ['condition:current-fact']);
  assert.deepEqual(rebound.query.seeds, ['unique:kept']);
  assert.deepEqual(rebound.assumptions, ['condition:current-fact']);
  assert.equal(rebound.notes, 'Keep this annotation.');
  assert.throws(() => rebindConceptReference(value, 'event:old-fact', 'unsafe\nvalue'), /safe/i);
});

test('explicit saved-setting correction preserves unrelated query fields and annotations', () => {
  const value = {
    ...concept,
    query: {
      ...concept.query,
      skillId: 'skill:kept',
      options: { definition: 'old', part: 'old-part', branch0: 'unique:kept' },
    },
    notes: 'Retain this note.',
  };
  const corrected = rebindConceptOption(value, 'definition', 'current-definition');
  assert.equal(corrected.query.options?.definition, 'current-definition');
  assert.equal(corrected.query.options?.part, 'old-part');
  assert.equal(corrected.query.options?.branch0, 'unique:kept');
  assert.equal(corrected.query.skillId, 'skill:kept');
  assert.equal(corrected.notes, 'Retain this note.');
  assert.throws(() => rebindConceptOption(value, 'question', 'no'), /current setting/i);
});

function memoryStorage(initial: string | null = null) {
  let raw = initial;
  let failWrite = false;
  return {
    getItem: () => raw,
    setItem: (_key: string, value: string) => {
      if (failWrite) throw Error('quota');
      raw = value;
    },
    setRaw: (value: string | null) => {
      raw = value;
    },
    failWrite: (value: boolean) => {
      failWrite = value;
    },
    raw: () => raw,
  };
}

test('invalid stored bytes are preserved and edits fall back to session memory', () => {
  const port = memoryStorage('{broken legacy bytes');
  const store = createConceptRepository(() => port as unknown as Storage);
  const initial = store.readConceptStore();
  assert.equal(initial.durable, false);
  assert.match(initial.warning, /preserved/i);
  assert.equal(port.raw(), '{broken legacy bytes');
  const saved = store.writeConceptStore(replaceConcept(initial.store, concept), initial);
  assert.equal(saved.durable, false);
  assert.equal(port.raw(), '{broken legacy bytes');
  assert.equal(store.readConceptStore().store.concepts[0]?.id, 'c1');
});

test('oversized saved bytes are preserved and a stale session cannot overwrite newer edits', () => {
  const oversized = ' '.repeat(1024 * 1024) + '{"version":1,"concepts":[]}';
  const port = memoryStorage(oversized);
  const repo = createConceptRepository(() => port as unknown as Storage);
  const base = repo.readConceptStore();
  assert.equal(base.durable, false);
  const session = repo.writeConceptStore(replaceConcept(base.store, concept), base);
  assert.equal(session.durable, false);
  assert.throws(() => repo.writeConceptStore(base.store, base), /changed elsewhere/);
  assert.equal(repo.readConceptStore().store.concepts[0]?.id, concept.id);
  assert.equal(port.raw(), oversized);
});

test('quota failure and concurrent writes preserve this session copy', () => {
  const port = memoryStorage(JSON.stringify({ version: 1, concepts: [] }));
  const quotaRepo = createConceptRepository(() => port as unknown as Storage);
  const initial = quotaRepo.readConceptStore();
  port.failWrite(true);
  const quota = quotaRepo.writeConceptStore(replaceConcept(initial.store, concept), initial);
  assert.equal(quota.durable, false);
  assert.match(quota.warning, /full/i);
  assert.equal(JSON.parse(port.raw() ?? '').concepts.length, 0);

  port.failWrite(false);
  const concurrentRepo = createConceptRepository(() => port as unknown as Storage);
  const concurrentInitial = concurrentRepo.readConceptStore();
  port.setRaw(
    JSON.stringify({ version: 1, concepts: [{ ...concept, id: 'other', name: 'External edit' }] }),
  );
  // A second consumer (the recent list or a catalog replay) sees the external
  // version, but cannot authorize the first editor to overwrite it.
  assert.equal(concurrentRepo.readConceptStore().store.concepts[0]?.id, 'other');
  const saved = concurrentRepo.writeConceptStore(
    replaceConcept(concurrentInitial.store, concept),
    concurrentInitial,
  );
  assert.equal(saved.durable, false);
  assert.match(saved.warning, /changed elsewhere/i);
  assert.equal(JSON.parse(port.raw() ?? '').concepts[0]?.id, 'other');
  assert.equal(concurrentRepo.readConceptStore().store.concepts[0]?.id, 'c1');
});

test('durable sidecar reloads the saved concept from the versioned storage key', () => {
  const port = memoryStorage();
  const writer = createConceptRepository(() => port as unknown as Storage);
  const initial = writer.readConceptStore();
  const saved = writer.writeConceptStore(replaceConcept(initial.store, concept), initial);
  assert.equal(saved.durable, true);
  const reader = createConceptRepository(() => port as unknown as Storage);
  assert.equal(reader.readConceptStore().store.concepts[0]?.name, concept.name);
});

test('delayed import appends to the latest same-tab store and keeps intervening edits', () => {
  const port = memoryStorage();
  const repository = createConceptRepository(() => port as unknown as Storage);
  const initial = repository.readConceptStore();
  repository.writeConceptStore(
    replaceConcept(replaceConcept(initial.store, concept), {
      ...concept,
      id: 'c2',
      name: 'Delete during import',
    }),
    initial,
  );

  const latest = repository.readConceptStore();
  repository.writeConceptStore(
    replaceConcept(removeConcept(latest.store, 'c2'), {
      ...concept,
      notes: 'Saved while import was reading.',
    }),
    latest,
  );

  const imported = { ...concept, id: 'imported', name: 'Imported copy' };
  const result = appendConceptToLatestStore(
    repository.readConceptStore,
    repository.writeConceptStore,
    imported,
  );
  assert.equal(result.store.concepts.length, 2);
  assert.equal(
    result.store.concepts.find((row) => row.id === 'c1')?.notes,
    'Saved while import was reading.',
  );
  assert.equal(result.store.concepts.find((row) => row.id === 'imported')?.name, 'Imported copy');
  assert.equal(
    result.store.concepts.some((row) => row.id === 'c2'),
    false,
  );
});
