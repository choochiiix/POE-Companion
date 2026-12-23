import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  abyssTrigger, abyssPlan, boneNames, validatePending, chooseAbyss,
  beginAbyss, revealAbyss, rerollAbyss, eligibleAbyssMods,
} from '../poe2/abyss.ts';
import { abyssRecords } from '../poe2/abyss-mods.ts';
import { previewWorkshop } from '../poe2/workshop.ts';
import { currencyEvidence } from '../poe2/support.ts';
import {
  SeededRng, affixCount, applyCurrency, createEngine, createItem, definition, parseCatalog,
  validateItem, withWorkshopTargets, type ApplyResult, type Item,
} from '../poe2/engine.ts';

const catalog = withWorkshopTargets(
  parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8'))),
  JSON.parse(readFileSync('renderer/public/poe2/crafting/targets.json', 'utf8')),
);
const belt = catalog.bases.find(b => b.name === 'Rawhide Belt')!;
const engine = createEngine(catalog, belt);
const bone = 'AbyssalBenchTicketJewellery';
const echo = 'Omen of Abyssal Echoes';
const dextral = 'Omen of Dextral Necromancy';
const liege = 'Omen of the Liege';
const must = (result: ApplyResult): Item => {
  assert.ok(result.ok, result.ok ? '' : result.reason);
  assert.equal(validateItem(engine, result.item), null);
  return result.item;
};
const rare = (seed = 77) => must(applyCurrency(engine, createItem(belt, 85), 'alchemy', new SeededRng(seed)));

test('bone identities and ordered spawn weights keep 21 belt records separate from breach and natural rolls', () => {
  assert.equal(boneNames.get('AbyssalBenchTicketWeapon'), 'Preserved Jawbone');
  assert.equal(boneNames.get('AbyssalBenchTicketArmourHigh'), 'Ancient Rib');
  assert.equal(boneNames.size, 12);
  assert.equal(abyssTrigger(echo), 'reveal');
  assert.equal(abyssTrigger('Omen of Light'), 'annulment');
  assert.equal(abyssTrigger(liege), 'bone');
  assert.equal(abyssRecords.length, 470);
  const rows = (id: string, level: number) => (['prefix', 'suffix'] as const)
    .flatMap(side => eligibleAbyssMods(engine, createItem(belt, level, 'rare'), side, id))
    .filter(m => m.domain === 'desecrated');
  const ordinary = rows(bone, 85);
  assert.equal(ordinary.length, 21);
  assert.equal(rows(bone, 64).length, 0);
  assert.equal(rows(bone + 'Low', 65).length, 0);
  assert.ok(ordinary.every(m => m.spawnWeights.some(w => w.tag === 'belt' && w.weight === 1)));
  assert.ok(ordinary.every(m => !engine.mods.includes(m)));
  assert.ok(rows('AbyssalBenchTicketBreach', 85).some(m => m.id.startsWith('GenesisTreeBelt')));
  assert.ok(!rows('AbyssalBenchTicketBreach', 85).some(m => /GenesisTree(Amulet|Ring)/.test(m.id)));
});

test('Waystone Desecration surfaces disputed eligibility while equipment bones remain unaffected', () => {
  const waystone = catalog.bases.find(b => b.name === 'Waystone (Tier 1)')!;
  const mapEngine = createEngine(catalog, waystone);
  const waystoneResult = applyCurrency(mapEngine, createItem(waystone, 85), 'alchemy', new SeededRng(42));
  assert.ok(waystoneResult.ok);
  const rareWaystone = waystoneResult.item;
  const preview = previewWorkshop(mapEngine, rareWaystone, 'Preserved Vertebrae');
  assert.equal(preview.reason, null);
  assert.match(preview.risk ?? '', /eligibility.*unresolved/i);
  assert.match(preview.assumption ?? '', /disputed/i);
  assert.equal(currencyEvidence('Metadata/Items/Currency/AbyssalBenchTicketWaystone')?.status, 'partial');
  assert.equal(currencyEvidence('Metadata/Items/Currency/AbyssalBenchTicketJewellery')?.status, 'simulated');
  const beltPreview = previewWorkshop(engine, rare(42), 'Preserved Vertebrae');
  assert.equal(beltPreview.risk, undefined);
  assert.equal(beltPreview.assumption, 'Uniform legal side or removal, then uniform eligible IDs without conflicting families. Actual Well odds are unknown.');
});

