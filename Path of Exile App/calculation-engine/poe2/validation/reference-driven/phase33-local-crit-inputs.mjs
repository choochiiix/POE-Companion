import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, here), 'utf8'));
const source = read('phase32-reference-inputs.json');
const diverse = read('phase33-diverse-offence-inputs.json');
const data = read('../../../../renderer/public/poe2/items/items.json');
const base = data.bases.find(x => x.id === 'Metadata/Items/Weapons/OneHandWeapons/OneHandSwords/FourOneHandSword1');
function roll(id, values, text) {
  const mod = data.mods.find(x => x.id === id);
  if (!mod || !base.modPool.includes(id) || mod.stats.length !== values.length ||
    mod.stats.some((s, i) => values[i] < s.min || values[i] > s.max)) throw Error('Invalid source roll ' + id);
  return { id, text, stats: mod.stats.map((s, i) => ({ id: s.id, value: values[i] })) };
}
const templates = [
  source.fixtures.find(x => x.id === 'real-attack-skewer-level-one-plain-sword'),
  diverse.fixtures.find(x => x.id === 'phase33-diverse-firebolt'),
];
const fixtures = templates.flatMap((template, skill) => [0, 1, 2].map(i => {
  const row = structuredClone(template);
  row.id = 'phase33-local-crit-' + (skill ? 'spell' : 'attack') + '-' + i;
  const low = i === 1;
  const mods = i === 0 ? [] : [
    roll('LocalIncreasedPhysicalDamagePercent1', [low ? 40 : 49], (low ? 40 : 49) + '% increased Physical Damage'),
    roll('LocalAddedPhysicalDamage1', low ? [1, 4] : [2, 5], 'Adds ' + (low ? '1 to 4' : '2 to 5') + ' Physical Damage'),
    roll('LocalAddedFireDamage1', low ? [1, 3] : [2, 5], 'Adds ' + (low ? '1 to 3' : '2 to 5') + ' Fire Damage'),
    roll('LocalIncreasedAttackSpeed1', [low ? 5 : 7], (low ? 5 : 7) + '% increased Attack Speed'),
    roll('LocalIncreasedCriticalStrikeChance1', [low ? 10 : 16], (low ? 10 : 16) + '% increased Critical Hit Chance'),
    roll('LocalCriticalMultiplier1', [low ? 10 : 11], '+' + (low ? 10 : 11) + '% to Critical Damage Bonus'),
  ];
  const weapon = { itemId: base.id, baseId: base.id, baseType: base.baseType, itemClass: base.itemClass,
    name: 'Critical Edge', rarity: 'Rare', requirements: base.requirements, explicit: mods };
  row.companionBuild.weaponSets = { '1': { 'main-hand': weapon }, '2': {}, '3': {} };
  row.companionBuild.equipment = {};
  row.context.equippedItems = [{ slot: 'main-hand', baseId: base.id, rolls: mods.map(m => m.text) }];
  const itemXml = '<Items activeItemSet="1" weaponSet="1"><Item id="1">Rarity: RARE\nCritical Edge\n' +
    base.baseType + '\nItem Level: 40\nImplicits: 0\n' + mods.map(m => m.text).join('\n') +
    '</Item><ItemSet id="1" weaponSet="1"><Slot name="Weapon 1" itemId="1" active="true"/></ItemSet></Items>';
  row.referenceXml = row.referenceXml.replace(/<Items[\s\S]*?<\/Items>/, itemXml);
  return row;
}));
writeFileSync(new URL('phase33-local-crit-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-local-crit-inputs', fixtures,
}, null, 2) + '\n');
