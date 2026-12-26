import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { app, files, readSources, writeOrCheck } from './poe2-discovery-sources.mjs';
import { normalizeCatalog } from '../calculation-engine/poe2/discovery/catalog.ts';
import { auditCatalog } from '../calculation-engine/poe2/discovery/audit.ts';
import { buildIndex } from '../calculation-engine/poe2/discovery/index.ts';

const { data, hashes } = await readSources({ hash: true });
const provenanceFiles = {
  items: 'data-sources/poe2/items/provenance.json',
  skills: 'data-sources/poe2/skills/provenance.json',
  tree: 'data-sources/poe2/tree/provenance.json',
  theory: 'data-sources/poe2/theory/provenance.json',
  augments: 'data-sources/poe2/augments/provenance.json',
  character: 'data-sources/poe2/character/provenance.json',
};
const sourceManifests = {};
for (const [key, relative] of Object.entries(provenanceFiles)) {
  const bytes = await readFile(path.join(app, relative));
  sourceManifests[key] = {
    path: relative,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    data: JSON.parse(bytes),
  };
}
const importReportPaths = {
  items: 'data-sources/poe2/items/import-report.json',
  tree: 'data-sources/poe2/tree/import-report.json',
  character: 'data-sources/poe2/character/import-report.json',
};
const importReports = {};
for (const [key, relative] of Object.entries(importReportPaths)) {
  const bytes = await readFile(path.join(app, relative));
  importReports[key] = {
    path: relative,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    data: JSON.parse(bytes),
  };
}
const catalog = normalizeCatalog(data);
const index = buildIndex(catalog);
const recipes = index.entities.filter((e) => e.instillation);
const audit = auditCatalog(catalog, index);
const allItems = [...(data.catalog.uniques ?? []), ...(data.catalog.bases ?? [])];
const oro = allItems.filter((row) => /oro'?s sacrifice/i.test(`${row.name} ${row.baseType}`));
const oroGemMatches = data.skills.gems.filter((row) => /oro'?s sacrifice/i.test(row.name));
const oroAudit = oro
  .map((row) => ({
    id: row.id,
    name: row.name,
    skillsGranted: row.skillsGranted ?? [],
    explicit: (row.explicit ?? []).map((x) => x.text),
    source: data.catalog.source,
  }))
  .concat(
    oroGemMatches.map((row) => ({
      id: row.id,
      name: row.name,
      grantIds: row.grantIds ?? [],
      definitionCount: row.skillDefinitions?.length ?? 0,
    })),
  );
const report = {
  generatedBy: 'scripts/poe2-discovery-audit.mjs',
  instillationAccess: {
    source: 'crafting-engine/poe2/distillation-recipes.generated.ts',
    generator: 'scripts/poe2-workshop-distillation.mjs',
    matchedNotables: recipes.length,
    matchedClauses: recipes.reduce((n, e) => n + e.instillation.clauses.length, 0),
    boundary:
      'Exact ordered recipe access only. Combat effects and passive allocation are evaluated separately.',
  },
  sourceArtifacts: Object.fromEntries(
    Object.entries(files).map(([key, path]) => [
      key,
      { path, sha256: hashes[path], version: catalog.manifest[key === 'items' ? 'items' : key] },
    ]),
  ),
  sourceManifests,
  importReports: {
    items: {
      path: importReports.items.path,
      sha256: importReports.items.sha256,
      report: importReports.items.data,
    },
    tree: {
      path: importReports.tree.path,
      sha256: importReports.tree.sha256,
      counts: importReports.tree.data.counts,
      unmappedAscendancyIds: importReports.tree.data.unmappedAscendancyIds,
      classOverrideMisses: importReports.tree.data.classOverrideMisses,
      exclusions: importReports.tree.data.exclusions,
    },
    character: {
      path: importReports.character.path,
      sha256: importReports.character.sha256,
      counts: importReports.character.data.counts,
      unresolved: importReports.character.data.unresolved,
      exclusions: importReports.character.data.exclusions,
    },
    augments: { counts: data.augments.report },
  },
  revision: catalog.revision,
  indexRevision: index.revision,
  counting: {
    records:
      'Applies to every normalized record, including separate historical variants, tree choices and empty terms.',
    clauses:
      'Counts all source clauses, including separately reported metadata definitions and noise. Entity coverage uses the strongest verified mapping for each source clause. Mapping buckets may overlap.',
    rules:
      'Each executable effect counts once. Exact level rows count toward clause coverage separately. A shared keyword counts only once for its own source.',
    buckets:
      'First text match for triage only. See rulesByFamily for the actual executable mechanism categories.',
  },
  denominators: {
    records: catalog.entities.length,
    clauses: catalog.entities.reduce((n, e) => n + e.clauses.length, 0),
    clausesMappedByCurrentRules: audit.mappedClauseCount,
  },
  sourceRecordCounts: {
    itemBases: data.catalog.bases?.length ?? 0,
    uniques: data.catalog.uniques?.length ?? 0,
    modifiers: data.catalog.mods?.length ?? 0,
    skillAndSupportGems: data.skills.gems?.length ?? 0,
    treeNodes: Array.isArray(data.tree.nodes)
      ? data.tree.nodes.length
      : Object.keys(data.tree.nodes ?? {}).length,
    theoryTerms: data.theory.terms?.length ?? 0,
    augments: data.augments.entries?.length ?? 0,
    classes: data.character.classes?.length ?? 0,
  },
  entitiesByKind: audit.entitiesByKind,
  clausesByFamily: audit.clausesByFamily,
  malformedOrEmptyEntityIds: audit.emptyEntityIds.slice(0, 80),
  emptyEntityCount: audit.emptyEntityIds.length,
  instillationAccess: {
    orderedRecipes: index.instillations?.byRecipe.size ?? 0,
    installedClauseCount: [...(index.instillations?.byPassive.values() ?? [])].reduce(
      (n, p) => n + p.installed.length,
      0,
    ),
    ordinaryAndConcentratedCurrencies: index.instillations?.byCurrency.size ?? 0,
    scope:
      'Separate from combat rules. Checking a recipe does not allocate the passive or equip its effects.',
  },
  jewelSocketEvidence: {
    listed: data.tree.jewelSlots.length,
    ordinary: index.rules.filter(
      (r) => r.gives === 'jewel:access' && r.entity.startsWith('passive:'),
    ).length,
    specialOrUnsupportedIds: data.tree.jewelSlots.filter(
      (id) =>
        data.tree.nodes[id] &&
        !index.byEntity.get('passive:' + id)?.some((r) => r.gives === 'jewel:access'),
    ),
    missingTreeNodeIds: data.tree.jewelSlots.filter((id) => !data.tree.nodes[id]),
    scope:
      'An ordinary socket requires matching type, ordinary source label, flag and listed ID. Special or missing entries grant no ordinary access.',
  },
  mappingCoverage: audit.coverage,
  normalizationIssues: catalog.issues,
  malformedEntryCount: catalog.issues.length,
  itemGrantReferences: allItems.reduce((n, x) => n + (x.skillsGranted?.length ?? 0), 0),
  unresolvedItemReferences: allItems.flatMap((x) =>
    (x.skillsGranted ?? [])
      .filter((id) => !data.skills.gems.some((g) => g.id === id && g.skillDefinitions?.length))
      .map((id) => ({ id, source: x.id })),
  ),
  missingGrantDefinitionCount: catalog.issues.filter((issue) =>
    issue.includes('grant IDs have no delivered skill definition'),
  ).length,
  missingGrantDefinitionExamples: catalog.issues
    .filter((issue) => issue.includes('grant IDs have no delivered skill definition'))
    .slice(0, 40),
  knownCaseOrosSacrifice: oroAudit,
  itemSourceVersionNote:
    'items/items.json declares RePoE dataVersion 1.0.0.2.8; its generator provenance explicitly does not claim exact Hotfix 9 alignment. Skills and theory snapshots label game patch 1.0.0 Hotfix 9 while carrying their own dataset version. Tree is a separate 1.0.0 export.',
};
const out = 'docs/theorycrafting-catalog-audit.json';
await writeOrCheck(out, report);
const { unboundEvidence, emptyTextClauses, duplicateClauseIds, clausesWithoutReferences } =
  audit.coverage;
console.log({
  output: out,
  revision: report.indexRevision,
  ...report.denominators,
  rules: index.rules.length,
  empty: audit.emptyEntityIds.length,
  unboundEvidence,
});
if (
  unboundEvidence ||
  emptyTextClauses ||
  duplicateClauseIds ||
  clausesWithoutReferences ||
  catalog.issues.length ||
  index.issues.length
)
  throw new Error('Review unbound, malformed, duplicate or incomplete evidence in ' + out);
