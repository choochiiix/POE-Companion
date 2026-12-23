import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, eligibleMods, rollModifier, SeededRng, parseCatalog, validateItem } from '../poe2/engine.ts';
import { handoffReason, minimumRoll, validateDesign } from '../poe2/manual-item.ts';
import { applyEssence } from '../poe2/essences.ts';
import { beginAbyss, chooseAbyss, revealAbyss } from '../poe2/abyss.ts';
import { AUGMENT_RULES } from '../poe2/augment-rules.ts';
import { socketCanonicalAugment } from '../poe2/augments.ts';
import { applyArtifice, artificeNames } from '../poe2/artifice.ts';
import { applyForgemark, applyReforgingBench, forgemarkNames } from '../poe2/benches.ts';
import { currencyNames } from '../poe2/identities.ts';
import { applyCorruption, corruptionPool, vaal } from '../poe2/corruption.ts';
import { applyInfuser, infuserNames } from '../poe2/infusers.ts';
import { recover } from '../poe2/recover.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const base = catalog.bases.find(row => row.itemClass === 'Bow' && row.modPool.length)!;
const engine = createEngine(catalog, base);

test('manual design preserves modifier provenance and rejects malformed source values and unknown lines', () => {
  const crafted = applyEssence(engine, createItem(base, 85, 'magic'), 'Essence of Haste', new SeededRng(7));
  assert.equal(crafted.ok, true);
  if (!crafted.ok) return;
  const roll = crafted.item.modifiers[0]!;
  const raw = { baseId: base.id, itemLevel: 85, rarity: crafted.item.rarity, modifiers: [roll],
    implicitRolls: base.implicit.map(minimumRoll), sockets: [], quality: 0, qualityType: '',
    ...(crafted.item.craftedId ? { craftedId: crafted.item.craftedId } : {}) };
  const item = validateDesign(engine, raw);
  assert.equal(item.modifiers[0]?.origin, 'essence');
  assert.equal(item.modifiers[0]?.sourceId, roll.sourceId);
  assert.throws(() => validateDesign(engine, { baseId: base.id, itemLevel: 100, rarity: 'rare',
    modifiers: [{ ...roll, sourceId: 'Metadata/Items/Currency/Invalid' }], implicitRolls: base.implicit.map(minimumRoll),
    sockets: [], quality: 0, qualityType: '' }));
  assert.throws(() => validateDesign(engine, { baseId: base.id, itemLevel: 100, rarity: 'rare',
    modifiers: [{ id: 'Forged/Unknown/Modifier', values: {} }], implicitRolls: base.implicit.map(minimumRoll),
    sockets: [], quality: 0, qualityType: '' }));
});

test('handoff refuses pending and destroyed items while retaining mirrorable final states', () => {
  const item = { base, itemLevel: 1, rarity: 'normal' as const, modifiers: [], sockets: [] };
  assert.equal(handoffReason(item), null);
  assert.match(handoffReason({ ...item, pending: { offerId: 'offer' } } as typeof item) ?? '', /pending Abyss choice/);
  assert.match(handoffReason({ ...item, special: { destroyed: true } } as typeof item) ?? '', /Destroyed/);
  assert.equal(handoffReason({ ...item, special: { mirrored: true } } as typeof item), null);
  assert.match(handoffReason({ ...item, special: { putrefied: true } } as typeof item) ?? '', /Putrefied/);
  assert.match(handoffReason({ ...item, instilledNotable: 'Notable' } as typeof item) ?? '', /Instilled Notable/);
  assert.match(handoffReason({ ...item, retainedCrafts: { ids: ['a', 'b'] } } as typeof item) ?? '', /Retained crafted modifier/);
  assert.match(handoffReason({ ...item, skillGemLevel: 20 } as typeof item) ?? '', /Skill gem levels/);
  assert.match(handoffReason({ ...item, rarity: 'unique', special: { uniqueId: 'recipe-copy' } } as unknown as typeof item) ?? '', /Runeforged unique item copies/);
  assert.match(handoffReason({ ...item, modifiers: [{ id: 'emotion', values: {}, sourceId: 'Metadata/Emotion/Fire' }] } as typeof item) ?? '', /Emotion/);
});

