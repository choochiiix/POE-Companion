import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { VaultStore } from '../item-vault/store.ts';
import { clipboardInbox, draftEntries, maxInboxItems, referenceSnapshot, reviewEntry, splitClipboardBatch, uniqueReferenceSlots } from './model.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const library = read('items/items.json');
const data = { catalog: parseCatalog(library), uniques: library.uniques, augments: read('augments/index.json').entries };
const rare = 'Item Class: Rings\r\nRarity: Rare\r\nSwift Loop\r\nRuby Ring\r\n--------\r\nItem Level: 57\r\n--------\r\n+20% to Fire Resistance\r\nMystery';
const normal = 'Rarity: Normal\nRuby Ring\n--------\nItem Level: 57';

function uniquePaste(name: string, base: string) {
  const raw = ['Rarity: Unique', name, base, '--------', 'Item Level: 82', '--------', '+12 to Strength'].join('\n');
  const row = reviewEntry({ id: 'unique', raw }, library);
  assert.ok(row.parsed);
  return row.parsed;
}

test('unique reference slots follow the matched base and unique, including different class names', () => {
  const shield = uniquePaste('Dionadair', 'Splintered Tower Shield');
  assert.deepEqual(uniqueReferenceSlots({}, shield, library), ['off-hand']);
  assert.deepEqual(uniqueReferenceSlots({}, uniquePaste('Frostbreath', 'Slim Mace'), library), ['main-hand']);
  const ring = uniquePaste('Blackheart', 'Iron Ring');
  assert.deepEqual(uniqueReferenceSlots({}, ring, library), ['ring-one', 'ring-two']);
  const ritualist = { className: 'Huntress', ascendancy: 'Ritualist', tree: { allocatedNodeIds: ['34785'] } };
  assert.deepEqual(uniqueReferenceSlots(ritualist, ring, library), ['ring-one', 'ring-two', 'ring-three']);
});

test('unique reference slots require matching IDs, class and a common destination', () => {
  const parsed = uniquePaste('Dionadair', 'Splintered Tower Shield');
  const unique = parsed.record;
  const base = library.bases.find((row: typeof unique) => row.id === unique.baseId);
  for (const change of [{ itemId: 'unknown' }, { baseId: 'unknown' }, { itemClass: 'Ring' }]) {
    const instance = { ...parsed.instance, ...change };
    assert.deepEqual(uniqueReferenceSlots({}, { ...parsed, instance }, library), []);
  }
  assert.deepEqual(uniqueReferenceSlots({}, { ...parsed, slots: ['main-hand'] }, library), []);
  for (const catalog of [
    { ...library, uniques: [{ ...unique, id: 'different' }] },
    { ...library, uniques: [{ ...unique, baseId: 'different' }] },
    { ...library, bases: [] },
    { ...library, bases: [{ ...base, allowedSlots: ['main-hand'] }] },
    { ...library, uniques: [{ ...unique, allowedSlots: ['main-hand'] }] },
  ]) assert.deepEqual(uniqueReferenceSlots({}, parsed, catalog), []);
});

test('multiple copied items split at headers and preserve internal separators and source text', () => {
  const source = rare + '\r\n\r\n' + normal;
  const blocks = splitClipboardBatch(source);
  assert.equal(blocks.length, 2);
  assert.equal(blocks.join(''), source);
  const rows = draftEntries(source, []).map(row => reviewEntry(row, library));
  assert.equal(rows[0].parsed?.instance.name, 'Swift Loop');
  assert.equal(rows[0].parsed?.instance.modifiers.length, 1);
  assert.deepEqual(rows[0].parsed?.unknown, ['Mystery']);
  assert.equal(rows[1].parsed?.instance.name, 'Ruby Ring');
  assert.equal(referenceSnapshot(rows[0]).item.clipboardText, blocks[0]);
  assert.equal(splitClipboardBatch(normal)[0], normal);
});

test('unsupported sources stay visible and do not prevent recognized neighbors', () => {
  const invalid = 'Rarity: Currency\nSome currency\n--------\nStack Size: 1/10';
  const text = 'unrecognized leading content\n' + rare + '\n' + invalid + '\n' + normal;
  const reviewed = draftEntries(text, []).map(row => reviewEntry(row, library));
  assert.equal(reviewed.length, 4);
  assert.ok(reviewed[0].error);
  assert.ok(reviewed[1].parsed);
  assert.ok(reviewed[2].error);
  assert.ok(reviewed[3].parsed);
  assert.throws(() => referenceSnapshot(reviewed[2]), /recognized equipment/);
  assert.throws(() => splitClipboardBatch(Array(maxInboxItems + 1).fill(normal).join('\n')), /at most/);
});

test('removing the final queued row leaves the inbox empty for a fresh paste', () => {
  clipboardInbox.edit(normal);
  clipboardInbox.add();
  const [entry] = clipboardInbox.getSnapshot().entries;
  assert.ok(entry);

  clipboardInbox.remove(entry.id);

  assert.equal(clipboardInbox.getSnapshot().entries.length, 0);
  assert.equal(clipboardInbox.getSnapshot().draft, '');
});

test('batch Vault saves retain raw clipboard references and mark only successful inbox rows', () => {
  let value: string | null = null;
  const storage = { getItem: () => value, setItem: (_key: string, raw: string) => { value = raw; } };
  const vault = new VaultStore(data, storage);
  clipboardInbox.edit(rare + '\n\n' + normal);
  const rows = draftEntries(clipboardInbox.getSnapshot().draft, []).map(row => reviewEntry(row, library));
  const result = vault.createMany(rows.map(row => ({ source: 'clipboard', label: row.parsed!.instance.name, snapshot: referenceSnapshot(row) })));
  assert.ok(result.ok);
  if (!result.ok) return;
  clipboardInbox.markSaved(rows);
  assert.equal(result.entries[0].snapshot.item.clipboardText, rows[0].raw);
  assert.ok(draftEntries(clipboardInbox.getSnapshot().draft, clipboardInbox.getSnapshot().savedDraft).every(row => row.saved));
  clipboardInbox.add();
  assert.equal(clipboardInbox.getSnapshot().entries.length, 2);
  assert.ok(clipboardInbox.getSnapshot().entries.every(row => row.saved));
  clipboardInbox.removeSaved();
  assert.equal(clipboardInbox.getSnapshot().entries.length, 0);
});
