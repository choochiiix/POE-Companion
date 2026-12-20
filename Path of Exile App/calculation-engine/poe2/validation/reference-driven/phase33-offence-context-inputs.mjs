// Same established skill mechanics, with a different released class and character level.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const ids = ['real-attack-skewer-level-one-plain-sword', 'real-spell-power-siphon-level-one-plain'];
const fixtures = ids.map(id => {
  const original = source.fixtures.find(row => row.id === id);
  if (!original) throw new Error(`Missing ${id}`);
  const row = structuredClone(original);
  row.id = `phase33-monk-10-${id}`;
  Object.assign(row.context, { className: 'Monk', level: 10, passiveStartNode: '44683', allocatedPassives: ['44683'] });
  Object.assign(row.companionBuild, { className: 'Monk', level: 10 });
  Object.assign(row.companionBuild.tree, { className: 'Monk', allocatedNodeIds: ['44683'] });
  const className = original.context.className;
  const classIndex = className === 'Warrior' ? 6 : 7;
  const node = className === 'Warrior' ? '47175' : '54447';
  row.referenceXml = row.referenceXml.replace(`className="${className}"`, 'className="Monk"')
    .replace('<Build level="1"', '<Build level="10"')
    .replace(`classInternalId="${classIndex}"`, 'classInternalId="10"')
    .replace(`nodes="${node}"`, 'nodes="44683"');
  return row;
});
writeFileSync(new URL('phase33-offence-context-inputs.json', here), `${JSON.stringify({ ...source,
  id: 'poe2-phase33-offence-context-inputs', fixtures }, null, 2)}\n`);
console.log(`Wrote ${fixtures.length} explicit offence context inputs.`);