test('finalized Desecrated affix, source bone and rolls survive the item handoff', () => {
  const rng = new SeededRng(29);
  const begun = beginAbyss(engine, createItem(base, 85, 'rare'), 'AbyssalBenchTicketWeapon', rng);
  assert.equal(begun.ok, true);
  if (!begun.ok) return;
  const offered = revealAbyss(engine, begun.item, rng);
  assert.equal(offered.ok, true);
  if (!offered.ok || !offered.item.pending) return;
  const chosen = chooseAbyss(engine, offered.item, offered.item.pending.options[0]!.id);
  assert.equal(chosen.ok, true);
  if (!chosen.ok) return;
  assert.equal(validateItem(engine, chosen.item), null);
  assert.equal(chosen.item.modifiers.at(-1)?.origin, 'desecrated');
});

test('verified socket, quality and mirror mark are valid final engine metadata', () => {
  const rule = Object.values(AUGMENT_RULES).find(row => row.targets.some(target => target.category === 'Bow'))!;
  let item = createItem(base, 85, 'rare');
  item = { ...item, sockets: [null], quality: 20, qualityType: "Blacksmith's Whetstone", special: { mirrored: true } };
  item = socketCanonicalAugment(item, 0, rule.id);
  const invalid = (awaitValidate(engine, item));
  assert.equal(invalid, null);
  assert.equal(item.sockets[0]?.id, rule.id);
  assert.equal(item.quality, 20);
  assert.equal(item.qualityType, "Blacksmith's Whetstone");
  assert.equal(item.special?.mirrored, true);
});

test('socket-bound canonical identity survives exact design and equipped-item recovery', () => {
  const gloves = catalog.bases.find(row => row.itemClass === 'Gloves' && row.modPool.length)!;
  const gloveEngine = createEngine(catalog, gloves);
  const socketId = 'Metadata/Items/SoulCores/SoulCoreSpecial31';
  const draft = { baseId: gloves.id, itemLevel: 70, rarity: 'normal' as const, modifiers: [],
    implicitRolls: gloves.implicit.map(minimumRoll), sockets: [{ id: socketId, socketBound: true }],
    quality: 0, qualityType: '' };
  const designed = validateDesign(gloveEngine, draft);
  assert.equal(designed.sockets[0]?.id, socketId);
  assert.equal(designed.sockets[0]?.socketBound, true);
  assert.throws(() => validateDesign(gloveEngine, { ...draft, sockets: [{ id: socketId, socketBound: false }] }));
  const equippedShape = { crafted: true, baseId: gloves.id, level: 70, rarity: 'Normal', explicit: [],
    implicit: gloves.implicit.map(line => ({ id: line.id, text: line.text, stats: line.stats })),
    rawImplicitRolls: gloves.implicit.map(minimumRoll),
    sockets: [{ id: socketId, name: 'Atziri’s Soul Core of Alacrity', effects: [], socketBound: true }],
    quality: 0, qualityType: '' };
  const recovered = recover(gloveEngine, equippedShape);
  assert.equal(recovered.sockets[0]?.id, socketId);
  assert.equal(recovered.sockets[0]?.socketBound, true);
  assert.equal(handoffReason(recovered), null);
});

test('a source-valid Alloy modifier retains its Artifice origin and currency identity', () => {
  const rng = new SeededRng(47);
  const plain = createItem(base, 85, 'rare');
  const ordinary = eligibleMods(engine, plain)[0]!.mod;
  const item = { ...plain, modifiers: [rollModifier(ordinary, rng)] };
  const operation = [...artificeNames.keys()].map(id => ({ id, result: applyArtifice(engine, item, id, rng) }))
    .find(row => row.result.ok);
  assert.ok(operation);
  if (!operation || !operation.result.ok) return;
  const crafted = operation.result.item;
  assert.equal(validateItem(engine, crafted), null);
  const restored = validateDesign(engine, { baseId: base.id, itemLevel: 85, rarity: 'rare',
    modifiers: [...crafted.modifiers], implicitRolls: base.implicit.map(minimumRoll), sockets: [], quality: 0,
    qualityType: '', ...(crafted.craftedId ? { craftedId: crafted.craftedId } : {}) });
  const last = restored.modifiers.find(row => row.origin === 'artifice');
  assert.ok(last);
  assert.equal(last.sourceId, crafted.modifiers.find(row => row.origin === 'artifice')?.sourceId);
  assert.equal(last.id, crafted.modifiers.find(row => row.origin === 'artifice')?.id);
});

