import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase32-reference-inputs.json');
const spirit = read('phase33-spirit-reservation-inputs.json');
const tree = read('../../../../renderer/public/poe2/tree/tree.json');
const classes = read('../../../../renderer/public/poe2/character/classes.json').classes;
const extra = ['phase33-ice-nova-levels-inputs.json', 'phase33-melee-support-inputs.json', 'phase33-skill-support-inputs.json'].flatMap(file => read(file).fixtures);
const templates = [
  'real-attack-skewer-level-one-plain-sword',
  'real-attack-skewer-local-rolls-no-support',
  'real-attack-skewer-local-rolls-and-heavy-swing',
  'real-spell-power-siphon-level-one-plain',
  'real-spell-power-siphon-level-one-deliberation',
].map(id => {
  const row = source.fixtures.find(x => x.id === id);
  if (!row) throw Error(id);
  return row;
});
templates.push(...extra.filter(f => ['phase33-ice-nova-level-two', 'phase33-melee-support-heavy-swing-20', 'phase33-skill-support-ice-nova-considered-casting'].includes(f.id)));
let state = 0x33c0ffee;
function random(n) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return Math.floor(state / 4294967296 * n);
}
function section(xml, tag) {
  const match = xml.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>[\\s\\S]*?</' + tag + '>'));
  if (!match) throw Error('Missing ' + tag);
  return match[0];
}
const fixtures = [];
for (let index = 0; index < 30; index++) {
  const character = classes[index % classes.length];
  const start = tree.classes.find(x => x.name === character.name);
  const level = [37, 50, 80, 99][random(4)];
  const offence = templates[random(templates.length)];
  const reservationId = 'phase33-spirit-reservation-' +
    ['none', 'ice', 'thunder', 'presence', 'archmage', 'two-heralds'][random(6)];
  const reservation = spirit.fixtures.find(x => x.id === reservationId);
  if (!reservation) throw Error(reservationId);
  const row = structuredClone(reservation);
  row.id = 'phase33-mixed-v6-' + String(index).padStart(2, '0');
  const build = row.companionBuild;
  // The Spirit template's UI resistance aliases differ from the explicit PoB enemy config.
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const key = 'enemy' + type[0].toUpperCase() + type.slice(1) + 'Resist';
    build.calculation.enemy[type + 'Resistance'] = build.calculation.enemy[key];
    build.calculation.enemy.resistances[type] = build.calculation.enemy[key];
    row.context.enemy[type + 'Resistance'] = row.context.enemy[key];
  }
  const offenseBuild = offence.companionBuild;
  build.className = character.name;
  build.level = level;
  Object.assign(build.tree, { className: character.name, allocatedNodeIds: [start.startNodeId],
    pointBudget: level - 1, unspentPoints: level - 1 });
  const allocateWarriorNode = character.name === 'Warrior';
  if (allocateWarriorNode) {
    build.tree.allocatedNodeIds.push('38646');
    build.tree.unspentPoints -= 1;
  }
  build.weaponSets = structuredClone(offenseBuild.weaponSets);
  build.equipment = structuredClone(offenseBuild.equipment);
  build.poe2Skills[0] = structuredClone(offenseBuild.poe2Skills[0]);
  build.poe2Skills[0].groupId = row.id + ':main';
  build.poe2Skills.slice(1).forEach((group, i) => { group.groupId = row.id + ':persistent:' + i; });
  Object.assign(row.context, { className: character.name, level, passiveStartNode: start.startNodeId,
    allocatedPassives: [...build.tree.allocatedNodeIds], passivePointBudget: level - 1,
    selectedSkillGroup: offence.context.selectedSkillGroup,
    selectedSkillLevel: offence.context.selectedSkillLevel,
    selectedSupportIds: offence.context.selectedSupportIds,
    equippedItems: offence.context.equippedItems });
  let xml = row.referenceXml;
  const originalSkills = section(xml, 'Skills');
  const offensiveSkills = section(offence.referenceXml, 'Skills');
  const mainSkill = section(offensiveSkills, 'Skill');
  const additional = [...originalSkills.matchAll(/<Skill(?:\s[^>]*)?>[\s\S]*?<\/Skill>/g)].slice(1).map(x => x[0]).join('');
  xml = xml.replace(originalSkills, offensiveSkills.replace(mainSkill, mainSkill + additional));
  xml = xml.replace(section(xml, 'Items'), section(offence.referenceXml, 'Items'));
  xml = xml.replace(/(<Build\s[^>]*level=")\d+/, '$1' + level)
    .replace(/className="[^"]+"/, 'className="' + character.name + '"')
    .replace(/classInternalId="[^"]+"/, 'classInternalId="' + start.treeIndex + '"')
    .replace(/nodes="[^"]*"/, 'nodes="' + build.tree.allocatedNodeIds.join(',') + '"');
  row.referenceXml = xml;
  fixtures.push(row);
}
writeFileSync(new URL('phase33-mixed-v6-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-mixed-v6-seed-33c0ffee', seed: '0x33c0ffee', fixtures,
}, null, 2) + '\n');
