import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { getAppearanceController } from '@/adapters/appearance';
import { readSave, writeSave } from '@/adapters/storage';
import {
  themePresets,
  presetFontStyles,
  identifyPreset,
  identifyFontStyle,
  choosePreset,
} from '@legacy/features/settings/theme-presets.js';
import {
  defaultSettings,
  settingsStorageKey,
  validateSettings,
} from '@legacy/features/settings/settings-model.js';
import { interfaceChoices, paletteOverridesStorageKey } from '@legacy/features/settings/theme-model.js';
import type { SettingsSave } from './types';
import './settings.css';

export default function SettingsPage({ children }: { children?: React.ReactNode }) {
  const [controller] = useState(getAppearanceController);
  const [initial] = useState(() => {
    let error = '';
    try {
      localStorage.getItem(settingsStorageKey);
    } catch {
      error = 'Storage unavailable. Preferences may not persist after reload.';
    }
    return { value: readSave(settingsStorageKey, validateSettings) as SettingsSave, error };
  });
  const [settings, setSettings] = useState(initial.value);
  const [status, setStatus] = useState(initial.error || controller.getError());
  const [theme, setTheme] = useState(controller.getTheme());
  const [interfaceChoice, setInterfaceChoice] = useState(controller.getInterface());
  const [overridesEnabled, setOverridesEnabled] = useState(controller.getPaletteOverridesEnabled());
  const [resetOpen, setResetOpen] = useState(false);
  const palette = identifyPreset(theme);
  const font = identifyFontStyle(theme);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key && !['poe-companion.interface.v1', paletteOverridesStorageKey, 'poe-companion.theme.v1', settingsStorageKey].includes(event.key)) return;
      const refreshed = controller.refresh();
      setTheme(refreshed.theme);
      setInterfaceChoice(refreshed.interface);
      setOverridesEnabled(refreshed.overridesEnabled);
      if (!event.key || event.key === settingsStorageKey) {
        setSettings(readSave(settingsStorageKey, validateSettings) as SettingsSave);
      }
      setStatus(refreshed.error || 'Preferences updated in another tab.');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [controller]);

  function save(next: SettingsSave) {
    setSettings(next);
    setStatus(
      writeSave(settingsStorageKey, next)
        ? 'Storage unavailable. Preferences apply until this page is reloaded.'
        : 'Preferences saved on this device.',
    );
    window.dispatchEvent(new Event('appearance:change'));
  }

  function saveTheme(next: ReturnType<typeof controller.getTheme>, enablePalette?: boolean) {
    const result = controller.save(next, { enablePalette });
    setTheme(result.theme);
    setOverridesEnabled(controller.getPaletteOverridesEnabled());
    setStatus(result.persisted ? 'Theme saved on this device.' : result.error);
    window.dispatchEvent(new Event('appearance:change'));
  }

  function chooseInterface(next: string) {
    const result = controller.setInterface(next);
    setInterfaceChoice(result.interface);
    setStatus(result.persisted ? `${interfaceLabel(next)} interface saved on this device.` : result.error);
  }

  function interfaceLabel(choice: string) {
    return (
      {
        carbon: 'Carbon',
        ink: 'Ink',
        emberforge: 'Emberforge',
        'orchid-nocturne': 'Orchid Nocturne',
      } as Record<string, string>
    )[choice] || 'Carbon';
  }

  function togglePaletteOverrides(enabled: boolean) {
    const result = controller.setPaletteOverridesEnabled(enabled);
    setOverridesEnabled(result.enabled);
    setStatus(result.persisted
      ? enabled ? 'Saved palette overrides enabled.' : 'Base interface palette restored. Saved colors are retained.'
      : result.error);
  }

  return (
    <div id="settingsPanel" className="settings-panel">
      <section className="settings-card" aria-labelledby="settings-appearance-title">
        <h2 id="settings-appearance-title">Appearance</h2>
        <div className="settings-interface-choice">
          <label htmlFor="interfaceTheme">Interface theme</label>
          <Select
            id="interfaceTheme"
            value={interfaceChoice}
            onChange={event => chooseInterface(event.target.value)}
            aria-describedby="interface-theme-hint"
          >
            {interfaceChoices.map(choice => <option key={choice} value={choice}>{interfaceLabel(choice)}</option>)}
          </Select>
          <small id="interface-theme-hint">Choose a palette for the whole app. Changes apply across both games immediately.</small>
          <div className="interface-theme-previews" aria-label="Theme previews">
            {interfaceChoices.map(choice => (
              <button
                key={choice}
                type="button"
                className={`interface-preview interface-preview-${choice}${interfaceChoice === choice ? ' is-selected' : ''}`}
                aria-label={`Choose ${interfaceLabel(choice)} interface`}
                aria-pressed={interfaceChoice === choice}
                onClick={() => chooseInterface(choice)}
              >
                <span className="preview-nav" /><span className="preview-pane"><i /><b /></span>
                <strong>{interfaceLabel(choice)}</strong>
              </button>
            ))}
          </div>
        </div>
        <div className="form-grid settings-appearance-grid">
          <label>
            Palette override
            <Select
              id="colorTheme"
              value={palette}
              onChange={event => saveTheme(choosePreset(event.target.value, font, theme), event.target.value !== 'ayu-aurora')}
            >
              <option value="custom" disabled>Custom overrides</option>
              {themePresets.map(preset => (
                <option key={preset.id} value={preset.id}>{preset.label}</option>
              ))}
            </Select>
            <small>Optional saved color overrides remain active when you switch themes.</small>
          </label>
          <label>
            Font style
            <Select
              id="themeFont"
              value={font}
              onChange={event => saveTheme(
                palette === 'custom'
                  ? { ...theme, fonts: presetFontStyles[event.target.value as keyof typeof presetFontStyles]?.fonts || theme.fonts }
                  : choosePreset(palette, event.target.value, theme),
              )}
            >
              <option value="theme">Theme default</option>
              {Object.entries(presetFontStyles).map(([id, style]) => (
                <option key={id} value={id}>{style.label}</option>
              ))}
              <option value="custom" disabled>Custom fonts</option>
            </Select>
          </label>
        </div>
        <label className="settings-override-toggle" htmlFor="paletteOverridesEnabled">
          <input
            id="paletteOverridesEnabled"
            type="checkbox"
            checked={overridesEnabled}
            disabled={Object.keys(theme.colors).length === 0}
            onChange={event => togglePaletteOverrides(event.target.checked)}
            aria-describedby="palette-overrides-hint"
          />
          Use saved palette overrides
          <small id="palette-overrides-hint">Turn this off to preview the selected theme's original colors. Your saved colors remain available to turn back on.</small>
        </label>
        <p className="settings-note">Fonts use local installations with system fallbacks. Nothing is downloaded. Palette colors can be switched off or cleared without changing your font choice.</p>
        <div className="settings-actions">
          <Button
            variant="outline"
            disabled={!overridesEnabled}
            onClick={() => togglePaletteOverrides(false)}
          >
            Restore original theme
          </Button>
          <Button
            variant="outline"
            disabled={Object.keys(theme.colors).length === 0}
            onClick={() => {
              const result = controller.resetOverrides();
              setTheme(result.theme);
              setOverridesEnabled(controller.getPaletteOverridesEnabled());
              setStatus(result.persisted ? 'Saved color overrides cleared.' : result.error);
              window.dispatchEvent(new Event('appearance:change'));
            }}
          >
            Clear saved colors
          </Button>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="settings-display-title">
        <h2 id="settings-display-title">Display preferences</h2>
        <div className="form-grid settings-display-grid">
          {([
            ['Display density', 'density', [['standard', 'Standard'], ['compact', 'Compact']], 'Compact reduces spacing in controls and panels.'],
            ['Text size', 'textSize', [['standard', 'Standard'], ['large', 'Large']], 'Larger text for controls and reference cards.'],
            ['Motion', 'motion', [['system', 'Follow system'], ['reduced', 'Reduce motion']], 'Your operating system’s reduced-motion preference is always respected.'],
          ] as const).map(([label, key, choices, hint]) => (
            <label key={key}>
              {label}
              <Select
                value={settings[key]}
                aria-label={label}
                aria-describedby={`settings-${key}-hint`}
                onChange={event => save({ ...settings, [key]: event.target.value })}
              >
                {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </Select>
              <small id={`settings-${key}-hint`}>{hint}</small>
            </label>
          ))}
        </div>
        <Dialog open={resetOpen} onOpenChange={setResetOpen}>
          <div className="settings-actions">
            <DialogTrigger asChild>
              <Button variant="outline">Reset preferences</Button>
            </DialogTrigger>
          </div>
          <DialogContent className="settings-reset-dialog">
            <DialogHeader>
              <DialogTitle>Reset display preferences?</DialogTitle>
              <DialogDescription>Restore the defaults for display density, text size, and motion.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
              <Button onClick={() => {
                save({ ...defaultSettings } as SettingsSave);
                setResetOpen(false);
              }}>Reset preferences</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
      {children}
      <p className="settings-status" role="status">{status}</p>
    </div>
  );
}
