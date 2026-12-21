export function checkItemPassiveSweep(expectedIds, rows) {
  const expected = new Set(expectedIds);
  const seen = new Set();
  const problems = [];
  if (!expected.size || expected.size !== expectedIds.length) problems.push('Empty or duplicate source inventory');
  for (const row of rows) {
    if (!expected.has(row.id)) problems.push('Unexpected source: ' + row.id);
    if (seen.has(row.id)) problems.push('Duplicate source: ' + row.id);
    seen.add(row.id);
    if (row.statId !== undefined && (!Number.isFinite(row.min) || !Number.isFinite(row.max) || row.min > row.max))
      problems.push('Invalid roll: ' + row.id);
    if (!row.disposition || /^unreviewed|^invalid/.test(row.disposition))
      problems.push('Unresolved source: ' + row.id);
    if (row.disposition?.startsWith('supported-') && !row.runtimeMapping)
      problems.push('Missing runtime mapping: ' + row.id);
    if (/^(deferred-|outside-|other-actor|missing-)/.test(row.disposition ?? '') && !row.safety)
      problems.push('Missing safety evidence: ' + row.id);
    if (row.unsafe || row.mismatch) problems.push('Unsafe or mismatched effect: ' + row.id);
  }
  for (const id of expected) if (!seen.has(id)) problems.push('Missing source: ' + id);
  return problems;
}
