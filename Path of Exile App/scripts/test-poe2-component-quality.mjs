import assert from 'node:assert/strict';
import { componentWitness, sourcesAt } from './poe2-component-witness.mjs';
import {
  catalog, checkPins, keyOf, read, scenarioDomains, scenarioStatus, unique, validation,
} from './poe2-phase34-evidence.mjs';

// Optional exhaustive supplement to the strict checks at qualities 0, 1, 10 and 20.
// Read the inventory independently and rejoin every level to the live catalog.
checkPins();
const inventory = read(validation + 'phase34-inventory.json');
const report = read(validation + 'phase34-component-scenarios.json');
const gems = unique(catalog('skills/data').gems, g => g.id, 'gem');
const domains = new Map(scenarioDomains.map(domain => [scenarioStatus(domain), domain]));
const rows = new Map();
let occurrences = 0;
for (const family of inventory.families) {
  if (!family.section.endsWith('quality')) continue;
  for (const [gem, definition, set, index, levels, status] of family.members) {
    const domain = domains.get(status);
    if (!domain) continue;
    for (const level of levels) {
      const key = keyOf(gem, definition, set, level);
      const row = rows.get(key) ?? { gem, definition, set, level, positions: new Map() };
      const position = family.section + '/' + index;
      assert.ok(!row.positions.has(position), 'Duplicate ' + key + ' ' + position);
      row.positions.set(position, { ids: family.ids, domain });
      rows.set(key, row);
      occurrences++;
    }
  }
}
assert.ok(occurrences > 0);
assert.equal(occurrences, report.counts.quality1Runs);
assert.equal(occurrences, report.counts.quality10Runs);
const operations = new Set();
let checked = 0;
for (const [key, row] of rows) {
  const gem = gems.get(row.gem);
  const def = gem.skillDefinitions.find(d => d.id === row.definition);
  const set = def.statSets.find(s => s.id === row.set);
  assert.equal(gem.maxQuality, 20);
  for (let quality = 1; quality <= gem.maxQuality; quality++) {
    const normalized = sourcesAt(gem, def, set, row, quality);
    for (const [position, expected] of row.positions) {
      const source = normalized.get(position);
      assert.deepEqual(source.ids, expected.ids);
      const proof = componentWitness(source);
      assert.equal(proof?.domain, expected.domain, key + ' ' + position + ' quality ' + quality);
      operations.add(proof.domain + '/' + proof.operation);
      checked++;
    }
  }
}
assert.equal(checked, occurrences * 20);
console.log(JSON.stringify({ kind: 'dispatch-only', occurrences, qualityMin: 1, qualityMax: 20, checked, operations: operations.size }));
