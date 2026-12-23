import { readFile } from 'node:fs/promises';
import { emitWorkshopFile } from './poe2-workshop-output.mjs';
import { createHash } from 'node:crypto';

const guideUrl = 'https://brandon-van-zyl.github.io/poe2-crafting-guide/uniques/chancing/';
const wikiChanceUrl = 'https://www.poe2wiki.net/wiki/Orb_of_Chance';
const poe2dbOmenUrl = 'https://poe2db.tw/us/Omen';
const poe2dbBaseIndexUrl = 'https://poe2database.com/orb-of-chance-bases';
const bramblejackWikiUrl = 'https://www.poe2wiki.net/wiki/Bramblejack';
const bramblejackExileDbUrl = 'https://exiledb.com/uniques/bramblejack';

import { isExactChanceTemplate as hasCompleteText } from '../crafting-engine/poe2/unique-template.ts';
import { directChance, guideTargets, restrictedChance, reviewChanceGroup, unlinkedChanceBases } from './poe2-workshop-chance-inputs.mjs';

const appRoot = new URL('../', import.meta.url);
function sourcePath(url) {
  if (!url.href.startsWith(appRoot.href)) throw Error('Expected a source under the app directory.');
  return decodeURIComponent(url.href.slice(appRoot.href.length));
}

const files = {
  rawUniques: new URL('../data-sources/poe2/items/raw/uniques.json', import.meta.url),
  rawBases: new URL('../data-sources/poe2/items/raw/base_items.json', import.meta.url),
  catalog: new URL('../renderer/public/poe2/items/items.json', import.meta.url),
  currentRegistry: new URL('../crafting-engine/poe2/special-registry.json', import.meta.url),
  output: new URL('../docs/POE2-WORKSHOP-CHANCE-AUDIT.json', import.meta.url),
};

const bytes = Object.fromEntries(await Promise.all(
  Object.entries(files).filter(([key]) => key !== 'output')
    .map(async ([key, path]) => [key, await readFile(path)]),
));
const parsed = Object.fromEntries(Object.entries(bytes).map(([key, value]) => [key, JSON.parse(value)]));
const catalog = parsed.catalog;
const rawBases = parsed.rawBases;
const uniques = catalog.uniques;
const reviewedPools = parsed.currentRegistry.ancients;
const classPool = new Map(reviewedPools.flatMap(pool => pool.outcomes.map(id => [id, pool.itemClass])));
const currentIds = new Set(parsed.currentRegistry.chanceableUniqueCandidates.map(row => row.id));
const targets = new Set(guideTargets);
if (guideTargets.length !== 80 || targets.size !== 80) {
  throw new Error(`Guide target transcription must contain 80 distinct names; got ${targets.size}.`);
}

const byName = new Map();
const byBase = new Map();
for (const unique of uniques) {
  const nameMatches = byName.get(unique.name) ?? [];
  nameMatches.push(unique);
  byName.set(unique.name, nameMatches);
  const baseMatches = byBase.get(unique.baseId) ?? [];
  baseMatches.push(unique);
  byBase.set(unique.baseId, baseMatches);
}

const candidateRows = guideTargets.map(name => {
  const matches = byName.get(name) ?? [];
  if (matches.length !== 1) {
    return {
      name,
      evidence: 'Guide top-80 list explicitly calls this a chanceable unique.',
      localMatches: matches.map(unique => unique.id),
      guideChanceableWitness: false,
      implementableExactPool: false,
      exclusion: matches.length ? 'Name does not uniquely identify one pinned catalog record.'
        : 'No matching unique in the pinned released equippable item catalog.',
    };
  }
  const unique = matches[0];
  const base = rawBases[unique.baseId];
  const sameBase = byBase.get(unique.baseId) ?? [];
  const completeText = hasCompleteText(unique);
  const baseReleased = base?.release_state === 'released';
  const group = reviewChanceGroup(sameBase, hasCompleteText);
  const candidate = baseReleased && group.complete && completeText;
  const reasons = [];
  if (!base) reasons.push('Exact unique baseId is absent from pinned raw base_items.json.');
  else if (!baseReleased) reasons.push(`Base release_state is ${base.release_state ?? 'missing'}.`);
  if (group.unresolved.length) reasons.push('Unresolved same-base acquisition: ' + group.unresolved.map(u => u.name).join(', '));
  if (group.incomplete.length) reasons.push('Incomplete template in the same pool: ' + group.incomplete.map(u => u.name).join(', '));
  if (!completeText) reasons.push('Missing or multi-axis current modifier text, or the implicit block does not match the exact base.');
  const rawRecord = parsed.rawUniques[String(unique.source?.recordId)];
  return {
    name,
    uniqueId: unique.id,
    rawUniqueRecordId: unique.source?.recordId ?? null,
    rawUniqueName: rawRecord?.name ?? null,
    itemClass: unique.itemClass,
    baseType: unique.baseType,
    baseId: unique.baseId,
    baseReleaseState: base?.release_state ?? null,
    sameBaseUniqueIds: sameBase.map(other => other.id),
    sameBaseUniqueNames: sameBase.map(other => other.name),
    reviewedCandidates: group.eligible.map(u => u.id),
    restricted: sameBase.filter(u => restrictedChance.has(u.name)).map(u => u.id),
    currentModifierTextComplete: completeText,
    inCurrentGeneratedRegistry: currentIds.has(unique.id),
    guide: { url: guideUrl, patchStatement: 'checked against patch 1.0; page says game is on 1.0.0' },
    guideChanceableWitness: true,
    guideEligibilityFields: { pinnedBaseReleased: baseReleased, exactUniqueIdResolved: true },
    implementableExactPool: candidate,
    evidence: candidate
      ? 'Explicitly listed by the patch-1.0 guide; exact pinned base is released; all names sharing the exact base are reviewed and eligible templates are complete.'
      : null,
    exclusionReasons: reasons,
  };
});

