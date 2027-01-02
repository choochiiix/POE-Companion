import { maxAlias, maxBody, maxLinks, noteKinds, type LinkChoice, type Note, type NoteLink } from './types.ts';
import { inlineTokens, parseNote, type Block, type Inline } from './reader-model.ts';

const maxTag = 80;
const maxSourceIdentity = 420;
const maxReferenceTitle = 420;
const tagPattern = /^[\p{L}\p{N}_-]{1,80}$/u;
type Span = { start: number; end: number };

function escaped(text: string, index: number) {
  let slashes = 0;
  for (let at = index - 1; at >= 0 && text[at] === '\\'; at--) slashes++;
  return slashes % 2 === 1;
}

function fencedCode(text: string): Span[] {
  const result: Span[] = [];
  let opened: { start: number; character: string; count: number; quoteDepth: number } | undefined;
  let listIndent: number | undefined;
  let lastDepth = 0;
  let offset = 0;
  for (const line of text.split('\n')) {
    const end = Math.min(text.length, offset + line.length + 1);
    const quote = /^(?: {0,3}> ?)+/.exec(line)?.[0] ?? '';
    const quoteDepth = [...quote].filter(character => character === '>').length;
    const content = line.slice(quote.length);
    if (quoteDepth !== lastDepth) { listIndent = undefined; lastDepth = quoteDepth; }
    if (opened && opened.quoteDepth !== quoteDepth) {
      result.push({ start: opened.start, end: offset });
      opened = undefined;
    }
    const indentation = content.match(/^[ \t]*/)?.[0] ?? '';
    const indent = indentation.replaceAll('\t', '    ').length;
    const listMarker = /^(?:[-+*]|\d+[.)])\s+/.test(content.slice(indentation.length));
    if (!opened && content.trim()) {
      if (listMarker && (indent <= 3 || listIndent !== undefined && indent >= listIndent)) {
        listIndent = indent;
      } else if (listIndent !== undefined && indent <= listIndent) {
        listIndent = undefined;
      }
    }
    const retainedIndent = listIndent !== undefined && indent > listIndent ? Math.max(0, indent - listIndent - 2) : indent;
    const markerText = ' '.repeat(Math.min(retainedIndent, 4)) + content.slice(indentation.length);
    const marker = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?$/.exec(markerText);
    if (opened) {
      if (marker && marker[1]![0] === opened.character && marker[1]!.length >= opened.count && !marker[2]!.trim()) {
        result.push({ start: opened.start, end });
        opened = undefined;
      }
    } else if (retainedIndent >= 4 && !listMarker && content.trim()) {
      result.push({ start: offset, end });
    } else if (marker) {
      if (marker[1]![0] !== '`' || !marker[2]!.includes('`')) {
        opened = { start: offset, character: marker[1]![0]!, count: marker[1]!.length, quoteDepth };
      }
    }
    offset = end;
  }
  if (opened) result.push({ start: opened.start, end: text.length });
  return result;
}

function inlineCode(text: string, start: number, end: number, includeOpen: boolean): Span[] {
  const result: Span[] = [];
  let cursor = start;
  while (cursor < end) {
    const startTick = text.indexOf('`', cursor);
    if (startTick < 0 || startTick >= end) break;
    let openingEnd = startTick;
    while (openingEnd < end && text[openingEnd] === '`') openingEnd++;
    cursor = openingEnd;
    if (escaped(text, startTick)) continue;
    const length = openingEnd - startTick;
    let closer = text.indexOf('`', openingEnd);
    let matched = false;
    while (closer >= 0 && closer < end) {
      let closingEnd = closer;
      while (closingEnd < end && text[closingEnd] === '`') closingEnd++;
      if (closingEnd - closer === length) {
        result.push({ start: startTick, end: closingEnd });
        cursor = closingEnd;
        matched = true;
        break;
      }
      closer = text.indexOf('`', closingEnd);
    }
    if (!matched && includeOpen) {
      result.push({ start: startTick, end });
      break;
    }
  }
  return result;
}

function codeSpans(body: string, includeOpen = false) {
  const fences = fencedCode(body);
  const result: Span[] = [];
  let cursor = 0;
  for (const fence of fences) {
    result.push(...inlineCode(body, cursor, fence.start, includeOpen), fence);
    cursor = fence.end;
  }
  result.push(...inlineCode(body, cursor, body.length, includeOpen));
  return result;
}

function mask(text: string, spans: Span[]) {
  let output = '', cursor = 0;
  for (const span of spans) {
    output += text.slice(cursor, span.start);
    output += text.slice(span.start, span.end).replace(/[^\r\n]/g, ' ');
    cursor = span.end;
  }
  return output + text.slice(cursor);
}

function wikiSpans(body: string, code = codeSpans(body)) {
  const visible = mask(body, code);
  return [...visible.matchAll(/\[\[([^\[\]\r\n]+)\]\]/g)].flatMap(match => {
    const start = match.index;
    if (escaped(body, start)) return [];
    return [{ start, end: start + match[0].length, alias: match[1]! }];
  });
}

