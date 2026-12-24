import type { SourceInfo } from '../theory-data.ts';

export const maxCollections = 60;
export const maxReferences = 100;
export const maxNotes = 12000;
const maxExcerpt = 18000;

export type NotebookEntry = { id: string; name: string; kind: string; category: string; definition: string; referenceText?: string; sourceRefs: SourceInfo[] };
export type SavedCitation = { contextId: string; contextName: string; evidence: string; direction: 'mentions' | 'mentioned-by'; sourceRefs: SourceInfo[] };
export type SavedReference = {
  id: string; name: string; kind: string; category: string; version: string; excerpt: string; excerptTruncated: boolean;
  sourceRefs: SourceInfo[]; notes: string; citations: SavedCitation[];
};
export type NotebookCollection = { id: string; buildId: string; buildName: string; name: string; notes: string; references: SavedReference[] };
export type NotebookStore = { schemaVersion: 1; collections: NotebookCollection[] };

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, limit: number, required = false): value is string =>
  typeof value === 'string' && value.length <= limit && (!required || value.trim().length > 0);
const identity = (value: unknown) => text(value, 512, true);
const kinds = ['status', 'keyword', 'tag', 'skill', 'support', 'passive', 'unique', 'base'];

function validSource(value: unknown): value is SourceInfo {
  if (!record(value)) return false;
  return ['table','dataset','recordId','path','url','license'].every(key => value[key] === undefined || text(value[key], 6000)) &&
    (value.revision === undefined || text(value.revision, 6000) || typeof value.revision === 'number' && Number.isFinite(value.revision));
}

function validSources(value: unknown): value is SourceInfo[] {
  return Array.isArray(value) && value.length <= 25 && value.every(validSource);
}

function validCitation(value: unknown): value is SavedCitation {
  return record(value) && identity(value.contextId) && text(value.contextName, 512, true) &&
    text(value.evidence, maxExcerpt) && (value.direction === 'mentions' || value.direction === 'mentioned-by') && validSources(value.sourceRefs);
}

function validReference(value: unknown): value is SavedReference {
  return record(value) && identity(value.id) && text(value.name, 512, true) && typeof value.kind === 'string' && kinds.includes(value.kind) &&
    text(value.category, 512) && text(value.version, 512) && text(value.excerpt, maxExcerpt) &&
    typeof value.excerptTruncated === 'boolean' && validSources(value.sourceRefs) && text(value.notes, maxNotes) &&
    Array.isArray(value.citations) && value.citations.length <= 40 && value.citations.every(validCitation);
}

function validCollection(value: unknown): value is NotebookCollection {
  return record(value) && identity(value.id) && identity(value.buildId) && text(value.buildName, 512) &&
    text(value.name, 100, true) && text(value.notes, maxNotes) && Array.isArray(value.references) &&
    value.references.length <= maxReferences && value.references.every(validReference) &&
    new Set(value.references.map(reference => referenceKey(reference))).size === value.references.length;
}

export function parseNotebook(raw: string | null): NotebookStore {
  if (raw === null) return { schemaVersion: 1, collections: [] };
  const parsed: unknown = JSON.parse(raw);
  if (!record(parsed) || parsed.schemaVersion !== 1 || !Array.isArray(parsed.collections) || parsed.collections.length > maxCollections ||
    !parsed.collections.every(validCollection) ||
    new Set(parsed.collections.map(collection => collection.id)).size !== parsed.collections.length ||
    new Set(parsed.collections.map(collection => JSON.stringify([collection.buildId, collection.name.trim().toLocaleLowerCase()]))).size !== parsed.collections.length) {
    throw new Error('Invalid research notebook records.');
  }
  return { schemaVersion: 1, collections: parsed.collections };
}

export function referenceKey(reference: Pick<SavedReference, 'id' | 'kind'>) {
  return reference.kind + ':' + reference.id;
}

function sources(input: SourceInfo[]) {
  return input.slice(0, 25).map(source => Object.fromEntries(
    Object.entries(source).filter(([key, value]) => ['table','dataset','recordId','path','url','license','revision'].includes(key) &&
      (typeof value === 'string' || typeof value === 'number' && Number.isFinite(value)))
      .map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, 6000) : value])
  ) as SourceInfo);
}

export function saveReference(entry: NotebookEntry, version: string): SavedReference {
  const excerpt = entry.referenceText ?? entry.definition;
  return {
    id: entry.id, name: entry.name.slice(0, 512), kind: entry.kind, category: entry.category.slice(0, 512),
    version: version.slice(0, 512), excerpt: excerpt.slice(0, maxExcerpt), excerptTruncated: excerpt.length > maxExcerpt,
    sourceRefs: sources(entry.sourceRefs), notes: '', citations: [],
  };
}

export function savedCitation(context: NotebookEntry, evidence: string, direction: SavedCitation['direction'], target: NotebookEntry): SavedCitation {
  return {
    contextId: context.id, contextName: context.name.slice(0, 512), evidence: evidence.slice(0, maxExcerpt), direction,
    sourceRefs: sources((direction === 'mentions' ? context : target).sourceRefs),
  };
}

export function addReference(collection: NotebookCollection, reference: SavedReference, citation?: SavedCitation): NotebookCollection {
  const key = referenceKey(reference);
  const existing = collection.references.find(row => referenceKey(row) === key);
  if (!existing && collection.references.length >= maxReferences) throw new Error('This collection has reached its reference limit.');
  if (!existing) return {
    ...collection, references: [...collection.references, { ...reference, citations: citation ? [citation] : reference.citations }],
  };
  if (!citation || existing.citations.some(row => row.contextId === citation.contextId && row.evidence === citation.evidence && row.direction === citation.direction)) return collection;
  if (existing.citations.length >= 40) throw new Error('This reference has reached its citation limit.');
  return {
    ...collection, references: collection.references.map(row => row === existing ? { ...row, citations: [...row.citations, citation] } : row),
  };
}

export function safeSourceUrl(url?: string) {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch { return undefined; }
}

function sourceText(source: SourceInfo) {
  return [source.dataset, source.table, source.recordId, source.path, source.revision, source.url, source.license].filter(value => value !== undefined).join(' · ');
}

export function notebookMarkdown(collection: NotebookCollection) {
  return [
    '# ' + collection.name,
    'Build: ' + collection.buildName + ' (' + collection.buildId + ')',
    collection.notes,
    ...collection.references.flatMap(reference => [
      '## ' + reference.name, reference.category + ' · ' + reference.version, 'Record: ' + reference.id,
      reference.notes,
      reference.excerpt ? reference.excerpt.split('\n').map(line => '> ' + line).join('\n') : '',
      reference.excerptTruncated ? 'Saved excerpt is truncated.' : '',
      ...reference.sourceRefs.map(source => '- Source: ' + sourceText(source)),
      ...reference.citations.flatMap(citation => [
        '### Citation from ' + citation.contextName,
        citation.evidence.split('\n').map(line => '> ' + line).join('\n'),
        ...citation.sourceRefs.map(source => '- Source: ' + sourceText(source)),
      ]),
    ]),
  ].filter(Boolean).join('\n\n') + '\n';
}
