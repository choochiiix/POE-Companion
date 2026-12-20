import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, dir)));
const source = read('phase33-progression-inputs.json');
const tree = read('../../../../renderer/public/poe2/tree/tree.json');
const cases = [
  ['Witch', '54447', '44871'], ['Ranger', '50459', '13828'],
  ['Duelist', '50986', '59779'], ['Shadow', '44683', '52980'],
  ['Druid', '61525', '13855'],
];
const fixtures = cases.map(([name, start, node]) => {
  if (!tree.nodes[start].links.includes(node)) throw Error('Disconnected node');
  const row = structuredClone(source.fixtures.find(x => x.context.className === name && x.context.level === 37));
  row.id = 'phase33-passive-hybrid-' + name.toLowerCase();
  row.context.allocatedPassives = [start, node];
  row.context.availableUnspentPassivePoints--;
  row.context.encounter = 'No enemy or incoming-hit input; player-owned progression and defensive ratings only.';
  row.companionBuild.tree.allocatedNodeIds = [start, node];
  row.companionBuild.tree.unspentPoints--;
  Object.assign(row.companionBuild.tree, { pointBudgetProvenance: 'verified', passivePointBudget: 36, ascendancyPointBudget: 0, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 } });
  row.referenceXml = row.referenceXml.replace(/nodes="[^"]*"/, 'nodes="' + start + ',' + node + '"');
  return row;
});
writeFileSync(new URL('phase33-passive-hybrid-inputs.json', dir), JSON.stringify({
  ...source, id: 'poe2-phase33-passive-hybrid-inputs', fixtures,
}, null, 2) + '\n');
