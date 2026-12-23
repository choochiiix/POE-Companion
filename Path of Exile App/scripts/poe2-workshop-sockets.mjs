import { equipmentForWorkshop } from '../crafting-engine/poe2/engine.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewSocket, validateItem, parseCatalog, createEngine, createItem, maxSocketCount, affixCapacity, SeededRng, eligibleMods } from '../crafting-engine/poe2/engine.ts';
import { CraftSession } from '../crafting-engine/poe2/session.ts';
import { canonicalAugment, canonicalBondedEffects, augmentCategoryMatches } from '../crafting-engine/poe2/augments.ts';
import { previewRuneConversion } from '../crafting-engine/poe2/augment-conversion.ts';
import { specialSocketTransformation, aldurLegacyRuneId, getAugmentSpecialRule } from '../crafting-engine/poe2/augment-special.ts';
import { craftLimit, suffixBonus } from '../crafting-engine/poe2/limits.ts';
import { createUniqueInput } from '../crafting-engine/poe2/runeforge.ts';
import { AUGMENT_INFLUENCE_RULES } from '../crafting-engine/poe2/augment-influence-rules.ts';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const outputPath = resolve(root, 'docs/POE2-WORKSHOP-SOCKETS.json');
const check = process.argv.includes('--check');
const sha = (value) => createHash('sha256').update(value).digest('hex');
const clean = (value) => value?.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
const read = async (path) => readFile(resolve(root, path));
const catalogBytes = await read('renderer/public/poe2/items/items.json');
const augmentBytes = await read('data-sources/poe2/items/raw/augments.json');
const matrixBytes = await read('data-sources/poe2/augments/target-matrix.json');
const currencyBytes = await read('renderer/public/poe2/currency/catalog.json');
const baseBytes = await read('data-sources/poe2/items/raw/base_items.json');
const catalog = equipmentForWorkshop(parseCatalog(JSON.parse(catalogBytes)));
const rawAugments = JSON.parse(augmentBytes);
const targetMatrix = JSON.parse(matrixBytes);
const currencyCatalog = JSON.parse(currencyBytes).currencies;
const artificerId = currencyCatalog.find((row) => row.name === "Artificer's Orb")?.id;
const rawBases = JSON.parse(baseBytes);
const rawModsBytes = await read('data-sources/poe2/items/raw/mods.json');
const rawMods = JSON.parse(rawModsBytes);
const artificerSource = rawBases[artificerId];
const basesByClass = new Map();
for (const base of catalog.bases) {
  const prior = basesByClass.get(base.itemClass);
  const score = (candidate) => (candidate.tags.includes('not_for_sale') ? 4 : 0) +
    (candidate.tags.includes('demigods') ? 2 : 0) + (candidate.rarity.toLowerCase() === 'unique' ? 1 : 0) +
    (/demigod|unique/i.test(candidate.id) ? 5 : 0);
  if (!prior || score(base) < score(prior) || score(base) === score(prior) && base.id.localeCompare(prior.id) < 0)
    basesByClass.set(base.itemClass, base);
}
const ruleIds = Object.keys(rawAugments).filter((id) => canonicalAugment(id)).sort();
const witnesses = [];
const gaps = [];
const specialMechanicIds = new Set([
  'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket',
  'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy',
  'Metadata/Items/SoulCores/RuneUpgrade',
  'Metadata/Items/SoulCores/RuneConvertChaos', 'Metadata/Items/SoulCores/RuneConvertCold',
  'Metadata/Items/SoulCores/RuneConvertFire', 'Metadata/Items/SoulCores/RuneConvertLightning',
]);
// Independent expected categories from the raw equipment tags. Do not reuse the
// production class table for the oracle or derive expected pairs from its matrix.
function tagMatch(category, tags) {
  const has = tag => tags.includes(tag);
  const caster = has('wand') || has('staff') || has('sceptre');
  switch (category) {
    case 'All': return has('weapon') || caster || has('armour');
    case 'Martial Weapon': return has('weapon');
    case 'Caster Weapon': return caster;
    case 'Martial Or Caster Weapon': return has('weapon') || caster;
    case 'Martial Weapon Wand or Staff': return has('weapon') || has('wand') || has('staff');
    case 'Wand or Staff': return has('wand') || has('staff');
    case 'Buckler or Targe': return has('buckler') || has('targe');
    case 'Crossbow Bow or Spear': return has('crossbow') || has('bow') || has('spear');
    case 'Maces or Talisman': return has('mace') || has('talisman');
    case 'Non-parrying Shields': return has('shield') && !has('buckler') && !has('targe');
    case 'One Hand Mace or Quarterstaff': return (has('onehand') && has('mace')) || has('warstaff');
    case 'Quarterstaff': return has('warstaff');
    case 'Quarterstaff or Spear': return has('warstaff') || has('spear');
    case 'One Hand Mace': return has('mace') && has('onehand');
    case 'Two Hand Mace': return has('mace') && has('twohand');
    case 'One Hand Sword': return has('sword') && has('onehand');
    case 'Two Hand Sword': return has('sword') && has('twohand');
    default: return has(category.toLowerCase().replaceAll(' ', '_'));
  }
}
const categoryWitnesses = Object.entries(targetMatrix.categories).map(([category, data]) => ({category, data}));

