import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase33-offence-context-inputs.json', here), 'utf8'));
const items = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'));
const original = source.fixtures.find(row => row.id.includes('power-siphon'));
const base = items.bases.find(row => row.name === 'Crimson Amulet');
if (!original || !base) throw new Error('Missing pinned critical-damage inputs');
const fixtures = [10, 14].map(value => {
  const row = structuredClone(original);
  row.id = `phase33-crit-bonus-${value}`;
  const text = `${value}% increased Critical Damage Bonus`;
  row.context.equippedItems = [{ slot: 'amulet', baseId: base.id, rolls: [text] }];
  row.companionBuild.equipment.amulet = { itemId: base.id, baseId: base.id, baseType: base.name,
    itemClass: base.itemClass, name: 'Critical Amulet', rarity: 'Rare', itemLevel: 8,
    requirements: base.requirements, explicit: [text] };
  const old = '<ItemSet id="1" weaponSet="1"></ItemSet>';
  const replacement = `<Item id="1">Rarity: RARE\nCritical Amulet\n${base.name}\nItem Level: 8\nImplicits: 0\n${text}</Item>` +
    '<ItemSet id="1" weaponSet="1"><Slot name="Amulet" itemId="1" active="true"/></ItemSet>';
  if (!row.referenceXml.includes(old)) throw new Error('Unexpected item-set XML');
  row.referenceXml = row.referenceXml.replace(old, replacement);
  return row;
});
writeFileSync(new URL('phase33-critical-inputs.json', here), `${JSON.stringify({ ...source,
  id: 'poe2-phase33-critical-inputs', fixtures }, null, 2)}\n`);
console.log(`Wrote ${fixtures.length} critical-bonus inputs.`);
