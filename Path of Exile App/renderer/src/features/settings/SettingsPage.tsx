import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Archive, ArrowLeftRight, Check, Heart, SlidersHorizontal, Snowflake, Sparkles } from '@/components/ui/icons';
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

const sections = [
  ['settings-appearance-title', 'Appearance', Sparkles],
  ['settings-display-title', 'Display', SlidersHorizontal],
  ['poe2-transfer-heading', 'Build transfer', ArrowLeftRight],
  ['workspace-archive-title', 'Workspace backup', Archive],
] as const;

// Mirror the same tree view in every swatch so the surfaces and path colors can be compared.
function InterfacePreview() {
  return <svg className="preview-pane" aria-hidden="true" viewBox="0 0 216 68" fill="none">
    <rect width="216" height="68" fill="var(--preview-bg)"/>
    <path d="M0 0H44V68H0Z M45 0H216V13H45Z" fill="var(--preview-raised)"/>
    <path d="M44 0V68M146 13V68M44 13H216" stroke="var(--preview-line)"/>
    <path d="M7 9H27M7 33H34M7 43H25M7 53H30M52 6H97" stroke="var(--preview-text)" opacity=".48" strokeWidth="2.5"/>
    <rect x="3" y="17" width="37" height="10" rx="1" fill="var(--preview-accent)" opacity=".2"/>
    <path d="M3 17V27M8 22H30" stroke="var(--preview-accent)" strokeWidth="2"/>
    <g transform="translate(95,41)" stroke="var(--preview-line)">
      <circle r="18"/>
      {[0, 60, 120, 180, 240, 300].map(angle => <g key={angle} transform={`rotate(${angle})`}>
        <path d="M0 0V-18L-9 -31M0 -18L9 -31"/>
        <circle cy="-18" r="3" fill="var(--preview-raised)" stroke="var(--preview-text)" strokeOpacity=".6"/>
        <circle cy="-10" r="1.7" fill="var(--preview-text)" stroke="none" opacity=".4"/>
      </g>)}
      <g stroke="var(--preview-accent)" strokeWidth="1.6" fill="var(--preview-bg)">
        <path d="M-31 8L-15.6 9L0 0L15.6 -9L31 -8"/>
        <circle cx="-15.6" cy="9" r="3.5"/><circle cx="15.6" cy="-9" r="3.5"/>
        <path d="M0 -5L5 0L0 5L-5 0Z" fill="var(--preview-accent)"/>
      </g>
    </g>
    <rect x="152" y="20" width="58" height="41" rx="2" fill="var(--preview-raised)"/>
    <path d="M159 28H189M159 35H201M159 40H180" stroke="var(--preview-text)" strokeWidth="2.5" opacity=".7"/>
    <rect x="159" y="47" width="30" height="8" rx="1.5" fill="var(--preview-accent)"/>
  </svg>;
}

function paletteStyle(colors: Record<string, string>) {
  return {
    '--swatch-bg': colors['--bg'],
    '--swatch-panel': colors['--panel'] ?? colors['--bg-secondary'],
    '--swatch-raised': colors['--raised'] ?? colors['--surface-raised'] ?? colors['--surface'],
    '--swatch-text': colors['--text'],
    '--swatch-accent': colors['--accent'],
    '--swatch-rare': colors['--rare'] ?? colors['--accent-gold'],
    '--swatch-prefix': colors['--prefix'] ?? colors['--accent-blue'],
  } as CSSProperties;
}

function PalettePreview({ preset, active, saved, onChoose }: {
  preset: PalettePreset; active: boolean; saved: boolean; onChoose: () => void;
}) {
  const colors = preset.theme.colors as Record<string, string>;
  return (
    <button type="button" style={paletteStyle(colors)} className="settings-palette-preview"
      aria-pressed={active} aria-label={'Apply ' + preset.label + ' palette'} onClick={onChoose}>
      <span className="settings-swatch-colors" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      <span className="settings-swatch-caption">
        {preset.label}
        {active && <Check size={15} aria-hidden="true" />}
        {saved && <small>Paused</small>}
      </span>
    </button>
  );
}

