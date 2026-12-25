// Isolate the Windows boundary while exercising the production IPC, renderer and trade server.
const capture = require('../desktop/trade-capture.cjs');
capture.createTradeCapture = ({ hotkey, onHotkey }) => {
  globalThis.activeShortcut = hotkey;
  globalThis.activateOverlay = onHotkey;
  return {
    ready: async () => true,
    capture: async () => globalThis.testCapture,
    dispose() {
      globalThis.activeShortcut = undefined;
      globalThis.activateOverlay = undefined;
    },
  };
};
require('../desktop/main.cjs');
