import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, eligibleMods, parseCatalog, SeededRng, validateItem }
  from '../../crafting-engine/poe2/engine.ts';
import { startWorkshop } from '../../crafting-engine/poe2/session.ts';
import { actionIdentity, choose, reroll, reveal } from '../../crafting-engine/poe2/workshop.ts';
import { milestoneArt } from '../../scripts/poe2-workshop-art-scope.mjs';
import { assertPool } from '../../scripts/poe2-workshop-pools.mjs';
import { assertArtwork, assertIdentities, assertProtected, assertRestored, costDeltaMatches }
  from '../../scripts/poe2-workshop-guards.mjs';

// Mutate isolated data only. Each control first checks the corresponding unmodified case.
const read = file => JSON.parse(readFileSync(new URL('../../' + file, import.meta.url)));
const catalog = parseCatalog(read('renderer/public/poe2/items/items.json'));
const belt = catalog.bases.find(base => base.name === 'Rawhide Belt');
const engine = createEngine(catalog, belt);
const rare = () => startWorkshop(engine, 85, 42, 'rare');
const bone = 'Preserved Collarbone';
const echoes = 'Omen of Abyssal Echoes';
function revealed(armed) {
  const s = rare();
  if (armed) s.toggleOmen(echoes);
  assert.ok(s.apply(bone).ok);
  assert.ok(s.apply(reveal).ok);
  assert.equal(s.item.pending.options.length, 3);
  assert.equal(validateItem(engine, s.item), null);
  return s;
}

test('pool oracle rejects a leaked Bloodforged modifier and detects vanished candidates', () => {
  const actual = eligibleMods(engine, createItem(belt, 85, 'magic'));
  const expected = new Set(belt.modPoolLinks.filter(r => r.requiredItemLevel <= 85).map(r => r.id));
  assertPool(expected, actual, 'belt');
  const exclusive = engine.byId.get('ConquerorsBeltAdditionalCharmSlot1');
  assert.equal(exclusive.domain, 'conquerors');
  assert.throws(() => assertPool(expected, [...actual, { mod: exclusive }], 'belt'), /leaked modifier/);
  assert.throws(() => assertPool(expected, actual.slice(1), 'belt'), /missing modifier/);
});

test('wrong Life tier on a level 64 belt fails both source and state checks', () => {
  const item = { ...createItem(belt, 65, 'magic'),
    modifiers: [{ id: 'IncreasedLife10', values: { base_maximum_life: 160 } }] };
  assert.equal(validateItem(engine, item), null);
  assert.match(validateItem(engine, { ...item, itemLevel: 64 }), /cannot roll/);
  const expected = new Set(belt.modPoolLinks.filter(row => row.requiredItemLevel <= 64).map(row => row.id));
  const wrong = eligibleMods(engine, createItem(belt, 65, 'magic'));
  assert.throws(() => assertPool(expected, wrong, '64'), /leaked modifier/);
});

test('different tiers from the same modifier family conflict', () => {
  const life = (n, value) => ({ id: 'IncreasedLife' + n, values: { base_maximum_life: value } });
  const item = { ...createItem(belt, 85, 'rare'), modifiers: [life(10, 179)] };
  assert.equal(validateItem(engine, item), null);
  assert.match(validateItem(engine, { ...item, modifiers: [...item.modifiers, life(9, 140)] }), /conflicting/);
});

test('an illegal equipment socket cannot be imported on a belt', () => {
  const item = rare().item;
  assert.equal(validateItem(engine, item), null);
  assert.match(validateItem(engine, { ...item, sockets: [null] }), /socket count/);
});

test('an ID cannot borrow another source name and empty or duplicate evidence cannot pass', () => {
  const rows = read('renderer/public/poe2/currency/catalog.json').currencies.slice(0, 2);
  assertIdentities(rows, rows, 'currency');
  assert.throws(() => assertIdentities(rows, [{ ...rows[0], name: rows[1].name }, rows[1]], 'currency'),
    /Mismatched source/);
  assert.throws(() => assertIdentities(rows, [], 'currency'), /Empty/);
  assert.throws(() => assertIdentities(rows, [rows[0], rows[0]], 'currency'), /duplicate/);
});

