/** Evidence checks shared by the Phase 3.3 inventory and its regression tests. */
export const dispositions = new Set([
  'supported', 'context-required', 'not-applicable', 'deferred', 'missing-data',
  'ambiguous', 'unreviewed', 'invalid-context',
]);

export function checkDispositionInventory(expectedIds, rows) {
  const problems = [];
  const expected = new Set(expectedIds);
  const seen = new Set();
  const counts = Object.fromEntries([...dispositions].map(status => [status, 0]));
  if (expected.size !== expectedIds.length) problems.push('Duplicate source identities');
  for (const row of rows) {
    if (!expected.has(row.id)) problems.push(`Unexpected source: ${row.id}`);
    if (seen.has(row.id)) problems.push(`Duplicate disposition: ${row.id}`);
    seen.add(row.id);
    if (!dispositions.has(row.status)) {
      problems.push(`Unknown disposition: ${row.id}`);
      continue;
    }
    counts[row.status]++;
    if (!row.provenance || !row.metric || !row.reason)
      problems.push(`Missing provenance, metric or reason: ${row.id}`);
    if (['supported', 'context-required'].includes(row.status) && !row.ruleId)
      problems.push(`Missing rule: ${row.id}`);
    if (['deferred', 'not-applicable', 'missing-data', 'ambiguous', 'invalid-context'].includes(row.status)
      && !row.safetyTest) problems.push(`Missing safety evidence: ${row.id}`);
    if (['deferred', 'not-applicable', 'missing-data', 'ambiguous', 'invalid-context'].includes(row.status)
      && row.inScopeUnresolved !== false) problems.push(`Unproven exclusion: ${row.id}`);
    if (row.status === 'unreviewed' || row.inScopeUnresolved === true)
      problems.push(`Unresolved in-scope source: ${row.id}`);
  }
  for (const id of expected) if (!seen.has(id)) problems.push(`Missing disposition: ${id}`);
  return { counts, problems };
}

export function checkNumericEvidence(requiredFamilies, rows) {
  const problems = [];
  const covered = new Set();
  for (const row of rows) {
    if (!row.family || !row.caseId || !row.source || !row.ruleId || !row.metric ||
        !Number.isFinite(row.expected) || !Number.isFinite(row.actual) ||
        !Number.isFinite(row.tolerance) || row.tolerance < 0 ||
        row.eligibility !== 'eligible' || Math.abs(row.actual - row.expected) > row.tolerance) {
      problems.push(`Invalid numeric evidence: ${row.caseId ?? '(unknown)'} / ${row.family ?? '(unknown)'}`);
      continue;
    }
    covered.add(row.family);
  }
  for (const family of requiredFamilies)
    if (!covered.has(family)) problems.push(`Missing numeric family: ${family}`);
  return { covered: [...covered].sort(), problems };
}
