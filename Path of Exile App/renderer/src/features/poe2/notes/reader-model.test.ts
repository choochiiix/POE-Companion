import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineTokens, parseNote, safeReaderUrl, toggleTask } from './reader-model.ts';

test('tasks preserve exact markers, indentation, quotations and CRLF offsets', () => {
  const body = '# Plan\r\n- [ ] [[Spark]]\r\n  - [x] Nested\r\n> - [ ] Quoted\r\n';
  const blocks = parseNote(body);
  const list = blocks[1];
  assert.equal(list.kind, 'list');
  if (list.kind !== 'list') return;
  const item = list.items[0];
  assert.equal(body[item.marker!], ' ');
  assert.equal(toggleTask(body, item.marker!), body.replace('- [ ] [[Spark]]', '- [x] [[Spark]]'));
  const nested = item.children[0];
  assert.equal(nested.kind, 'list');
  if (nested.kind === 'list') assert.equal(body[nested.items[0].marker!], 'x');
  const quote = blocks[2];
  assert.equal(quote.kind, 'quote');
  if (quote.kind === 'quote' && quote.children[0].kind === 'list') assert.equal(body[quote.children[0].items[0].marker!], ' ');
});
test('inline links, tags, and code are recognized without injecting HTML', () => {
  const tokens = inlineTokens('[[Spark]] **#build** `[[Hidden]] #no` foo#bar [web](https://example.com) [bad](javascript:alert) <script>');
  assert.ok(tokens.some(token => token.kind === 'ref' && token.text === 'Spark'));
  assert.ok(tokens.some(token => token.kind === 'strong' && token.children.some(child => child.kind === 'tag')));
  assert.ok(tokens.some(token => token.kind === 'code' && token.text.includes('[[Hidden]]')));
  assert.ok(!tokens.some(token => token.kind === 'tag' && token.text === 'bar'));
  assert.ok(tokens.some(token => token.kind === 'link' && token.url === 'https://example.com/'));
  assert.equal(safeReaderUrl('javascript:alert(1)'), undefined);
  assert.equal(safeReaderUrl('https://user:secret@example.com'), undefined);
  assert.ok(tokens.some(token => token.kind === 'text' && token.text.includes('<script>')));
});
test('fenced code and tables preserve source text and alignments', () => {
  const body = '```text\n- [ ] #tag\n```\n\n| Name | Value |\n| --- | ---: |\n| [[Spark]] | 10 |';
  const blocks = parseNote(body);
  assert.deepEqual(blocks[0], { kind: 'code', text: '- [ ] #tag', language: 'text' });
  assert.deepEqual(blocks[1], { kind: 'table', headings: ['Name', 'Value'], rows: [['[[Spark]]', '10']], alignment: ['left', 'right'] });
});

test('indented code and strict tag boundaries remain plain text', () => {
  assert.deepEqual(parseNote('    - [ ] not a task'), [{ kind: 'code', text: '- [ ] not a task', language: '' }]);
  const tokens = inlineTokens('url/#fragment word-#compound ##state #valid #'+ 'a'.repeat(81));
  assert.deepEqual(tokens.flatMap(token => token.kind === 'tag' ? [token.text] : []), ['valid']);
});
