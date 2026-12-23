import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANVAS_STORAGE_KEY, parseBoard, serializeBoard, validateBoard, validateBoards,
} from './storage.ts';
import { maxBoards, maxCards, maxEdges, type Board } from './types.ts';

const board = (): Board => ({
  id: 'board:1/研究', title: 'Crafting → Fireball 🧪',
  nodes: [
    { id: 'source:one/#', kind: 'skill', sourceId: 'Metadata/Skills/火球:1', title: 'Fireball 🔥', note: 'First line\nSecond line\t;', x: -100000, y: 28.5 },
    { id: 'note:two', kind: 'note', sourceId: '', title: 'Question', x: 17, y: 100000 },
    { id: 'build:three', kind: 'build', sourceId: 'b'.repeat(420), title: '🏰'.repeat(210), x: 0, y: 0 },
  ],
  edges: [{ from: 'source:one/#', to: 'note:two', label: 'Check effect' }],
});

test('valid Unicode, punctuation, multiline notes and long build checkpoint IDs/titles round trip', () => {
  const original = board();
  const output = serializeBoard(original);
  assert.deepEqual(parseBoard(output), original);
  const parsed = parseBoard(output);
  parsed.nodes[0]!.title = 'changed';
  assert.equal(original.nodes[0]!.title, 'Fireball 🔥');
  assert.equal(parseBoard(output).nodes[0]!.title, 'Fireball 🔥');
});

test('malformed identities, source references, geometry, labels and board sizes fail instead of truncating', () => {
  const node = board().nodes[0]!;
  const invalidNodes = [
    { ...node, sourceId: '' }, { ...node, kind: 'mystery' }, { ...node, title: 'a'.repeat(201) },
    { ...node, note: 'a'.repeat(1001) }, { ...node, x: Infinity }, { ...node, y: 100001 },
    { ...node, id: 'bad\u0000id' }, { ...node, title: '\ud800bad' }, { ...node, metadata: { hiddenBuild: {} } },
  ];
  for (const invalid of invalidNodes) assert.throws(() => validateBoard({ ...board(), nodes: [invalid], edges: [] }), /canvas card/i);
  assert.throws(() => validateBoard({ ...board(), nodes: [...board().nodes, node] }), /duplicate/i);
  assert.throws(() => validateBoard({ ...board(), edges: [...board().edges, board().edges[0]] }), /duplicate/i);
  assert.throws(() => validateBoard({ ...board(), edges: [{ from: node.id, to: node.id }] }), /connection/i);
  assert.throws(() => validateBoard({ ...board(), edges: [{ from: node.id, to: 'missing' }] }), /connection/i);
  assert.throws(() => validateBoard({ ...board(), edges: [{ from: node.id, to: 'note:two', label: 'x'.repeat(121) }] }), /connection/i);
  assert.throws(() => validateBoard({ ...board(), nodes: Array.from({ length: maxCards + 1 }, (_, i) => ({ ...node, id: String(i) })), edges: [] }), /limits/i);
  assert.throws(() => validateBoard({ ...board(), edges: Array.from({ length: maxEdges + 1 }, () => board().edges[0]) }), /limits/i);
  assert.throws(() => validateBoards([board(), board()], board().id), /duplicate/i);
  assert.throws(() => validateBoards([board()], 'missing'), /active/i);
  assert.throws(() => validateBoards(Array.from({ length: maxBoards + 1 }, (_, i) => ({ ...board(), id: String(i) })), '0'), /1–16/i);
  assert.throws(() => parseBoard('{"format":"poe-companion-poe2-canvas-board","version":1,"board":{"__proto__":{}}}'), /unsafe/i);
  assert.throws(() => parseBoard(JSON.stringify({ format: 'poe-companion-poe2-canvas-board', version: 2, board: board() })), /version 1/i);
});

class FakeStorage {
  value: string | null = null;
  deniedReads = false;
  deniedWrites = false;
  writes = 0;
  getItem(key: string) {
    assert.equal(key, CANVAS_STORAGE_KEY);
    if (this.deniedReads) throw Error('Denied');
    return this.value;
  }
  setItem(key: string, next: string) {
    assert.equal(key, CANVAS_STORAGE_KEY);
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

test('fresh is only set before first durable save; saved empty boards stay saved', async () => {
  const fake = new FakeStorage();
  await withStorage(fake, module => {
    const first = module.readBoards();
    assert.equal(first.fresh, true);
    assert.equal(first.boards.length, 1);
    assert.equal(fake.writes, 0);
    const empty = { ...first.boards[0]!, title: 'My empty board' };
    assert.equal(module.saveBoards([empty], empty.id), undefined);
    const second = module.readBoards();
    assert.equal(second.fresh, undefined);
    assert.deepEqual(second.boards, [empty]);
    second.boards[0]!.title = 'local mutation';
    assert.equal(module.readBoards().boards[0]!.title, 'My empty board');
  });
  await withStorage(fake, module => {
    assert.equal(module.readBoards().fresh, undefined);
    assert.equal(module.readBoards().boards[0]!.title, 'My empty board');
  });
});

test('external storage change is never overwritten, and local changes remain in module memory', async () => {
  const fake = new FakeStorage();
  await withStorage(fake, module => {
    module.readBoards();
    assert.equal(module.saveBoards([board()], board().id), undefined);
    const remote = '{"external":"new data"}';
    fake.value = remote;
    const local = { ...board(), title: 'Local changes' };
    assert.match(module.saveBoards([local], local.id)!, /changed elsewhere/i);
    assert.equal(fake.value, remote);
    assert.deepEqual(module.readBoards().boards, [local]);
  });
});

test('invalid stored bytes are preserved, and denied storage falls back to the complete valid local board', async () => {
  const invalid = new FakeStorage();
  invalid.value = '{broken data';
  await withStorage(invalid, module => {
    assert.match(module.readBoards().warning!, /invalid.*preserved/i);
    assert.equal(module.readBoards().fresh, undefined);
    assert.match(module.saveBoards([board()], board().id)!, /invalid.*preserved/i);
    assert.equal(invalid.value, '{broken data');
    assert.equal(invalid.writes, 0);
    assert.deepEqual(module.readBoards().boards, [board()]);
  });
  const denied = new FakeStorage();
  denied.deniedReads = true;
  await withStorage(denied, module => {
    assert.match(module.readBoards().warning!, /session/i);
    assert.equal(module.readBoards().fresh, undefined);
    assert.match(module.saveBoards([board()], board().id)!, /session/i);
    assert.equal(denied.writes, 0);
    assert.deepEqual(module.readBoards().boards, [board()]);
  });
  const full = new FakeStorage();
  await withStorage(full, module => {
    assert.equal(module.saveBoards([board()], board().id), undefined);
    const old = full.value;
    full.deniedWrites = true;
    const changed = { ...board(), title: 'Session only' };
    assert.match(module.saveBoards([changed], changed.id)!, /session/i);
    assert.equal(full.value, old);
    assert.deepEqual(module.readBoards().boards, [changed]);
    assert.match(module.saveBoards([{ ...changed, title: '' }], changed.id)!, /invalid canvas board/i);
    assert.deepEqual(module.readBoards().boards, [changed]);
  });
});
