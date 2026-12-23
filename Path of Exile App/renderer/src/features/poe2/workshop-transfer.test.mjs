import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  createEngine, createItem, eligibleMods, parseCatalog, rollModifier, SeededRng, validateItem,
} from '../../../../crafting-engine/poe2/engine.ts';
import { applyCorruption, corruptionPool, vaal } from '../../../../crafting-engine/poe2/corruption.ts';
import { applyInfuser, infuserNames } from '../../../../crafting-engine/poe2/infusers.ts';
import { AUGMENT_RULES } from '../../../../crafting-engine/poe2/augment-rules.ts';
import { socketCanonicalAugment } from '../../../../crafting-engine/poe2/augments.ts';
import { startWorkshop } from '../../../../crafting-engine/poe2/session.ts';
import { extraCraftRune, extraSuffixRune } from '../../../../crafting-engine/poe2/limits.ts';
import { previewRuneConversion } from '../../../../crafting-engine/poe2/augment-conversion.ts';
import { recover } from '../../../../crafting-engine/poe2/recover.ts';
import { craftedSnapshot, createDraft } from './item-editor/item-bridge.ts';
import { VaultStore } from './item-vault/store.ts';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const library = read('../../../public/poe2/items/items.json');
const catalog = parseCatalog(library);
const base = catalog.bases.find(row => row.itemClass === 'Bow' && row.modPool.length);
const engine = createEngine(catalog, base);
const data = {
  catalog,
  uniques: library.uniques,
  augments: read('../../../public/poe2/augments/index.json').entries,
};
const memoryStorage = () => {
  let value = null;
  return { getItem: () => value, setItem: (_key, next) => { value = next; } };
};

test('socket-corrupted bow saves and recovers with the existing augment intact', () => {
  const rule = Object.values(AUGMENT_RULES).find(row => row.targets.some(target => target.category === 'Bow'));
  let input = { ...createItem(base, 85, 'rare'), sockets: [null] };
  input = socketCanonicalAugment(input, 0, rule.id);
  let outcome;
  for (let seed = 1; seed < 100; seed++) {
    const result = applyCorruption(engine, input, vaal, new SeededRng(seed));
    if (result.ok && result.item.corruption?.outcome === 'socket') { outcome = result.item; break; }
  }
  assert.ok(outcome);
  assert.equal(validateItem(engine, outcome), null);
  const snapshot = craftedSnapshot(data, outcome);
  assert.equal(snapshot.status, 'structured');
  const recovered = recover(engine, snapshot.item);
  assert.deepEqual(recovered.sockets, outcome.sockets);
  assert.deepEqual(recovered.corruption, outcome.corruption);
  assert.deepEqual(recovered.special, outcome.special);
  const store = new VaultStore(data, memoryStorage());
  const saved = store.create(snapshot, 'crafted', 'Vaal Socket Bow');
  assert.equal(saved.ok, true);
  if (saved.ok) assert.deepEqual(store.entries[0]?.snapshot.raw?.corruption, outcome.corruption);
});

test('Vaal Infuser quality boundary and corruption state save and recover exactly', () => {
  const id = [...infuserNames].find(([, name]) => name === "Vaal Blacksmith's Infuser")?.[0];
  assert.ok(id);
  const input = { ...createItem(base, 85, 'rare'), quality: 20, qualityType: "Blacksmith's Whetstone" };
  let outcome;
  for (let seed = 1; seed < 20; seed++) {
    const result = applyInfuser(engine, input, id, new SeededRng(seed));
    if (result.ok) { outcome = result.item; break; }
  }
  assert.ok(outcome);
  assert.equal(validateItem(engine, outcome), null);
  const snapshot = craftedSnapshot(data, outcome);
  assert.equal(snapshot.status, 'structured');
  const recovered = recover(engine, snapshot.item);
  assert.equal(recovered.quality, outcome.quality);
  assert.deepEqual(recovered.infusion, outcome.infusion);
  assert.deepEqual(recovered.special, outcome.special);
  assert.equal(new VaultStore(data, memoryStorage()).create(snapshot, 'crafted', 'Vaal Infused Bow').ok, true);
});

