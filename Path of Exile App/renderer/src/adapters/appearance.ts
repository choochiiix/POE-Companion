import { createThemeController } from '@legacy/features/settings/theme-controller.js';
import { settingsStorageKey, validateSettings } from '@legacy/features/settings/settings-model.js';
import {
  interfaceStorageKey,
  paletteOverridesStorageKey,
  themeStorageKey,
} from '@legacy/features/settings/theme-model.js';
import { readSave } from './storage';

let controller: ReturnType<typeof createThemeController> | undefined;
let storageSyncInstalled = false;

export function getAppearanceController() {
  if (!controller) controller = createThemeController({ root: document.documentElement });
  installStorageSync();
  return controller;
}

function installStorageSync() {
  if (storageSyncInstalled) return;
  storageSyncInstalled = true;
  window.addEventListener('appearance:change', () => applyAppearance());
  window.addEventListener('storage', event => {
    if (event.key && ![interfaceStorageKey, paletteOverridesStorageKey, themeStorageKey, settingsStorageKey].includes(event.key)) return;
    controller?.refresh();
    applyAppearance();
  });
}

export function applyAppearance() {
  const current = getAppearanceController();
  const settings = readSave(settingsStorageKey, validateSettings);
  const root = document.documentElement;
  root.dataset.interface = current.getInterface();
  root.dataset.colorTheme = current.getPaletteOverridesEnabled() && Object.keys(current.getTheme().colors).length
    ? 'custom'
    : current.getInterface();
  root.dataset.density = settings.density;
  root.dataset.textSize = settings.textSize;
  root.dataset.motion = settings.motion;
  return current;
}

/** Observable warning for the app shell as well as the Settings page. */
export function getAppearanceStatus() {
  return getAppearanceController().getError();
}

export function subscribeAppearance(listener: () => void) {
  window.addEventListener('appearance:change', listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener('appearance:change', listener);
    window.removeEventListener('storage', listener);
  };
}
