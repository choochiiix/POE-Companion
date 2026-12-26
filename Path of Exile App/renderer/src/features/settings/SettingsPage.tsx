import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeftRight, CharacterIcon, Check, Gem, SlidersHorizontal, ItemLibraryIcon, SearchIcon, Shield, Sparkles, Sword } from '@/components/ui/icons';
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

type PalettePreset = typeof themePresets[number];

function paletteStyle(colors: Record<string, string>) {
  return {
    '--swatch-bg': colors['--bg'],
    '--swatch-nav': colors['--nav'] ?? colors['--bg-secondary'] ?? colors['--bg'],
    '--swatch-panel': colors['--panel'] ?? colors['--bg-secondary'],
    '--swatch-raised': colors['--raised'] ?? colors['--surface-raised'] ?? colors['--surface'],
    '--swatch-text': colors['--text'],
    '--swatch-muted': colors['--text-muted'] ?? colors['--text-secondary'],
    '--swatch-accent': colors['--accent'],
    '--swatch-line': colors['--line'] ?? colors['--control-border'],
    '--swatch-selected': colors['--selected'] ?? colors['--selection-bg'],
    '--swatch-rare': colors['--rare'] ?? colors['--accent-gold'],
    '--swatch-prefix': colors['--prefix'] ?? colors['--accent-blue'],
    '--swatch-on-accent': colors['--on-accent'] ?? '#101820',
  } as CSSProperties;
}

function PalettePreview({ preset, active, saved, onChoose }: {
  preset: PalettePreset; active: boolean; saved: boolean; onChoose: () => void;
}) {
  const colors = preset.theme.colors as Record<string, string>;
  const description = 'description' in preset ? String(preset.description) : undefined;
  return <button type="button" style={paletteStyle(colors)} className="settings-palette-preview"
    aria-pressed={active} aria-label={'Apply ' + preset.label + ' palette'} onClick={onChoose}>
    <span className="settings-swatch-window" aria-hidden="true">
      <span className="settings-swatch-sidebar"><i/><i/><i/></span>
      <span className="settings-swatch-content">
        <span className="settings-swatch-title"><span>Build Lab</span><SearchIcon size={9}/></span>
        <span className="settings-swatch-cards"><span><b>75%</b><small>Resist</small></span><span><b>2,480</b><small>Armour</small></span></span>
        <span className="settings-swatch-action">Compare</span>
      </span>
    </span>
    <span className="settings-swatch-caption">
      <strong>{preset.label}</strong>
      {description && <small>{description}</small>}
      <span className="settings-swatch-colors" aria-hidden="true"><i/><i/><i/></span>
      {(active || saved) && <span className="settings-swatch-status">{active ? 'Active' : 'Saved · paused'}</span>}
    </span>
  </button>;
}