const classified = new Map();
let tagChecks = 0;
for (const { category, data } of categoryWitnesses) {
  const expected = new Set();
  const matrix = new Set(data.witnesses.map(row => row.id));
  for (const base of catalog.bases) {
    const tags = rawBases[base.id].tags;
    const matches = tagMatch(category, tags);
    assert.equal(augmentCategoryMatches(category, base.itemClass, base.tags), matches, base.id + ' / ' + category);
    assert.equal(matrix.has(base.id), matches, 'Matrix drift on ' + base.id + ' / ' + category);
    if (matches) expected.add(base.itemClass);
    tagChecks++;
  }
  assert.ok(expected.size, 'No legal class for ' + category);
  classified.set(category, expected);
}
for (const id of ruleIds) {
  const raw = rawAugments[id];
  const rule = canonicalAugment(id);
  const categories = Object.keys(raw.categories);
  const legalClasses = [...new Set(categories.flatMap(category => [...classified.get(category)]))].sort();
  for (const itemClass of legalClasses) {
    const base = basesByClass.get(itemClass);
    if (!base) {
      gaps.push({id, name: rule.name, itemClass, gap: 'no-released-base-witness'});
      continue;
    }
    const influenceRule = AUGMENT_INFLUENCE_RULES.find(row => row.id === id);
    const highLevel = influenceRule ? 85 : Math.max(1, Math.min(100, base.dropLevel ?? 1));
    const start = createItem(base, highLevel);
    const cap = maxSocketCount(start);
    if (!cap) {
      gaps.push({id, name: rule.name, itemClass, baseId: base.id, gap: 'target-category-supported-but-no-artificer-socket'});
      continue;
    }
    if (specialMechanicIds.has(id)) {
      witnesses.push({id, name: rule.name, itemClass, baseId: base.id, sourceTargets: categories,
        operation: getAugmentSpecialRule(id)?.kind ?? 'conversion',
        socketBound: getAugmentSpecialRule(id)?.socketBound ?? false,
        effects: {pinned: [], runtime: [], match: null},
        conditional: {statText: [], bondedStatText: [], bondedConditionActivationSimulated: false},
        result: 'special-mechanic-covered-separately'});
      continue;
    }
    const sourceTargets = categories.filter(category => tagMatch(category, rawBases[base.id].tags));
    const expectedEffects = [...new Set(sourceTargets.flatMap((category) => (raw.categories[category]?.stat_text ?? []).map(clean)))];
    const expectedBonded = [...new Set(sourceTargets.flatMap((category) => (raw.categories[category]?.bonded_stat_text ?? []).map(clean)))];
    const engine = createEngine(catalog, base);
    const session = new CraftSession(engine, start, new SeededRng(4131));
    let outcome = {ok: false, reason: 'Artificer Orb mapping missing'};
    try {
      if (artificerId) outcome = session.apply('artificer');
      if (!outcome.ok) throw new Error(outcome.reason);
      assert.equal(session.item.sockets.length, 1, 'Artificer must create one canonical slot');
      const applied = session.socket(id, 0);
      const actual = applied.sockets[0];
      assert.ok(actual, 'session socket must be populated');
      const effectsMatch = JSON.stringify(actual.effects) === JSON.stringify(expectedEffects);
      const actualBonded = canonicalBondedEffects(applied, id);
      const bondedDisplayMatches = JSON.stringify(actualBonded) === JSON.stringify(expectedBonded);
      const expectedSocketBound = getAugmentSpecialRule(id)?.socketBound ?? false;
      const actualSocketBound = Boolean(actual.socketBound);
      const socketBoundMatches = expectedSocketBound === actualSocketBound;
      const directConditional = expectedEffects.filter((line) => /\b(?:if|when|while|per|recently|up to|for each|during)\b/i.test(line));
      const directConditionalPresent = directConditional.every((line) => actual.effects.includes(line));
      if (!effectsMatch) gaps.push({id, name: rule.name, itemClass, baseId: base.id,
        gap: 'runtime-effects-differ-from-pinned-stat_text', expectedEffects, actualEffects: actual.effects});
      if (!bondedDisplayMatches) gaps.push({id, name: rule.name, itemClass, baseId: base.id,
        gap: 'canonical-bonded-display-differs-from-pinned-source', expectedBonded, actualBonded});
      if (!socketBoundMatches) gaps.push({id, name: rule.name, itemClass, baseId: base.id,
        gap: 'runtime-socket-bound-flag-differs-from-special-rule', expectedSocketBound, actualSocketBound});
      if (!directConditionalPresent) gaps.push({id, name: rule.name, itemClass, baseId: base.id,
        gap: 'conditional-stat_text-not-preserved', directConditional, actualEffects: actual.effects});
      const historyAfter = session.history.map((entry) => entry.kind);
      const artificerCostId = session.history[0]?.costs[0] ?? null;
      const artificerCostMatchesSource = artificerCostId === artificerId;
      if (!artificerCostMatchesSource) gaps.push({id, name: rule.name, itemClass, baseId: base.id,
        gap: 'Artificer Orb history cost does not match pinned currency identity', expected: artificerId,
        actual: artificerCostId});
      const afterSocket = session.item;
      let influencePool = null;
      if (influenceRule) {
        const tags = new Set([...rawBases[base.id].tags, influenceRule.tag]);
        const expectedInfluenceIds = Object.entries(rawMods).flatMap(([modId, mod]) => {
          const own = mod.spawn_weights.find(row => row.tag === influenceRule.tag);
          if (!own || own.weight <= 0 || mod.domain !== 'item' || !['prefix','suffix'].includes(mod.generation_type) ||
              (mod.required_level ?? 0) > highLevel) return [];
          const first = mod.spawn_weights.find(row => tags.has(row.tag));
          return first?.weight > 0 ? [modId] : [];
        }).sort();
        const actualInfluenceIds = eligibleMods(engine, { ...afterSocket, rarity: 'rare', itemLevel: highLevel })
          .map(row => row.mod.id).filter(modId => Object.hasOwn(rawMods, modId) &&
            rawMods[modId].spawn_weights.some(row => row.tag === influenceRule.tag && row.weight > 0)).sort();
        influencePool = { tag: influenceRule.tag, itemLevel: highLevel, expected: expectedInfluenceIds,
          actual: actualInfluenceIds, match: JSON.stringify(expectedInfluenceIds) === JSON.stringify(actualInfluenceIds) };
        if (!influencePool.match) gaps.push({id, itemClass, baseId: base.id,
          gap: 'socketed-influence-pool-differs-from-raw-tags-and-levels', influencePool});
      }
      const undoSocket = session.undo();
      const emptyAfterUndo = session.item.sockets[0] === null;
      const redoSocket = session.redo();
      const restoredAfterRedo = session.item.sockets[0]?.id === id;
      const fork = session.fork();
      const forkedSocket = fork.item.sockets[0]?.id === id;
      const replay = new CraftSession(engine, start, new SeededRng(4131));
      replay.apply('artificer');
      replay.socket(id, 0);
      witnesses.push({id, name: rule.name, type: rule.type, itemClass, baseId: base.id, socketCap: cap,
        sourceTargets, effects: {pinned: expectedEffects, runtime: [...actual.effects], match: effectsMatch},
        conditional: {statText: directConditional, bondedStatText: expectedBonded,
          statTextPreserved: directConditionalPresent, bondedDisplay: actualBonded,
          bondedDisplayMatches, bondedConditionActivationSimulated: false},
        history: {kinds: historyAfter, costs: session.history.map((entry) => [...entry.costs]),
          artificerCostMatchesSource,
          undoSocket, emptyAfterUndo, redoSocket, restoredAfterRedo, forkedSocket,
          deterministicReplay: JSON.stringify(replay.item.sockets) === JSON.stringify(afterSocket.sockets)},
        influencePool, socketBound: {expected: expectedSocketBound, actual: actualSocketBound, match: socketBoundMatches},
        result: effectsMatch && bondedDisplayMatches && socketBoundMatches && directConditionalPresent && emptyAfterUndo && restoredAfterRedo && forkedSocket &&
          (!influencePool || influencePool.match) ? 'pass' : 'gap'});
    } catch (error) {
      gaps.push({id, name: rule.name, itemClass, baseId: base.id, gap: 'runtime-session-rejected-or-threw', reason: error.message});
      witnesses.push({id, name: rule.name, type: rule.type, itemClass, baseId: base.id, socketCap: cap,
        sourceTargets, effects: {pinned: expectedEffects, runtime: [], match: false},
        conditional: {statText: [], bondedStatText: expectedBonded, statTextPreserved: false,
          bondedDisplay: [], bondedDisplayMatches: false, bondedConditionActivationSimulated: false},
        history: {artificerOk: outcome.ok, reason: error.message}, result: 'gap'});
    }
  }
}

