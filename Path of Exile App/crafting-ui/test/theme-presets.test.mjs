import test from 'node:test';
import assert from 'node:assert/strict';
import {themePresets,signaturePalettes,choosePreset,identifyPreset,identifyFontStyle,presetFontStyles} from '../features/settings/theme-presets.js';
import {validateTheme} from '../features/settings/theme-model.js';
test('sourced and original palette overrides plus the no-override choice contain only valid tokens',()=>{
  assert.equal(themePresets.length,14);
  assert.equal(new Set(themePresets.map(p=>p.id)).size,14);
  for(const preset of themePresets){assert.deepEqual(validateTheme(preset.theme),preset.theme);assert.equal(identifyPreset(preset.theme),preset.id);assert.equal(identifyFontStyle(preset.theme),'theme');assert.ok(Object.keys(preset.theme.colors).every(k=>!/(radius|space|size|width|height)/.test(k)));}
  assert.equal(choosePreset('dracula').colors['--bg'],'#282a36');
  assert.equal(choosePreset('tokyo-night').colors['--bg'],'#1a1b26');
  assert.throws(()=>choosePreset('missing'));
});
test('font styles are independent of palettes and switching does not mutate presets',()=>{
  for(const id of Object.keys(presetFontStyles)){
    const changed=choosePreset('night-owl',id);
    assert.equal(identifyPreset(changed),'night-owl');
    assert.equal(identifyFontStyle(changed),id==='system'?'system':id);
  }
  const changed=choosePreset('dracula','mono');changed.colors['--bg']='#000000';
  assert.equal(choosePreset('dracula').colors['--bg'],'#282a36');
  assert.deepEqual(choosePreset('ayu-aurora'),{version:1,colors:{},fonts:{}});
});

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(part => parseInt(part, 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}
function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + .05) / (low + .05);
}
test('original palettes preserve text and action contrast and can retain chosen fonts', () => {
  assert.deepEqual(signaturePalettes.map(preset => preset.id), ['ember', 'vaal', 'glacier']);
  const existingFont = choosePreset('dracula', 'mono');
  for (const preset of signaturePalettes) {
    const palette = choosePreset(preset.id, 'custom', existingFont);
    assert.deepEqual(palette.fonts, existingFont.fonts);
    assert.equal(identifyPreset(palette), preset.id);
    const colors = palette.colors;
    for (const [foreground, background] of [
      ['--text', '--raised'], ['--text-secondary', '--raised'], ['--text-muted', '--raised'],
      ['--accent', '--selected'], ['--on-accent', '--accent'], ['--prefix', '--raised'], ['--suffix', '--raised'],
    ]) {
      assert.ok(contrast(colors[foreground], colors[background]) >= 4.5, preset.id + ' ' + foreground + ' on ' + background);
    }
    assert.equal(colors['--item-card-bg'], undefined);
  }
});
