const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { copiedTradeItem, createTradeOverlay, preferences } = require('./trade-overlay.cjs');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const item = 'Item Class: Rings\r\nRarity: Rare\r\nExample\r\n--------\r\n+10 to Life';

test('clipboard validation requires an English item header and separator', () => {
  assert.equal(copiedTradeItem(item), item.replace(/\r\n/g, '\n'));
  for (const value of ['', 'password', 'Item Class: Rings\nRarity: Rare', 'Klasse: Ringe\nSeltenheit: Selten\n--------', 'x'.repeat(65537)])
    assert.equal(copiedTradeItem(value), '');
});

test('preferences allow supported shortcuts and omit session activation', () => {
  for (const hotkey of ['Ctrl+D', 'Alt+4', 'Ctrl+Shift+G', 'Ctrl+Alt+Shift+7']) {
    assert.deepEqual(preferences({ enabled: true, hotkey, league: 'Standard' }), { hotkey, league: 'Standard' });
  }
  for (const hotkey of ['D', 'Ctrl+C', 'Ctrl+Ctrl+E', 'Alt+F4', 'Ctrl+E;echo', null])
    assert.throws(() => preferences({ hotkey, league: 'Standard' }));
  assert.throws(() => preferences({ hotkey: 'Ctrl+D', league: '../' }));
});

test('overlay accepts only fresh items from the current configured capture session', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'trade-settings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const settingsPath = join(dir, 'trade-overlay.json');
  const handles = new Map();
  const events = new Map();
  const windows = [];
  let shortcut;
  let reads = 0;
  let result = { status: 'ok', text: item };
  let fail;
  class FakeWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new EventEmitter();
      this.webContents.mainFrame = { url: 'http://127.0.0.1:4317/' };
      this.webContents.setWindowOpenHandler = () => {};
      this.messages = [];
      this.webContents.send = (...args) => this.messages.push(args);
      windows.push(this);
    }
    isDestroyed() { return Boolean(this.destroyed); }
    loadURL(url) { this.url = url; return Promise.resolve(); }
    showInactive() { this.visible = true; }
    getSize() { return [420, 600]; }
    setPosition(x, y) { this.position = [x, y]; }
    hide() { this.visible = false; }
    show() { this.visible = true; }
    focus() { this.focused = true; }
    destroy() { this.destroyed = true; this.emit('closed'); }
  }
  const main = new FakeWindow({});
  const event = { sender: main.webContents, senderFrame: main.webContents.mainFrame };
  const controller = createTradeOverlay({
    BrowserWindow: FakeWindow,
    screen: {
      getCursorScreenPoint: () => ({ x: 1500, y: 850 }),
      getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1600, height: 900 } }),
    },
    ipcMain: { handle: (key, fn) => handles.set(key, fn), on: (key, fn) => events.set(key, fn) },
  }, {
    getMainWindow: () => main, origin: 'http://127.0.0.1:4317', preloadPath: 'preload',
    platform: 'win32', settingsPath,
    startCapture({ onHotkey, onError }) {
      shortcut = onHotkey;
      fail = onError;
      return {
        ready: async () => true,
        capture: async () => { reads++; return result; },
        dispose: () => { shortcut = undefined; },
      };
    },
  });
  const enable = handles.get('companion-trade:configure');
  const settings = handles.get('companion-trade:settings');
  const config = { enabled: true, hotkey: 'Ctrl+D', league: 'Standard' };
  assert.equal(settings(event).enabled, false);
  await assert.rejects(enable({ ...event, senderFrame: { url: 'https://example.com' } }, config));
  assert.deepEqual(await enable(event, config), config);
  assert.deepEqual(JSON.parse(readFileSync(settingsPath, 'utf8')), preferences(config));
  assert.equal(reads, 0);
  await Promise.all([shortcut(), shortcut()]);
  const overlay = windows[1];
  assert.equal(reads, 1);
  assert.equal(overlay.url, 'http://127.0.0.1:4317/#live-trade-overlay');
  assert.equal(overlay.options.webPreferences.sandbox, true);
  overlay.webContents.emit('did-finish-load');
  assert.deepEqual(overlay.position, [1052, 300]);
  assert.deepEqual(overlay.messages[0], ['companion-trade:item',
    { text: item.replace(/\r\n/g, '\n'), league: 'Standard' }]);
  const overlayEvent = { sender: overlay.webContents, senderFrame: overlay.webContents.mainFrame };
  const contextPromise = handles.get('companion-trade:context')(overlayEvent);
  const contextRequest = main.messages.at(-1);
  assert.equal(contextRequest[0], 'companion-trade:context-request');
  events.get('companion-trade:context-reply')({ sender: main.webContents, senderFrame: main.webContents.mainFrame }, contextRequest[1],
    { characterName: 'Monk', revision: 'build-rev-7' });
  assert.deepEqual(await contextPromise, { available: true, characterName: 'Monk', revision: 'build-rev-7' });
  const fullText = 'Rarity: Rare\nExample\n--------\n+10 to Life';
  events.get('companion-trade:compare-local')(overlayEvent, {
    text: fullText, league: 'Standard', context: { characterName: 'Monk', revision: 'build-rev-7' },
    manualOffer: { amount: '2', currency: 'Exalted Orb' },
  });
  assert.deepEqual(main.messages.at(-1), ['companion-trade:compare-local', {
    text: fullText, league: 'Standard', context: { characterName: 'Monk', revision: 'build-rev-7' },
    manualOffer: { amount: '2', currency: 'Exalted Orb' },
  }]);
  assert.equal(main.focused, true);
  await assert.rejects(enable(overlayEvent, { enabled: false }));
  assert.equal(settings(event).enabled, true);
  events.get('companion-trade:dismiss')(overlayEvent);
  assert.equal(overlay.visible, false);
  result = { status: 'failed', text: item };
  await shortcut();
  assert.equal(reads, 2);
  assert.equal(overlay.messages[1][1].text, '');
  assert.ok(overlay.messages[1][1].error);
  result = { status: 'inactive' };
  await shortcut();
  assert.equal(overlay.visible, false);
  const stale = shortcut;
  result = { status: 'ok', text: item };
  const inflight = shortcut();
  await enable(event, { ...config, hotkey: 'Alt+M' });
  await inflight;
  await stale();
  assert.equal(windows.length, 2);
  assert.equal(settings(event).hotkey, 'Alt+M');
  fail();
  assert.equal(settings(event).enabled, false);
  assert.ok(main.messages.at(-1)[1].error);
  assert.equal((await enable(event, { enabled: false })).enabled, false);
  assert.equal(overlay.isDestroyed(), true);
  assert.equal(shortcut, undefined);
  controller.dispose();
});
