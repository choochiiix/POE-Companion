export type MappingStatus = 'mapped' | 'preserved' | 'unsupported' | 'invalid';
export type MappingIssue = { domain: string; path: string; sourceId?: string; status: MappingStatus; message: string; affectsCalculation?: boolean };
export type MappingReport = { issues: MappingIssue[]; counts: Record<string, { mapped: number; total: number }> };

export function mappingReport(issues: MappingIssue[], counts: MappingReport['counts']): MappingReport {
  const unique = new Map<string, MappingIssue>();
  for (const issue of issues) {
    const key = JSON.stringify([issue.domain, issue.path, issue.sourceId ?? '', issue.status, issue.message, issue.affectsCalculation ?? false]);
    unique.set(key, issue);
  }
  return { issues: [...unique.values()].sort((a, b) =>
    [a.domain, a.path, a.sourceId ?? '', a.status, a.message].join('\0').localeCompare([b.domain, b.path, b.sourceId ?? '', b.status, b.message].join('\0'), 'en')),
  counts: Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b, 'en'))) };
}
