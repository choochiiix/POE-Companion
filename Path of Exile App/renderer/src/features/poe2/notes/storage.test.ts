import assert from 'node:assert/strict';
import test from 'node:test';
import { NOTES_STORAGE_KEY, parseNotebook, serializeNotebook, validateNotebook, validateNote } from './storage.ts';
import { maxBody, maxLinks, maxNotes, maxTitle, maxAlias, type Note } from './types.ts';

const note = (): Note => ({
  id: 'note:研究/🔥', title: 'Cold damage notes · PoE2', body: 'A line\nAnother line\t[[Frost]]',
  links: [
    { kind: 'skill', sourceId: 'Metadata/Skills/冰霜:1', title: 'Frost Bolt 🧊', alias: 'Frost' },
    { kind: 'build', sourceId: 'b'.repeat(420), title: '🧪'.repeat(210), alias: 'frost' },
  ],
  created: 10, updated: 12, starred: true, buildId: 'build:captured/1',
});

test('notebook round trip preserves safe Unicode, case-sensitive unused aliases, and editing titles', () => {
  const pristine = note();
  const serialized = serializeNotebook([pristine], pristine.id);
  assert.deepEqual(parseNotebook(serialized), { notes: [pristine], activeId: pristine.id });
  assert.equal(parseNotebook(serialized).notes[0]!.links.length, 2);
  assert.deepEqual(serializeNotebook([], ''), serializeNotebook([], ''));
  assert.deepEqual(parseNotebook(serializeNotebook([], '')), { notes: [], activeId: '' });
  assert.deepEqual(parseNotebook(serializeNotebook([{ ...pristine, title: '   ' }], pristine.id)).notes[0]!.title, '   ');
  const parsed = parseNotebook(serialized);
  parsed.notes[0]!.links[0]!.alias = 'changed';
  assert.equal(pristine.links[0]!.alias, 'Frost');
});

test('rejects malformed notes, unsafe links and duplicates without silently trimming', () => {
  const original = note();
  const invalidNotes = [
    { ...original, title: 'a'.repeat(maxTitle + 1) },
    { ...original, body: 'a'.repeat(maxBody + 1) },
    { ...original, body: 'bad\u0000text' },
    { ...original, updated: 5 }, { ...original, created: -1 },
    { ...original, starred: 'true' }, { ...original, unknown: { payload: 'extra' } },
  ];
  for (const invalid of invalidNotes) assert.throws(() => validateNote(invalid), /invalid note/i);
  const link = original.links[0]!;
  const invalidLinks = [
    { ...link, kind: 'unknown' }, { ...link, sourceId: '' },
    { ...link, sourceId: 'a'.repeat(421) }, { ...link, title: 'a'.repeat(421) },
    { ...link, alias: 'a'.repeat(maxAlias + 1) },
    { ...link, alias: '  ' }, { ...link, alias: 'nested[alias]' }, { ...link, sourceId: '\ud800' },
  ];
  for (const invalid of invalidLinks) assert.throws(() => validateNote({ ...original, links: [invalid] }), /invalid note link/i);
  assert.throws(() => validateNote({ ...original, links: [...original.links, link] }), /duplicate note link alias/i);
  assert.throws(() => validateNote({ ...original, links: Array.from({ length: maxLinks + 1 }, (_, i) => ({ ...link, alias: String(i) })) }), /invalid note/i);
  assert.throws(() => validateNotebook([original, original], original.id), /duplicate note identity/i);
  assert.throws(() => validateNotebook([original], 'missing'), /active note/i);
  assert.throws(() => validateNotebook([], original.id), /active note/i);
  assert.throws(() => validateNotebook(Array.from({ length: maxNotes + 1 }, (_, i) => ({ ...original, id: String(i) })), '0'), /note limit/i);
  assert.throws(() => parseNotebook('{"format":"poe-companion-poe2-notebook","version":1,"notes":[{"__proto__":{}}],"activeId":"a"}'), /unsafe/i);
  assert.throws(() => parseNotebook(JSON.stringify({ format: 'poe-companion-poe2-notebook', version: 2, notes: [], activeId: '' })), /version 1/i);
});