function markdownLinkSpans(body: string, code = codeSpans(body)): Span[] {
  const visible = mask(body, code);
  return [...visible.matchAll(/\[[^\[\]\r\n]+\]\([^\s()]+\)/g)]
    .flatMap(match => escaped(body, match.index) ? [] : [{ start: match.index, end: match.index + match[0].length }]);
}

function noteTokens(body: string) {
  const aliases = new Set<string>(), tags = new Set<string>();
  function inline(tokens: Inline[]) {
    for (const token of tokens) {
      if (token.kind === 'ref') aliases.add(token.text);
      else if (token.kind === 'tag' && tagPattern.test(token.text)) tags.add(token.text);
      else if (token.kind === 'strong' || token.kind === 'em' || token.kind === 'strike') inline(token.children);
    }
  }
  function blocks(rows: Block[]) {
    for (const row of rows) {
      if (row.kind === 'paragraph' || row.kind === 'heading') inline(inlineTokens(row.text));
      else if (row.kind === 'quote') blocks(row.children);
      else if (row.kind === 'list') for (const item of row.items) {
        inline(inlineTokens(item.text));
        blocks(item.children);
      }
      else if (row.kind === 'table') for (const cell of [...row.headings, ...row.rows.flat()]) inline(inlineTokens(cell));
    }
  }
  blocks(parseNote(body));
  return { aliases, tags };
}

