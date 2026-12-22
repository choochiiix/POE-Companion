import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase33-armour-breaker-inputs.json', here), 'utf8'));
const base = source.fixtures.find(row => row.id === 'phase33-armour-breaker');
if (!base) throw new Error('Missing pinned attack fixture');
const fixtures = [
  { name: 'unequal', rolls: ['20% increased Attack Speed', 'Adds 2 to 4 Physical Damage', '20% increased Critical Hit Chance'] },
  { name: 'equal', rolls: [] },
].map(({ name, rolls }) => {
  const row = structuredClone(base);
  row.id = 'phase33-dual-wield-' + name;
  const main = row.companionBuild.weaponSets['1']['main-hand'];
  const off = structuredClone(main);
  off.name = 'Offhand Wooden Club';
  off.explicit = rolls;
  row.companionBuild.weaponSets['1']['off-hand'] = off;
  row.context.equippedItems.push({ slot: 'off-hand', baseId: off.baseId, rolls });
  row.referenceXml = row.referenceXml.replace('<ItemSet id="1" weaponSet="1">',
    '<Item id="2">Rarity: RARE\nOffhand Wooden Club\n' + off.baseType +
    '\nItem Level: 1\nImplicits: 0\n' + rolls.join('\n') +
    '</Item><ItemSet id="1" weaponSet="1"><Slot name="Weapon 2" itemId="2" active="true"/>');
  return row;
});
writeFileSync(new URL('phase33-dual-wield-inputs.json', here),
  JSON.stringify({ ...source, id: 'poe2-phase33-dual-wield-inputs', fixtures }, null, 2) + '\n');


