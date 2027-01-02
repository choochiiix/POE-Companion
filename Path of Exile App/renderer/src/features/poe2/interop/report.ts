export type MappingStatus = 'mapped' | 'preserved' | 'unsupported' | 'invalid';
export type MappingIssue = { domain: string; path: string; sourceId?: string; status: MappingStatus; disposition?: MappingStatus; message: string; affectsCalculation?: boolean };
export type MappingReport = { issues: MappingIssue[]; counts: Record<string, { mapped: number; total: number }> };

const mappedMessage = (message: string) => /^Mastery marker \S+ is carried by its mastery effect selection/i.test(message);
const coverageIssue = (issue: MappingIssue) => issue.status === 'mapped' &&
  issue.path === `/${issue.domain}/coverage` && /^\d+ of \d+ records mapped\.$/.test(issue.message);
const preservedMessage = (message: string) => /^(?:Configuration .+ retained in source only|Imported encounter is inactive|Imported configuration outside|Tree point budgets are unverified|Unrecognized active source fields were carried forward|Inactive source configurations and unassigned items were preserved|Inactive (?:Spec|SkillSet|ItemSet)|(?:Spec|SkillSet|ItemSet) \S+|Unequipped item \S+|Source target version .+ differs|Item \S+ is shared by source slots)/i.test(message)
  || /^Additional tree attributes remain source-only/i.test(message);

export function mappingStatusFor(message: string): MappingStatus {
  if (mappedMessage(message)) return 'mapped';
  if (preservedMessage(message)) return 'preserved';
  if (/\b(?:invalid|malformed|duplicate|disconnected|withheld|exceeds its point budget)\b/i.test(message)) return 'invalid';
  return 'unsupported';
}

/** Old imports marked every note as calculation-affecting; normalize known inert notes on read. */
export function mappingIssueAffectsCalculation(issue: MappingIssue): boolean {
  if (issue.disposition) return issue.affectsCalculation === true &&
    (issue.disposition === 'unsupported' || issue.disposition === 'invalid');
  if (coverageIssue(issue) || mappedMessage(issue.message) || preservedMessage(issue.message)) return false;
  if (issue.domain === 'encounter') return false;
  return (issue.status === 'unsupported' || issue.status === 'invalid') && issue.affectsCalculation === true;
}

export function mappingReport(issues: MappingIssue[], counts: MappingReport['counts']): MappingReport {
  const unique = new Map<string, MappingIssue>();
  for (const issue of issues) {
    const inferred = issue.disposition ?? (coverageIssue(issue) ? 'mapped' : mappingStatusFor(issue.message));
    const status = inferred === 'unsupported' && issue.status === 'invalid' ? 'invalid' : inferred;
    const normalized = { ...issue, status, affectsCalculation: (status === 'unsupported' || status === 'invalid') && issue.affectsCalculation === true };
    const key = JSON.stringify([normalized.domain, normalized.path, normalized.sourceId ?? '', normalized.status, normalized.message, normalized.affectsCalculation]);
    unique.set(key, normalized);
  }
  return { issues: [...unique.values()].sort((a, b) =>
    [a.domain, a.path, a.sourceId ?? '', a.status, a.message].join('\0').localeCompare([b.domain, b.path, b.sourceId ?? '', b.status, b.message].join('\0'), 'en')),
  counts: Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b, 'en'))) };
}
