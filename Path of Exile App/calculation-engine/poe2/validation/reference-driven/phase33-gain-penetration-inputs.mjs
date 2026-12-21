import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase33-firebolt-explosion-inputs.json');
const gems = read('../../../../renderer/public/poe2/skills/data.json').gems;
const original = source.fixtures[0];
const supports = ['Fire Attunement', 'Elemental Penetration'].map(name => {
  const gem = gems.find(g => g.name === name && g.gemType === 'support' &&
    (name !== 'Elemental Penetration' || g.id.endsWith('/SupportGemElementalPenetration')));
  if (!gem) throw Error('Missing support ' + name);
  return gem.id;
});
const fixtures = [[], [supports[0]], [supports[1]], supports].map((ids, index) => {
  const row = structuredClone(original);
  row.id = 'phase33-gain-penetration-' + index;
  row.context.selectedSupportIds = ids;
  row.context.enemy.enemyFireResist = 30;
  const group = row.companionBuild.poe2Skills[0];
  group.groupId = row.id;
  group.supports = ids;
  group.supportMetadata = Object.fromEntries(ids.map(id => [id, { level: 1, quality: 0, enabled: true }]));
  row.companionBuild.calculation.enemy.enemyFireResist = 30;
  row.companionBuild.calculation.enemy.resistances.fire = 30;
  row.referenceXml = row.referenceXml.replace('<ConfigSet id="1">', '').replace('</ConfigSet>', '')
    .replaceAll('<Input name="enemyFireResist" number="0"/>',
    '<Input name="enemyFireResist" number="30"/>')
    .replace('</Skill>', ids.map(id => `<Gem gemId="${id}" level="1" quality="0" enabled="true"/>`).join('') + '</Skill>');
  return row;
});
writeFileSync(new URL('phase33-gain-penetration-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-gain-penetration-inputs', fixtures,
}, null, 2) + '\n');
