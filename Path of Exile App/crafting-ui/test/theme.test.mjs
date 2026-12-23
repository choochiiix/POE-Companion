import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultInterface, defaultTheme, interfaceStorageKey, validateInterface, validateTheme, importTheme, exportTheme, themeStorageKey } from '../features/settings/theme-model.js';
import { createThemeController } from '../features/settings/theme-controller.js';

function fixture() {
  const values=new Map([['--radius-sm','12px']]);
  const data=new Map([['poe-companion.skills.v1','untouched']]);
  const root={style:{getPropertyValue:key=>values.get(key)||'',getPropertyPriority:()=>'',setProperty:(key,value)=>values.set(key,value),removeProperty:key=>values.delete(key)}};
  const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
  return {root,values,data,storage};
}
const custom={version:1,colors:{'--accent':'#abcdef','--bg':'#123'},fonts:{'--font-ui':'serif'}};
test('theme imports allow only color and local-font choices, never geometry or CSS',()=>{
  assert.deepEqual(importTheme(exportTheme(custom)),custom);
  for (const value of [null,{version:2},{...custom,spacing:2},{version:1,colors:{'--radius-sm':'#fff'}},{version:1,colors:{'--bg':'url(https://example.com)'}},{version:1,fonts:{'--font-ui':'Arial;display:none'}},{version:1,fonts:{'--font-ui':'constructor'}}]) assert.throws(()=>validateTheme(value));
  assert.throws(()=>importTheme('x'.repeat(16385)));
});
test('theme previews cancel, save persists, reset preserves other keys and geometry',()=>{
  const {root,values,data,storage}=fixture();
  const controller=createThemeController({root,getStorage:()=>storage});
  assert.deepEqual(controller.getTheme(),defaultTheme());
  controller.import(exportTheme(custom));
  assert.equal(values.get('--accent'),'#abcdef');
  assert.equal(data.has(themeStorageKey),false);
  controller.cancelPreview();
  assert.equal(values.has('--accent'),false);
  assert.equal(controller.save(custom).persisted,true);
  const copy=controller.getTheme();copy.colors['--accent']='#000';
  assert.equal(controller.getTheme().colors['--accent'],'#abcdef');
  const restored=createThemeController({root,getStorage:()=>storage});
  assert.deepEqual(restored.getTheme(),custom);
  controller.reset();
  assert.equal(values.has('--accent'),false);
  assert.equal(values.get('--radius-sm'),'12px');
  assert.equal(data.get('poe-companion.skills.v1'),'untouched');
});
test('invalid stored themes and unavailable storage leave a usable default/session theme',()=>{
  const {root,values,storage,data}=fixture();data.set(themeStorageKey,'broken JSON');data.set(interfaceStorageKey,'ink');
  const controller=createThemeController({root,getStorage:()=>storage});
  assert.ok(controller.getError());
  assert.deepEqual(controller.getTheme(),defaultTheme());
  assert.equal(controller.getInterface(),'ink','invalid palette data does not discard a valid interface choice');
  assert.throws(()=>controller.preview({version:1,colors:{'--bg':'red;display:none'}}));
  assert.equal(values.has('--bg'),false);
  const blocked=createThemeController({root,getStorage:()=>{throw Error('denied')}});
  assert.equal(blocked.save(custom).persisted,false);
  assert.equal(values.get('--bg'),'#123');
  const sessionChoice=blocked.setInterface('ink');
  assert.equal(sessionChoice.persisted,false);
  assert.equal(sessionChoice.error.includes('session only'),true);
  assert.equal(blocked.getInterface(),'ink');
  blocked.cancelPreview();
  assert.equal(values.get('--bg'),'#123');
});
test('Carbon and Ink persist independently from explicit palette and font overrides',()=>{
  const {root,values,data,storage}=fixture();
  root.dataset={};
  const custom={version:1,colors:{'--accent':'#abcdef'},fonts:{'--font-ui':'serif'}};
  const controller=createThemeController({root,getStorage:()=>storage});
  assert.equal(defaultInterface,'carbon');
  assert.equal(validateInterface('ink'),'ink');
  assert.equal(validateInterface('emberforge'),'emberforge');
  assert.equal(validateInterface('orchid-nocturne'),'orchid-nocturne');
  assert.equal(validateInterface('invalid'),'carbon');
  assert.equal(controller.getInterface(),'carbon');
  assert.equal(root.dataset.interface,'carbon');
  controller.save(custom);
  assert.equal(controller.getPaletteOverridesEnabled(),true);
  controller.setInterface('ink');
  assert.equal(root.dataset.interface,'ink');
  assert.equal(values.get('--accent'),'#abcdef');
  assert.equal(data.get(interfaceStorageKey),'ink');
  const secondRoot={style:{getPropertyValue:key=>'',getPropertyPriority:()=>'',setProperty:(key,value)=>values.set(key,value),removeProperty:key=>values.delete(key)},dataset:{}};
  const refreshed=createThemeController({root:secondRoot,getStorage:()=>storage});
  assert.deepEqual(refreshed.getTheme(),custom);
  assert.equal(refreshed.getInterface(),'ink');
  assert.equal(refreshed.getPaletteOverridesEnabled(),true);
  refreshed.setPaletteOverridesEnabled(false);
  assert.deepEqual(refreshed.getTheme(),custom,'disabling preserves custom colors');
  assert.equal(values.has('--accent'),false);
  refreshed.setPaletteOverridesEnabled(true);
  assert.equal(values.get('--accent'),'#abcdef');
  refreshed.resetOverrides();
  assert.equal(refreshed.getInterface(),'ink');
  assert.equal(refreshed.getPaletteOverridesEnabled(),false);
  assert.equal(values.has('--accent'),false);
  assert.equal(values.get('--font-ui'),"Georgia,'Times New Roman',serif");
  assert.equal(data.has(interfaceStorageKey),true);
});
test('featured interfaces persist and synchronize as first-class interface choices',()=>{
  const {root,data,storage}=fixture();
  root.dataset={};
  const controller=createThemeController({root,getStorage:()=>storage});
  for(const choice of ['emberforge','orchid-nocturne']) {
    const result=controller.setInterface(choice);
    assert.equal(result.interface,choice);
    assert.equal(root.dataset.interface,choice);
    assert.equal(data.get(interfaceStorageKey),choice);
    const restored=createThemeController({root:{...root,dataset:{}},getStorage:()=>storage});
    assert.equal(restored.getInterface(),choice);
  }
});
test('refresh picks up valid cross-tab choices and malformed interface values default to Carbon',()=>{
  const {root,data,storage}=fixture();
  root.dataset={};
  data.set(interfaceStorageKey,'corrupt');
  const controller=createThemeController({root,getStorage:()=>storage});
  assert.equal(controller.getInterface(),'carbon');
  data.set(interfaceStorageKey,'ink');
  assert.equal(controller.refresh().interface,'ink');
  assert.equal(root.dataset.interface,'ink');
});
test('legacy saved color overrides remain enabled when the new toggle key is absent',()=>{
  const {root,data,storage}=fixture();
  root.dataset={};
  data.set(themeStorageKey,exportTheme(custom));
  const controller=createThemeController({root,getStorage:()=>storage});
  assert.equal(controller.getPaletteOverridesEnabled(),true);
  assert.equal(root.style.getPropertyValue('--accent'),'#abcdef');
});
test('legacy palette fields map onto semantic Carbon and Ink roles while overrides are enabled',()=>{
  const {root,values,storage}=fixture();
  root.dataset={};
  const controller=createThemeController({root,getStorage:()=>storage});
  controller.save({version:1,colors:{'--bg-secondary':'#123456','--surface-raised':'#234567','--surface':'#345678','--control-border':'#456789','--selection-bg':'#56789a','--accent-gold':'#6789ab'},fonts:{}});
  assert.equal(values.get('--panel'),'#123456');
  assert.equal(values.get('--raised'),'#234567');
  assert.equal(values.get('--line'),'#456789');
  assert.equal(values.get('--selected'),'#56789a');
  assert.equal(values.get('--rare'),'#6789ab');
});