function LiveAppearance({ source, fontName }: { source: string; fontName: string }) {
  return (
    <section className="settings-live-appearance" aria-label="Live appearance preview and typography">
      <header>
        <h3>Live preview</h3>
        <small>Example item</small>
      </header>
      <div className="settings-example-item">
        <img src="/poe2/items/art/ed55521b1b191219810fc7b4.webp" alt="" width={84} height={84}
          onError={event => { event.currentTarget.hidden = true; }}/>
        <div>
          <strong>Frost Knot</strong>
          <span>Sapphire Ring</span>
          <small>Rare · Item level 82</small>
        </div>
      </div>
      <div className="settings-example-mods">
        <span>+28% to Cold Resistance</span>
        <span>+110 to Maximum Life</span>
        <span>+30 to Intelligence</span>
      </div>
      <div className="settings-example-stats">
        <div><Heart size={15} aria-hidden="true"/>Life <b>3,074</b></div>
        <div><Snowflake size={15} aria-hidden="true"/>Cold resistance <b>75%</b></div>
      </div>
      <dl className="settings-source-facts">
        <div><dt>Palette</dt><dd>{source}</dd></div>
        <div><dt>Font style</dt><dd>{fontName}</dd></div>
      </dl>
    </section>
  );
}

export default function SettingsPage({ children }: { children?: React.ReactNode }) {
  const scrollArea = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<string>(sections[0][0]);
  const links = children ? sections : sections.slice(0, 2);
  function trackSection() {
    const panel = scrollArea.current;
    if (!panel) return;
    const top = panel.getBoundingClientRect().top + 48;
    const atEnd = panel.scrollTop > 0 && panel.scrollHeight - panel.clientHeight - panel.scrollTop < 2;
    let nearest: string = sections[0][0];
    for (const [id] of links) {
      const heading = panel.querySelector('#' + id);
      if (heading && (atEnd || heading.getBoundingClientRect().top <= top)) nearest = id;
    }
    setCurrent(nearest);
  }
  function jumpTo(section: string) {
    const target = scrollArea.current?.querySelector<HTMLElement>('#' + section);
    if (!target) return;
    setCurrent(section);
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.closest('section')?.scrollIntoView({ block: 'start' });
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
  const paletteSource = overridesEnabled ? activePalette :
    Object.keys(theme.colors).length ? 'Base colors · overrides paused' : 'Base colors';
  const defaultFontName = selectedPreset && Object.keys(selectedPreset.theme.fonts).length ? 'Theme default' : 'Theme default (Georgia / serif)';
  const fontName = font === 'theme' ? defaultFontName : presetFontStyles[font as keyof typeof presetFontStyles]?.label || 'Custom fonts';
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
        {links.map(([id, label, Icon]) => <Button key={id} variant="ghost" size="sm"
          aria-current={current === id ? 'location' : undefined} aria-controls={id}
          onClick={() => jumpTo(id)}>
          <Icon size={16} aria-hidden="true"/>{label}
        </Button>)}
      </nav>
      <div id="settingsPanel" className="settings-panel" ref={scrollArea} onScroll={trackSection}>
      <section className="settings-card" aria-label="Appearance">
        <div className="settings-studio-grid">
        <div className="settings-studio-controls">
        <div className="settings-interface-choice">
          <h2 id="settings-appearance-title"><label htmlFor="interfaceTheme">Interface theme</label></h2>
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
                <InterfacePreview/>
                <strong>{interfaceLabel(choice)}</strong>
                {interfaceChoice === choice && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-palette-heading">
          <h3>Color palettes</h3>
          {overridesEnabled && <span className="settings-studio-source">
            <Check size={14} aria-hidden="true"/>{activePalette} overrides the base colors
          </span>}
        </div>
        <div className="settings-signature-palettes" role="group" aria-label="Companion color palettes">
          {signaturePalettes.map(preset => <PalettePreview key={preset.id} preset={preset}
            active={palette === preset.id && overridesEnabled} saved={palette === preset.id && !overridesEnabled}
            onChoose={() => saveTheme(choosePreset(preset.id, 'custom', theme), true)}/>)}
        </div>
        <details className="settings-palette-library">
          <summary>More palettes <small>{sourcedPalettes.length}</small></summary>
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
              <option value="theme">{defaultFontName}</option>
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
        <LiveAppearance source={paletteSource} fontName={fontName}/>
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
