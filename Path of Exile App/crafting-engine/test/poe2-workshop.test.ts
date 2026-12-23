import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { createEngine, createItem, CURRENCIES, parseCatalog, SeededRng, affixCount } from '../poe2/engine.ts';
import { CraftSession } from '../poe2/session.ts';
import { fracture, workshopReason, omenTargets } from '../poe2/workshop.ts';
import { essenceNames, isRareEssence } from '../poe2/essences.ts';
import { qualityNames } from '../poe2/quality.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json','utf8')));
const currencies = JSON.parse(readFileSync('renderer/public/poe2/currency/catalog.json','utf8')).currencies as { id: string; name: string; icon: string | null; artReason?: string }[];
const bow = catalog.bases.find(row => row.itemClass === 'Bow')!;
const engine = createEngine(catalog, bow);
const fresh = () => new CraftSession(engine, createItem(bow, 85), new SeededRng(42));

test('catalog preserves every original artwork, flags evidence gaps and includes all operations', () => {
  const names = new Set(currencies.map(row => row.name));
  const baseline = JSON.parse(readFileSync('crafting-engine/test/fixtures-poe2-workshop-003d160d.json', 'utf8'));
  assert.equal(new Set(currencies.map(c => c.id)).size, currencies.length);
  for (const id of baseline.currencies) assert.ok(currencies.find(c => c.id === id)?.icon, id);
  for (const row of currencies) {
    if (!row.icon) assert.match(row.artReason ?? '', /distribution|license|permission/i);
    else assert.ok(existsSync('renderer/public' + row.icon), row.name);
  }
  for (const name of [...CURRENCIES.map(row => row.name), ...essenceNames, ...qualityNames, fracture, ...omenTargets.keys()])
    assert.ok(names.has(name), name);
});

test('Omen waits for a compatible orb and is consumed and undone atomically', () => {
  const session = fresh();
  const omen = 'Omen of Sinistral Coronation';
  session.toggleOmen(omen);
  assert.equal(session.apply('regal').ok, false);
  assert.ok(session.apply('transmutation').ok);
  const before = affixCount(engine, session.item, 'prefix');
  assert.equal(session.activeOmen, omen);
  assert.ok(session.apply('perfect-regal').ok);
  assert.equal(affixCount(engine, session.item, 'prefix'), before + 1);
  const after = session.item;
  assert.equal(session.spent[omen], 1);
  assert.equal(session.activeOmen, undefined);
  session.undo();
  assert.equal(session.spent[omen], undefined);
  assert.equal(session.activeOmen, omen);
  session.apply('perfect-regal');
  assert.deepEqual(session.item, after);
});

test('forks retain exact item, RNG, and Omen state without sharing later changes', () => {
  const parent = fresh();
  parent.apply('transmutation');
  parent.toggleOmen('Omen of Sinistral Coronation');
  const child = parent.fork();
  assert.notEqual(child.item, parent.item);
  assert.deepEqual(child.item, parent.item);
  assert.equal(child.activeOmen, parent.activeOmen);
  const parentResult = parent.apply('perfect-regal');
  const childResult = child.apply('perfect-regal');
  assert.deepEqual(childResult, parentResult);
  assert.equal(parent.undo(), true);
  assert.equal(parent.activeOmen, 'Omen of Sinistral Coronation');
  assert.equal(child.history.length, 2);
  const earlier = child.fork(1);
  assert.equal(earlier.activeOmen, 'Omen of Sinistral Coronation');
  assert.equal(earlier.history.length, 1);
});

test('directional alchemy, double rolls, fractures and protected removal', () => {
  const session = fresh();
  session.toggleOmen('Omen of Dextral Alchemy');
  assert.ok(session.apply('alchemy').ok);
  assert.equal(affixCount(engine, session.item, 'suffix'), 3);
  assert.ok(session.apply(fracture).ok);
  const locked = session.item.modifiers.find(row => row.id === session.item.fracturedId)!;
  assert.ok(locked);
  assert.equal(session.apply(fracture).ok, false);
  session.toggleOmen('Omen of Greater Exaltation');
  assert.ok(session.apply('exalted').ok);
  assert.equal(session.item.modifiers.length, 6);
  session.toggleOmen('Omen of Greater Annulment');
  assert.ok(session.apply('annulment').ok);
  assert.equal(session.item.modifiers.length, 4);
  for (const id of ['divine','chaos','annulment','annulment','annulment']) session.apply(id);
  assert.deepEqual(session.item.modifiers, [locked]);
});

