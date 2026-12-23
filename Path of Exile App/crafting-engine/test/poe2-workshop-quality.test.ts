import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, parseCatalog, validateItem } from '../poe2/engine.ts';
import { qualityCap } from '../poe2/quality.ts';
import { validateDesign } from '../poe2/manual-item.ts';
import { startWorkshop } from '../poe2/session.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const engineFor = (name: string) => createEngine(catalog,catalog.bases.find(b=>b.name===name)!);

test('1.0 Breach lock raises the real quality ceiling, survives removal attempts and transfers exactly', () => {
  for (const [name, max] of [['Iron Ring',40],['Breach Ring',60],['Refined Breach Ring',65],['Crimson Amulet',40]] as const) {
    const engine = engineFor(name);
    const s = startWorkshop(engine,85,33,'magic');
    assert.ok(s.apply('regal').ok);
    assert.ok(s.apply('Essence of the Breach').ok);
    assert.equal(s.item.fracturedId,'EssenceBreach');
    assert.equal(qualityCap(s.item),max);
    const { fracturedId, ...missing } = s.item;
    assert.match(validateItem(engine,missing)!,/Essence/);
    assert.ok(s.apply('annulment').ok);
    assert.equal(s.item.modifiers[0]?.id,fracturedId);
    assert.equal(s.apply('annulment').ok,false);
    for (let i=0;i<max;i++) assert.ok(s.apply('Flesh Catalyst').ok);
    assert.equal(s.item.quality,max);
    assert.equal(s.apply('Flesh Catalyst').ok,false);
    assert.equal(validateItem(engine,s.item),null);
    const recovered = validateDesign(engine,{baseId:engine.base.id,itemLevel:85,rarity:'rare',
      modifiers:[...s.item.modifiers], implicitRolls:[...s.item.implicitRolls ?? []], sockets:[],
      craftedId:'EssenceBreach', fracturedId:'EssenceBreach',quality:max,qualityType:'Flesh Catalyst'});
    assert.equal(qualityCap(recovered),max);
    assert.equal(s.apply('Vaal Catalysing Infuser').ok,true);
    assert.equal(s.item.infusion?.maximumQuality,max);
  }
});

test('Legacy of Serle’s Grit supplies its 40% maximum on a one-handed mace', () => {
  const engine = engineFor('Wooden Club');
  const s = startWorkshop(engine,85,17);
  assert.equal(qualityCap(s.item),20);
  assert.ok(s.apply('artificer').ok);
  s.socket('Metadata/Items/SoulCores/RuneOlrothsLegacySerlesGrit',0);
  assert.equal(qualityCap(s.item),40);
  for (let i=0;i<40;i++) assert.ok(s.apply("Blacksmith's Whetstone").ok);
  assert.equal(s.apply("Blacksmith's Whetstone").ok,false);
  assert.equal(validateItem(engine,s.item),null);
});
