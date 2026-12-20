import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('../calculation-engine/poe2/validation/reference-driven/',import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f,here),'utf8'));
const base = read('phase33-mixed-v4-inputs.json');
const equipment = read('phase33-equipment-modifiers-inputs.json').fixtures;
const passives = read('phase33-passive-hybrid-inputs.json').fixtures;
const scoped = read('phase33-scoped-rolls-inputs.json').fixtures.filter(f=>f.id.includes('attack'));
function section(xml,tag) {
 const m=xml.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>[\\s\\S]*?</'+tag+'>'));
 if (!m) throw Error(tag);
 return m[0];
}
const fixtures=[];
for (let i=0;i<30;i++) {
 // Adjacent pairs share encounter and passive allocation and vary item rolls.
 const pair=Math.floor(i/2), passive=passives[pair%passives.length];
 const gear=equipment[(pair%3)*3+(i%2)];
 const glove=scoped[(pair%3)];
 const row=structuredClone(gear), build=row.companionBuild;
 row.id='phase33-mixed-v7-'+String(i).padStart(2,'0');
 build.className=passive.companionBuild.className;
 build.level=passive.companionBuild.level;
 build.tree=structuredClone(passive.companionBuild.tree);
 build.poe2Skills[0].groupId=row.id+':main';
 build.equipment.gloves=structuredClone(glove.companionBuild.equipment.gloves);
 Object.assign(row.context,{className:build.className,level:build.level,
  passiveStartNode:passive.context.passiveStartNode,allocatedPassives:[...build.tree.allocatedNodeIds],
  passivePointBudget:passive.context.passivePointBudget});
 const gloveContext=glove.context.equippedItems.find(item=>item.baseId===build.equipment.gloves.baseId);
 if (!gloveContext) throw Error('Missing glove context');
 row.context.equippedItems.push(structuredClone(gloveContext));
 let xml=row.referenceXml;
 xml=xml.replace(section(xml,'Tree'),section(passive.referenceXml,'Tree'));
 xml=xml.replace(/(<Build\s[^>]*level=")\d+/,'$1'+build.level)
  .replace(/className="[^"]+"/,'className="'+build.className+'"')
  .replace(/classInternalId="[^"]+"/, 'classInternalId="'+section(passive.referenceXml,'Tree').match(/classInternalId="([^"]+)"/)[1]+'"');
 const gloveXml=section(glove.referenceXml,'Items').match(/<Item id="2">[\s\S]*?<\/Item>/)?.[0];
 if (!gloveXml) throw Error('glove');
 const items=section(xml,'Items');
 const merged=items.replace('<ItemSet ',gloveXml.replace('id="2"','id="9"')+'<ItemSet ')
  .replace('</ItemSet>','<Slot name="Gloves" itemId="9" active="true"/></ItemSet>');
 xml=xml.replace(items,merged);
 row.referenceXml=xml;
 fixtures.push(row);
}
// An adjacent candidate pair adds a connected path to an attack-elemental passive.
// Generic attribute nodes are explicitly assigned Dexterity in both representations.
const path = ['50459','13828','1140','15507','48401','61312','21280','28050',
 '63888','26068','37389','28061'];
const tree = read('../../../../renderer/public/poe2/tree/tree.json');
for (const withTarget of [false,true]) {
 const row=structuredClone(fixtures[2]), build=row.companionBuild;
 row.id='phase33-mixed-v7-'+(withTarget?'31':'30');
 const nodes=withTarget?path:path.slice(0,-1);
 for (let i=1;i<nodes.length;i++)
  if (!tree.nodes[nodes[i-1]].links.includes(nodes[i])) throw Error('Disconnected path');
 const attrs=nodes.filter(id=>tree.nodes[id].isGenericAttribute);
 build.tree.allocatedNodeIds=nodes;
 build.tree.attributeSelections=Object.fromEntries(attrs.map(id=>[id,'dexterity']));
 build.tree.unspentPoints=build.tree.passivePointBudget-(nodes.length-1);
 build.poe2Skills[0].groupId=row.id+':main';
 row.context.allocatedPassives=nodes;
 let xml=row.referenceXml;
 const original=section(xml,'Tree');
 const spec=original.replace(/nodes="[^"]*"/,'nodes="'+nodes.join(',')+'"')
  .replace('/></Tree>','><Overrides><AttributeOverride strNodes="" dexNodes="'+attrs.join(',')+
   '" intNodes=""/></Overrides></Spec></Tree>');
 xml=xml.replace(original,spec);
 row.referenceXml=xml;
 fixtures.push(row);
}
writeFileSync(new URL('phase33-mixed-v7-inputs.json',here),JSON.stringify({...base,id:'poe2-phase33-mixed-v7',
 seed:'0x33c0ffee',sourceFiles:['phase33-equipment-modifiers-inputs.json','phase33-passive-hybrid-inputs.json','phase33-scoped-rolls-inputs.json'],fixtures},null,2)+'\n');