test('missing, damaged and wrong-identity artwork fail the completeness gate', () => {
  const asset = read('docs/POE2-WORKSHOP-ART.json').entries.find(row => row.status === 'verified');
  assertArtwork(asset);
  assert.throws(() => assertArtwork({ ...asset, icon: null }), /Missing/);
  assert.throws(() => assertArtwork({ ...asset, dimensions: [0, 1] }), /Undecodable/);
  assert.throws(() => assertArtwork({ ...asset, sha256: '0'.repeat(64) }), /Mismatched/);
});

test('Well rejects a changed reveal side and preserves its locked offer', () => {
  const { item } = revealed(false);
  const pending = item.pending;
  const options = pending.options.map((option, i) =>
    i ? option : { ...option, side: option.side === 'prefix' ? 'suffix' : 'prefix' });
  assert.match(validateItem(engine, { ...item, pending: { ...pending, options } }), /side/);
  assert.equal(validateItem(engine, item), null);
});

test('stale, free and second Echoes attempts cannot change RNG, costs or choices', () => {
  const free = revealed(false);
  const start = free.checkpoint();
  assert.equal(free.apply(reroll).ok, false);
  assertRestored(start, free.checkpoint());
  const s = revealed(true);
  const stale = s.item.pending.options[0].id;
  const paid = [actionIdentity(bone), actionIdentity(echoes)];
  assert.ok(costDeltaMatches({}, s.spentById, paid));
  assert.equal(costDeltaMatches({}, free.spentById, paid), false);
  assert.ok(s.apply(reroll).ok);
  const after = s.checkpoint();
  assert.equal(s.apply(choose, stale).ok, false);
  assert.equal(s.apply(reroll).ok, false);
  assertRestored(after, s.checkpoint());
  assert.ok(costDeltaMatches({}, s.spentById, paid));
});

test('removing the locked row and clearing the fracture marker cannot hide lost protection', () => {
  const s = rare();
  assert.ok(s.apply('Fracturing Orb').ok);
  const item = s.item;
  assert.ok(s.apply('chaos').ok);
  assertProtected(item, s.item);
  const lost = { ...s.item, modifiers: s.item.modifiers.filter(row => row.id !== item.fracturedId) };
  assert.throws(() => assertProtected(item, lost), /fractured affix/);
  assert.throws(() => assertProtected(item, { ...lost, fracturedId: undefined }), /fracture lock/);
});

test('an inconsistent RNG restoration fails even with identical item and spending', () => {
  const s = rare();
  const start = s.checkpoint();
  assert.ok(s.apply('exalted').ok);
  assert.ok(s.undo());
  assertRestored(start, s.checkpoint());
  assert.throws(() => assertRestored(start, { ...s.checkpoint(), rng: new SeededRng(42) }), /RNG/);
});

test('only the 35 named absent images are outside the milestone, never broken or substituted art', () => {
  const first = {id:'Metadata/Items/Currency/ConquerorsReforgeArmour', name:'Incurable Hide',
    status:'missing', icon:null};
  const core = {id:'Metadata/Items/SoulCores/SoulCoreVision', name:'Soul Core of Vizoma',
    status:'missing', icon:null};
  const next = { ...first, id: first.id + '2' };
  const existing = { ...core, status:'invalid', icon:'/poe2/augments/art/broken.webp' };
  assert.deepEqual(milestoneArt([first, core, next, existing]), {
    required:2, verified:0, missing:[next.id], invalid:[core.id],
  });
  assert.equal(milestoneArt([{...first, name:'A different currency'}]).required,1);
  assert.equal(milestoneArt([{...existing, status:'verified'}]).verified,1);
  const art = read('docs/POE2-WORKSHOP-ART.json');
  assert.equal(art.entries.length - milestoneArt(art.entries).required,
    art.entries.filter(row => row.status === 'missing').length);
});
