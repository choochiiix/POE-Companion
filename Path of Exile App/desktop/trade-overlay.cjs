const fs = require('node:fs');
const { createTradeCapture, parseHotkey } = require('./trade-capture.cjs');
const ITEM_LIMIT = 16000;

function preferences(value) {
  const { hotkey, league } = value ?? {};
  try { parseHotkey(hotkey); }
  catch { throw Error('Choose a shortcut with a modifier and a letter or digit. Ctrl+C is reserved.'); }
  if (typeof league !== 'string' || league.length > 100 ||
      !/^[\p{L}\p{N}][\p{L}\p{N} '\u2019()-]*$/u.test(league)) throw Error('Choose a valid trade league.');
  return { hotkey, league: league.trim() };
}

function readPreferences(path) {
  try { return preferences(JSON.parse(fs.readFileSync(path, 'utf8'))); }
  catch { return { hotkey: 'Ctrl+D', league: '' }; }
}

function copiedTradeItem(value) {
  if (typeof value !== 'string' || value.length > ITEM_LIMIT) return '';
  const text = value.replace(/\r\n/g, '\n').trim();
  if (!/^(?:Item Class: [^\n]+\n)?Rarity: (?:Normal|Magic|Rare|Unique)\n/.test(text) ||
      !/^--------$/m.test(text)) return '';
  return text;
}

function createTradeOverlay({ BrowserWindow, ipcMain, screen, shell },
  { getMainWindow, origin, preloadPath, settingsPath, platform = process.platform,
    startCapture = createTradeCapture }) {
  let overlay;
  let prefs = readPreferences(settingsPath);
  let capture;
  let error = '';
  let pending;
  let loaded = false;
  let contextRequestId = 0;
  const contextRequests = new Map();
  const settings = () => ({ ...prefs, enabled: !!capture, ...(error && { error }) });

  const trusted = (event, target) => {
    if (!target || target.isDestroyed() || event.sender !== target.webContents ||
        event.senderFrame !== event.sender.mainFrame) return false;
    try { return new URL(event.senderFrame.url).origin === origin; } catch { return false; }
  };

  function hide() {
    pending = undefined;
    if (overlay && !overlay.isDestroyed()) overlay.hide();
  }

  function showItem(text) {
    pending = { text, league: prefs.league };
    if (!text) pending.error = 'No fresh equipment text. Hover an English equipment item and try again.';
    if (!overlay || overlay.isDestroyed()) {
      loaded = false;
      overlay = new BrowserWindow({
        width: 420, height: 600, minWidth: 300, minHeight: 220,
        frame: false, resizable: true, alwaysOnTop: true, skipTaskbar: true,
        show: false, title: 'Live Trade', backgroundColor: '#0b1114',
        webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      const current = overlay;
      current.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://www.pathofexile.com/trade2/search/poe2/'))
          void shell.openExternal(url).catch(() => {});
        return { action: 'deny' };
      });
      current.webContents.on('will-navigate', (event) => event.preventDefault());
      current.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape') { event.preventDefault(); hide(); }
      });
      current.webContents.once('did-finish-load', () => {
        if (overlay !== current || !capture) return;
        loaded = true;
        if (pending) current.webContents.send('companion-trade:item', pending);
      });
      current.on('close', (event) => { event.preventDefault(); hide(); });
      current.on('closed', () => { if (overlay === current) { overlay = undefined; loaded = false; } });
      void current.loadURL(`${origin}/#live-trade-overlay`).catch(() => {
        if (!current.isDestroyed()) current.destroy();
      });
    } else if (loaded) {
      overlay.webContents.send('companion-trade:item', pending);
    }
    const cursor = screen.getCursorScreenPoint();
    const area = screen.getDisplayNearestPoint(cursor).workArea;
    const [width, height] = overlay.getSize();
    const left = cursor.x + width + 32 > area.x + area.width;
    const x = left ? cursor.x - width - 28 : cursor.x + 28;
    overlay.setPosition(Math.max(area.x, x),
      Math.max(area.y, Math.min(cursor.y - 80, area.y + area.height - height)));
    overlay.showInactive();
  }

  function disable() {
    const old = capture;
    capture = undefined;
    old?.dispose();
    pending = undefined;
    if (overlay && !overlay.isDestroyed()) overlay.destroy();
    overlay = undefined;
    loaded = false;
  }

  ipcMain.handle('companion-trade:configure', async (event, value) => {
    if (!trusted(event, getMainWindow()) || typeof value?.enabled !== 'boolean')
      throw Error('Invalid overlay request.');
    error = '';
    if (!value.enabled) { disable(); return settings(); }
    if (platform !== 'win32') throw Error('The price overlay requires Windows.');
    const next = preferences(value);
    disable();
    let busy = false;
    let helper;
    helper = startCapture({
      hotkey: next.hotkey,
      async onHotkey() {
        if (busy || !helper || helper !== capture) return;
        busy = true;
        hide();
        try {
          const result = await helper.capture().catch(() => ({ status: 'failed' }));
          if (helper !== capture || result.status === 'inactive') return;
          showItem(result.status === 'ok' ? copiedTradeItem(result.text) : '');
        } finally {
          busy = false;
        }
      },
      onError() {
        if (!helper || helper !== capture) return;
        disable();
        error = 'Overlay stopped. Check the shortcut is available and Windows PowerShell can run.';
        const main = getMainWindow();
        if (main && !main.isDestroyed()) main.webContents.send('companion-trade:changed', settings());
      },
    });
    capture = helper;
    const ready = await helper.ready().catch(() => false);
    if (capture !== helper) return settings();
    if (!ready) {
      disable();
      throw Error('Could not start the Windows overlay. Check the shortcut and Windows PowerShell.');
    }
    prefs = next;
    if (settingsPath) {
      try { fs.writeFileSync(settingsPath, JSON.stringify(prefs)); }
      catch { error = 'Settings are available only for this session.'; }
    }
    return settings();
  });
  ipcMain.handle('companion-trade:settings', (event) => {
    if (!trusted(event, getMainWindow())) throw Error('Invalid overlay request.');
    return settings();
  });
  ipcMain.on('companion-trade:dismiss', (event) => { if (trusted(event, overlay)) hide(); });

  ipcMain.handle('companion-trade:context', (event) => {
    if (!trusted(event, overlay)) throw Error('Invalid overlay request.');
    const main = getMainWindow();
    if (!main || main.isDestroyed()) return { available: false };
    const requestId = ++contextRequestId;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        contextRequests.delete(requestId);
        resolve({ available: false });
      }, 3000);
      contextRequests.set(requestId, (value) => { clearTimeout(timer); resolve(value); });
      main.webContents.send('companion-trade:context-request', requestId);
    });
  });
  ipcMain.on('companion-trade:context-reply', (event, requestId, value) => {
    if (!trusted(event, getMainWindow()) || !Number.isSafeInteger(requestId)) return;
    const resolve = contextRequests.get(requestId);
    if (!resolve) return;
    contextRequests.delete(requestId);
    if (!value || typeof value.characterName !== 'string' || typeof value.revision !== 'string') {
      resolve({ available: false });
      return;
    }
    resolve({ available: true, characterName: value.characterName.slice(0, 120), revision: value.revision.slice(0, 160) });
  });
  ipcMain.on('companion-trade:compare-local', (event, value) => {
    if (!trusted(event, overlay) || typeof value?.text !== 'string' || value.text.length > ITEM_LIMIT ||
        typeof value.league !== 'string' || value.league.length > 100 ||
        !value.context || typeof value.context.characterName !== 'string' || typeof value.context.revision !== 'string') return;
    const main = getMainWindow();
    if (main && !main.isDestroyed()) {
      main.webContents.send('companion-trade:compare-local', {
        text: value.text, league: value.league, context: {
          characterName: value.context.characterName.slice(0, 120),
          revision: value.context.revision.slice(0, 160),
        },
        ...(value.manualOffer && typeof value.manualOffer.amount === 'string' &&
          value.manualOffer.amount.length <= 30 && typeof value.manualOffer.currency === 'string' &&
          value.manualOffer.currency.length <= 60
          ? { manualOffer: { amount: value.manualOffer.amount, currency: value.manualOffer.currency } } : {}),
      });
      main.show();
      main.focus();
    }
  });

  return { dispose() { for (const resolve of contextRequests.values()) resolve({ available: false }); contextRequests.clear(); disable(); } };
}

module.exports = { copiedTradeItem, createTradeOverlay, preferences };