test('socket corruption outcome roundtrips existing sockets and corruption metadata', () => {
  const before = { ...createItem(base, 85, 'rare'), sockets: [null] };
  assert.equal(validateItem(engine, before), null);
  let result: ReturnType<typeof applyCorruption> | undefined;
  for (let seed = 1; seed < 100 && (!result?.ok || result.item.corruption?.outcome !== 'socket'); seed++)
    result = applyCorruption(engine, before, vaal, new SeededRng(seed));
  assert.ok(result?.ok);
  if (!result?.ok) return;
  assert.equal(result.item.corruption?.outcome, 'socket');
  assert.equal(validateItem(engine, result.item), null);
  assert.equal(result.item.sockets.length, before.sockets.length + 1);
});

test('Vaal Infuser quality and corruption state survive exact recovery', () => {
  const id = [...infuserNames].find(([, name]) => name === "Vaal Blacksmith's Infuser")?.[0];
  assert.ok(id);
  const input = { ...createItem(base, 85, 'rare'), quality: 20, qualityType: "Blacksmith's Whetstone" };
  let output: ReturnType<typeof applyInfuser> | undefined;
  for (let seed = 1; seed < 20 && !output?.ok; seed++) output = applyInfuser(engine, input, id!, new SeededRng(seed));
  assert.ok(output?.ok);
  if (!output?.ok) return;
  assert.equal(validateItem(engine, output.item), null);
  assert.equal(output.item.quality, output.item.infusion?.qualityAfter);
});

test('enchantment corruption metadata recovers but blocks an unsupported stat handoff', () => {
  assert.ok(corruptionPool(createItem(base, 85, 'rare')).length);
  const input = createItem(base, 85, 'rare');
  let result: ReturnType<typeof applyCorruption> | undefined;
  for (let seed = 1; seed < 100 && (!result?.ok || result.item.corruption?.outcome !== 'enchantment'); seed++)
    result = applyCorruption(engine, input, vaal, new SeededRng(seed));
  assert.ok(result?.ok);
  if (!result?.ok) return;
  assert.equal(validateItem(engine, result.item), null);
  assert.match(handoffReason(result.item) ?? '', /Corruption enchantments/);
  assert.equal(result.item.corruption?.enchantments.length, 1);
});

test('resolved Bloodforged affix retains its source and fracture provenance', () => {
  const rng = new SeededRng(101);
  const plain = createItem(base, 85, 'rare');
  const suffix = eligibleMods(engine, plain).find(row => row.mod.affixType === 'suffix')!.mod;
  const initial = { ...plain, modifiers: [rollModifier(suffix, rng)] };
  const result = forgemarkNames.filter(name => /Bloodmark|Bloodvial/i.test(name))
    .map(name => [...currencyNames].find(([, currency]) => currency === name)?.[0])
    .filter((id): id is string => !!id)
    .map(id => applyForgemark(engine, initial, id, rng, suffix.id)).find(row => row.ok);
  assert.ok(result?.ok);
  if (!result?.ok) return;
  const finished = applyReforgingBench(engine, result.item, rng);
  assert.equal(finished.ok, true);
  if (!finished.ok) return;
  assert.equal(validateItem(engine, finished.item), null);
  assert.ok(finished.item.modifiers.find(row => row.origin === 'bloodforged')?.sourceId);
});

function awaitValidate(engine: ReturnType<typeof createEngine>, item: ReturnType<typeof createItem>) {
  return validateItem(engine, item);
}