const specialMechanics = [];
const mechanicIds = {
  masterwork: 'Metadata/Items/SoulCores/RuneUpgrade',
  cadigan: 'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket',
  aldur: 'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy',
  astrid: 'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod',
  serle: 'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix',
};

// Actual socket/session transformations and target-specific capacity effects.
const bodyBase = basesByClass.get('Body Armour');
const glovesBase = basesByClass.get('Gloves');
const wandBase = basesByClass.get('Wand');
const bodyEngine = bodyBase ? createEngine(catalog, bodyBase) : null;
const targetClassesFor = (id) => [...new Set((canonicalAugment(id)?.targets ?? []).flatMap(target =>
  [...(classified.get(target.category) ?? [])]))].sort();
const tierPairs = [];
const tierByName = new Map(ruleIds.map(id => canonicalAugment(id)).filter(rule => rule?.type === 'Rune')
  .map(rule => [rule.name, rule]));
for (const sourceId of ruleIds) {
  const source = canonicalAugment(sourceId);
  if (source?.type !== 'Rune') continue;
  const family = source.name.replace(/^(Lesser|Greater|Perfect) /, '');
  const nextName = source.name === `Lesser ${family}` ? family :
    source.name === family && tierByName.has(`Lesser ${family}`) ? `Greater ${family}` :
    source.name === `Greater ${family}` ? `Perfect ${family}` : '';
  const target = tierByName.get(nextName);
  if (target) tierPairs.push({source, target});
}
const masterworkClassWitnesses = [];
const masterworkClassesWithoutPair = [];
for (const itemClass of targetClassesFor(mechanicIds.masterwork)) {
  const base = basesByClass.get(itemClass);
  const pair = tierPairs.find(({source, target}) =>
    source.targets.some(entry => augmentCategoryMatches(entry.category, itemClass, base?.tags ?? [])) &&
    target.targets.some(entry => augmentCategoryMatches(entry.category, itemClass, base?.tags ?? [])));
  if (!base || !pair) { masterworkClassesWithoutPair.push({itemClass, reason: base ? 'no ordinary tier-upgrade Rune pair targets this class' : 'no released base witness'}); continue; }
  const engine = createEngine(catalog, base);
  const session = new CraftSession(engine, createItem(base, 85), new SeededRng(3201 + masterworkClassWitnesses.length));
  assert.equal(session.apply('artificer').ok, true);
  session.socket(pair.source.id, 0);
  const upgraded = session.socket(mechanicIds.masterwork, 0);
  assert.equal(upgraded.sockets[0]?.id, pair.target.id);
  assert.equal(session.history.at(-1)?.costs[0], mechanicIds.masterwork);
  masterworkClassWitnesses.push({itemClass, baseId: base.id, sourceId: pair.source.id, outputId: pair.target.id,
    actualOutputId: upgraded.sockets[0]?.id, positive: true});
}
if (bodyBase) {
  const emptyMasterwork = new CraftSession(bodyEngine,
    { ...createItem(bodyBase, 85), sockets: [null] }, new SeededRng(3202));
  let emptyRejected = false;
  try { emptyMasterwork.socket(mechanicIds.masterwork, 0); } catch { emptyRejected = true; }
  assert.equal(emptyRejected, true);
  specialMechanics.push({mechanic: 'Masterwork Rune', id: mechanicIds.masterwork,
    target: 'tiered socketed Rune on compatible equipment', targetClasses: masterworkClassWitnesses.map(row => row.itemClass),
    classWitnesses: masterworkClassWitnesses, classesWithoutEligibleTierPair: masterworkClassesWithoutPair,
    positive: masterworkClassWitnesses.length > 0, costCharged: true,
    negative: {case: 'empty socket', rejected: emptyRejected}});

  const rareCapacityItem = createItem(bodyBase, 85, 'rare');
  const astridSession = new CraftSession(bodyEngine, rareCapacityItem, new SeededRng(3203));
  assert.equal(astridSession.apply('artificer').ok, true);
  const craftLimitBefore = craftLimit(astridSession.item);
  astridSession.socket(mechanicIds.astrid, 0);
  const craftLimitAfter = craftLimit(astridSession.item);
  assert.equal(craftLimitAfter, craftLimitBefore + 1);
  astridSession.socket('Metadata/Items/SoulCores/RuneCold', 0);
  assert.equal(craftLimit(astridSession.item), craftLimitBefore);
  specialMechanics.push({mechanic: "Astrid's Creativity", id: mechanicIds.astrid, target: 'equipment', targetClass: 'Body Armour',
    actualCraftLimit: {before: craftLimitBefore, after: craftLimitAfter, restoredAfterReplacement: true},
    replacementAccepted: astridSession.item.sockets[0]?.id === 'Metadata/Items/SoulCores/RuneCold'});

  const serleSession = new CraftSession(bodyEngine, createItem(bodyBase, 85, 'rare'), new SeededRng(3204));
  assert.equal(serleSession.apply('artificer').ok, true);
  const suffixLimitBefore = affixCapacity(bodyBase, 'rare') + suffixBonus(serleSession.item);
  serleSession.socket(mechanicIds.serle, 0);
  const suffixLimitAfter = affixCapacity(bodyBase, 'rare') + suffixBonus(serleSession.item);
  assert.equal(suffixLimitAfter, suffixLimitBefore + 1);
  specialMechanics.push({mechanic: "Serle's Triumph", id: mechanicIds.serle, target: 'equipment, rare suffix capacity', targetClass: 'Body Armour',
    suffixCapacity: {before: suffixLimitBefore, after: suffixLimitAfter}, socketBound: true});
}

