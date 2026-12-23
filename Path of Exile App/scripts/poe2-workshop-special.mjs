import { readFile } from 'node:fs/promises';
import { emitWorkshopFile } from './poe2-workshop-output.mjs';
import { directChance, restrictedChance, reviewChanceGroup, focusAcquisition, focusIndex, ancientsRule } from './poe2-workshop-chance-inputs.mjs';
import { isExactChanceTemplate, uniqueTemplates } from '../crafting-engine/poe2/unique-template.ts';
import { currencyEvidence } from '../crafting-engine/poe2/support.ts';
import { createHash } from 'node:crypto';

const sourcePath = new URL('../data-sources/poe2/items/raw/base_items.json', import.meta.url);
const outputPath = new URL('../crafting-engine/poe2/special-registry.json', import.meta.url);
const raw = await readFile(sourcePath);
const records = JSON.parse(raw);
const itemsRaw = await readFile(new URL('../renderer/public/poe2/items/items.json', import.meta.url));
const itemCatalog = JSON.parse(itemsRaw);
const wanted = new Set([
  'CurrencyUpgradeRandomly', 'CurrencyCorrupt', 'CurrencyDuplicate', 'CurrencyHinekorasLock',
  'OmenOnChanceNotDestroy', 'OmenOnChanceAncientOrb', 'OmenOnVaalRemoveDoNothingOutcome',
  'OmenOnDivineSanctify', 'OmenOnDivineRerollImplicits',
  'CurrencyIncursionExtractAllSocketablesCurrency', 'CurrencyIncursionModifySoulCore',
  'CurrencyIncursionDoubleCorrupt',
  'CurrencyIncursionMutateUnique', 'CurrencyIncursionWeaponOrArmourQualityHigh',
  'CurrencyIncursionMartialWeaponQuality', 'CurrencyIncursionCasterWeaponQuality',
  'CurrencyIncursionJewelleryQuality', 'CurrencyIncursionMutateCorruptionEnchantWeapon',
  'CurrencyIncursionMutateCorruptionEnchantArmour', 'CurrencyIncursionMutateCorruptionEnchantJewellery',
  'CurrencyIncursionMutateCorruptionEnchantJewel', 'CurrencyIncursionCorruptTablet',
]);
const groups = Object.groupBy(itemCatalog.uniques.filter(u => u.baseId), row => row.baseId);
for (const name of directChance.keys()) {
  if (restrictedChance.has(name) || itemCatalog.uniques.filter(u => u.name === name).length !== 1)
    throw Error('Ambiguous Chance evidence for ' + name);
}
const templates = new Map(uniqueTemplates(itemCatalog.uniques).map(row => [row.id, row]));
const bases = new Map(itemCatalog.bases.map(b => [b.id, b]));
const rows = Object.entries(records)
  .filter(([path, row]) => wanted.has(path.split('/').at(-1)) && row.release_state === 'released')
  .map(([path, row]) => ({
    id: path,
    name: row.name,
    itemClass: row.item_class,
    tags: row.tags,
    description: row.properties?.description ?? null,
    directions: row.properties?.directions ?? null,
    disposition: currencyEvidence(path) ?? { status: 'unknown' },
  }));
if (rows.length !== wanted.size) throw new Error(`Expected ${wanted.size} pinned records, found ${rows.length}.`);
const output = {
  source: 'RePoE PoE2 pinned raw base_items.json; project pin poe2-1.0.0-hotfix9 / export 1.0.0.2.8',
  sourceSha256: createHash('sha256').update(raw).digest('hex'),
  uniqueSourceSha256: createHash('sha256').update(itemsRaw).digest('hex'),
  uniqueSource: itemCatalog.source,
  chanceEvidence: 'Patch 1.0 guide targets and individually documented world drops. Every candidate sharing a base must be reviewed. Restricted drops are excluded. Relative weights are unknown.',
  excludedDrops: [...restrictedChance].map(([name, [source, url]]) => ({name, source, url})),
  items: rows,
  chanceableUniqueCandidates: itemCatalog.uniques
    .filter(unique => directChance.has(unique.name) && bases.has(unique.baseId) &&
      records[unique.baseId]?.release_state === 'released' &&
      reviewChanceGroup(groups[unique.baseId], u => templates.has(u.id) && isExactChanceTemplate(u)).complete)
    .map(unique => {
      const { modifiers, sockets } = templates.get(unique.id);
      return {
        id: unique.id, name: unique.name, baseId: unique.baseId,
        itemClass: bases.get(unique.baseId).itemClass, rarity: unique.rarity,
        chanceable: true, modifiers, sockets,
        evidence: directChance.get(unique.name),
      };
    }),
};
// Refuse to issue a class-wide guarantee after any addition, omission or source change.
const focusRecords = itemCatalog.uniques.filter(u => u.itemClass === 'Focus');
const focusPool = output.chanceableUniqueCandidates.filter(u => u.itemClass === 'Focus');
const ordinaryFoci = [...bases.values()].filter(b => b.itemClass === 'Focus' && !b.tags.includes('runeforged'));
if (focusRecords.length !== 8 || focusPool.length !== focusRecords.length ||
    new Set(focusRecords.map(u => u.name)).size !== focusAcquisition.size ||
    focusRecords.some(u => !focusAcquisition.has(u.name) || !focusPool.some(r => r.id === u.id) ||
      records[u.baseId]?.release_state !== 'released' || !ordinaryFoci.some(b => b.id === u.baseId)) ||
    ordinaryFoci.length !== 23 || ordinaryFoci.some(b => b.implicit.length || records[b.id]?.release_state !== 'released'))
  throw Error('The reviewed Focus class or its unique pool changed. Recheck Ancients membership.');
const ancients = [{
  itemClass: 'Focus',
  minimumReviewedLevel: Math.max(...focusRecords.map(u => bases.get(u.baseId).dropLevel)),
  inputs: ordinaryFoci.map(b => b.id),
  outcomes: focusPool.map(u => u.id),
}];
output.ancients = ancients.map(pool => ({ ...pool, rule: ancientsRule, classIndex: focusIndex,
  evidence: focusPool.map(({ id, name, evidence }) => ({ id, name, evidence })),
  scope: 'Unmodified ordinary bases at or above the highest outcome drop level. Uniform sampling is an estimate.',
}));
if (rows.some(row => row.disposition.status === 'unknown'))
  throw Error('Special identity missing runtime evidence.');
const generatedPoolSource = `// Generated by scripts/poe2-workshop-special.mjs; do not edit.
import type { ChanceUnique, AncientsPool } from './special.ts';

export const generatedChanceUniques: readonly ChanceUnique[] = Object.freeze(${JSON.stringify(output.chanceableUniqueCandidates.map(({evidence, ...unique}) => unique), null, 2)});

export const generatedAncientsPools: readonly AncientsPool[] = Object.freeze(${JSON.stringify(ancients, null, 2)});
`;
emitWorkshopFile(new URL('../crafting-engine/poe2/special-pools.generated.ts', import.meta.url), generatedPoolSource);
emitWorkshopFile(outputPath, `${JSON.stringify(output, null, 2)}\n`);
console.log(`Verified ${rows.length} pinned special records and ${output.chanceableUniqueCandidates.length} verified Chance outcomes on ${new Set(output.chanceableUniqueCandidates.map(u => u.baseId)).size} bases.`);
