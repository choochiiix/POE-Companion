import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const attackSource = read('phase33-support-inputs.json');
const spellSource = read('phase33-offence-context-inputs.json');
const items = read('../../../../renderer/public/poe2/items/items.json');
const amulet = items.bases.find(row => row.name === 'Crimson Amulet');
const attack = attackSource.fixtures.find(row => row.id === 'phase33-support-pinpoint-critical');
const spell = spellSource.fixtures.find(row => row.id.includes('power-siphon'));
if (!attack || !spell || !amulet) throw new Error('Missing pinned source');
const fixtures = [250, 500].map(evasion => {
  const row = structuredClone(attack);
  row.id = 'phase33-critical-order-' + evasion;
  const rolls = ['+1% to Critical Hit Chance', '13% increased Critical Hit Chance'];
  row.context.equippedItems.push({ slot: 'amulet', baseId: amulet.id, rolls });
  row.companionBuild.equipment.amulet = { itemId: amulet.id, baseId: amulet.id,
    baseType: amulet.name, itemClass: amulet.itemClass, name: 'Critical Amulet',
    rarity: 'Rare', itemLevel: 8, requirements: amulet.requirements, explicit: rolls };
  row.referenceXml = row.referenceXml.replace('<ItemSet id="1" weaponSet="1">',
    '<Item id="2">Rarity: RARE\nCritical Amulet\n' + amulet.name +
    '\nItem Level: 8\nImplicits: 0\n' + rolls.join('\n') +
    '</Item><ItemSet id="1" weaponSet="1"><Slot name="Amulet" itemId="2" active="true"/>');
  row.referenceXml = row.referenceXml.replace('<Input name="enemyEvasion" number="250"/>',
    '<Input name="enemyEvasion" number="' + evasion + '"/>');
  row.companionBuild.calculation.enemy.enemyEvasion = evasion;
  row.companionBuild.calculation.enemy.evasion = evasion;
  return row;
});
{
  const row = structuredClone(spell);
  row.id = 'phase33-critical-order-cannot-crit';
  const support = 'Metadata/Items/Gems/SupportGemControlledDestruction';
  row.context.selectedSupportIds = [support];
  const skill = row.companionBuild.poe2Skills[0];
  skill.supports = [support];
  skill.supportMetadata = { [support]: { level: 1, quality: 0, enabled: true } };
  row.referenceXml = row.referenceXml.replace('</Skill>', '<Gem gemId="' + support +
    '" level="1" quality="0" enabled="true"/></Skill>');
  fixtures.push(row);
}
writeFileSync(new URL('phase33-critical-order-inputs.json', here),
  JSON.stringify({ ...attackSource, id: 'poe2-phase33-critical-order-inputs', fixtures }, null, 2) + '\n');
