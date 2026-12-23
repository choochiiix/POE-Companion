import { equipmentForWorkshop } from '../crafting-engine/poe2/engine.ts';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseCatalog, createEngine, createItem, eligibleMods, SeededRng } from '../crafting-engine/poe2/engine.ts';
import { CraftSession } from '../crafting-engine/poe2/session.ts';
import { essenceCandidates, essenceForcedMods, essenceItemLevelFloor, essenceTargetRules, isRareEssence } from '../crafting-engine/poe2/essences.ts';

const root = path.resolve(import.meta.dirname, '..');
const catalogPath = path.join(root, 'renderer/public/poe2/items/items.json');
const catalogBytes = fs.readFileSync(catalogPath);
const catalog = equipmentForWorkshop(parseCatalog(JSON.parse(catalogBytes.toString('utf8'))));
const allClasses = [...new Set(catalog.bases.map(base => base.itemClass))].sort();
const rules = [];
const failures = [];
const naturalFloors = new Map();
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function valuesFor(mod) {
  return Object.fromEntries(mod.stats.flatMap(stat => stat.min !== null && stat.max !== null
    ? [[stat.id, Math.ceil(stat.min)]] : []));
}
function sessionWitness(engine, base, level, essenceName, modId) {
  const rare = isRareEssence(essenceName);
  for (let seed = 1; seed <= 256; seed++) {
    let item = createItem(base, level, rare ? 'rare' : 'magic');
    if (rare) {
      const blankMagic = createItem(base, level, 'magic');
      const forced = essenceCandidates(engine, item, essenceName).find(mod => mod.id === modId);
      const natural = eligibleMods(engine, blankMagic).find(({ mod }) => mod.id !== modId &&
        !forced.groups.some(group => mod.groups.includes(group)));
      if (!natural) return null;
      item = { ...item, modifiers: [{ id: natural.mod.id, values: valuesFor(natural.mod) }] };
    }
    const session = new CraftSession(engine, item, new SeededRng(seed));
    const result = session.apply(essenceName);
    if (result.ok && session.item.craftedId === modId) {
      const roll = session.item.modifiers.find(row => row.id === modId);
      if (roll?.origin !== 'essence' || roll.sourceId === undefined)
        throw new Error(`Session emitted an unproven roll for ${essenceName}/${modId}/${base.id}`);
      return { seed, sourceId: roll.sourceId, outcomeId: roll.id };
    }
  }
  return null;
}
function minimumNaturalItemLevel(engine, base) {
  if (naturalFloors.has(base.id)) return naturalFloors.get(base.id);
  const baseFloor = Math.max(1, base.dropLevel ?? 1);
  const mods = eligibleMods(engine, createItem(base, 100, 'magic'));
  const floor = mods.reduce((minimum, { mod }) => {
    const itemFloor = Math.max(baseFloor, engine.requiredItemLevelById.get(mod.id) ??
      mod.levelRange?.min ?? mod.requiredLevel ?? 0);
    return Math.min(minimum, itemFloor);
  }, Infinity);
  const result = Number.isFinite(floor) ? floor : null;
  naturalFloors.set(base.id, result);
  return result;
}

