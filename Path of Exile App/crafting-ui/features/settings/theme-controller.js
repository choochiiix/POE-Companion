import {
  defaultInterface,
  defaultTheme,
  exportTheme,
  importTheme,
  interfaceStorageKey,
  interfaceChoices,
  paletteOverridesStorageKey,
  themeColors,
  themeFontFields,
  themeFonts,
  themeStorageKey,
  validateInterface,
  validatePaletteOverridesEnabled,
  validateTheme,
} from './theme-model.js';

/**
 * Applies the Carbon/Ink interface choice plus validated legacy palette and font overrides.
 * Color overrides can be paused without deleting their saved values.
 */
export function createThemeController({ root, getStorage = () => globalThis.localStorage }) {
  let saved = defaultTheme();
  let interfaceChoice = defaultInterface;
  let paletteOverridesEnabled = false;
  let error = '';
  const originals = new Map(
    [...Object.keys(themeColors), ...Object.keys(themeFontFields)].map(key => [key, {
      value: root.style.getPropertyValue(key),
      priority: root.style.getPropertyPriority(key),
    }]),
  );

  function apply(theme = saved, choice = interfaceChoice, forceColors = false) {
    for (const [key, original] of originals) {
      if (original.value) root.style.setProperty(key, original.value, original.priority);
      else root.style.removeProperty(key);
    }
    if (root.dataset) root.dataset.interface = choice;
    if (paletteOverridesEnabled || forceColors) {
      for (const [key, value] of Object.entries(theme.colors)) root.style.setProperty(key, value);
      const semanticAliases = [
        ['--bg-secondary', '--panel'],
        ['--surface-raised', '--raised'],
        ['--surface', '--raised'],
        ['--control-border', '--line'],
        ['--selection-bg', '--selected'],
        ['--accent-gold', '--rare'],
      ];
      const mapped = new Set();
      for (const [legacy, semantic] of semanticAliases) {
        if (!theme.colors[legacy] || theme.colors[semantic] || mapped.has(semantic)) continue;
        root.style.setProperty(semantic, theme.colors[legacy]);
        mapped.add(semantic);
      }
    }
    for (const [key, value] of Object.entries(theme.fonts)) root.style.setProperty(key, themeFonts[value]);
  }

  function readSaved() {
    const storage = getStorage();
    const errors = [];
    try {
      const rawTheme = storage.getItem(themeStorageKey);
      saved = rawTheme === null ? defaultTheme() : importTheme(rawTheme);
    } catch {
      saved = defaultTheme();
      errors.push('Saved palette overrides could not be read. They are disabled for this session.');
    }
    try {
      interfaceChoice = validateInterface(storage.getItem(interfaceStorageKey));
    } catch {
      interfaceChoice = defaultInterface;
      errors.push('Saved interface choice could not be read. Carbon is active for this session.');
    }
    try {
      const rawOverrides = storage.getItem(paletteOverridesStorageKey);
      paletteOverridesEnabled = validatePaletteOverridesEnabled(rawOverrides, Object.keys(saved.colors).length > 0);
    } catch {
      paletteOverridesEnabled = Object.keys(saved.colors).length > 0;
      errors.push('Saved palette override state could not be read. Existing colors remain available for this session.');
    }
    if (Object.keys(saved.colors).length === 0) paletteOverridesEnabled = false;
    error = errors.join(' ');
  }

  try {
    readSaved();
  } catch {
    error = 'Saved appearance could not be read. Carbon defaults are in use until storage is available.';
    saved = defaultTheme();
    interfaceChoice = defaultInterface;
    paletteOverridesEnabled = false;
  }
  apply();

  function reportStorageResult(persisted, subject) {
    error = persisted ? '' : `Storage unavailable. ${subject} applies for this session only.`;
    return { persisted, error };
  }

  return {
    getTheme: () => validateTheme(saved),
    getInterface: () => interfaceChoice,
    getPaletteOverridesEnabled: () => paletteOverridesEnabled,
    getError: () => error,
    getOverrides: () => validateTheme(saved),
    setInterface(value) {
      if (!interfaceChoices.includes(value)) throw Error('Unknown interface theme.');
      interfaceChoice = value;
      apply();
      let persisted = true;
      try { getStorage().setItem(interfaceStorageKey, value); }
      catch { persisted = false; }
      const result = reportStorageResult(persisted, 'The interface choice');
      globalThis.window?.dispatchEvent(new Event('appearance:change'));
      return { interface: interfaceChoice, ...result };
    },
    setPaletteOverridesEnabled(value) {
      if (typeof value !== 'boolean') throw Error('Palette override state must be a boolean.');
      if (value && Object.keys(saved.colors).length === 0) throw Error('There are no saved color overrides to enable.');
      paletteOverridesEnabled = value;
      apply();
      let persisted = true;
      try { getStorage().setItem(paletteOverridesStorageKey, value ? 'enabled' : 'disabled'); }
      catch { persisted = false; }
      const result = reportStorageResult(persisted, 'The palette override choice');
      globalThis.window?.dispatchEvent(new Event('appearance:change'));
      return { enabled: paletteOverridesEnabled, ...result };
    },
    preview(value) {
      const theme = validateTheme(value);
      apply(theme, interfaceChoice, true);
      return theme;
    },
    cancelPreview() { apply(); },
    save(value, options = {}) {
      const next = validateTheme(value);
      const colorsChanged = JSON.stringify(saved.colors) !== JSON.stringify(next.colors);
      saved = next;
      if (typeof options.enablePalette === 'boolean') paletteOverridesEnabled = options.enablePalette;
      else if (colorsChanged) paletteOverridesEnabled = Object.keys(saved.colors).length > 0;
      if (Object.keys(saved.colors).length === 0) paletteOverridesEnabled = false;
      apply();
      let persisted = true;
      try {
        const storage = getStorage();
        storage.setItem(themeStorageKey, exportTheme(saved));
        storage.setItem(paletteOverridesStorageKey, paletteOverridesEnabled ? 'enabled' : 'disabled');
      }
      catch { persisted = false; }
      const result = reportStorageResult(persisted, 'Palette and font choices');
      globalThis.window?.dispatchEvent(new Event('appearance:change'));
      return { theme: validateTheme(saved), ...result };
    },
    resetOverrides() {
      return this.save({ ...saved, colors: {} }, { enablePalette: false });
    },
    reset() { return this.save(defaultTheme()); },
    import(text) { return this.preview(importTheme(text)); },
    export: () => exportTheme(saved),
    /** Sync settings changed by another same-origin tab without touching unrelated preferences. */
    refresh() {
      try {
        readSaved();
      } catch {
        error = 'Saved appearance could not be read. Carbon defaults are in use until storage is available.';
        saved = defaultTheme();
        interfaceChoice = defaultInterface;
      paletteOverridesEnabled = false;
      }
      apply();
    return { theme: validateTheme(saved), interface: interfaceChoice, overridesEnabled: paletteOverridesEnabled, error };
    },
  };
}
