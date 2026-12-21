/** Evidence checks shared by the Phase 3.3 inventory and its regression tests. */
export const dispositions = new Set([
  'supported', 'context-required', 'not-applicable', 'deferred', 'missing-data',
  'ambiguous', 'unreviewed', 'invalid-context',
]);

// Group source occurrences by semantic shape while retaining the full denominator.
// Values remain checked per occurrence by the caller.
export function createFamilyInventory() {
  const families = new Map();
  let members = 0;
  return {
    add(key, source, problems = []) {
      members++;
      const id = JSON.stringify(key);
      let family = families.get(id);
      if (!family) {
        family = { key, members: 0, example: source, problems: [] };
        families.set(id, family);
      }
      family.members++;
      if (problems.length && !family.problems.length) family.problems.push(...problems);
    },
    result() {
      return { members, families: [...families.values()].sort((a, b) =>
        JSON.stringify(a.key).localeCompare(JSON.stringify(b.key))) };
    },
  };
}

export function modifierShape(mod) {
  const shape = Object.fromEntries(Object.entries(mod)
    .filter(([key]) => !['id', 'value', 'damageRange', 'sourceId'].includes(key))
    .sort(([a], [b]) => a.localeCompare(b)));
  if (mod.damageRange) shape.range = true;
  if (mod.perAttribute) shape.perAttribute = {
    attribute: mod.perAttribute.attribute, divisor: true, capped: mod.perAttribute.maximum !== undefined,
  };
  if (mod.perEquippedDefence) shape.perEquippedDefence = {
    itemClass: mod.perEquippedDefence.itemClass, pools: mod.perEquippedDefence.pools, divisor: true,
    ...(mod.perEquippedDefence.percent !== undefined ? { percent: true } : {}),
  };
  if (mod.perResource) shape.perResource = { resource: mod.perResource.resource, divisor: true };
  if (mod.lowestAttribute) shape.lowestAttribute = { divisor: true };
  return shape;
}

export function statTextShape(text) {
  return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key, display) => display ?? key)
    .replace(/\d+(?:\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '');
}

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

// A consumer proof must identify the actual production consumer and its outcome.
export function checkConsumerEvidence(requiredConsumers, rows) {
  const problems = [];
  const covered = new Set();
  for (const row of rows) {
    if (!row.consumer || !row.caseId || !row.source || !row.assertion || row.passed !== true) {
      problems.push(`Invalid consumer evidence: ${row.consumer ?? '(unknown)'}`);
      continue;
    }
    covered.add(row.consumer);
  }
  for (const consumer of requiredConsumers)
    if (!covered.has(consumer)) problems.push(`Missing consumer evidence: ${consumer}`);
  return { covered: [...covered].sort(), problems };
}