if (glovesBase) {
  const gloveEngine = createEngine(catalog, glovesBase);
  const cadiganItem = { ...createItem(glovesBase, 85, 'rare'), sockets: [null, null],
    special: { corrupted: true }, corruption: { outcome: 'socket', enchantments: [] } };
  assert.equal(maxSocketCount(cadiganItem), 2);
  const cadiganSession = new CraftSession(gloveEngine, cadiganItem, new SeededRng(3210));
  cadiganSession.socket('Metadata/Items/SoulCores/RuneCold', 1);
  const cadiganResult = cadiganSession.socket(mechanicIds.cadigan, 0);
  assert.deepEqual(cadiganResult.socketTopology, { augmentSockets: 0, jewelSockets: 1, changedBy: mechanicIds.cadigan });
  assert.deepEqual(cadiganResult.sockets, []);
  assert.equal(cadiganSession.history.at(-1)?.destroyedAugments?.[0]?.id, 'Metadata/Items/SoulCores/RuneCold');
  const cadiganWrong = specialSocketTransformation({ ...createItem(basesByClass.get('Ring'), 85), sockets: [null] },
    mechanicIds.cadigan, 0);
  assert.equal(cadiganWrong?.ok, false);
  specialMechanics.push({mechanic: "Cadigan's Epiphany", id: mechanicIds.cadigan, target: 'corrupted 2-socket Gloves', targetClass: 'Gloves',
    oldAugmentDestroyed: true, topology: cadiganResult.socketTopology, positive: true,
    negative: {case: 'Ring target', rejected: cadiganWrong?.ok === false}});
}

