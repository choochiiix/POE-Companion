export type ResearchRecord = {
  id: string;
  name: string;
  kind: string;
  aliases: string[];
  definition: string;
  relatedIds: string[];
  referenceText?: string;
};

export type Citation = {
  targetId: string;
  evidence: string;
  direction?: 'mentioned-by' | 'mentions';
};

const termKinds = new Set(['status', 'keyword', 'tag']);
const sourceKinds = new Set(['skill', 'support', 'passive', 'unique', 'base']);

function plainText(text: string) {
  return text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
}

function normalized(text: string) {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function recordTerms(entry: ResearchRecord) {
  return [...new Set([entry.name, ...entry.aliases]
    .map(normalized)
    .filter(name => name.length >= 3 && !/[_:]/.test(name)))];
}

function escapePattern(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mentionPattern(terms: string[]) {
  if (!terms.length) return undefined;
  return new RegExp('(?:^|[^\\p{L}\\p{N}_])(?:' +
    terms.sort((a, b) => b.length - a.length).map(escapePattern).join('|') +
    ')(?=$|[^\\p{L}\\p{N}_])', 'iu');
}

function sourceLines(record: ResearchRecord) {
  return (record.referenceText ?? record.definition).split(/\n+/).filter(Boolean);
}

/** Resolve explicit source markup by identifier, preferring a glossary keyword over same-name alternatives. */
export function createGlossaryLookup(records: ResearchRecord[]) {
  const glossary = records.filter(record => termKinds.has(record.kind));
  const canonical = new Map<string, ResearchRecord>();
  for (const record of glossary) {
    const label = normalized(record.id.replace(/^[^:]+:/, ''));
    if (!canonical.has(label) || record.id.startsWith('keyword:')) canonical.set(label, record);
  }
  const aliases = new Map<string, ResearchRecord | null>();
  for (const record of glossary) {
    for (const label of recordTerms(record)) {
      aliases.set(label, aliases.has(label) ? null : record);
    }
  }
  return (text: string) => canonical.get(normalized(text)) ?? aliases.get(normalized(text)) ?? undefined;
}

/** Text citations preserve source lines. They indicate mentions, never compatibility. */
export function findTextCitations(selected: ResearchRecord, records: ResearchRecord[]): Citation[] {
  const citations = new Map<string, Citation>();
  const lines = sourceLines(selected);
  const markup = new Map<string, string>();
  for (const line of lines) {
    for (const match of line.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)) {
      markup.set(normalized(match[1]), plainText(line));
    }
  }

  const resolve = createGlossaryLookup(records);
  for (const [label, evidence] of markup) {
    const record = resolve(label);
    if (record && record.id !== selected.id) {
      citations.set(record.id, { targetId: record.id, evidence, direction: 'mentions' });
    }
  }

  if (termKinds.has(selected.kind)) {
    const terms = recordTerms(selected);
    const pattern = mentionPattern(terms);
    for (const record of records) {
      if (selected.id === record.id || citations.has(record.id)) continue;
      const line = sourceLines(record).find(line => {
        const hasMarkup = [...line.matchAll(/\[([^\]|]+)(?:\|[^\]]+)?\]/g)]
          .some(match => {
            return resolve(match[1])?.id === selected.id;
          });
        return hasMarkup || (sourceKinds.has(record.kind) && pattern?.test(plainText(line)));
      });
      if (line) citations.set(record.id, { targetId: record.id, evidence: plainText(line), direction: 'mentioned-by' });
    }
  }

  return [...citations.values()];
}

export function followExplicitLinks(selected: ResearchRecord, records: ResearchRecord[]): Citation[] {
  const targets = new Set(selected.relatedIds);
  return records.flatMap(record => {
    if (selected.id === record.id) return [];
    if (targets.has(record.id)) return [{ targetId: record.id, evidence: 'Linked by this source record' }];
    if (record.relatedIds.includes(selected.id)) return [{ targetId: record.id, evidence: 'Links to this source record' }];
    return [];
  });
}

export function rememberReference(ids: string[], id: string, limit = 12) {
  return [id, ...ids.filter(existing => existing !== id)].slice(0, limit);
}