test('Vaal replacement affix preserves its source identity and exact rolls', () => {
  const start = createItem(base, 85, 'rare');
  const ordinary = eligibleMods(engine, start)[0].mod;
  const input = { ...start, modifiers: [rollModifier(ordinary, new SeededRng(8))] };
  let outcome;
  for (let seed = 1; seed < 100; seed++) {
    const result = applyCorruption(engine, input, vaal, new SeededRng(seed));
    if (result.ok && result.item.corruption?.outcome === 'replaced') { outcome = result.item; break; }
  }
  assert.ok(outcome);
  assert.equal(validateItem(engine, outcome), null);
  const snapshot = craftedSnapshot(data, outcome);
  assert.equal(snapshot.status, 'structured');
  assert.ok(snapshot.raw?.modifiers.some(row => row.origin === 'corrupted' && row.sourceId === vaal));
  const recovered = recover(engine, snapshot.item);
  assert.deepEqual(recovered.modifiers, outcome.modifiers);
  assert.deepEqual(recovered.corruption, outcome.corruption);
  assert.equal(new VaultStore(data, memoryStorage()).create(snapshot, 'crafted', 'Vaal Replaced Bow').ok, true);
});

test('corruption enchantment remains a marked reference and is rejected by the vault', () => {
  const input = createItem(base, 85, 'rare');
  assert.ok(corruptionPool(input).length);
  let outcome;
  for (let seed = 1; seed < 100; seed++) {
    const result = applyCorruption(engine, input, vaal, new SeededRng(seed));
    if (result.ok && result.item.corruption?.outcome === 'enchantment') { outcome = result.item; break; }
  }
  assert.ok(outcome);
  const snapshot = craftedSnapshot(data, outcome);
  assert.equal(snapshot.status, 'reference');
  assert.equal((snapshot.item.corruption?.enchantments ?? []).length, 1);
  assert.match(snapshot.warnings.join(' '), /Corruption enchantments/);
  assert.equal(new VaultStore(data, memoryStorage()).create(snapshot, 'crafted', 'Enchanted Corruption').ok, false);
});

test('unsupported topology, sanctification and Perfect Flux states remain visible and blocked', () => {
  const markers = [
    { socketTopology: { augmentSockets: 0, jewelSockets: 1, changedBy: 'test-source' } },
    { sanctification: { sourceId: 'test-source', oddsModel: 'uniform-legal-sample', rolls: [] } },
    { perfectFlux: { sourceId: 'test-source', skillIds: ['test-skill'], level: 20 } },
  ];
  for (const [index, marker] of markers.entries()) {
    const snapshot = craftedSnapshot(data, { ...createItem(base, 85, 'rare'), ...marker });
    assert.equal(snapshot.status, 'reference');
    for (const [key, value] of Object.entries(marker)) assert.deepEqual(snapshot.item[key], value);
    assert.equal(new VaultStore(data, memoryStorage()).create(snapshot, 'crafted', `Blocked ${index}`).ok, false);
  }
});

test('native jewellery sockets retain the correct armour effect through exact drafts and Vault reloads', () => {
  const rune = Object.values(AUGMENT_RULES).find(row => row.name === 'Carved Tenacity');
  for (const [name, slot, effect] of [
    ['Grasping Ring', 'Gloves', /reduced Life Regeneration/],
    ['Corona Amulet', 'Helmet', /no Critical Damage Bonus/],
    ['Stalking Belt', 'Boots', /unaffected by Slows/],
  ]) {
    const target = catalog.bases.find(row => row.name === name);
    const e = createEngine(catalog, target);
    assert.deepEqual(createDraft(data, target.id, 85).sockets, [null]);
    const item = socketCanonicalAugment(createItem(target, 85, 'rare'), 0, rune.id);
    assert.equal(validateItem(e, item), null);
    assert.equal(item.sockets[0].effects.length, 1);
    assert.match(item.sockets[0].effects[0], effect);
    assert.deepEqual(item.sockets[0].effects, rune.targets.find(row => row.category === slot).effects);
    const snapshot = craftedSnapshot(data, item);
    assert.equal(snapshot.status, 'structured', snapshot.warnings.join(' '));
    const storage = memoryStorage();
    const saved = new VaultStore(data, storage).create(snapshot, 'crafted', name);
    assert.equal(saved.ok, true, saved.error);
    const vault = new VaultStore(data, storage);
    const recovered = recover(e, vault.entries[0].snapshot.item);
    assert.equal(recovered.base.id, target.id);
    assert.equal(recovered.base.itemClass, target.itemClass);
    assert.deepEqual(recovered.sockets, item.sockets);
    assert.ok(validateItem(e, { ...recovered, sockets: [] }));
  }
});