const aldurExpectedClasses = targetClassesFor(mechanicIds.aldur);
const aldurEligibleUniques = [];
const aldurUnavailableUniques = [];
for (const unique of catalog.uniques ?? []) {
  const outputId = aldurLegacyRuneId(unique.name);
  if (!outputId) continue;
  const base = catalog.bases.find(row => row.id === unique.baseId);
  const derived = canonicalAugment(outputId);
  const reason = !base ? 'unique base is absent from released base catalog' :
    !derived?.targets.some(target => augmentCategoryMatches(target.category, base.itemClass, base.tags)) ?
      'derived Rune does not target the Unique base class' : !aldurExpectedClasses.includes(base.itemClass) ?
        'Unique class falls outside the source target matrix' : '';
  if (reason) {
    aldurUnavailableUniques.push({unique: unique.name, uniqueId: unique.id, baseId: unique.baseId, reason});
    continue;
  }
  aldurEligibleUniques.push({unique, base, outputId});
}
const aldurClassWitnesses = [];
for (const itemClass of aldurExpectedClasses) {
  const candidates = aldurEligibleUniques.filter(row => row.base.itemClass === itemClass);
  const classResults = [];
  for (const [index, row] of candidates.entries()) {
    const itemLevel = Math.max(85, row.base.dropLevel ?? 1);
    const engine = createEngine(catalog, row.base);
    const uniqueItem = createUniqueInput(engine, row.unique.id, itemLevel, new SeededRng(3211 + index));
    const session = new CraftSession(engine, uniqueItem, new SeededRng(3311 + index));
    let socketPath = ['existing augment socket'];
    let artificerCostId = null;
    if (!session.item.sockets.length) {
      const artificer = session.apply('artificer');
      if (!artificer.ok || !session.item.sockets.length) {
        aldurUnavailableUniques.push({unique: row.unique.name, uniqueId: row.unique.id, baseId: row.base.id,
          reason: artificer.ok ? 'Artificer did not create an Augment socket' : artificer.reason});
        continue;
      }
      artificerCostId = session.history.at(-1)?.costs[0] ?? null;
      socketPath = ['Artificer Orb', 'Aldur Legacy'];
      assert.equal(artificerCostId, artificerId, 'Aldur Unique socket setup must charge the pinned Artificer Orb');
    }
    const unchanged = session.checkpoint();
    assert.throws(() => session.socket(row.outputId, 0), /source Unique/,
      row.unique.name + ' must reject its own Legacy Rune');
    assert.deepEqual(session.checkpoint(), unchanged);
    const destroyed = session.socket(mechanicIds.aldur, 0);
    const secondaryRune = session.history.at(-1)?.secondaryAugments?.[0]?.id;
    if (destroyed.special?.destroyed !== true || secondaryRune !== row.outputId) {
      gaps.push({id: mechanicIds.aldur, itemClass, uniqueId: row.unique.id,
        gap: 'Aldur transformation did not destroy the input and produce its exact pinned output',
        expected: row.outputId, actual: secondaryRune});
      continue;
    }
    classResults.push({unique: row.unique.name, uniqueId: row.unique.id, baseId: row.base.id,
      outputId: row.outputId, actualSecondaryRune: secondaryRune, rejectsOwnRune: true, itemDestroyed: true, socketPath,
      ...(artificerCostId && {artificerCostId, artificerCostMatchesSource: artificerCostId === artificerId})});
  }
  if (classResults.length) aldurClassWitnesses.push({itemClass, eligibleUniqueCount: classResults.length, uniqueWitnesses: classResults});
}
const aldurClassesWithoutInput = aldurExpectedClasses.filter(itemClass =>
  !aldurClassWitnesses.some(row => row.itemClass === itemClass));
const aldurClassesWithoutInputEvidence = aldurClassesWithoutInput.map(itemClass => {
  const classUniques = (catalog.uniques ?? []).filter(unique =>
    catalog.bases.find(base => base.id === unique.baseId)?.itemClass === itemClass);
  const mapped = classUniques.filter(unique => aldurLegacyRuneId(unique.name));
  const reason = !mapped.length ? 'no released Unique in this class has a pinned Aldur-derived Rune identity' :
    'mapped Unique identities do not have an eligible base class and matching derived output';
  return {itemClass, reason, releasedUniques: classUniques.length, mappedAldurUniques: mapped.length,
    mappedNames: mapped.map(unique => unique.name), preSocketedCount: mapped.filter(unique => unique.sockets > 0).length,
    ArtificerEligibleCount: mapped.filter(unique => unique.sockets === 0).length};
});
const aldurBase = basesByClass.get(aldurExpectedClasses[0]);
let aldurNonUniqueRejected = false;
if (aldurBase) {
  const engine = createEngine(catalog, aldurBase);
  const nonUnique = new CraftSession(engine, { ...createItem(aldurBase, 85), sockets: [null] }, new SeededRng(3213));
  try { nonUnique.socket(mechanicIds.aldur, 0); } catch { aldurNonUniqueRejected = true; }
}
const bramblejackWitness = aldurClassWitnesses.flatMap(row => row.uniqueWitnesses)
  .find(row => row.unique === 'Bramblejack');
assert.ok(bramblejackWitness, 'Bramblejack must be exercised through a paid Artificer Orb then Aldur Legacy path');
assert.deepEqual(bramblejackWitness.socketPath, ['Artificer Orb', 'Aldur Legacy']);
specialMechanics.push({mechanic: "Aldur's Legacy", id: mechanicIds.aldur,
  target: 'non-corrupted source Unique with an existing Augment socket', targetClasses: aldurClassWitnesses.map(row => row.itemClass),
  classWitnesses: aldurClassWitnesses, classesWithoutEligibleInput: aldurClassesWithoutInput,
  classesWithoutEligibleInputEvidence: aldurClassesWithoutInputEvidence,
  eligibleUniqueInputCount: aldurClassWitnesses.reduce((sum, row) => sum + row.eligibleUniqueCount, 0),
  classesWithEligibleInput: aldurClassWitnesses.map(row => row.itemClass),
  unavailableUniqueCandidates: aldurUnavailableUniques, positive: aldurClassWitnesses.length > 0,
  negative: {case: 'non-Unique item', rejected: aldurNonUniqueRejected}});