class FakeStorage {
  value: string | null = null;
  deniedReads = false;
  deniedWrites = false;
  writes = 0;
  getItem(key: string) {
    assert.equal(key, NOTES_STORAGE_KEY);
    if (this.deniedReads) throw Error('Denied');
    return this.value;
  }
  setItem(key: string, next: string) {
    assert.equal(key, NOTES_STORAGE_KEY);
    if (this.deniedWrites) throw Error('Quota');
    this.value = next;
    this.writes++;
  }
}

let counter = 0;
async function withStorage(fake: FakeStorage, run: (module: typeof import('./storage.ts')) => void | Promise<void>) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: { localStorage: fake }, configurable: true });
  try {
    const url = new URL('./storage.ts?isolated=' + ++counter, import.meta.url);
    const module = await import(url.href) as typeof import('./storage.ts');
    await run(module);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
}

test('fresh means no saved notebook, persisted empty notebooks stay empty', async () => {
  const storage = new FakeStorage();
  await withStorage(storage, api => {
    assert.deepEqual(api.readNotes(), { notes: [], activeId: '', fresh: true });
    assert.equal(storage.writes, 0);
    assert.equal(api.saveNotes([], ''), undefined);
    assert.deepEqual(api.readNotes(), { notes: [], activeId: '' });
    const original = note();
    assert.equal(api.saveNotes([original], original.id), undefined);
    const loaded = api.readNotes();
    assert.deepEqual(loaded, { notes: [original], activeId: original.id });
    loaded.notes[0]!.title = 'mutated returned copy';
    assert.deepEqual(api.readNotes(), { notes: [original], activeId: original.id });
  });
  await withStorage(storage, api => {
    assert.equal(api.readNotes().notes[0]!.title, note().title);
    assert.equal(api.readNotes().fresh, undefined);
  });
});

test('concurrent persisted changes and malformed original bytes are never overwritten', async () => {
  const storage = new FakeStorage();
  const old = note();
  await withStorage(storage, api => {
    assert.equal(api.saveNotes([old], old.id), undefined);
    const concurrent = '{"new":"data elsewhere"}';
    storage.value = concurrent;
    const local = { ...old, body: 'local edits' };
    assert.match(api.saveNotes([local], local.id)!, /changed elsewhere/i);
    assert.equal(storage.value, concurrent);
    assert.deepEqual(api.readNotes().notes, [local]);
  });
  const invalid = new FakeStorage();
  invalid.value = '{bad data';
  await withStorage(invalid, api => {
    assert.match(api.readNotes().warning!, /invalid.*preserved/i);
    assert.equal(api.readNotes().fresh, undefined);
    assert.match(api.saveNotes([old], old.id)!, /invalid.*preserved/i);
    assert.equal(invalid.value, '{bad data');
    assert.equal(invalid.writes, 0);
    assert.deepEqual(api.readNotes().notes, [old]);
  });
});

test('denied reads and writes retain valid session edits but reject malformed notebook updates', async () => {
  const denied = new FakeStorage();
  denied.deniedReads = true;
  await withStorage(denied, api => {
    assert.match(api.readNotes().warning!, /session/i);
    assert.equal(api.readNotes().fresh, undefined);
    assert.match(api.saveNotes([note()], note().id)!, /session/i);
    assert.equal(denied.writes, 0);
    assert.deepEqual(api.readNotes().notes, [note()]);
  });
  const full = new FakeStorage();
  await withStorage(full, api => {
    assert.equal(api.saveNotes([note()], note().id), undefined);
    const original = full.value;
    full.deniedWrites = true;
    const local = { ...note(), body: 'session copy' };
    assert.match(api.saveNotes([local], local.id)!, /session/i);
    assert.equal(full.value, original);
    assert.deepEqual(api.readNotes().notes, [local]);
    assert.match(api.saveNotes([{ ...local, body: 'x'.repeat(maxBody + 1) }], local.id)!, /invalid note/i);
    assert.deepEqual(api.readNotes().notes, [local]);
  });
});