test('every listed essence has a legal high-level base in the real catalog', () => {
  const remaining = new Set(essenceNames);
  const seen = new Set<string>();
  for (const base of catalog.bases) {
    if (!remaining.size) break;
    const key = base.itemClass + base.tags.join('|');
    if (!base.modPool.length || seen.has(key)) continue;
    seen.add(key);
    const local = createEngine(catalog, base);
    const prepared = new CraftSession(local, createItem(base, 85), new SeededRng(326));
    if (!prepared.apply('transmutation').ok) continue;
    const magic = prepared.item;
    const rare = prepared.apply('regal').ok ? prepared.item : undefined;
    for (const name of remaining) {
      const target = isRareEssence(name) ? rare : magic;
      if (!target) continue;
      if (!workshopReason(local, target, name)) {
        const craft = new CraftSession(local, target, new SeededRng(21));
        const outcome = craft.apply(name);
        assert.ok(outcome.ok, name + (outcome.ok ? '' : ' ' + outcome.reason));
        assert.equal(craft.item.rarity, 'rare');
        assert.ok(craft.item.craftedId);
        remaining.delete(name);
      }
    }
  }
  assert.deepEqual([...remaining], []);
});

test('Blessed reroll targets implicit ranges, keeping explicit rolls and RNG replay', () => {
  const base = catalog.bases.find(row => row.itemClass === 'Ring' &&
    row.implicit.some(line => line.stats.some(stat => stat.max! > stat.min!)))!;
  const local = createEngine(catalog, base);
  const session = new CraftSession(local, createItem(base, 85), new SeededRng(99));
  assert.ok(session.apply('alchemy').ok);
  const before = session.item;
  session.toggleOmen('Omen of the Blessed');
  assert.ok(session.apply('divine').ok);
  assert.deepEqual(session.item.modifiers, before.modifiers);
  assert.notEqual(session.item.implicitRolls, before.implicitRolls);
  const after = session.item;
  assert.ok(session.undo());
  assert.equal(session.item, before);
  assert.ok(session.apply('divine').ok);
  assert.deepEqual(session.item, after);
});

test('Whittling removes the lowest modifier and Greater Annulment rejects a single affix', () => {
  const session = fresh();
  session.apply('transmutation');
  session.toggleOmen('Omen of Greater Annulment');
  assert.equal(session.apply('annulment').ok, false);
  assert.equal(session.history.length, 1);
  session.apply('regal');
  session.apply('exalted');
  const before = session.item.modifiers;
  const level = (id: string) => engine.requiredItemLevelById.get(id) ?? 0;
  const minimum = Math.min(...before.map(row => level(row.id)));
  session.toggleOmen('Omen of Whittling');
  assert.ok(session.apply('chaos').ok);
  const removed = before.filter(row => !session.item.modifiers.includes(row));
  assert.equal(removed.length, 1);
  assert.equal(level(removed[0]!.id), minimum);
});

test('real jewel mod pools roll two of each affix and accept refined catalysts', () => {
  for (const base of catalog.bases.filter(row => row.itemClass === 'Jewel')) {
    const local = createEngine(catalog, base);
    const craft = new CraftSession(local, createItem(base, 85), new SeededRng(123));
    assert.ok(craft.apply('alchemy').ok, base.name);
    assert.equal(affixCount(local, craft.item, 'prefix'), 2);
    assert.equal(affixCount(local, craft.item, 'suffix'), 2);
    assert.equal(craft.apply('exalted').ok, false);
    assert.ok(craft.apply('Refined Flesh Catalyst').ok);
    assert.equal(craft.item.quality, 1);
  }
});
