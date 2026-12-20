import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase32-reference-inputs.json');
const template = source.fixtures.find(x => x.id === 'real-geared-armour-evasion-energy-shield-and-hits');
const mod = read('../../../../renderer/public/poe2/items/items.json').mods.find(x => x.id === 'LocalArmourAndStunThreshold1');
if (!mod || mod.stats[0].id !== 'local_physical_damage_reduction_rating_+%' || mod.stats[1].id !== 'stun_threshold_+') throw Error('Missing source');
const fixtures = [[6, 8], [10, 11], [13, 13]].map(([armour, stun]) => {
  const row = structuredClone(template);
  row.id = 'phase33-armour-stun-' + armour;
  const helmet = row.companionBuild.equipment.helmet;
  const text = armour + '% increased Armour\n+' + stun + ' to Stun Threshold';
  helmet.explicit = [{ id: mod.id, text, stats: [
    { id: mod.stats[0].id, value: armour }, { id: mod.stats[1].id, value: stun }] }, ...helmet.explicit];
  row.context.equippedItems = row.context.equippedItems.map(item => item.baseId === helmet.baseId
    ? { ...item, rolls: [text, ...item.rolls] } : item);
  row.referenceXml = row.referenceXml.replace('+30 to maximum Life', text + '\n+30 to maximum Life');
  return row;
});
writeFileSync(new URL('phase33-armour-stun-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-armour-stun-inputs', fixtures
}, null, 2) + '\n');