const conversionIds = [
  'Metadata/Items/SoulCores/RuneConvertCold', 'Metadata/Items/SoulCores/RuneConvertFire',
  'Metadata/Items/SoulCores/RuneConvertLightning', 'Metadata/Items/SoulCores/RuneConvertChaos',
];
const conversionClassWitnesses = new Map(conversionIds.map(id => [id, []]));
const conversionClassesWithoutEligibleModifier = new Map(conversionIds.map(id => [id, []]));
for (const id of conversionIds) {
  for (const itemClass of targetClassesFor(id)) {
    const targetBases = catalog.bases.filter(base => base.itemClass === itemClass);
    if (!targetBases.length) {
      conversionClassesWithoutEligibleModifier.get(id).push({itemClass, reason: 'no released base witness'});
      continue;
    }
    const candidateChecks = [];
    let accepted = null;
    for (const base of targetBases) {
      const engine = createEngine(catalog, base);
      const sourceCandidates = engine.mods.filter(mod => base.modPool.includes(mod.id) &&
        mod.tags.some(tag => ['fire', 'cold', 'lightning'].includes(tag.toLowerCase())) &&
        ['prefix', 'suffix'].includes(mod.affixType));
      for (const source of sourceCandidates) {
        const itemLevel = Math.max(base.dropLevel ?? 1, source.requiredLevel ?? 1);
        const values = Object.fromEntries(source.stats.map(stat => [stat.id, stat.min]));
        const start = { ...createItem(base, itemLevel, 'rare'), modifiers: [{id: source.id, values}] };
        const session = new CraftSession(engine, start, new SeededRng(3220 + candidateChecks.length));
        const artificer = session.apply('artificer');
        if (!artificer.ok) {
          candidateChecks.push({baseId: base.id, sourceId: source.id, result: 'rejected', reason: artificer.reason});
          continue;
        }
        const preview = previewRuneConversion(engine, session.item, id, 0);
        if (!preview.ok) {
          candidateChecks.push({baseId: base.id, sourceId: source.id, result: 'rejected', reason: preview.reason});
          continue;
        }
        const converted = session.socket(id, 0);
        const change = converted.modifiers.find(row => row.origin === 'converted' && row.sourceId === id);
        assert.ok(change, 'positive conversion must produce a provenance-bound output modifier');
        assert.notEqual(change.id, source.id);
        accepted = {baseId: base.id, itemClass, sourceId: source.id, actualChangedId: change.id,
          socketBound: converted.sockets[0]?.socketBound === true, candidateChecks};
        break;
      }
      if (accepted) break;
    }
    if (accepted) conversionClassWitnesses.get(id).push(accepted);
    else conversionClassesWithoutEligibleModifier.get(id).push({itemClass, basesExhausted: targetBases.length,
      baseIds: targetBases.map(base => base.id),
      reason: candidateChecks.length ? 'exhausted all elemental affix candidates on every released target base; none had a safe exact-tier replacement' :
        'no released target base has a regular elemental prefix or suffix in base.modPool', candidateChecks});
  }
  const noChangeBase = basesByClass.get(targetClassesFor(id)[0]);
  let noChangeRejected = false;
  if (noChangeBase) {
    const session = new CraftSession(createEngine(catalog, noChangeBase), createItem(noChangeBase, 85, 'rare'), new SeededRng(3221));
    assert.equal(session.apply('artificer').ok, true);
    try { session.socket(id, 0); } catch { noChangeRejected = true; }
    assert.equal(noChangeRejected, true);
  }
  specialMechanics.push({mechanic: 'Aldur modifier conversion', id,
    targetClasses: conversionClassWitnesses.get(id).map(row => row.itemClass),
    classWitnesses: conversionClassWitnesses.get(id),
    classesWithoutEligibleModifier: conversionClassesWithoutEligibleModifier.get(id),
    positive: conversionClassWitnesses.get(id).length > 0,
    negative: {case: 'empty item: no eligible elemental modifier to convert', rejected: noChangeRejected}});
}

const controls = [];
const bow = basesByClass.get('Bow');
const ring = basesByClass.get('Ring');
if (bow && ring) {
  const ringEngine = createEngine(catalog, ring);
  const ringSession = new CraftSession(ringEngine, createItem(ring, Math.max(1, ring.dropLevel ?? 1)), new SeededRng(3));
  const ringArtificer = ringSession.apply('artificer');
  assert.equal(ringArtificer.ok, false, 'Ring must reject Artificer Orb');
  controls.push({case: 'Artificer Orb on ring', rejected: true, reason: ringArtificer.reason});

  const bowEngine = createEngine(catalog, bow);
  const bowItem = createItem(bow, Math.max(1, bow.dropLevel ?? 1));
  const illegalRule = Object.values(rawAugments).flatMap((record, index) =>
    Object.keys(record.categories).filter((category) => !augmentCategoryMatches(category, 'Bow', bow.tags))
      .map(() => Object.keys(rawAugments)[index])).map((id) => canonicalAugment(id)).find(Boolean);
  const illegalSession = new CraftSession(bowEngine, bowItem, new SeededRng(4));
  illegalSession.apply('artificer');
  let illegalRejected = false;
  try { illegalSession.socket(illegalRule.id, 0); } catch { illegalRejected = true; }
  assert.equal(illegalRejected, true, 'a real non-Bow augment must be rejected on Bow');
  controls.push({case: 'wrong augment target', rejected: illegalRejected, id: illegalRule.id});

  const shared = Object.values(rawAugments).map((record, index) => ({id: Object.keys(rawAugments)[index], record}))
    .filter(({id, record}) => record.limit && record.limit !== '1' && !getAugmentSpecialRule(id)?.socketBound &&
      Object.keys(record.categories).some((category) => augmentCategoryMatches(category, 'Body Armour', bodyBase?.tags ?? [])));
  const pair = shared.find((first) => shared.some((second) => second.id !== first.id && second.record.limit === first.record.limit &&
    Object.keys(second.record.categories).some((category) => augmentCategoryMatches(category, 'Body Armour', bodyBase?.tags ?? []))));
  if (pair) {
    const second = shared.find((row) => row.id !== pair.id && row.record.limit === pair.record.limit &&
      Object.keys(row.record.categories).some((category) => augmentCategoryMatches(category, 'Body Armour', bodyBase?.tags ?? [])));
    const capSession = new CraftSession(bowEngine, bowItem, new SeededRng(5));
    assert.equal(capSession.apply('artificer').ok, true);
    assert.equal(capSession.apply('artificer').ok, true);
    const capRejected = !capSession.apply('artificer').ok;
    assert.equal(capRejected, true, 'Artificer Orb must stop at the canonical socket cap');
    const session = new CraftSession(bodyEngine, createItem(bodyBase, 85), new SeededRng(6));
    assert.equal(session.apply('artificer').ok, true);
    assert.equal(session.apply('artificer').ok, true);
    session.socket(pair.id, 0);
    let sameRejected = false;
    try { session.socket(pair.id, 0); } catch { sameRejected = true; }
    assert.equal(sameRejected, true, 'identical augment replacement must be rejected');
    let conflictRejected = false;
    try { session.socket(second.id, 1); } catch { conflictRejected = true; }
    assert.equal(conflictRejected, true, 'shared augment limit must reject a second socket');
    session.socket(second.id, 0);
    assert.equal(session.item.sockets[0]?.id, second.id, 'ordinary occupied socket can be replaced');
    assert.equal(session.item.sockets[1], null);
    controls.push({case: 'socket cap, shared limit and replacement', capRejected, rejectedSame: sameRejected, rejectedSecond: conflictRejected,
      replacementAccepted: session.item.sockets[0]?.id === second.id, ids: [pair.id, second.id]});
  } else gaps.push({gap: 'no shared-limit pair available for control'});
}

