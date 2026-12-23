/** Render-only, bounded Markdown subset. Offsets remain in the original note
 * so task edits change just the checked marker, including CRLF documents. */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'ref'; text: string }
  | { kind: 'tag'; text: string }
  | { kind: 'strong'; children: Inline[] }
  | { kind: 'em'; children: Inline[] }
  | { kind: 'strike'; children: Inline[] }
  | { kind: 'link'; text: string; url: string };

export type ListItem = { text: string; checked?: boolean; marker?: number; children: Block[] };
export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'quote'; children: Block[] }
  | { kind: 'code'; text: string; language: string }
  | { kind: 'rule' }
  | { kind: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { kind: 'table'; headings: string[]; rows: string[][]; alignment: ('left' | 'center' | 'right')[] };

type Line = { text: string; offset: number };
const word = /[\p{L}\p{N}_]/u;
const tagBoundary = /[\p{L}\p{N}_/#-]$/u;
const pattern = /\\.|\x60+|\[\[[^\[\]\r\n]+\]\]|\[[^\[\]\r\n]+\]\([^\s()]+\)|#[\p{L}\p{N}_-]+|\*\*|__|~~|\*|_/gu;

export function safeReaderUrl(raw: string) {
  try {
    const url = new URL(raw);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function inlineTokens(text: string, depth = 0): Inline[] {
  if (depth >= 8) return [{ kind: 'text', text }];
  // A fresh iterator per recursive call prevents state leakage from nested emphasis.
  const matcher = new RegExp(pattern.source, pattern.flags);
  const tokens: Inline[] = [];
  let cursor = 0;
  const append = (value: string) => {
    if (!value) return;
    const last = tokens.at(-1);
    if (last?.kind === 'text') last.text += value;
    else tokens.push({ kind: 'text', text: value });
  };
  while (cursor < text.length) {
    matcher.lastIndex = cursor;
    const match = matcher.exec(text);
    if (!match) { append(text.slice(cursor)); break; }
    const token = match[0], at = match.index, end = at + token.length;
    append(text.slice(cursor, at));
    cursor = end;
    if (token.startsWith('\\')) { append(/[A-Za-z0-9\s]/.test(token[1]) ? token : token.slice(1)); continue; }
    if (token[0] === '`') {
      let close = text.indexOf(token, end);
      while (close !== -1 && (text[close - 1] === '`' || text[close + token.length] === '`')) {
        close = text.indexOf(token, close + token.length);
      }
      if (close === -1) { append(token); continue; }
      tokens.push({ kind: 'code', text: text.slice(end, close) });
      cursor = close + token.length;
      continue;
    }
    if (token.startsWith('[[')) {
      tokens.push({ kind: 'ref', text: token.slice(2, -2) });
      continue;
    }
    if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      const url = link && safeReaderUrl(link[2]);
      if (link && url) tokens.push({ kind: 'link', text: link[1], url });
      else append(token);
      continue;
    }
    if (token.startsWith('#')) {
      if (tagBoundary.test(text.slice(Math.max(0, at - 2), at)) || Array.from(token.slice(1)).length > 80) append(token);
      else tokens.push({ kind: 'tag', text: token.slice(1) });
      continue;
    }
    if (token === '_' && at > 0 && word.test(text[at - 1])) { append(token); continue; }
    const close = text.indexOf(token, end);
    if (close === -1 || close === end || /\s/.test(text[end]) || /\s/.test(text[close - 1])) { append(token); continue; }
    tokens.push({ kind: token === '~~' ? 'strike' : token.length === 2 ? 'strong' : 'em',
      children: inlineTokens(text.slice(end, close), depth + 1) });
    cursor = close + token.length;
  }
  return tokens;
}

function sourceLines(body: string): Line[] {
  let offset = 0;
  const result: Line[] = [];
  const lines = body.split(/(\r\n|\r|\n)/);
  for (let index = 0; index < lines.length; index += 2) {
    result.push({ text: lines[index], offset });
    offset += lines[index].length + (lines[index + 1]?.length ?? 0);
  }
  return result;
}
const fence = /^ {0,3}(`{3,}|~{3,})\s*(.*)$/;
const heading = /^ {0,3}(#{1,6})\s+(.+?)\s*$/;
const quote = /^ {0,3}> ?/;
const indentCode = /^(?: {4}|\t)/;
const rule = /^ {0,3}(?:(?:[-*_])\s*){3,}$/;
const marker = /^(\s*)([-+*]|\d+[.)])\s+(.+)$/;
const isOrdered = (value: string) => /^\d/.test(value);
const isBlank = (line: Line | undefined) => !line || !line.text.trim();

function tableCells(text: string) {
  const source = text.trim().replace(/^\|/, '').replace(/\|$/, '');
  const result: string[] = [];
  let current = '';
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (character === '\\' && source[index + 1] === '|') { current += '|'; index++; }
    else if (character === '|') { result.push(current.trim()); current = ''; }
    else current += character;
  }
  result.push(current.trim());
  return result;
}
function tableDivider(line: Line | undefined) {
  if (!line || !line.text.includes('|')) return undefined;
  const cells = tableCells(line.text);
  return cells.length && cells.every(cell => /^:?-{3,}:?$/.test(cell)) ? cells.map(cell =>
    cell.startsWith(':') && cell.endsWith(':') ? 'center' as const :
      cell.endsWith(':') ? 'right' as const : 'left' as const) : undefined;
}
function blockStart(lines: Line[], index: number) {
  const line = lines[index];
  return isBlank(line) || indentCode.test(line.text) || fence.test(line.text) || heading.test(line.text) || quote.test(line.text) ||
    rule.test(line.text) || marker.test(line.text) || !!tableDivider(lines[index + 1]) && line.text.includes('|');
}

function parseBlocks(lines: Line[], depth = 0): Block[] {
  if (depth >= 12) return [{ kind: 'paragraph', text: lines.map(line => line.text).join('\n') }];
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line)) { index++; continue; }
    if (indentCode.test(line.text)) {
      const values: string[] = [];
      while (index < lines.length && (indentCode.test(lines[index].text) || isBlank(lines[index]))) {
        const row = lines[index++].text;
        values.push(row.replace(indentCode, ''));
      }
      while (values.at(-1) === '') values.pop();
      blocks.push({ kind: 'code', text: values.join('\n'), language: '' });
      continue;
    }
    const code = fence.exec(line.text);
    if (code) {
      const values: string[] = [];
      index++;
      const closing = new RegExp('^ {0,3}' + code[1][0] + '{' + code[1].length + ',}\\s*$');
      while (index < lines.length && !closing.test(lines[index].text)) values.push(lines[index++].text);
      if (index < lines.length) index++;
      blocks.push({ kind: 'code', text: values.join('\n'), language: code[2].trim().split(/\s+/)[0] ?? '' });
      continue;
    }
    const title = heading.exec(line.text);
    if (title) { blocks.push({ kind: 'heading', level: title[1].length, text: title[2].replace(/\s+#+\s*$/, '') }); index++; continue; }
    if (rule.test(line.text) && new Set(line.text.replace(/\s/g, '')).size === 1) { blocks.push({ kind: 'rule' }); index++; continue; }
    if (quote.test(line.text)) {
      const quoted: Line[] = [];
      while (index < lines.length && quote.test(lines[index].text)) {
        const row = lines[index++], prefix = quote.exec(row.text)![0];
        quoted.push({ text: row.text.slice(prefix.length), offset: row.offset + prefix.length });
      }
      blocks.push({ kind: 'quote', children: parseBlocks(quoted, depth + 1) });
      continue;
    }
    const alignment = line.text.includes('|') ? tableDivider(lines[index + 1]) : undefined;
    if (alignment) {
      const headings = tableCells(line.text), rows: string[][] = [];
      index += 2;
      while (index < lines.length && !isBlank(lines[index]) && lines[index].text.includes('|')) rows.push(tableCells(lines[index++].text));
      blocks.push({ kind: 'table', headings, rows, alignment });
      continue;
    }
    const firstMarker = marker.exec(line.text);
    if (firstMarker) {
      const indent = firstMarker[1].length, ordered = isOrdered(firstMarker[2]), items: ListItem[] = [];
      const start = ordered ? Number.parseInt(firstMarker[2], 10) : 1;
      while (index < lines.length) {
        const item = marker.exec(lines[index].text);
        if (!item || item[1].length !== indent || isOrdered(item[2]) !== ordered) break;
        const source = lines[index++];
        const text = item[3], base = source.offset + source.text.length - text.length;
        const task = /^\[([ xX])\](?:\s+|$)/.exec(text);
        const children: Line[] = [];
        while (index < lines.length) {
          const next = lines[index];
          if (isBlank(next)) {
            if (index + 1 < lines.length && /^\s+\S/.test(lines[index + 1].text) &&
                (lines[index + 1].text.match(/^\s*/)?.[0].length ?? 0) > indent) {
              children.push(next); index++; continue;
            }
            break;
          }
          const leading = next.text.match(/^\s*/)?.[0].length ?? 0;
          if (leading <= indent) break;
          const trim = Math.min(leading, indent + 2);
          children.push({ text: next.text.slice(trim), offset: next.offset + trim }); index++;
        }
        items.push({
          text: task ? text.slice(task[0].length) : text,
          ...(task ? { checked: task[1].toLowerCase() === 'x', marker: base + 1 } : {}),
          children: parseBlocks(children, depth + 1),
        });
        if (isBlank(lines[index]) && marker.test(lines[index + 1]?.text ?? '') &&
            marker.exec(lines[index + 1].text)?.[1].length === indent) index++;
      }
      blocks.push({ kind: 'list', ordered, start, items });
      continue;
    }
    const paragraph = [line.text];
    index++;
    while (index < lines.length && !blockStart(lines, index)) paragraph.push(lines[index++].text);
    blocks.push({ kind: 'paragraph', text: paragraph.join('\n') });
  }
  return blocks;
}

export const parseNote = (body: string) => parseBlocks(sourceLines(body));

export function toggleTask(body: string, offset: number) {
  if (!Number.isInteger(offset) || offset < 1 || !/[ xX]/.test(body[offset] ?? '') ||
      body[offset - 1] !== '[' || body[offset + 1] !== ']') return body;
  return body.slice(0, offset) + (body[offset].toLowerCase() === 'x' ? ' ' : 'x') + body.slice(offset + 1);
}
