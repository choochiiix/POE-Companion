import { addReference } from './indexing.ts';
import type { LinkChoice, Note } from './types.ts';
import type { PickerRow } from './picker-model.ts';

export type Mention = {
  key: string; start: number; end: number; text: string;
  choices: PickerRow[]; review: 'exact' | 'short' | 'case' | 'ambiguous';
};
export type MentionSelection = { mention: Mention; choice: LinkChoice };
export const mentionLimit = 120;

function protectedText(body: string) {
  const hidden = new Uint8Array(body.length);
  const hide = (start: number, end: number) => hidden.fill(1, start, end);
  let fence: { character: string; length: number; start: number } | undefined;
  let offset = 0;
  // Protect complete and unfinished fenced blocks, as well as indented code.
  for (const line of body.split('\n')) {
    const end = Math.min(body.length, offset + line.length + 1);
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence && marker && marker[1][0] === fence.character && marker[1].length >= fence.length && !marker[2].trim()) {
      hide(fence.start, end);
      fence = undefined;
    } else if (!fence && marker) {
      fence = { character: marker[1][0], length: marker[1].length, start: offset };
    } else if (!fence && /^(?: {4}|\t)/.test(line)) hide(offset, end);
    offset = end;
  }
  if (fence) hide(fence.start, body.length);

  // Protect inline backtick spans, including an unfinished span conservatively.
  let cursor = 0;
  while (cursor < body.length) {
    const start = body.indexOf('`', cursor);
    if (start < 0) break;
    if (hidden[start]) { cursor = start + 1; continue; }
    let openingEnd = start;
    while (body[openingEnd] === '`') openingEnd++;
    const length = openingEnd - start;
    let end = openingEnd;
    let closed = false;
    while (end < body.length && !hidden[end]) {
      if (body[end] !== '`') { end++; continue; }
      let markerEnd = end;
      while (body[markerEnd] === '`') markerEnd++;
      if (markerEnd - end === length) { end = markerEnd; closed = true; break; }
      end = markerEnd;
    }
    hide(start, end);
    cursor = closed ? end : Math.max(end, openingEnd);
  }

  // Protect balanced Markdown destinations, including nested parentheses and
  // nested label brackets that a simple regular expression cannot preserve.
  for (const marker of body.matchAll(/\]\(/g)) {
    const closeLabel = marker.index;
    if (hidden[closeLabel]) continue;
    const lineStart = body.lastIndexOf('\n', closeLabel) + 1;
    let left = closeLabel - 1, depth = 1;
    for (; left >= lineStart; left--) {
      if (body[left] === ']') depth++;
      else if (body[left] === '[' && --depth === 0) break;
    }
    if (left < lineStart) continue;
    let right = closeLabel + 2;
    depth = 1;
    for (; right < body.length && body[right] !== '\n'; right++) {
      if (body[right] === '\\') { right++; continue; }
      if (body[right] === '(') depth++;
      else if (body[right] === ')' && --depth === 0) { right++; break; }
    }
    hide(left, right);
  }

  // Protect wiki aliases, markdown links/images, tags and autolinks.
  const patterns = [
    /\[\[[^\r\n]*?(?:\]\]|$)/gm,
    /!?\[[^\r\n]*?\]\([^\r\n]*?\)/g,
    /!?\[[^\r\n]*?\]\[[^\r\n]*?\]/g,
    /^ {0,3}\[[^\r\n]+?\]:[^\r\n]*$/gm,
    /\[[^\[\]\r\n]+\]/g,
    /[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,
    /(?:https?:\/\/|mailto:|www\.)[^\s<>]+/gi,
    /<[^\r\n>]*>/g,
    /#[\p{L}\p{N}_-]+/gu,
    /<code\b[^>]*>[\s\S]*?(?:<\/code>|$)/gi,
    /<pre\b[^>]*>[\s\S]*?(?:<\/pre>|$)/gi,
  ];
  for (const pattern of patterns) for (const match of body.matchAll(pattern)) hide(match.index, match.index + match[0].length);
  // Tags or escaped inline text can touch punctuation; masking the escaped token
  // avoids altering the author's literal markup or escape sequence.
  for (const match of body.matchAll(/\\[^\s]+/g)) hide(match.index, match.index + match[0].length);
  return hidden;
}

