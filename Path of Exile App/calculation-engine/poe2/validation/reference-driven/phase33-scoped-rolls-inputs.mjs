import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, here), 'utf8'));
const old = read('phase32-reference-inputs.json');
const diverse = read('phase33-diverse-offence-inputs.json');
const data = read('../../../../renderer/public/poe2/items/items.json');
const bases = [
  'Metadata/Items/Weapons/OneHandWeapons/OneHandSwords/FourOneHandSword1',
  'Metadata/Items/Armours/Gloves/FourGlovesStr1',
  'Metadata/Items/Armours/Focii/FourFocus1',
].map(id => { const b = data.bases.find(x => x.id === id); if (!b) throw Error(id); return b; });
function roll(id, values, text) {
  const mod = data.mods.find(x => x.id === id);
  if (!mod || mod.stats.length !== values.length || mod.stats.some((s, i) => values[i] < s.min || values[i] > s.max))
    throw Error('Invalid roll ' + id);
  return { id, text, stats: mod.stats.map((s, i) => ({ id: s.id, value: values[i] })) };
}
function item(base, name, explicit) {
  return { itemId: base.id, baseId: base.id, baseType: base.baseType, itemClass: base.itemClass,
    name, rarity: 'Rare', requirements: base.requirements, explicit };
}
function xmlItem(id, x) {
  return '<Item id="' + id + '">Rarity: RARE\n' + x.name + '\n' + x.baseType +
    '\nItem Level: 40\nImplicits: 0\n' + x.explicit.map(m => m.text).join('\n') + '</Item>';
}
const templates = [
  old.fixtures.find(x => x.id === 'real-attack-skewer-level-one-plain-sword'),
  diverse.fixtures.find(x => x.id === 'phase33-diverse-firebolt'),
];
const fixtures = templates.flatMap((template, skillIndex) => [0, 1, 2].map(index => {
  const row = structuredClone(template);
  row.id = 'phase33-scoped-rolls-' + (skillIndex ? 'spell' : 'attack') + '-' + index;
  const low = index === 1;
  const mods = index === 0 ? [[], [], []] : [
    [roll('WeaponElementalDamage1', [low ? 20 : 34], (low ? 20 : 34) + '% increased Elemental Damage with Attacks')],
    [roll('AddedPhysicalDamage2', low ? [2, 4] : [3, 6], 'Adds ' + (low ? '2 to 4' : '3 to 6') + ' Physical Damage to Attacks'),
     roll('AddedFireDamage2', low ? [3, 6] : [5, 9], 'Adds ' + (low ? '3 to 6' : '5 to 9') + ' Fire Damage to Attacks')],
    [roll('SpellCriticalStrikeChance1', [low ? 28 : 32], (low ? 28 : 32) + '% increased Critical Hit Chance for Spells')],
  ];
  const items = bases.map((base, i) => item(base, ['Scoped Sword', 'Scoped Mitts', 'Scoped Focus'][i], mods[i]));
  row.companionBuild.weaponSets = { '1': { 'main-hand': items[0], 'off-hand': items[2] }, '2': {}, '3': {} };
  row.companionBuild.equipment = { gloves: items[1] };
  row.context.equippedItems = items.map(x => ({ baseId: x.baseId, rolls: x.explicit.map(m => m.text) }));
  const xml = '<Items activeItemSet="1" weaponSet="1">' + items.map((x, i) => xmlItem(i + 1, x)).join('') +
    '<ItemSet id="1" weaponSet="1"><Slot name="Weapon 1" itemId="1" active="true"/>' +
    '<Slot name="Gloves" itemId="2" active="true"/><Slot name="Weapon 2" itemId="3" active="true"/></ItemSet></Items>';
  row.referenceXml = row.referenceXml.replace(/<Items[\s\S]*?<\/Items>/, xml);
  return row;
}));
writeFileSync(new URL('phase33-scoped-rolls-inputs.json', here), JSON.stringify({
  ...old, id: 'poe2-phase33-scoped-rolls-inputs', fixtures,
}, null, 2) + '\n');