function engineFor(name) {
  return createEngine(catalog, catalog.bases.find(row => row.name === name));
}

function checkRoundTrip(e, item) {
  assert.equal(validateItem(e, item), null);
  const snapshot = craftedSnapshot(data, item);
  assert.equal(snapshot.status, 'structured', snapshot.warnings.join(' '));
  const storage = memoryStorage();
  const saved = new VaultStore(data, storage).create(snapshot, 'crafted', item.base.name);
  assert.equal(saved.ok, true, saved.error);
  const loaded = new VaultStore(data, storage);
  assert.equal(loaded.status, 'durable', loaded.warning);
  const restored = recover(e, loaded.entries[0].snapshot.item);
  assert.equal(validateItem(e, restored), null);
  for (const key of ['sockets','modifiers','fracturedId','craftedId','retainedCrafts','special','quality','qualityType'])
    assert.deepEqual(restored[key] ?? (key === 'quality' ? 0 : key === 'qualityType' ? '' : undefined),
      item[key] ?? (key === 'quality' ? 0 : key === 'qualityType' ? '' : undefined), key);
  return snapshot.item;
}

test('an equipped catalyst copy preserves the raw integer even outside its printed tier', () => {
  const e = engineFor('Iron Ring');
  const item = { ...createItem(e.base, 85, 'rare'), quality: 20, qualityType: 'Flesh Catalyst',
    modifiers: [{ id: 'IncreasedLife8', values: { base_maximum_life: 139 } }] };
  const equipped = checkRoundTrip(e, item);
  assert.equal(equipped.explicit[0].stats[0].min, 166);
  assert.equal(equipped.explicit[0].text, '+166 to maximum Life');
  assert.equal(equipped.rawExplicitRolls[0].values.base_maximum_life, 139);
  const legacy = structuredClone(equipped);
  delete legacy.rawExplicitRolls;
  delete legacy.rawImplicitRolls;
  assert.deepEqual(recover(e, legacy).modifiers, item.modifiers);
  legacy.explicit[0].stats[0].min = legacy.explicit[0].stats[0].max = 161;
  assert.throws(() => recover(e, legacy), /unresolved/);
  equipped.rawExplicitRolls[0].values.base_maximum_life--;
  assert.throws(() => recover(e, equipped), /unresolved/);
});

test('a fourth suffix and two separate craft origins survive the Vault and equipment bridge', () => {
  const armor = engineFor('Rusted Cuirass');
  const chest = startWorkshop(armor, 85, 0, 'rare');
  assert.ok(chest.apply('artificer').ok);
  chest.socket(extraSuffixRune, 0);
  for (let i = 0; i < 3; i++) assert.ok(chest.apply('exalted').ok);
  assert.equal(chest.item.modifiers.length, 7);
  const saved = checkRoundTrip(armor, chest.item);
  assert.throws(() => recover(armor, { ...saved, sockets: [null] }));

  const weapon = engineFor('Broadsword');
  const sword = startWorkshop(weapon, 85, 0, 'rare');
  assert.ok(sword.apply('artificer').ok);
  sword.socket(extraCraftRune, 0);
  assert.ok(sword.apply('Perfect Essence of Haste').ok);
  sword.toggleOmen('Omen of Sinistral Crystallisation');
  assert.ok(sword.apply('Celestial Alloy').ok);
  const equipped = checkRoundTrip(weapon, sword.item);
  assert.equal(equipped.explicit.filter(row => row.crafted).length, 2);
  assert.throws(() => recover(weapon, { ...equipped, sockets: [null] }));
  sword.socket('Metadata/Items/SoulCores/RuneCold', 0);
  const retained = checkRoundTrip(weapon, sword.item);
  assert.throws(() => recover(weapon, { ...retained, retainedCrafts: [...retained.retainedCrafts].reverse() }));
});

