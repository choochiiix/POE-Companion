import type { ResearchRecord } from './research-model.ts';

export type ComparisonRecord = ResearchRecord & {
  category: string;
  tags: string[];
  metadata?: Record<string, unknown>;
};

export function sourceLines(record: ResearchRecord) {
  const lines = (record.referenceText ?? record.definition).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return [...new Map(lines.map(line => [line.replace(/\s+/g, ' '), line])).values()];
}

function partition<T>(left: T[], right: T[], key: (value: T) => string) {
  const leftKeys = new Set(left.map(key));
  const rightKeys = new Set(right.map(key));
  return {
    shared: left.filter(value => rightKeys.has(key(value))),
    left: left.filter(value => !rightKeys.has(key(value))),
    right: right.filter(value => !leftKeys.has(key(value))),
  };
}

export function compareSourceLines(left: ResearchRecord, right: ResearchRecord) {
  return partition(sourceLines(left), sourceLines(right), line => line.replace(/\s+/g, ' '));
}

function glossaryMentions(record: ResearchRecord, resolve: (label: string) => ResearchRecord | undefined) {
  const terms = new Map<string, ResearchRecord>();
  for (const line of sourceLines(record)) {
    for (const match of line.matchAll(/\[([^\]|]+)(?:\|[^\]]+)?\]/g)) {
      const term = resolve(match[1]);
      if (term) terms.set(term.id, term);
    }
  }
  return [...terms.values()];
}

export function compareGlossary(left: ResearchRecord, right: ResearchRecord, resolve: (label: string) => ResearchRecord | undefined) {
  return partition(glossaryMentions(left, resolve), glossaryMentions(right, resolve), term => term.id);
}

function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable);
  if (value && typeof value === 'object') return Object.fromEntries(
    Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, field]) => [key, comparable(field)])
  );
  return value;
}

function fields(record: ComparisonRecord) {
  return { kind: record.kind, category: record.category, tags: record.tags, ...record.metadata };
}

export function compareFields(left: ComparisonRecord, right: ComparisonRecord) {
  const l: Record<string, unknown> = fields(left);
  const r: Record<string, unknown> = fields(right);
  return [...new Set([...Object.keys(l), ...Object.keys(r)])].flatMap(key => {
    if (l[key] === undefined && r[key] === undefined) return [];
    return [{
      key, left: l[key], right: r[key],
      same: JSON.stringify(comparable(l[key])) === JSON.stringify(comparable(r[key])),
    }];
  });
}

export function fieldLabel(key: string) {
  return (key[0]?.toUpperCase() ?? '') + key.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function fieldText(value: unknown): string {
  if (value === undefined) return 'Not supplied';
  if (value === null) return 'Unknown';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map(fieldText).join(', ') : 'None';
  if (typeof value === 'object') return Object.entries(value).map(([key, entry]) => fieldLabel(key) + ' ' + fieldText(entry)).join(' · ') || 'None';
  return String(value);
}
