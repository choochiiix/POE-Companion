import type { Catalog, Index } from './types.ts';

type KindTally = {
  records: number;
  withClauses: number;
  empty: number;
  current: number;
  historical: number;
  mappedRecords: number;
  authoredClauses: number;
  mapped: number;
  unresolved: number;
  structured: number;
  reviewed: number;
  partial: number;
  examples: string[];
};
type FamilyTally = { clauses: number; mapped: number; unresolved: number; examples: string[] };
type RuleTally = {
  rules: number;
  structured: number;
  reviewed: number;
  partial: number;
  examples: string[];
};

function familyOf(text: string): string {
  const s = text.toLowerCase();
  if (/convert|as extra|gain .*damage/.test(s)) return 'conversion';
  if (/ignite|shock|chill|freeze|poison|ailment/.test(s)) return 'ailment';
  if (/trigger|when you|when .*hit|on hit/.test(s)) return 'trigger';
  if (/per \d+|per 1 |increased .*damage|more .*damage|strength|dexterity|intelligence/.test(s))
    return 'scaling';
  if (/recover|regenerate|leech/.test(s)) return 'recovery';
  if (/mana|energy|charge|cost|consume|gain .*spirit/.test(s)) return 'resource';
  if (/prevent|reduce .*damage|resistance|armour|evasion|deflect/.test(s)) return 'defence';
  if (/cannot|cannot be|less .*damage|reduced .*duration/.test(s)) return 'drawback';
  if (/grant|grants|gain .*skill|skills granted/.test(s)) return 'grant';
  if (/strike|attack|spell|weapon|hit|projectile/.test(s)) return 'delivery';
  return 'unclassified';
}

/** Count distinct source rows by their owner. A joined keyword is counted
 * once even if hundreds of hits depend on it. A level table covers only rows
 * whose structured minimum and maximum were each verified. */
export function auditCatalog(catalog: Catalog, index: Index) {
  const audit = auditing(catalog, index);
  let step = audit.next();
  while (!step.done) step = audit.next();
  return step.value;
}