type Trie = { children: Map<string, Trie>; choices?: PickerRow[] };
const rootNode = (): Trie => ({ children: new Map() });
const partOfWord = (char: string | undefined) => !!char && /[\p{L}\p{N}_-]/u.test(char);

function buildTrie(rows: PickerRow[]) {
  const root = rootNode();
  for (const row of rows) {
    if (row.kind === 'tag' || row.kind === 'note' || !row.title.trim() || row.title.length > 420 ||
        /[\[\]`\r\n\u0000-\u001f]/u.test(row.title)) continue;
    let node = root;
    for (const char of row.title.trim()) {
      const key = char.toLocaleLowerCase();
      let child = node.children.get(key);
      if (!child) { child = rootNode(); node.children.set(key, child); }
      node = child;
    }
    node.choices ??= [];
    if (!node.choices.some(choice => choice.kind === row.kind && choice.sourceId === row.sourceId)) node.choices.push(row);
  }
  return root;
}

/** Find whole exact names in ordinary body text, preferring the longest match. */
export function findMentions(body: string, rows: PickerRow[]) {
  const hidden = protectedText(body);
  const root = buildTrie(rows);
  const chars = Array.from(body);
  const positions: number[] = [];
  let offset = 0;
  for (const char of chars) { positions.push(offset); offset += char.length; }
  positions.push(offset);
  const mentions: Mention[] = [];
  let truncated = false;
  for (let index = 0; index < chars.length; index++) {
    if (hidden[positions[index]] || partOfWord(chars[index - 1])) continue;
    let node: Trie | undefined = root;
    let match: { end: number; choices: PickerRow[] } | undefined;
    for (let end = index; end < chars.length; end++) {
      if (hidden[positions[end]]) break;
      node = node.children.get(chars[end].toLocaleLowerCase());
      if (!node) break;
      if (node.choices?.length && !partOfWord(chars[end + 1])) match = { end: end + 1, choices: node.choices };
    }
    if (!match) continue;
    const start = positions[index], end = positions[match.end], text = body.slice(start, end);
    const short = [...text].filter(char => /[\p{L}\p{N}]/u.test(char)).length < 5;
    const choices = [...match.choices].sort((a, b) => a.kind.localeCompare(b.kind) || a.sourceId.localeCompare(b.sourceId));
    const review = choices.length > 1 ? 'ambiguous' : short ? 'short' : choices[0].title !== text ? 'case' : 'exact';
    if (mentions.length >= mentionLimit) { truncated = true; break; }
    mentions.push({ key: start + ':' + end + ':' + text, start, end, text, choices, review });
    index = match.end - 1;
  }
  return { mentions, truncated };
}

/** Preserve all original formatting around the replaced text. addReference owns identity and alias validation. */
export function convertMentions(note: Note, selections: MentionSelection[]): Note {
  let next = note;
  let previousStart = note.body.length;
  const hidden = protectedText(note.body);
  for (const { mention, choice } of [...selections].sort((a, b) => b.mention.start - a.mention.start)) {
    if (mention.start < 0 || mention.end > previousStart || mention.end <= mention.start ||
        note.body.slice(mention.start, mention.end) !== mention.text ||
        hidden.subarray(mention.start, mention.end).some(Boolean) ||
        !mention.choices.some(row => row.kind === choice.kind && row.sourceId === choice.sourceId)) {
      throw new Error('The selected mention no longer matches the original note text.');
    }
    const inserted = addReference(next, choice, mention.start, mention.end);
    // addReference adds a trailing space for interactive insertion. In a prose
    // replacement retain the original punctuation and whitespace instead.
    const space = inserted.caret - 1;
    next = { ...inserted.note, body: inserted.note.body.slice(0, space) + inserted.note.body.slice(space + 1) };
    previousStart = mention.start;
  }
  return next;
}
