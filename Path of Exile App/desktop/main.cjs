const { app, BrowserWindow, dialog, ipcMain, screen, shell } = require('electron');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { createServer } = http;
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createTradeOverlay } = require('./trade-overlay.cjs');

const host = '127.0.0.1';
const port = app.isPackaged ? 4317 : Number(process.env.POE_COMPANION_TEST_PORT || 4317);
const appRoot = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
const marketDir = process.env.POE_MARKET_DIR || path.join(app.getPath('userData'), 'market');
const serverEntry = path.join(appRoot, 'crafting-ui', 'server.mjs');
let serverProcess;
let window;
let ownsServer = false;
let tradeOverlay;
const origin = `http://${host}:${port}`;
const preloadPath = path.join(__dirname, 'trade-preload.cjs');

function isServerReady() {
  return new Promise((resolve) => {
    const socket = createServer();
    socket.once('error', (error) => resolve(error.code === 'EADDRINUSE'));
    socket.listen(port, host, () => socket.close(() => resolve(false)));
  });
}

function waitForServer(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const probe = () => {
      const request = http.get(`http://${host}:${port}/`, (response) => {
        response.resume();
        if (response.statusCode === 200) resolve();
        else retry();
      });
      request.setTimeout(750, () => request.destroy());
      request.once('error', retry);
    };
    const retry = () => {
      if (Date.now() >= deadline) reject(new Error('The local app server did not start.'));
      else setTimeout(probe, 250);
    };
    probe();
  });
}

async function startServer() {
  if (await isServerReady()) return;
  ownsServer = true;
  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: appRoot,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
    env: {
      ...process.env,
      POE_COMPANION_TEST_PORT: String(port),
      POE_MARKET_DIR: marketDir,
      ...(app.isPackaged ? { POE_MARKET_PACKAGED: '1' } : {}),
      ELECTRON_RUN_AS_NODE: '1',
    },
  });
  serverProcess.once('error', (error) => console.error('Unable to launch the local app server:', error));
  serverProcess.once('exit', (code) => {
    if (ownsServer && !app.isQuitting && code && window && !window.isDestroyed()) {
      dialog.showErrorBox('Exile Companion', `The local app server stopped (code ${code}).`);
      app.quit();
    }
  });
  await waitForServer();
}

function createWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 900,
    minHeight: 650,
    title: 'Exile Companion',
    backgroundColor: '#0b1114',
    autoHideMenuBar: true,
    webPreferences: {
      // Do not grant desktop capabilities to an existing process on the loopback port.
      ...(ownsServer ? { preload: preloadPath } : {}),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  const current = window;
  current.on('closed', () => {
    if (window === current) window = undefined;
    if (process.platform === 'win32' && !app.isQuitting) app.quit();
  });
  const openSafeExternal = (rawUrl) => {
    try {
      const target = new URL(rawUrl);
      if (target.protocol === 'https:') void shell.openExternal(target.href);
    } catch {}
  };
  const isAppUrl = (rawUrl) => {
    try {
      const target = new URL(rawUrl);
      return target.protocol === 'http:' && target.hostname === host && Number(target.port) === port;
    } catch { return false; }
  };
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (!isAppUrl(url)) openSafeExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      openSafeExternal(url);
    }
  });
  window.loadURL(`http://${host}:${port}/`);
}

app.whenReady().then(async () => {
  try {
    await startServer();
    tradeOverlay = createTradeOverlay({ BrowserWindow, ipcMain, screen, shell }, {
      getMainWindow: () => window, origin, preloadPath,
      settingsPath: path.join(app.getPath('userData'), 'trade-overlay.json'),
    });
    createWindow();
  } catch (error) {
    dialog.showErrorBox('Exile Companion could not start', error.message);
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('before-quit', (event) => {
  app.isQuitting = true;
  tradeOverlay?.dispose();
  if (serverProcess?.connected) {
    event.preventDefault();
    const child = serverProcess;
    serverProcess = undefined;
    const timer = setTimeout(() => child.kill(), 5000);
    child.once('exit', () => { clearTimeout(timer); app.quit(); });
    child.send('shutdown');
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
