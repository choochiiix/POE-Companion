// Derive new explicit character-only inputs without changing the Phase 3.2 corpus.
import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const old = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const tree = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const characters = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/character/classes.json', import.meta.url), 'utf8'));
const template = old.fixtures.find(row => row.id === 'ranger-level-1');
if (!template || characters.classes.length !== 10) throw new Error('Missing pinned progression inputs');
const fixtures = characters.classes.flatMap(character => {
  const classRow = tree.classes.find(row => row.name === character.name);
  if (!classRow || typeof classRow.startNodeId !== 'string') throw new Error(`Missing class start for ${character.name}`);
  return [1, 2, 37, 99, 100].map(level => {
    const row = structuredClone(template);
    row.id = `phase33-${character.name.toLowerCase()}-${level}`;
    Object.assign(row.context, { className: character.name, level, passiveStartNode: classRow.startNodeId,
      allocatedPassives: [classRow.startNodeId], availableUnspentPassivePoints: level - 1 });
    Object.assign(row.companionBuild, { className: character.name, level });
    Object.assign(row.companionBuild.tree, { className: character.name,
      allocatedNodeIds: [classRow.startNodeId], pointBudget: level - 1, unspentPoints: level - 1 });
    row.referenceXml = row.referenceXml.replace('className="Ranger"', `className="${character.name}"`)
      .replace('<Build level="1"', `<Build level="${level}"`)
      .replace('classInternalId="2"', `classInternalId="${classRow.treeIndex}"`)
      .replace('nodes="50459"', `nodes="${classRow.startNodeId}"`);
    return row;
  });
});
const document = { ...old, id: 'poe2-phase33-progression-inputs', fixtures };
writeFileSync(new URL('phase33-progression-inputs.json', here), `${JSON.stringify(document, null, 2)}\n`);
console.log(`Wrote ${fixtures.length} new explicit progression inputs.`);