function LiveAppearance({ interfaceName, paletteName, source, fontName }: {
  interfaceName: string; paletteName: string; source: string; fontName: string;
}) {
  return <section className="settings-live-appearance" aria-label="Live appearance preview and typography">
    <div className="settings-live-heading">
      <div><h3>Live preview</h3><small>{paletteName}</small></div>
      <span className="settings-live-current"><Check size={13} aria-hidden="true"/>Current</span>
    </div>
    <div className="settings-demo-window" aria-label="Example workspace using current appearance">
      <div className="settings-demo-topbar"><span><Gem size={14} aria-hidden="true"/>Companion</span><span><SearchIcon size={13} aria-hidden="true"/>Search</span><CharacterIcon size={14} aria-hidden="true"/></div>
      <div className="settings-demo-body">
        <div className="settings-demo-nav" aria-hidden="true">
          <span><CharacterIcon size={14}/> Character</span>
          <span className="settings-demo-nav-selected"><ItemLibraryIcon size={14}/> Items</span>
          <span><Sword size={14}/> Skills</span>
          <span><Sparkles size={14}/> Lab</span>
        </div>
        <div className="settings-demo-content">
          <div className="settings-demo-section-title"><strong>Defence overview</strong><small>Example data</small></div>
          <div className="settings-demo-stat-grid">
            <div><Shield size={16} aria-hidden="true"/><small>Armour</small><strong>2,480</strong></div>
            <div className="settings-demo-selected"><small>Fire resistance</small><strong>75%</strong><span>Selected</span></div>
          </div>
          <div className="settings-demo-reference">
            <small>Sample modifier</small><strong>+35 to maximum Life</strong>
            <span>Source range 28–35</span>
          </div>
          <div className="settings-demo-footer"><span>Ready to compare</span><span className="settings-demo-primary">Compare</span></div>
        </div>
      </div>
    </div>
    <div className="settings-type-sample">
      <div><small>Display</small><strong>Passive allocation</strong></div>
      <div><small>Interface</small><span>Equipment and skills</span></div>
      <div><small>Reference</small><span>Reduces mana cost</span></div>
      <div><small>Numeric</small><span>012,345.67</span></div>
    </div>
    <dl className="settings-source-facts">
      <div><dt>Interface</dt><dd>{interfaceName}</dd></div>
      <div><dt>Palette source</dt><dd>{source}</dd></div>
      <div><dt>Font style</dt><dd>{fontName}</dd></div>
    </dl>
  </section>;
}
export default function SettingsPage({ children }: { children?: React.ReactNode }) {
  const scrollArea = useRef<HTMLDivElement>(null);
  function jumpTo(section: string) {
    const target = scrollArea.current?.querySelector<HTMLElement>(section);
    if (!target) return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }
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
  const selectedPreset = themePresets.find(preset => preset.id === palette);
  const activePalette = overridesEnabled ? selectedPreset?.label || 'Custom overrides' : 'Base colors';
  const paletteSource = !overridesEnabled ? (Object.keys(theme.colors).length ? 'Base interface · overrides saved and paused' : 'Base interface defaults')
    : signaturePalettes.some(preset => preset.id === palette) ? 'Original Companion palette'
      : selectedPreset?.source ? selectedPreset.label + ' · sourced palette adaptation'
        : 'Saved custom overrides';
  const fontName = font === 'theme' ? 'Theme default' : presetFontStyles[font as keyof typeof presetFontStyles]?.label || 'Custom fonts';
  const sourcedPalettes = themePresets.filter(preset => preset.id !== 'ayu-aurora' && !signaturePalettes.some(signature => signature.id === preset.id));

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
    <>
      <nav className="settings-jump" aria-label="Settings sections">
        <Button variant="ghost" size="sm" onClick={() => jumpTo('#settings-appearance-title')}>
          <Sparkles size={15}/> Appearance
        </Button>
        <Button variant="ghost" size="sm" onClick={() => jumpTo('#settings-display-title')}>
          <SlidersHorizontal size={15}/> Display
        </Button>
        {children && <Button variant="ghost" size="sm" onClick={() => jumpTo('#poe2-transfer-heading')}>
          <ArrowLeftRight size={15}/> Build transfer
        </Button>}
      </nav>
      <div id="settingsPanel" className="settings-panel" ref={scrollArea}>
      <section className="settings-card" aria-labelledby="settings-appearance-title">
        <div className="settings-studio-heading">
          <h2 id="settings-appearance-title">Appearance</h2>
          <span className="settings-studio-source">{interfaceLabel(interfaceChoice)} · {activePalette}</span>
        </div>
        <div className="settings-studio-grid">
        <LiveAppearance interfaceName={interfaceLabel(interfaceChoice)} paletteName={activePalette} source={paletteSource} fontName={fontName}/>
        <div className="settings-studio-controls">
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
          <small>{overridesEnabled ? 'Overrides on' : 'Base colors'}</small>
        </div>
        <div className="settings-signature-palettes" role="group" aria-label="Companion color palettes">
          {signaturePalettes.map(preset => <PalettePreview key={preset.id} preset={preset}
            active={palette === preset.id && overridesEnabled} saved={palette === preset.id && !overridesEnabled}
            onChoose={() => saveTheme(choosePreset(preset.id, 'custom', theme), true)}/>)}
        </div>
        <details className="settings-palette-library">
          <summary>More palettes <small>{sourcedPalettes.length} options</small></summary>
          <div className="settings-sourced-palettes">
            {sourcedPalettes.map(preset => <PalettePreview key={preset.id} preset={preset}
              active={palette === preset.id && overridesEnabled} saved={palette === preset.id && !overridesEnabled}
              onChoose={() => saveTheme(choosePreset(preset.id, font, theme), true)}/>)}
          </div>
        </details>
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
            <small id="palette-overrides-hint">Turn off to pause your colors.</small>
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
        </div>
        </div>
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
      </div>
      <p className="settings-status" role="status">{status}</p>
    </>
  );
}