const inventoryRows = uniques.map(unique => {
  const sameBase = byBase.get(unique.baseId) ?? [];
  const base = rawBases[unique.baseId];
  return {
    uniqueId: unique.id,
    name: unique.name,
    itemClass: unique.itemClass,
    baseType: unique.baseType,
    baseId: unique.baseId,
    rawUniqueRecordId: unique.source?.recordId ?? null,
    baseReleaseState: base?.release_state ?? null,
    guideListed: targets.has(unique.name),
    currentExactChanceWitness: currentIds.has(unique.id),
    unresolvedBaseSiblings: unlinkedChanceBases.get(unique.baseType)?.filter(name => !sameBase.some(u => u.name === name)) ?? [],
    acquisition: directChance.has(unique.name) ? { type: 'ordinary', url: directChance.get(unique.name) } :
      restrictedChance.has(unique.name) ? { type: 'restricted', source: restrictedChance.get(unique.name)[0],
        url: restrictedChance.get(unique.name)[1] } : { type: 'unresolved' },
    sameBaseUniqueCount: sameBase.length,
    sameBaseUniqueIds: sameBase.map(other => other.id),
    currentModifierTextComplete: hasCompleteText(unique),
    classWidePoolStatus: classPool.has(unique.id)
      ? 'Reviewed same-class outcome. See the class membership, acquisition links and limits in reviewedAncientsPools.'
      : targets.has(unique.name)
      ? 'guide-listed chanceable witness; candidate for this item class only, not proof of a complete class pool'
      : 'not in guide top-80; chance eligibility and inclusion in an Ancients class pool unresolved',
  };
});

