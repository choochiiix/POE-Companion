import { defaultTheme, validateTheme } from './theme-model.js';

// Adapted color roles from upstream VS Code palettes; see resources/theme-presets/README.md.
// These are app adaptations, not VS Code extensions or a live popularity ranking.
const rows = [
  ['github-dark','GitHub Dark (classic)','#24292e','#1b1f23','#2f363d','#e1e4e8','#79b8ff','#ffdf5d','#85e89d','https://github.com/primer/github-vscode-theme'],
  ['one-dark-pro','One Dark Pro','#282c34','#21252b','#1d1f23','#abb2bf','#61afef','#d18f52','#8cc265','https://github.com/Binaryify/OneDark-Pro'],
  ['dracula','Dracula','#282a36','#21222c','#44475a','#f8f8f2','#bd93f9','#f1fa8c','#50fa7b','https://draculatheme.com/spec'],
  ['atom-one-dark','Atom One Dark','#282c34','#21252b','#1b1d23','#abb2bf','#528bff','#e5c07b','#98c379','https://github.com/akamud/vscode-theme-onedark'],
  ['ayu-dark','Ayu Dark','#10141c','#0d1017','#10141c','#fcf8ec','#e6b450','#fdb04c','#70bf56','https://github.com/ayu-theme/vscode-ayu'],
  ['winter-is-coming','Winter is Coming — Dark Blue','#011627','#011627','#0b253a','#a7dbf7','#219fd5','#f7ecb5','#22da6e','https://github.com/johnpapa/vscode-winteriscoming'],
  ['night-owl','Night Owl','#011627','#011627','#0b253a','#d6deeb','#c792ea','#c5e478','#22da6e','https://github.com/sdras/night-owl-vscode-theme'],
  ['tokyo-night','Tokyo Night','#1a1b26','#16161e','#14141b','#a9b1d6','#7aa2f7','#e0af68','#73daca','https://github.com/tokyo-night/tokyo-night-vscode-theme'],
  ['one-monokai','One Monokai','#282c34','#21252b','#1d1f23','#abb2bf','#e5c07b','#e5c07b','#98c379','https://github.com/azemoh/vscode-one-monokai'],
  ['palenight','Palenight','#292d3e','#292d3e','#313850','#bfc7d5','#c792ea','#ffcb6b','#a9c77d','https://github.com/whizkydee/vscode-palenight-theme'],
];
const rgb = hex => hex.slice(1).match(/../g).map(part=>parseInt(part,16));
function mix(a,b,amount) { return '#'+rgb(a).map((value,index)=>Math.round(value+(rgb(b)[index]-value)*amount).toString(16).padStart(2,'0')).join(''); }
export const presetFontStyles = Object.freeze({
  system: { label:'System sans-serif', fonts:{'--font-ui':'system','--font-reference':'system','--font-display':'system','--numeric-font':'system'} },
  mono: { label:'Consolas / monospace', fonts:{'--font-ui':'mono','--font-reference':'mono','--font-display':'mono','--numeric-font':'mono'} },
  'fira-code': { label:'Fira Code (if installed)', fonts:{'--font-ui':'system','--font-reference':'fira-code','--font-display':'fira-code','--numeric-font':'fira-code'} },
  'jetbrains-mono': { label:'JetBrains Mono (if installed)', fonts:{'--font-ui':'system','--font-reference':'jetbrains-mono','--font-display':'jetbrains-mono','--numeric-font':'jetbrains-mono'} },
  serif: { label:'Georgia / serif', fonts:{'--font-ui':'serif','--font-reference':'serif','--font-display':'serif','--numeric-font':'serif'} },
});
function build(row) {
  const [id,label,bg,panel,surface,text,accent,gold,green,source]=row;
  const colors={
    '--bg':bg,'--bg-secondary':panel,'--surface':surface,'--surface-raised':mix(bg,text,.08),
    '--text':text,'--text-secondary':mix(bg,text,.88),'--text-muted':mix(bg,text,.82),'--text-caption':mix(bg,text,.82),
    '--accent':accent,'--accent-hover':mix(accent,text,.2),'--accent-gold':gold,'--accent-blue':accent,'--success':green,
    '--control-border':mix(bg,text,.62),'--selection-bg':mix(bg,accent,.2),'--control-hover':mix(bg,text,.14),
    '--reference-bg':bg,'--reference-value':text,
    '--glow-warm':accent+'1a','--glow-cool':accent+'09',
  };
  return {id,label,source,theme:validateTheme({version:1,colors,fonts:{'--font-ui':'system','--font-reference':'mono','--font-display':'mono'}})};
}
// Original companion palettes. Explicit semantic roles keep foreground contrast and
// navigation consistent across base interface geometries.
function signature(id, label, description, values) {
  const colors = {
    '--bg': values.bg,
    '--nav': values.nav,
    '--panel': values.panel,
    '--raised': values.raised,
    '--line': values.line,
    '--divider': values.divider,
    '--text': values.text,
    '--text-secondary': values.secondary,
    '--text-muted': values.muted,
    '--text-caption': values.muted,
    '--accent': values.accent,
    '--accent-hover': mix(values.accent, values.text, .2),
    '--selected': values.selected,
    '--on-accent': values.onAccent,
    '--rare': values.rare,
    '--prefix': values.prefix,
    '--suffix': values.suffix,
    '--success': values.success,
    '--accent-gold': values.rare,
    '--accent-blue': values.prefix,
    '--control-border': mix(values.line, values.muted, .45),
    '--control-hover': mix(values.raised, values.text, .09),
    '--selection-bg': values.selected,
    '--header-bg': values.panel,
    '--glow-warm': values.accent + '10',
    '--glow-cool': values.prefix + '08',
  };
  return { id, label, description, source: null, theme: validateTheme({ version: 1, colors, fonts: {} }) };
}
export const signaturePalettes = [
  signature('ember', 'Ember', 'Obsidian · amber · copper', {
    bg: '#101010', nav: '#171413', panel: '#1d1917', raised: '#2a221d',
    line: '#68503d', divider: '#392e27', text: '#fff0e3', secondary: '#e4c9b5',
    muted: '#c8aa95', accent: '#ffbd78', selected: '#402d20', onAccent: '#24160c',
    rare: '#f8cb88', prefix: '#8dd7e3', suffix: '#dfa8d4', success: '#9ee2b7',
  }),
  signature('vaal', 'Vaal', 'Black cherry · garnet · gold', {
    bg: '#160e16', nav: '#1d101a', panel: '#271924', raised: '#38222f',
    line: '#78505e', divider: '#4a2d3e', text: '#fff0e4', secondary: '#e5c6ce',
    muted: '#c7a4b2', accent: '#f6ca80', selected: '#492b36', onAccent: '#291620',
    rare: '#f8d899', prefix: '#a5cdeb', suffix: '#f0acc2', success: '#a8d9b3',
  }),
  signature('glacier', 'Glacier', 'Midnight · ice blue · silver', {
    bg: '#0b1320', nav: '#0e1b2a', panel: '#142439', raised: '#203650',
    line: '#4d6c8a', divider: '#293e56', text: '#f0f7ff', secondary: '#c4dcf1',
    muted: '#a8c2da', accent: '#91d9ff', selected: '#234662', onAccent: '#0b2432',
    rare: '#f5d8a0', prefix: '#82dfd6', suffix: '#c6b6ee', success: '#9ce4c3',
  }),
];
export const themePresets = [
  {id:'ayu-aurora',label:'No color overrides',source:null,theme:defaultTheme()},
  ...signaturePalettes,
  ...rows.map(build),
];
export function identifyPreset(theme) {
  return themePresets.find(preset=>JSON.stringify(Object.entries(preset.theme.colors).sort())===JSON.stringify(Object.entries(theme.colors).sort()))?.id || 'custom';
}
export function identifyFontStyle(theme,presetId=identifyPreset(theme)) {
  const match=fonts=>JSON.stringify(Object.entries(fonts).sort())===JSON.stringify(Object.entries(theme.fonts).sort());
  if (match(themePresets.find(preset=>preset.id===presetId)?.theme.fonts||{})) return 'theme';
  // Earlier Georgia presets kept system text on interface controls.
  if (match({...presetFontStyles.serif.fonts,'--font-ui':'system'})) return 'serif';
  return Object.entries(presetFontStyles).find(([,style])=>match(style.fonts))?.[0]||'custom';
}
export function choosePreset(id,fontStyle='theme',current=defaultTheme()) {
  const preset=themePresets.find(value=>value.id===id);
  if (!preset) throw Error('Unknown theme preset.');
  const fonts=fontStyle==='custom'?current.fonts:fontStyle==='theme'?preset.theme.fonts:presetFontStyles[fontStyle]?.fonts;
  if (!fonts) throw Error('Unknown font style.');
  return validateTheme({...preset.theme,fonts});
}
