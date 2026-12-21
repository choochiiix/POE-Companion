import { readFileSync, writeFileSync } from 'node:fs';
const directory = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase33-firebolt-amulet-inputs.json', directory)));
const fixtures = [0, 20].map(quality => {
  const row = structuredClone(source.fixtures[0]);
  row.id = 'phase33-firebolt-explosion-quality-' + quality;
  const group = row.companionBuild.poe2Skills[0];
  Object.assign(group, { groupId: row.id, skillPart: 2, statSetId: 'FireboltExplosionPlayer', quality });
  row.referenceXml = row.referenceXml.replace('level="1" quality="0" enabled="true"/>',
    'level="1" quality="' + quality + '" skillPart="2" enabled="true"/>');
  row.context.selectedSkillPart = 2;
  row.context.selectedQuality = quality;
  return row;
});
writeFileSync(new URL('phase33-firebolt-explosion-inputs.json', directory),
  JSON.stringify({ ...source, id: 'poe2-phase33-firebolt-explosion-inputs', fixtures }, null, 2) + '\n');
