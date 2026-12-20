import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase32-reference-inputs.json');
const template = source.fixtures.find(x => x.id === 'real-geared-armour-evasion-energy-shield-and-hits');
const itemData = read('../../../../renderer/public/poe2/items/items.json');
const bases = itemData.bases;
function rolledGlobal(text) {
  const amount = Number(text.match(/\d+/)?.[0]);
  const name = text.match(/(?:Strength|Dexterity|Intelligence|Fire|Cold|Lightning|Chaos)/)?.[0];
  const family = ['Strength', 'Dexterity', 'Intelligence'].includes(name) ? name : name + 'Resist';
  const candidates = name === 'Chaos' ? ring.implicit : itemData.mods;
  const mod = candidates.find(x => (name === 'Chaos' || new RegExp('^' + family + '\\d+$').test(x.id)) &&
    x.stats?.length === 1 && x.stats[0].min <= amount && x.stats[0].max >= amount);
  if (!mod) throw Error('Missing global source: ' + text);
  return { id: mod.id, text, stats: [{ id: mod.stats[0].id, value: amount }] };
}
const hybrids = [
  ['FourBodyStrDex1', 'Armour and Evasion', '+16 to Armour'],
  ['FourBodyStrInt1', 'Armour and Energy Shield', '+16 to Armour'],
  ['FourBodyDexInt1', 'Evasion and Energy Shield', '+12 to Evasion Rating'],
];
const ring = bases.find(x => x.id === 'Metadata/Items/Rings/FourRing6');
const rolls = [
  [20, '+10 to Strength', '+12% to Fire Resistance', '+12% to Cold Resistance', 8],
  [35, '+12 to Dexterity', '+15% to Lightning Resistance', '+12% to Fire Resistance', 10],
  [50, '+12 to Intelligence', '+15% to Cold Resistance', '+15% to Lightning Resistance', 12],
];
const makeItem = (base, name, explicit, implicit = []) => ({
  itemId: base.id, baseId: base.id, baseType: base.baseType, itemClass: base.itemClass,
  name, rarity: 'Rare', requirements: base.requirements, explicit, implicit,
});
const xmlItem = (id, item) => '<Item id="' + id + '">Rarity: RARE\n' + item.name + '\n' +
  item.baseType + '\nItem Level: 40\nImplicits: ' + item.implicit.length + '\n' +
  [...item.implicit, ...item.explicit].map(x => typeof x === 'string' ? x : x.text).join('\n') + '</Item>';
const fixtures = hybrids.flatMap(([suffix, label, flat], h) => rolls.map(([percent, attr, resist1, resist2, chaos], i) => {
  const base = bases.find(x => x.id === 'Metadata/Items/Armours/BodyArmours/' + suffix);
  if (!base || !ring) throw Error('Missing base');
  const row = structuredClone(template);
  row.id = 'phase33-equipment-modifiers-' + h + '-' + i;
  const modId = 'LocalIncreased' + label.replace(' and ', 'And').replaceAll(' ', '') + (i + 1);
  const mod = read('../../../../renderer/public/poe2/items/items.json').mods.find(x => x.id === modId);
  if (!mod || percent < mod.stats[0].min || percent > mod.stats[0].max) throw Error(modId);
  const body = makeItem(base, 'Hybrid Vestment', [{ id: mod.id, text: percent + '% increased ' + label,
    stats: [{ id: mod.stats[0].id, value: percent }] }, flat]);
  const jewelry = makeItem(ring, 'Elemental Band', [attr, resist1, resist2].map(rolledGlobal),
    [rolledGlobal('+' + chaos + '% to Chaos Resistance')]);
  row.companionBuild.equipment = { 'body-armour': body, 'ring-one': jewelry };
  row.context.equippedItems = [body, jewelry].map(item => ({ baseId: item.baseId,
    rolls: [...item.implicit, ...item.explicit].map(x => typeof x === 'string' ? x : x.text) }));
  row.companionBuild.tree.allocatedNodeIds = i === 0 ? ['47175'] : i === 1 ? ['47175', '38646'] : ['47175', '38646', '1913'];
  row.context.allocatedPassives = [...row.companionBuild.tree.allocatedNodeIds];
  row.referenceXml = row.referenceXml.replace(/nodes="[^"]*"/,
    'nodes="' + row.context.allocatedPassives.join(',') + '"');
  const items = '<Items activeItemSet="1" weaponSet="1">' + xmlItem(1, body) + xmlItem(2, jewelry) +
    '<Item id="3">Rarity: RARE\nPlain Shortsword\nShortsword\nItem Level: 1\nImplicits: 0</Item>' +
    '<ItemSet id="1" weaponSet="1"><Slot name="Body Armour" itemId="1" active="true"/>' +
    '<Slot name="Ring 1" itemId="2" active="true"/><Slot name="Weapon 1" itemId="3" active="true"/></ItemSet></Items>';
  row.referenceXml = row.referenceXml.replace(/<Items[\s\S]*?<\/Items>/, items);
  return row;
}));
writeFileSync(new URL('phase33-equipment-modifiers-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-equipment-modifiers-inputs', fixtures,
}, null, 2) + '\n');