const report = {
  generatedAt: '2026-12-22',
  targetPatch: 'PoE2 1.0.0 Hotfix 9; RePoE export 1.0.0.2.8',
  pinnedSources: {
    repoe: catalog.source,
    files: Object.fromEntries(Object.entries(bytes).map(([key, value]) => [
      key,
      { path: sourcePath(files[key]), sha256: createHash('sha256').update(value).digest('hex') },
    ])),
  },
  evidence: [
    {
      url: guideUrl,
      retrieved: '2026-12-22',
      patch: 'Guide states checked against patch 1.0 / game 1.0.0; last updated 2026-12-08.',
      field: 'Chanceable unique witness list, exact base mapping, Chance normal-to-unique-or-destroy rules, multi-unique rarity note, undisclosed odds.',
      limitation: 'The page labels this a price-ranked top-80 list. It is not a complete unique catalog or a complete pool export.',
    },
    {
      url: poe2dbOmenUrl,
      retrieved: '2026-12-22',
      patch: 'Current community reference; patch identity not declared in the fetched page.',
      field: 'Omen of the Ancients says Orb of Chance upgrades to a random Unique of the same Item Class; Omen of Chance prevents destruction.',
      limitation: 'Does not enumerate eligible uniques, exclude restricted drops, or define class pool weights.',
    },
    {
      url: wikiChanceUrl,
      retrieved: '2026-12-22',
      patch: 'Current community reference; direct page open was unavailable to the research tool.',
      field: 'Search-indexed summary states Chance cannot be used when there is no unique version or all unique versions are drop-restricted.',
      limitation: 'Secondary wiki corroboration only; not used to add candidates.',
    },
    {
      url: poe2dbBaseIndexUrl,
      retrieved: '2026-12-22',
      patch: 'Current page identifies 409 bases / 504 uniques; newer than the pinned 1.0 dataset and version-mixed.',
      field: 'Current class/base grouping and visible source labels such as boss-only and no-longer-obtainable.',
      limitation: 'Cannot establish 1.0 eligibility; specifically excluded from candidate admission.',
    },
    {
      url: bramblejackWikiUrl,
      retrieved: '2026-12-22',
      patch: 'Search-indexed unique page identifies it as a chanceable Rusted Cuirass; page search result is crawled five months ago and version history reports 0.1.0 introduction / 0.1.1 stat change.',
      field: 'Explicit Bramblejack acquisition statement: it can drop anywhere and can be chanced.',
      limitation: 'Community wiki, not an official patch-matched eligibility export; use as corroboration alongside singleton pinned data.',
    },
    {
      url: bramblejackExileDbUrl,
      retrieved: '2026-12-22',
      patch: 'ExileDB page says checked against game files at 0.5.5.',
      field: 'Explicit “Orb of Chance” acquisition row for Bramblejack, saying to chance a Rusted Cuirass and that it is the only unique on it.',
      limitation: 'Patch 0.5.5 evidence, not exact 1.0 target patch; used as secondary corroboration only.',
    },
  ],
  decision: {
    exactBaseChance: 'Eligible names have individual guide or acquisition evidence. A base is available only if all known outcomes are classified and all eligible results have complete text.',
    ancients: 'Do not treat the guide list as a complete same-item-class pool. It is only the top 80 by price; adding its listed entries to an Ancients outcome set would omit unknown eligible uniques. The pinned local records have no unique release-state or drop-restriction field, and the current database source labels are post-pin/version-mixed.',
    implementation: 'Admit complete, independently cross-checked classes in reviewedAncientsPools only. The input level floor avoids uncertain level filters. The same-class guarantee is sourced. Relative weights are unknown and sampled uniformly.',
  },
  reviewedAncientsPools: reviewedPools,
  exactChancePools: Object.groupBy(parsed.currentRegistry.chanceableUniqueCandidates, row => row.baseId),
  counts: {
    exactChanceBases: new Set(parsed.currentRegistry.chanceableUniqueCandidates.map(row => row.baseId)).size,
    exactChanceOutcomes: currentIds.size,
    reviewedAncientsClasses: reviewedPools.length,
    reviewedAncientsInputs: reviewedPools.reduce((n, pool) => n + pool.inputs.length, 0),
    reviewedAncientsOutcomes: classPool.size,
    pinnedReleasedCatalogUniques: uniques.length,
    guideTop80Names: guideTargets.length,
    guideNamesMatchedOnce: candidateRows.filter(row => row.uniqueId).length,
    guideNamesMissingOrAmbiguous: candidateRows.filter(row => !row.uniqueId).length,
    guideChanceableWitnessesWithPinnedIdentity: candidateRows.filter(row => row.guideChanceableWitness).length,
    guideListedImplementableExactPools: candidateRows.filter(row => row.implementableExactPool).length,
    currentRegistryMatchesAmongImplementableGuidePools: candidateRows.filter(row => row.implementableExactPool && row.inCurrentGeneratedRegistry).length,
    implementableGuidePoolsMissingFromCurrentRegistry: candidateRows.filter(row => row.implementableExactPool && !row.inCurrentGeneratedRegistry).length,
    currentRegistryIdsAbsentFromGuideTop80: [...currentIds].filter(id => !candidateRows.some(row => row.uniqueId === id)).length,
    uniquesWithNoLocalBaseRecord: inventoryRows.filter(row => !row.baseReleaseState).length,
  },
  guideListedCandidates: candidateRows,
  currentRegistryCandidatesAbsentFromGuideTop80: [...currentIds]
    .filter(id => !candidateRows.some(row => row.uniqueId === id))
    .map(id => {
      const unique = uniques.find(row => row.id === id);
      const base = unique && rawBases[unique.baseId];
      return unique ? {
        uniqueId: unique.id,
        name: unique.name,
        itemClass: unique.itemClass,
        baseType: unique.baseType,
        baseId: unique.baseId,
        baseReleaseState: base?.release_state ?? null,
        sameBaseUniqueIds: (byBase.get(unique.baseId) ?? []).map(row => row.id),
        currentModifierTextComplete: hasCompleteText(unique),
        currentRegistryEvidence: directChance.get(unique.name),
        recommendation: 'Keep the exact base and its eligible outcomes together. Weights are unknown.',
      } : { uniqueId: id, exclusion: 'Current registry ID has no matching pinned unique catalog record.' };
    }),
  pinnedUniqueInventoryByRecord: inventoryRows,
  incompleteGuideWitnessesForAncientsByClass: Object.groupBy(
    candidateRows.filter(row => row.guideChanceableWitness && row.baseReleaseState === 'released' && !classPool.has(row.uniqueId)),
    row => uniques.find(unique => unique.id === row.uniqueId).itemClass,
  ),
  unresolvedAncientsInventoryByClass: Object.groupBy(
    inventoryRows.filter(row => !row.guideListed && row.baseReleaseState === 'released' && !classPool.has(row.uniqueId)),
    row => row.itemClass,
  ),
};

emitWorkshopFile(files.output, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Verified audit for ${report.counts.pinnedReleasedCatalogUniques} pinned uniques; ${report.counts.guideListedImplementableExactPools} guide-backed implementable exact-base candidates, ${report.counts.implementableGuidePoolsMissingFromCurrentRegistry} additional to the current registry.`);