test('a real rare belt keeps its open affix, offers three legal sides, consumes one Echo and rejects forged choices', () => {
  const rng = new SeededRng(14);
  const base = [rare(17), rare(9621), rare(110818), rare(325), rare(42), rare(701)].find(r => affixCount(engine, r, 'suffix') < 3)!;
  const begun = must(beginAbyss(engine, base, bone, rng, [liege, dextral]));
  assert.equal(begun.pending?.lockedSide, 'suffix');
  assert.deepEqual(begun.modifiers, base.modifiers);
  assert.equal(affixCount(engine, begun, 'suffix'), affixCount(engine, base, 'suffix') + 1);
  const revealed = must(revealAbyss(engine, begun, rng, [echo]));
  const first = revealed.pending!.options;
  assert.equal(first.length, 3);
  assert.ok(first.every(o => definition(engine, o.modId).affixType === 'suffix'));
  assert.ok(first.some(o => definition(engine, o.modId).tags.includes('amanamu_mod')));
  assert.ok(!revealAbyss(engine, revealed, rng).ok);
  const wrongSide = { ...revealed, pending: { ...revealed.pending!, lockedSide: 'prefix' as const } };
  assert.ok(validatePending(engine, wrongSide));
  const badValues = { ...first[0]!, values: {} };
  assert.ok(validateItem(engine, { ...revealed, pending: { ...revealed.pending!, options: [badValues, ...first.slice(1)] } }));
  const rolled = must(rerollAbyss(engine, revealed, rng));
  assert.ok(!rerollAbyss(engine, rolled, rng).ok);
  assert.ok(!chooseAbyss(engine, rolled, first[0]!.id).ok);
  assert.ok(!chooseAbyss(engine, rolled, 'forged').ok);
  const selected = rolled.pending!.options[1]!;
  const chosen = must(chooseAbyss(engine, rolled, selected.id));
  assert.equal(chosen.pending, undefined);
  assert.equal(chosen.modifiers.at(-1)!.id, selected.modId);
  assert.equal(chosen.modifiers.at(-1)!.origin, 'desecrated');
  assert.equal(chosen.modifiers.at(-1)!.sourceId, 'Metadata/Items/Currency/' + bone);
  assert.deepEqual(chosen.modifiers.at(-1)!.values, selected.values);
  assert.ok(!chooseAbyss(engine, chosen, selected.id).ok);
  assert.ok(!beginAbyss(engine, chosen, bone, rng).ok);
  const noEcho = must(revealAbyss(engine, begun, rng));
  assert.ok(!rerollAbyss(engine, noEcho, rng).ok);
});

test('a full belt removes only an unlocked instance and reserves exactly the removed side', () => {
  const rng = new SeededRng(907);
  let full = rare();
  for (let i = 0; i < 2; i++) full = must(applyCurrency(engine, full, 'exalted', rng));
  const locked = { ...full, fracturedId: full.modifiers[0]!.id };
  const plan = abyssPlan(engine, locked, bone);
  assert.equal(plan.branches.length, 5);
  for (const row of plan.branches) {
    assert.notEqual(row.removed!.id, locked.fracturedId);
    assert.equal(row.side, definition(engine, row.removed!.id).affixType);
  }
  const begun = must(beginAbyss(engine, locked, bone, rng));
  assert.equal(begun.modifiers.length, 5);
  assert.ok(begun.modifiers.includes(locked.modifiers[0]!));
  assert.equal(affixCount(engine, begun, 'suffix'), 3);
  assert.equal(affixCount(engine, begun, 'prefix'), 3);
});

test('refuses wrong target, conflicting Omens, malformed queue, low-level Lich and forged rarity', () => {
  const rng = new SeededRng(99);
  for (const wrong of ['AbyssalBenchTicketArmour', 'AbyssalBenchTicketWeapon', bone + 'Low'])
    assert.ok(!beginAbyss(engine, rare(), wrong, rng).ok);
  assert.ok(!beginAbyss(engine, createItem(belt, 90), 'AbyssalBenchTicketBreach', rng).ok);
  assert.ok(!beginAbyss(engine, rare(), bone, rng, [liege, 'Omen of the Sovereign']).ok);
  assert.ok(!beginAbyss(engine, createItem(belt, 64, 'rare'), bone, rng, [liege]).ok);
  assert.ok(!beginAbyss(engine, rare(), bone, rng, [dextral, 'Omen of Sinistral Necromancy']).ok);
  const started = must(beginAbyss(engine, rare(), bone, rng));
  assert.ok(validateItem(engine, { ...started, pending: { ...started.pending!, remainingSides: [] } }));
});

test('Putrefaction reserves both sides and reveals five ordinary choices after preserving a fracture', () => {
  const rng = new SeededRng(142);
  const start = rare();
  const locked = { ...start, fracturedId: start.modifiers[0]!.id };
  let item = must(beginAbyss(engine, locked, bone, rng, ['Omen of Putrefaction']));
  assert.equal(item.modifiers.length, 1);
  assert.equal(item.special?.corrupted, true);
  for (let i = 0; i < 5; i++) {
    assert.equal(item.pending?.remainingSides?.length, 4 - i);
    item = must(revealAbyss(engine, item, rng));
    assert.ok(item.pending!.options.every(o => engine.mods.some(m => m.id === o.modId)));
    item = must(chooseAbyss(engine, item, item.pending!.options[1]!.id));
  }
  assert.equal(item.pending, undefined);
  assert.equal(item.modifiers.length, 6);
  assert.equal(item.modifiers[0], locked.modifiers[0]);
  assert.ok(!applyCurrency(engine, item, 'annulment', rng).ok);
});