/** Use the same counts in the offline report and the on-demand player view. */
export function* auditing(catalog: Catalog, index: Index) {
  let processed = 0;
  const entitiesByKind: Record<string, KindTally> = {};
  const clausesByFamily: Record<string, FamilyTally> = {};
  const rulesByFamily: Record<string, RuleTally> = {};
  const emptyEntityIds: string[] = [],
    grantIssues: string[] = [],
    conflictExamples: string[] = [];
  const rulesByMapping: Record<string, number> = {};
  const mappingByClause = new Map<string, Set<string>>();
  let conflictRuleCount = 0,
    currentUniqueWithoutModifiers = 0;
  const uniqueGaps: string[] = [];
  for (const rule of index.rules) {
    if (++processed % 128 === 0) yield;
    const mapping = rule.mapping ?? 'partial';
    const tally = (rulesByFamily[rule.family] ??= {
      rules: 0,
      structured: 0,
      reviewed: 0,
      partial: 0,
      examples: [],
    });
    tally.rules++;
    tally[mapping]++;
    if (tally.examples.length < 5 && !tally.examples.includes(rule.entity))
      tally.examples.push(rule.entity);
    rulesByMapping[mapping] = (rulesByMapping[mapping] ?? 0) + 1;
    for (const c of rule.levels ?? [rule.clause]) {
      const key = (rule.clauseOwner ?? rule.entity) + '\0' + c.id;
      const mappings = mappingByClause.get(key) ?? new Set<string>();
      mappings.add(mapping);
      mappingByClause.set(key, mappings);
    }
    if (rule.forbids?.length) {
      conflictRuleCount++;
      if (conflictExamples.length < 10) conflictExamples.push(rule.entity + ' · ' + rule.clause.id);
    }
  }
  const mappedClausesByMapping: Record<string, number> = {};
  let mappedClauseCount = 0,
    duplicateClauseIds = 0,
    clausesWithoutReferences = 0,
    emptyTextClauses = 0,
    noiseClauses = 0,
    definitionClauses = 0,
    mappedDefinitionClauses = 0;
  for (const e of catalog.entities) {
    if (++processed % 128 === 0) yield;
    const k = (entitiesByKind[e.kind] ??= {
      records: 0,
      withClauses: 0,
      empty: 0,
      current: 0,
      historical: 0,
      mappedRecords: 0,
      authoredClauses: 0,
      mapped: 0,
      unresolved: 0,
      structured: 0,
      reviewed: 0,
      partial: 0,
      examples: [],
    });
    k.records++;
    if (e.clauses.length) k.withClauses++;
    else {
      k.empty++;
      emptyEntityIds.push(e.id);
    }
    if (e.kind === 'unique') {
      if (e.selectable) {
        k.current++;
        if (!e.grants?.length && !e.clauses.some((c) => !c.noise && !c.id.endsWith(':identity'))) {
          currentUniqueWithoutModifiers++;
          if (uniqueGaps.length < 20) uniqueGaps.push(e.id);
        }
      } else k.historical++;
    }
    for (const issue of e.issues ?? []) grantIssues.push(e.id + ' · ' + issue);
    const clauseIds = new Set<string>();
    let mapped = false;
    for (const c of e.clauses) {
      if (clauseIds.has(c.id)) duplicateClauseIds++;
      else clauseIds.add(c.id);
      if (!c.refs.length) clausesWithoutReferences++;
      if (!c.text.trim()) emptyTextClauses++;
      if (c.noise) noiseClauses++;
      const definition = /^(Delivery|Equipment) definition: /.test(c.text);
      if (definition) definitionClauses++;
      else if (!c.noise) k.authoredClauses++;
      const family = c.noise ? 'source noise' : definition ? 'definition' : familyOf(c.text);
      const row = (clausesByFamily[family] ??= {
        clauses: 0,
        mapped: 0,
        unresolved: 0,
        examples: [],
      });
      row.clauses++;
      const key = e.id + '\0' + c.id;
      const mappings = mappingByClause.get(key);
      if (mappings) {
        for (const m of mappings) mappedClausesByMapping[m] = (mappedClausesByMapping[m] ?? 0) + 1;
        const strongest = mappings.has('structured')
          ? 'structured'
          : mappings.has('reviewed')
            ? 'reviewed'
            : 'partial';
        k[strongest]++;
        k.mapped++;
        row.mapped++;
        mappedClauseCount++;
        mapped = true;
        if (definition) mappedDefinitionClauses++;
        mappingByClause.delete(key);
      } else {
        k.unresolved++;
        row.unresolved++;
        const example = e.id + ' · ' + c.id + ' · ' + c.text.slice(0, 160);
        if (row.examples.length < 6) row.examples.push(example);
        if (k.examples.length < 4 && !c.noise && !definition) k.examples.push(example);
      }
    }
    if (mapped) k.mappedRecords++;
  }
  return {
    entitiesByKind,
    clausesByFamily,
    emptyEntityIds,
    mappedClauseCount,
    coverage: {
      rules: index.rules.length,
      rulesByFamily,
      rulesByMapping,
      mappedClausesByMapping,
      conflictRuleCount,
      conflictExamples,
      duplicateClauseIds,
      clausesWithoutReferences,
      emptyTextClauses,
      noiseClauses,
      definitionClauses,
      mappedDefinitionClauses,
      currentUniqueWithoutModifiers,
      uniqueGaps,
      grantIssues: grantIssues.length,
      conflictingGrants: grantIssues.filter((s) => s.includes('Grant conflict')).length,
      grantExamples: grantIssues.slice(0, 30),
      unboundEvidence: mappingByClause.size,
      unboundExamples: [...mappingByClause.keys()].slice(0, 10),
    },
  };
}
export type CatalogAudit = ReturnType<typeof auditCatalog>;
