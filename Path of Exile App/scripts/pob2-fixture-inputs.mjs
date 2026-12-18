import { readFileSync } from 'node:fs';
const read = file => JSON.parse(readFileSync(new URL(`../renderer/public/poe2/${file}.json`, import.meta.url)));
export const data = { characters: read('character/classes'), tree: read('tree/tree'), items: read('items/items'), skills: read('skills/data') };
const gem = (name, level, supports = [], weaponSet = 1, selected = true) => {
 const item = data.skills.gems.find(g => g.name === name && g.selectable);
 if (!item) throw Error(`Missing gem ${name}`);
 return { groupId: `${name}-${weaponSet}`, name, skillId: item.id, level, quality: 0, selected, weaponSet, supports: supports.map(name => {
   const support = data.skills.gems.find(g => g.name === name && g.selectable); if (!support) throw Error(`Missing support ${name}`); return support.id;
 }) };
};
const item = (baseType, name, explicit, implicit = []) => {
 const base = data.items.bases.find(x => x.name === baseType);
 if (!base) throw Error(`Missing base ${baseType}`);
 return { itemId: base.id, baseId: base.id, baseType, name, rarity: 'Rare', baseStats: base.baseStats, explicit, implicit };
};
const club = item('Wooden Club','Ash Crusher',['Adds 5 to 10 Physical Damage','20% increased Physical Damage','10% increased Attack Speed','20% increased Critical Hit Chance']);
const hammer = item('Smithing Hammer','Iron Crusher',['Adds 8 to 14 Physical Damage','35% increased Physical Damage','15% increased Attack Speed','25% increased Critical Hit Chance']);
const ring = item('Ruby Ring','Ash Loop',['+50 to maximum Life','+20% to Cold Resistance'],['+20% to Fire Resistance']);
const helm = item('Rusted Greathelm','Iron Crown',['+35 to maximum Life','+20% to Lightning Resistance']);
const boots = item('Rawhide Boots','Wild Step',['+40 to maximum Life','+15% to Cold Resistance']);
const shield = item('Braced Tower Shield','Iron Ward',['+60 to maximum Life','+18% to Fire Resistance']);
const body = item('Steel Plate','Iron Shell',['+100 to maximum Life','20% increased Armour']);
const gloves = item('Tempered Mitts','Iron Grip',['+55 to maximum Life','+16% to Lightning Resistance']);
const belt = item('Wide Belt','Iron Girdle',['+70 to maximum Life','+20% to Cold Resistance']);
const amulet = item('Amber Amulet','Iron Pendant',['+45 to maximum Life','+15% to Chaos Resistance']);
const secondRing = item('Sapphire Ring','Frost Loop',['+60 to maximum Life','+20% to Fire Resistance'],['+20% to Cold Resistance']);
const spells = [gem('Fireball', 15, ['Controlled Destruction','Rapid Casting I'])];
const attacks = [gem('Rolling Slam', 10, ['Brutality I'])];
const reservation = [gem('Herald of Ash', 10, [], 1, false), ...attacks];
const tree = (allocatedNodeIds, nodeWeaponSets = {}) => ({ allocatedNodeIds, nodeWeaponSets });
const scenario = (id, build, classId, start, referenceSkills = '', referenceItems = '', extraNodes = '', weaponNodes = '') => ({ id, build, context: { weaponSet: build.weaponSet ?? 1, resistancePenalty: 0, enemyResistance: 0 }, referenceXml: `<?xml version="1.0" encoding="UTF-8"?><PathOfBuilding2><Build level="${build.level}" characterLevelAutoMode="false" className="${build.className}" ascendClassName="None" targetVersion="0_1" mainSocketGroup="${build.poe2Skills?.findIndex(x=>x.selected && x.weaponSet===(build.weaponSet??1))+1 || 1}"/><Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="${classId}" ascendancyInternalId="" nodes="${start}${extraNodes}">${weaponNodes}</Spec></Tree><Skills activeSkillSet="1"><SkillSet id="1">${referenceSkills}</SkillSet></Skills><Items activeItemSet="1" weaponSet="${build.weaponSet??1}">${referenceItems}</Items><Config activeConfigSet="1"><ConfigSet id="1"><Input name="resistancePenalty" number="0"/><Input name="enemyFireResist" number="0"/><Input name="enemyColdResist" number="0"/><Input name="enemyLightningResist" number="0"/><Input name="enemyChaosResist" number="0"/></ConfigSet></Config></PathOfBuilding2>` });
// Independent, explicit upstream gem IDs and item text. No calls to Companion mapping.
const refAttack = '<Skill enabled="true" set1="true" set2="false"><Gem gemId="Metadata/Items/Gems/SkillGemRollingSlam" level="10" quality="0" enabled="true"/><Gem gemId="Metadata/Items/Gems/SupportGemBrutality" level="1" quality="0" enabled="true"/></Skill>';
const refSpell = '<Skill enabled="true" set1="true" set2="false"><Gem gemId="Metadata/Items/Gem/SkillGemFireball" level="15" quality="0" enabled="true"/><Gem gemId="Metadata/Items/Gems/SupportGemControlledDestruction" level="1" quality="0" enabled="true"/><Gem gemId="Metadata/Items/Gems/SupportGemArcaneTempo" level="1" quality="0" enabled="true"/></Skill>';
const refHerald = '<Skill enabled="true" set1="true" set2="false"><Gem gemId="Metadata/Items/Gems/SkillGemHeraldOfAsh" level="10" quality="0" enabled="true"/></Skill>';
const refClub = '<Item id="1">Rarity: RARE\nAsh Crusher\nWooden Club\nImplicits: 0\nAdds 5 to 10 Physical Damage\n20% increased Physical Damage\n10% increased Attack Speed\n20% increased Critical Hit Chance</Item>';
const refHammer = '<Item id="2">Rarity: RARE\nIron Crusher\nSmithing Hammer\nImplicits: 0\nAdds 8 to 14 Physical Damage\n35% increased Physical Damage\n15% increased Attack Speed\n25% increased Critical Hit Chance</Item>';
const refRing = '<Item id="3">Rarity: RARE\nAsh Loop\nRuby Ring\nImplicits: 1\n+20% to Fire Resistance\n+50 to maximum Life\n+20% to Cold Resistance</Item>';
const refHelm = '<Item id="4">Rarity: RARE\nIron Crown\nRusted Greathelm\nImplicits: 0\n+35 to maximum Life\n+20% to Lightning Resistance</Item>';
const refBoots = '<Item id="5">Rarity: RARE\nWild Step\nRawhide Boots\nImplicits: 0\n+40 to maximum Life\n+15% to Cold Resistance</Item>';
const itemSet = (set, slots) => `<ItemSet id="1" weaponSet="${set}">${slots.map(([name,id])=>`<Slot name="${name}" itemId="${id}" active="true"/>`).join('')}</ItemSet>`;
const weaponItems = refClub + itemSet(1,[['Weapon 1',1]]);
const warrior = { className:'Warrior', level: 55, weaponSet:1, weaponSets:{'1':{'main-hand':club}}, poe2Skills: attacks, tree:tree(['3936']) };
const dual = { ...warrior, weaponSets: { '1': { 'main-hand': club }, '2': { 'main-hand': hammer } }, poe2Skills: [...attacks, gem('Rolling Slam', 12, ['Brutality I'], 2)], tree:tree(['3936','38646'],{'3936':[1],'38646':[2]}) };
const dualSkills = refAttack + refAttack.replace('set1="true" set2="false"','set1="false" set2="true"').replace('level="10"','level="12"');
const dualItems = set => refClub + refHammer + itemSet(set,[['Weapon 1',1],['Weapon 1 Swap',2]]);
const fullNodes=['3936','38646','46325','1913','33556','39581','4665','36709','55473','6839','61534','63393','43164','5710','7721','6529','53443','58528','18629','18742','27726','32416','59767','45363','64327','62732','20645','19011','39517','64192'];
const full = { ...warrior, level:80, weaponSets:{'1':{'main-hand':club,'off-hand':shield}}, equipment:{'ring-one':ring,'ring-two':secondRing,helmet:helm,boots,'body-armour':body,gloves,belt,amulet}, tree:tree(fullNodes), poe2Skills:reservation };
const refFullGear = '<Item id="6">Rarity: RARE\nIron Ward\nBraced Tower Shield\nImplicits: 0\n+60 to maximum Life\n+18% to Fire Resistance</Item><Item id="7">Rarity: RARE\nIron Shell\nSteel Plate\nImplicits: 0\n+100 to maximum Life\n20% increased Armour</Item><Item id="8">Rarity: RARE\nIron Grip\nTempered Mitts\nImplicits: 0\n+55 to maximum Life\n+16% to Lightning Resistance</Item><Item id="9">Rarity: RARE\nIron Girdle\nWide Belt\nImplicits: 0\n+70 to maximum Life\n+20% to Cold Resistance</Item><Item id="10">Rarity: RARE\nIron Pendant\nAmber Amulet\nImplicits: 0\n+45 to maximum Life\n+15% to Chaos Resistance</Item><Item id="11">Rarity: RARE\nFrost Loop\nSapphire Ring\nImplicits: 1\n+20% to Cold Resistance\n+60 to maximum Life\n+20% to Fire Resistance</Item>';
const fullItems = refClub+refRing+refHelm+refBoots+refFullGear+itemSet(1,[['Weapon 1',1],['Ring 1',3],['Helmet',4],['Boots',5],['Weapon 2',6],['Body Armour',7],['Gloves',8],['Belt',9],['Amulet',10],['Ring 2',11]]);
const refFullNodes=',3936,38646,46325,1913,33556,39581,4665,36709,55473,6839,61534,63393,43164,5710,7721,6529,53443,58528,18629,18742,27726,32416,59767,45363,64327,62732,20645,19011,39517,64192';
export const fixtures = [
 scenario('ungeared-lvl1',{className:'Ranger',level:1},2,'50459'),
 scenario('ungeared-lvl80',{className:'Ranger',level:80},2,'50459'),
 scenario('physical-attack',warrior,6,'47175',refAttack,weaponItems,',3936'),
 scenario('linked-spell',{className:'Sorceress',level:55,poe2Skills:spells,tree:tree(['4739'])},7,'54447',refSpell,'',',4739'),
 scenario('reservation',{...warrior,poe2Skills:reservation},6,'47175',refHerald+refAttack,weaponItems,',3936'),
 scenario('weapon-sets',dual,6,'47175',dualSkills,dualItems(1),',3936,38646','<WeaponSet1 nodes="3936"/><WeaponSet2 nodes="38646"/>'),
 scenario('weapon-sets-alt',{...dual,weaponSet:2},6,'47175',dualSkills,dualItems(2),',3936,38646','<WeaponSet1 nodes="3936"/><WeaponSet2 nodes="38646"/>'),
 scenario('imported-complete',full,6,'47175',refHerald+refAttack,fullItems,refFullNodes),
 scenario('imported-edited',{...full,equipment:{...full.equipment,'ring-one':{...ring,explicit:['+80 to maximum Life','+20% to Cold Resistance']}}},6,'47175',refHerald+refAttack,fullItems.replace('+50 to maximum Life','+80 to maximum Life'),refFullNodes),
 scenario('linked-spell-edited',{className:'Sorceress',level:55,poe2Skills:[gem('Fireball',20,['Controlled Destruction','Rapid Casting I'])],tree:tree(['4739'])},7,'54447',refSpell.replace('level="15"','level="20"'),'',',4739'),
];