test('a bound Aldur conversion recovers both rolls and rejects an invented source stat', () => {
  const target = catalog.bases.find(row => row.itemClass === 'Wand');
  const e = createEngine(catalog, target);
  const input = { ...createItem(target, 85, 'rare'), sockets: [null],
    modifiers: [{ id: 'SpellDamageGainedAsFire1', instanceId: 'natural-1', origin: 'natural',
      values: { 'non_skill_base_all_damage_%_to_gain_as_fire': 14 } }] };
  const converted = previewRuneConversion(e, input, 'Metadata/Items/SoulCores/RuneConvertLightning', 0);
  assert.ok(converted.ok, converted.reason);
  const result = checkRoundTrip(e, converted.item);
  assert.deepEqual(result.explicit[0].convertedFrom, input.modifiers[0]);
  result.explicit[0].convertedFrom.values.invented = 5;
  assert.throws(() => recover(e, result));
});


test('v1 Vault records from 003d160d open without changing the archive or a neighbouring item', () => {
  const archive = read('../../../../crafting-engine/test/fixtures-poe2-vault-003d160d.json');
  const storage = memoryStorage();
  storage.setItem('vault', JSON.stringify(archive));
  const vault = new VaultStore(data, storage);
  assert.equal(vault.status, 'durable', vault.warning);
  assert.deepEqual(JSON.parse(storage.getItem()), archive);
  assert.deepEqual(JSON.parse(vault.export()), archive);
  for (const { snapshot } of vault.entries) {
    const e = createEngine(catalog, catalog.bases.find(row => row.id === snapshot.raw.baseId));
    const copy = recover(e, snapshot.item);
    assert.equal(validateItem(e, copy), null);
    assert.deepEqual(copy.modifiers, snapshot.raw.modifiers);
    assert.deepEqual(copy.implicitRolls, snapshot.raw.implicitRolls);
  }
  const example = name => vault.entries.find(row => row.label === name);
  assert.equal(example('Iron Ring').snapshot.item.explicit[0].text, '+166 to maximum Life');
  assert.deepEqual(example('Grasping Ring').snapshot.raw.sockets, [null]);
  assert.deepEqual(example('Kalguuran Forgehammer').snapshot.raw.sockets, [null,null,null]);
  assert.match(example('Vampiric Longsword').snapshot.item.implicit[0].text, /Leeches 8%/);
  const first = vault.entries[0];
  assert.ok(vault.update(first.id, first.updatedAt, { favorite: true }).ok);
  assert.deepEqual(JSON.parse(storage.getItem()).entries.map(row => row.snapshot),
    archive.entries.map(row => row.snapshot));
  archive.entries[0].snapshot.item.implicit[0].text = 'Unresolved · wrong line';
  storage.setItem('vault', JSON.stringify(archive));
  assert.equal(new VaultStore(data, storage).status, 'conflict');
  assert.deepEqual(JSON.parse(storage.getItem()), archive);
});


test('belt Charm Slots survive Vault, equipment and raw recovery without adding rolls to old saves', () => {
  const e = engineFor('Rawhide Belt');
  for (const [level, seed, count] of [[29, 0, 1], [30, 0, 2], [60, 3, 1], [85, 1, 2]]) {
    const { item } = startWorkshop(e, level, seed, 'rare');
    const equipped = checkRoundTrip(e, item);
    const slot = equipped.implicit.at(-1);
    assert.equal(slot.text, 'Has ' + count + ' Charm Slot' + (count === 1 ? '' : 's'));
    assert.deepEqual(recover(e, equipped).implicitRolls, item.implicitRolls);
    const forged = structuredClone(equipped);
    forged.implicit.at(-1).stats[0].min = forged.implicit.at(-1).stats[0].max = 3;
    forged.rawImplicitRolls.at(-1).values.local_charm_slots = 3;
    assert.throws(() => recover(e, forged));
    const old = { ...item, implicitRolls: item.implicitRolls.slice(0, -1) };
    assert.deepEqual(recover(e, checkRoundTrip(e, old)).implicitRolls, old.implicitRolls);
  }
});