const counts = {tagChecks, records: ruleIds.length, runtimeWitnesses: witnesses.length,
  passed: witnesses.filter((row) => row.result === 'pass').length,
  gapWitnesses: witnesses.filter((row) => row.result === 'gap').length,
  specialMechanicWitnesses: specialMechanics.length,
  distinctItemClasses: new Set(witnesses.map((row) => row.itemClass)).size,
  distinctTargetClasses: new Set([...witnesses.map((row) => row.itemClass), ...gaps.map((row) => row.itemClass).filter(Boolean)]).size,
  distinctBaseIds: new Set(witnesses.map((row) => row.baseId)).size,
  distinctTargetContexts: new Set(witnesses.map((row) => row.sourceTargets.join('|'))).size,
  sourceConditionalStatLines: witnesses.reduce((sum, row) => sum + row.conditional.statText.length, 0),
  sourceBondedLineInstances: witnesses.reduce((sum, row) => sum + row.conditional.bondedStatText.length, 0),
  distinctSourceBondedRules: new Set(witnesses.flatMap((row) => row.conditional.bondedStatText.map((line) => `${row.id}|${line}`))).size,
  gaps: gaps.length, controls: controls.length};
const identityStatuses = ruleIds.map(id => {
  const rule = canonicalAugment(id);
  const rows = witnesses.filter(row => row.id === id);
  const dedicated = specialMechanics.filter(row => row.id === id);
  const targetCategories = Object.keys(rawAugments[id].categories);
  const expectedTargetClasses = [...new Set(targetCategories.flatMap(category => [...(classified.get(category) ?? [])]))].sort();
  const runtimeTargetClasses = [...new Set([...rows.filter(row => row.result === 'pass').map(row => row.itemClass),
    ...dedicated.flatMap(row => [...(row.targetClasses ?? []), ...(row.targetClass ? [row.targetClass] : [])])])].sort();
  const ownGaps = gaps.filter(row => row.id === id);
  const coveredTargetClasses = expectedTargetClasses.filter(itemClass => runtimeTargetClasses.includes(itemClass));
  const uncoveredTargetClasses = expectedTargetClasses.filter(itemClass => !runtimeTargetClasses.includes(itemClass));
  const classEvidence = expectedTargetClasses.map(itemClass => {
    const positive = runtimeTargetClasses.includes(itemClass);
    const unsupported = dedicated.flatMap(row => row.classesWithoutEligibleInputEvidence ??
      row.classesWithoutEligibleTierPair ?? row.classesWithoutEligibleModifier ?? []).find(row => row.itemClass === itemClass);
    return {itemClass, status: positive ? 'positive' : unsupported ? 'verified-no-positive' : 'not-exercised',
      ...(unsupported && {reason: unsupported.reason ?? 'no eligible input or output exists in the enumerated source data'})};
  });
  const status = ownGaps.length ? 'gap' : !coveredTargetClasses.length ? 'blocked' :
    coveredTargetClasses.length === expectedTargetClasses.length ? 'supported' : 'partial';
  return {id, name: rule.name, type: rule.type, targets: targetCategories,
    expectedTargetClasses, runtimeTargetClasses, coveredTargetClasses, uncoveredTargetClasses,
    targetClassEvidence: classEvidence, mechanics: dedicated.map(row => row.mechanic), status,
    ...(status === 'partial' && {reasons: ['positive witnesses cover only runtimeTargetClasses; remaining classes have per-class evidence above']}),
    ...((status === 'blocked' || status === 'gap') && {reasons: ownGaps.map(row => row.gap ?? row.reason)})};
});
assert.equal(new Set(witnesses.map(row => row.id)).size, ruleIds.length, 'Missing runtime augment coverage');
const statusCounts = () => Object.fromEntries(['supported', 'partial', 'blocked', 'gap'].map(status =>
  [status, identityStatuses.filter(row => row.status === status).length]));
