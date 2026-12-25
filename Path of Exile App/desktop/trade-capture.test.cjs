const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { createTradeCapture, parseHotkey, helperScript } = require('./trade-capture.cjs');

test('hotkeys use canonical modifiers and a single uppercase letter or digit', () => {
  assert.deepEqual(parseHotkey('Ctrl+D'), { modifiers: 2, key: 68 });
  assert.deepEqual(parseHotkey('Ctrl+Alt+Shift+9'), { modifiers: 7, key: 57 });
  assert.deepEqual(parseHotkey('Shift+A'), { modifiers: 4, key: 65 });
  for (const value of ['D', 'Ctrl+C', 'Ctrl+d', 'Alt+Ctrl+D', 'Ctrl+Ctrl+D', 'Ctrl+F1', 'Ctrl++', null])
    assert.throws(() => parseHotkey(value), TypeError);
  assert.match(helperScript(parseHotkey('Ctrl+D')), /text\.IndexOf\('\\0'\)/);
});

test('unsupported platforms do not launch a helper', async () => {
  const capture = createTradeCapture({}, { platform: 'linux', spawnImpl: () => { throw Error('unexpected'); } });
  assert.equal(await capture.ready(), false);
  assert.deepEqual(await capture.capture(), { status: 'failed' });
  capture.dispose();
});

test('helper protocol returns fresh text and disposes without exposing command output', async () => {
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = () => { child.killed = true; };
  const commands = [];
  child.stdin.on('data', (chunk) => commands.push(chunk.toString()));
  let hotkeys = 0;
  const capture = createTradeCapture({ hotkey: 'Ctrl+D', onHotkey: () => { hotkeys++; } }, {
    platform: 'win32', spawnImpl: (_exe, args, options) => {
      assert.ok(args.includes('-EncodedCommand'));
      assert.equal(options.windowsHide, true);
      return child;
    },
  });
  child.stdout.write('READY\nHOTKEY\n');
  assert.equal(await capture.ready(), true);
  assert.equal(hotkeys, 1);
  const result = capture.capture();
  await Promise.resolve();
  assert.deepEqual(commands, ['CAPTURE 1\n']);
  const text = 'Item Class: Rings\nRarity: Rare';
  child.stdout.write(`RESULT 1 OK ${Buffer.from(text).toString('base64')}\n`);
  assert.deepEqual(await result, { status: 'ok', text });
  const inactive = capture.capture();
  await Promise.resolve();
  child.stdout.write('RESULT 2 INACTIVE\n');
  assert.deepEqual(await inactive, { status: 'inactive' });
  capture.dispose();
  assert.ok(commands.includes('STOP\n'));
  assert.deepEqual(await capture.capture(), { status: 'failed' });
});

test('helper failure resolves readiness and reports a safe error', async () => {
  const child = new EventEmitter();
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.kill = () => {};
  const errors = [];
  const capture = createTradeCapture({ onError: (message) => errors.push(message) }, {
    platform: 'win32', spawnImpl: () => child,
  });
  child.stdout.write('FATAL\n');
  assert.equal(await capture.ready(), false);
  assert.deepEqual(await capture.capture(), { status: 'failed' });
  assert.deepEqual(errors, ['The Windows trade capture helper is unavailable.']);
});