/** Offsets are UTF-16 textarea positions and cover the complete visible token. */
export function referenceSpans(note: Note): { start: number; end: number; link: NoteLink }[] {
  const code = codeSpans(note.body);
  const wiki = wikiSpans(note.body, code);
  const aliases = new Map(note.links.map(link => [link.alias, link]));
  const tags = new Map(note.links.filter(link => link.kind === 'tag').map(link => [link.sourceId, link]));
  const result = wiki.flatMap(span => {
    const link = aliases.get(span.alias);
    return link ? [{ start: span.start, end: span.end, link }] : [];
  });
  const visible = mask(mask(mask(note.body, code), wiki), markdownLinkSpans(note.body, code));
  for (const match of visible.matchAll(/(?<![\p{L}\p{N}_/#-])#([\p{L}\p{N}_-]+)/gu)) {
    const start = match.index, sourceId = match[1]!;
    if (escaped(note.body, start) || !tagPattern.test(sourceId)) continue;
    const link = tags.get(sourceId) ?? { kind: 'tag' as const, sourceId, title: '#' + sourceId, alias: sourceId };
    result.push({ start, end: start + match[0].length, link });
  }
  return result.sort((a, b) => a.start - b.start);
}
export function unresolvedAliases(note: Note): string[] {
  const stored = new Set(note.links.map(link => link.alias));
  return [...noteTokens(note.body).aliases].filter(alias => !stored.has(alias));
}

/** A deliberate repair retains all occurrences of the token and unrelated references. */
export function bindNoteAlias(note: Note, alias: string, target: Note): Note {
  if (!noteTokens(note.body).aliases.has(alias)) throw Error('The original reference is no longer present.');
  const existing = note.links.find(link => link.alias === alias);
  if (existing && existing.kind !== 'note') throw Error('This alias already identifies another source.');
  if (!existing && note.links.length >= maxLinks) throw Error('This note has reached its reference limit.');
  if (alias.length > maxAlias || !alias.trim() || /[\[\]\r\n`]/.test(alias)) throw Error('The reference alias is invalid.');
  const link: NoteLink = { kind: 'note', sourceId: target.id, title: target.title || 'Untitled note', alias };
  return { ...note, links: existing ? note.links.map(row => row === existing ? link : row) : [...note.links,link] };
}

export function tagsOf(note: Note): string[] {
  return [...noteTokens(note.body).tags];
}

export function notebookTags(notes: Note[]) {
  const counts = new Map<string, number>();
  for (const note of notes) for (const tag of tagsOf(note)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function linkedFromTokens(note: Note, tokens: ReturnType<typeof noteTokens>): NoteLink[] {
  return note.links.filter(link => tokens.aliases.has(link.alias) || link.kind === 'tag' && tokens.tags.has(link.sourceId));
}

export function usedLinks(note: Note): NoteLink[] {
  return linkedFromTokens(note, noteTokens(note.body));
}

function sameIdentity(first: LinkChoice, second: LinkChoice) {
  return first.kind === second.kind && first.sourceId === second.sourceId;
}

export function backlinks(notes: Note[], choice: LinkChoice): Note[] {
  return notes.filter(note => {
    const tokens = noteTokens(note.body);
    return choice.kind === 'tag' && tokens.tags.has(choice.sourceId)
      || linkedFromTokens(note, tokens).some(link => sameIdentity(link, choice));
  });
}

function sourceTail(sourceId: string) {
  return safeSlice(sourceId.split(/[/:\\]/).at(-1)?.replace(/[^\p{L}\p{N}_-]/gu, '') ?? '', 30) || 'ref';
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(36);
}

function safeSlice(value: string, maximum: number) {
  return value.slice(0, maximum).replace(/[\ud800-\udbff]$/, '');
}

function uniqueAlias(note: Note, choice: LinkChoice) {
  const base = (choice.kind === 'tag' ? choice.sourceId : choice.title)
    .replace(/[\[\]`\r\n\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim()
    || choice.kind + ' ' + sourceTail(choice.sourceId);
  const used = new Set(note.links.map(link => link.alias));
  const fit = (suffix = '') => safeSlice(base, maxAlias - suffix.length).trimEnd() + suffix;
  const plain = fit();
  if (!used.has(plain)) return plain;
  const identity = choice.kind + ' · ' + sourceTail(choice.sourceId);
  let alias = fit(' (' + identity + ')');
  if (!used.has(alias)) return alias;
  const hash = stableHash(choice.kind + ':' + choice.sourceId);
  alias = fit(' (' + identity + '-' + hash + ')');
  for (let counter = 2; used.has(alias); counter++) alias = fit(' (' + identity + '-' + hash + '-' + counter + ')');
  return alias;
}

export function addReference(note: Note, choice: LinkChoice, start: number, end: number): { note: Note; caret: number } {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > note.body.length)
    throw new Error('The reference insertion position is unavailable. Select the text again.');
  if (!noteKinds.includes(choice.kind) || typeof choice.sourceId !== 'string' || !choice.sourceId.trim()
    || choice.sourceId.length > maxSourceIdentity || /[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(choice.sourceId))
    throw new Error('The selected reference has no valid source identity.');
  if (typeof choice.title !== 'string' || !choice.title.trim() || choice.title.length > maxReferenceTitle
    || /[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(choice.title))
    throw new Error('The selected reference title must contain between 1 and ' + maxReferenceTitle + ' valid characters.');
  if (choice.kind === 'tag' && !tagPattern.test(choice.sourceId))
    throw new Error('Tags must be 1–' + maxTag + ' letters, numbers, underscores or hyphens, without #.');
  const existing = note.links.find(link => sameIdentity(link, choice));
  const alias = existing?.alias ?? uniqueAlias(note, choice);
  if (!alias || alias.length > maxAlias || /[\[\]\r\n`]/.test(alias))
    throw new Error('This reference alias is invalid. Choose another source.');
  if (!existing && note.links.length >= maxLinks) throw new Error('This note has reached its ' + maxLinks + '-reference limit.');
  const insertion = (choice.kind === 'tag' ? '#' + choice.sourceId : '[[' + alias + ']]') + ' ';
  const body = note.body.slice(0, start) + insertion + note.body.slice(end);
  if (body.length > maxBody) throw new Error('This note would exceed its ' + maxBody + '-character limit.');
  const links = existing ? note.links.slice() : [...note.links, { ...choice, alias }];
  return { note: { ...note, body, links }, caret: start + insertion.length };
}

export function filterNotes(notes: Note[], query: string): Note[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return notes.slice();
  return notes.filter(note => {
    const tokens = noteTokens(note.body);
    const tags = tokens.tags;
    const links = linkedFromTokens(note, tokens);
    const text = [note.title, note.body, ...links.flatMap(link => [link.title, link.alias, link.sourceId])].join(' ').toLowerCase();
    return words.every(word => word.startsWith('#') && tagPattern.test(word.slice(1))
      ? tags.has(word.slice(1)) : text.includes(word.toLowerCase()));
  });
}

export function triggerAt(body: string, caret: number): { start: number; query: string; tagsOnly: boolean } | undefined {
  if (!Number.isInteger(caret) || caret < 1 || caret > body.length) return;
  const code = codeSpans(body, true);
  if (code.some(span => span.start < caret && span.end >= caret)) return;
  const wikis = [...wikiSpans(body, code), ...markdownLinkSpans(body, code)];
  if (wikis.some(span => span.start < caret && span.end > caret)) return;
  const latestExcluded = [...code, ...wikis].filter(span => span.end <= caret).reduce((max, span) => Math.max(max, span.end), 0);
  const startOfLine = body.lastIndexOf('\n', caret - 1) + 1;
  const base = Math.max(startOfLine, latestExcluded);
  const prefix = body.slice(base, caret);
  const wiki = /\[\[([^\[\]\r\n]*)$/.exec(prefix);
  if (wiki && wiki[1]!.length <= maxAlias && !escaped(body, base + wiki.index)) return { start: base + wiki.index, query: wiki[1]!, tagsOnly: false };
  const tag = /(?<![\p{L}\p{N}_/#-])#([\p{L}\p{N}_-]*)$/u.exec(prefix);
  if (tag && [...tag[1]!].length <= maxTag && !escaped(body, base + tag.index)) return {
    start: base + tag.index, query: tag[1]!, tagsOnly: true,
  };
  const reference = /(?<![\p{L}\p{N}_@])@([^@\[\]#`\r\n]*)$/u.exec(prefix);
  if (reference && reference[1]!.length <= maxAlias && !escaped(body, base + reference.index)) return {
    start: base + reference.index, query: reference[1]!, tagsOnly: false,
  };
}
