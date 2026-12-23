import { useEffect, useState, type CSSProperties } from 'react';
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
  signaturePalettes,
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
          >
            {interfaceChoices.map(choice => <option key={choice} value={choice}>{interfaceLabel(choice)}</option>)}
          </Select>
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
        <div className="settings-palette-heading">
          <h3>Companion palettes</h3>
          <small>{interfaceLabel(interfaceChoice)} interface · {overridesEnabled ? 'Palette overrides active' : 'Base colors active'}</small>
        </div>
        <div className="settings-signature-palettes" role="group" aria-label="Companion color palettes">
          {signaturePalettes.map(preset => {
            const colors = preset.theme.colors as Record<string, string>;
            const active = palette === preset.id && overridesEnabled;
            const saved = palette === preset.id && !overridesEnabled;
            const style = {
              '--swatch-bg': colors['--bg'],
              '--swatch-nav': colors['--nav'],
              '--swatch-panel': colors['--panel'],
              '--swatch-raised': colors['--raised'],
              '--swatch-text': colors['--text'],
              '--swatch-muted': colors['--text-muted'],
              '--swatch-accent': colors['--accent'],
              '--swatch-line': colors['--line'],
              '--swatch-selected': colors['--selected'],
              '--swatch-rare': colors['--rare'],
              '--swatch-prefix': colors['--prefix'],
              '--swatch-on-accent': colors['--on-accent'],
            } as CSSProperties;
            return <button key={preset.id} type="button" style={style}
              className="settings-palette-preview" aria-pressed={active}
              aria-label={'Apply ' + preset.label + ' palette'}
              onClick={() => saveTheme(choosePreset(preset.id, 'custom', theme), true)}>
              <span className="settings-swatch-window" aria-hidden="true">
                <span className="settings-swatch-sidebar"><i/><i/><i/></span>
                <span className="settings-swatch-content">
                  <span className="settings-swatch-title"><i/><b/></span>
                  <span className="settings-swatch-cards"><i/><b/><i/></span>
                  <span className="settings-swatch-action">Aa</span>
                </span>
              </span>
              <span className="settings-swatch-caption">
                <strong>{preset.label}</strong>
                <small>{preset.description}</small>
                <span className="settings-swatch-colors" aria-hidden="true"><i/><i/><i/></span>
                {(active || saved) && <span className="settings-swatch-status">{active ? 'Active' : 'Saved · paused'}</span>}
              </span>
            </button>;
          })}
        </div>
        <div className="form-grid settings-appearance-grid">
          <label>
            Palette override
            <Select
              id="colorTheme"
              value={palette}
              onChange={event => saveTheme(choosePreset(
                event.target.value,
                signaturePalettes.some(preset => preset.id === event.target.value) ? 'custom' : font,
                theme,
              ), event.target.value !== 'ayu-aurora')}
            >
              <option value="custom" disabled>Custom overrides</option>
              {themePresets.map(preset => (
                <option key={preset.id} value={preset.id}>{preset.label}</option>
              ))}
            </Select>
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
        {Object.keys(theme.colors).length > 0 && <>
          <label className="settings-override-toggle" htmlFor="paletteOverridesEnabled">
            <input
              id="paletteOverridesEnabled"
              type="checkbox"
              checked={overridesEnabled}
              onChange={event => togglePaletteOverrides(event.target.checked)}
              aria-describedby="palette-overrides-hint"
            />
            Use saved palette overrides
            <small id="palette-overrides-hint">Turn off to use the theme defaults without deleting saved colors.</small>
          </label>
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
        </>}
      </section>

      <section className="settings-card" aria-labelledby="settings-display-title">
        <h2 id="settings-display-title">Display preferences</h2>
        <div className="form-grid settings-display-grid">
          {([
            ['Display density', 'density', [['standard', 'Standard'], ['compact', 'Compact']]],
            ['Text size', 'textSize', [['standard', 'Standard'], ['large', 'Large']]],
            ['Motion', 'motion', [['system', 'Follow system'], ['reduced', 'Reduce motion']]],
          ] as const).map(([label, key, choices]) => (
            <label key={key}>
              {label}
              <Select
                value={settings[key]}
                aria-label={label}
                onChange={event => save({ ...settings, [key]: event.target.value })}
              >
                {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </Select>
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