assert.ok(tagChecks > 0 && controls.length >= 3 && counts.passed && !counts.gapWitnesses && !gaps.length && specialMechanics.length >= 9,
  'Incomplete socket witness sweep. Check target tags, controls and actual committed effects.');
// Item-specific sockets are additional contexts. The class matrix alone cannot
// distinguish a Grasping Ring from the rest of the Rings.
const native = [];
for (const base of catalog.bases) {
  const stats = rawBases[base.id].implicits.flatMap(id => rawMods[id].stats);
  const actsAs = stats.find(stat => stat.id.startsWith('local_item_benefit_socketable_as_if_'));
  const fixed = stats.find(stat => stat.id === 'local_has_X_sockets');
  if (!actsAs && !fixed) continue;
  const slot = actsAs?.id.split('_').at(-1);
  const effectClass = slot ? slot[0].toUpperCase() + slot.slice(1) : base.itemClass;
  const tags = slot ? ['armour', slot] : rawBases[base.id].tags;
  const expected = fixed?.min ?? 1;
  const matrix = targetMatrix.native.find(row => row.id === base.id);
  assert.equal(matrix.effectClass, effectClass);
  assert.equal(matrix.nativeSockets, expected);
  assert.deepEqual(matrix.categories, categoryWitnesses.map(row => row.category).filter(c => tagMatch(c, tags)));
  const engine = createEngine(catalog, base);
  const session = new CraftSession(engine, createItem(base, 100, 'rare'), new SeededRng(4123));
  const initial = session.item;
  assert.equal(initial.sockets.length, expected);
  assert.equal(maxSocketCount(initial), expected);
  assert.ok(!session.apply(artificerId).ok);
  const placed = [];
  const blocked = [];
  const conditional = [];
  for (const id of ruleIds) {
    const raw = rawAugments[id];
    const targets = Object.keys(raw.categories).filter(c => tagMatch(c, tags));
    const trial = previewSocket(engine, initial, id, 0);
    if (!targets.length) {
      assert.equal(trial.ok, false, id + ' on ' + base.id);
      continue;
    }
    if (actsAs && /RuneWarping(?:\w+Influence|CreateJewelSocket)$/.test(id)) {
      assert.ok(!trial.ok && /jewellery/.test(trial.reason));
      blocked.push({ id, reason: trial.reason });
      continue;
    }
    if (specialMechanicIds.has(id)) {
      conditional.push(id);
      continue;
    }
    assert.ok(trial.ok, base.id + ' ' + id + ' ' + trial.reason);
    const lines = key => [...new Set(targets.flatMap(category => (raw.categories[category][key] ?? []).map(clean)))];
    session.socket(id, 0);
    assert.equal(validateItem(engine, session.item), null);
    assert.deepEqual(session.item.sockets[0].effects, lines('stat_text'));
    assert.deepEqual(canonicalBondedEffects(session.item, id), lines('bonded_stat_text'));
    assert.equal(session.spentById[id], 1);
    assert.ok(session.undo());
    assert.deepEqual(session.item, initial);
    placed.push(id);
  }
  assert.ok(placed.length > 0);
  native.push({ id: base.id, effectClass, slots: expected, examined: ruleIds.length, placed, blocked, conditional });
}
assert.equal(native.length, targetMatrix.native.length);
assert.ok(native.length > 0);
for (const row of identityStatuses) {
  const blocked = native.filter(base => base.blocked.some(effect => effect.id === row.id));
  if (!blocked.length) continue;
  row.status = 'partial';
  row.nativeRestrictions = blocked.map(base => ({
    baseId: base.id, effectClass: base.effectClass, reason: base.blocked.find(r => r.id === row.id).reason,
  }));
}
const identityStatusCounts = statusCounts();
const result = {schemaVersion: 5, native, sourceRevision: targetMatrix.revision, hashes: {
  itemCatalog: sha(catalogBytes), pinnedAugments: sha(augmentBytes), targetMatrix: sha(matrixBytes), currencyCatalog: sha(currencyBytes),
  pinnedBaseItems: sha(baseBytes), pinnedRawMods: sha(rawModsBytes),
}, artificer: {id: artificerId ?? null, name: "Artificer's Orb",
  pinnedDescription: artificerSource?.properties?.description ?? null}, counts: {...counts, identityStatusCounts,
    nativeBases: native.length, nativeChecks: native.length * ruleIds.length,
    nativePlacements: native.reduce((sum, row) => sum + row.placed.length, 0),
    nativeUnresolved: native.reduce((sum, row) => sum + row.blocked.length, 0)}, controls, identityStatuses, specialMechanics,
  bondedDisplay: {behavior: 'canonicalBondedEffects returns pinned bonded text for the target item; activation is conditional and not simulated',
    witnessCount: witnesses.filter((row) => row.conditional.bondedStatText.length).length,
    lines: [...new Map(witnesses.flatMap((row) => row.conditional.bondedStatText.map((line) =>
      [`${row.id}|${line}`, {id: row.id, name: row.name, itemClass: row.itemClass, line}]))).values()]},
  gaps, witnesses};
const text = `${JSON.stringify(result, null, 2)}\n`;
if (check) assert.equal(sha(await readFile(outputPath)), sha(Buffer.from(text)), 'Socket witness report drifted. Rerun without --check.');
else await writeFile(outputPath, text);
console.log(JSON.stringify({counts, controls, gaps: gaps.slice(0, 12)}, null, 2));