for (const rule of essenceTargetRules) {
  for (const modId of rule.modifierIds) {
    const positive = [];
    for (const base of catalog.bases) {
      const minBaseLevel = Math.max(1, base.dropLevel ?? 1);
      const engine = createEngine(catalog, base);
      const ceilingItem = createItem(base, 100, isRareEssence(rule.essenceName) ? 'rare' : 'magic');
      if (!essenceCandidates(engine, ceilingItem, rule.essenceName).some(mod => mod.id === modId)) continue;
      const mod = engine.byId.get(modId);
      const isNatural = engine.mods.some(candidate => candidate.id === modId);
      const isForcedOnly = essenceForcedMods(engine, base).some(candidate => candidate.id === modId) && !isNatural;
      const forcedItemLevelFloor = essenceItemLevelFloor(modId);
      const linkedLevel = engine.requiredItemLevelById.get(modId);
      const naturalFloor = isRareEssence(rule.essenceName) ? minimumNaturalItemLevel(engine, base) : null;
      if (isRareEssence(rule.essenceName) && naturalFloor === null) continue;
      const minItemLevel = Math.max(minBaseLevel, isNatural
        ? linkedLevel ?? mod?.levelRange?.min ?? mod?.requiredLevel ?? 0
        : isForcedOnly ? forcedItemLevelFloor ?? 0
        : 0, naturalFloor ?? 0);
      if (minItemLevel > 100) continue;
      const atFloor = createItem(base, minItemLevel, isRareEssence(rule.essenceName) ? 'rare' : 'magic');
      if (!essenceCandidates(engine, atFloor, rule.essenceName).some(candidate => candidate.id === modId)) {
        failures.push({ essenceName: rule.essenceName, classPhrase: rule.classPhrase, modId,
          baseId: base.id, reason: `Not offered at calculated floor ${minItemLevel}` });
        continue;
      }
      const belowFloor = minItemLevel > minBaseLevel
        ? createItem(base, minItemLevel - 1, isRareEssence(rule.essenceName) ? 'rare' : 'magic') : null;
      const belowFloorRejected = !belowFloor || (isRareEssence(rule.essenceName)
        ? (naturalFloor ?? Infinity) > minBaseLevel ||
          !essenceCandidates(engine, belowFloor, rule.essenceName).some(candidate => candidate.id === modId)
        : !essenceCandidates(engine, belowFloor, rule.essenceName).some(candidate => candidate.id === modId));
      if (!belowFloorRejected) failures.push({ essenceName: rule.essenceName, classPhrase: rule.classPhrase,
        modId, baseId: base.id, reason: `Offered below floor ${minItemLevel}` });
      positive.push({ baseId: base.id, itemClass: base.itemClass, itemLevelFloor: minItemLevel,
        modifierId: modId,
        itemLevelFloorSource: isForcedOnly && forcedItemLevelFloor !== undefined
          ? 'forced-mod-item-level-evidence-and-removable-natural-affix'
          : isRareEssence(rule.essenceName) ? 'removable-natural-modifier-and-base-drop-level'
          : isNatural ? 'exact-base-modifier-link' : 'base-drop-level',
        belowFloorRejected });
    }
    if (!positive.length) {
      failures.push({ essenceName: rule.essenceName, classPhrase: rule.classPhrase, modId,
        reason: 'No positive base witness in pinned catalog' });
      continue;
    }
    const byClass = new Map();
    for (const row of positive) {
      if (!byClass.has(row.itemClass) || row.itemLevelFloor < byClass.get(row.itemClass).itemLevelFloor)
        byClass.set(row.itemClass, row);
    }
    const runtimeWitnesses = [];
    for (const [itemClass, row] of [...byClass].sort(([a], [b]) => a.localeCompare(b))) {
      const base = catalog.bases.find(candidate => candidate.id === row.baseId);
      const engine = createEngine(catalog, base);
      const witness = sessionWitness(engine, base, row.itemLevelFloor, rule.essenceName, modId);
      if (!witness) {
        failures.push({ essenceName: rule.essenceName, classPhrase: rule.classPhrase, modId,
          itemClass, baseId: base.id, reason: 'No successful CraftSession witness in 256 deterministic seeds' });
      } else runtimeWitnesses.push({ itemClass, baseId: base.id, itemLevel: row.itemLevelFloor, ...witness });
    }
    const positiveClasses = new Set(positive.map(row => row.itemClass));
    const negativeClasses = allClasses.filter(itemClass => !positiveClasses.has(itemClass));
    rules.push({ essenceName: rule.essenceName, classPhrase: rule.classPhrase, modifierId: modId,
      positiveBaseCount: positive.length,
      positiveBaseVariants: positive.map(row => [row.baseId, row.itemLevelFloor]),
      allBelowFloorRejected: positive.every(row => row.belowFloorRejected),
      negativeClassWitnesses: negativeClasses.map(itemClass => [itemClass,
        catalog.bases.find(base => base.itemClass === itemClass).id]),
      sessionWitnesses: runtimeWitnesses });
  }
}

const output = {
  patch: catalog.patch,
  generatedFrom: 'renderer/public/poe2/items/items.json and runtime essence target rules',
  sourceHashes: { itemCatalog: hash(catalogBytes) },
  baseClasses: Object.fromEntries(catalog.bases.map(base => [base.id, base.itemClass])),
  targetModifierMatrix: rules,
  summary: {
    targetModifierRows: rules.length,
    positiveBaseVariants: rules.reduce((sum, row) => sum + row.positiveBaseCount, 0),
    positiveSessionWitnesses: rules.reduce((sum, row) => sum + row.sessionWitnesses.length, 0),
    failedWitnesses: failures.length,
  },
};
if (failures.length) {
  console.error(JSON.stringify({ summary: output.summary, failures: failures.slice(0, 40) }, null, 2));
  process.exitCode = 1;
}
const serialized = JSON.stringify(output, null, 2) + '\n';
const outputPath = path.join(root, 'crafting-engine/poe2/essence-runtime-audit.json');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(outputPath) || fs.readFileSync(outputPath, 'utf8') !== serialized) {
    console.error('Essence runtime audit is stale. Run node scripts/poe2-workshop-essence-audit.mjs.');
    process.exitCode = 1;
  } else console.log(`PASS ${output.summary.targetModifierRows} target/mod rows, ${output.summary.positiveBaseVariants} legal base variants and ${output.summary.positiveSessionWitnesses} session witnesses.`);
} else {
  fs.writeFileSync(outputPath, serialized);
  console.log(`Wrote ${outputPath}; ${output.summary.targetModifierRows} target/mod rows, ${output.summary.positiveBaseVariants} legal base variants, ${output.summary.positiveSessionWitnesses} session witnesses, ${failures.length} failures.`);
}
