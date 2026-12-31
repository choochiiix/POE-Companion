// Advisory, read-only recount. Historical checkPins and the strict verifiers still run separately.
import assert from 'node:assert/strict';
import { catalog, checkBindings, keyOf, read, runJson, validation } from './poe2-phase34-evidence.mjs';
import { spiritAudit } from './poe2-phase34-spirit.mjs';

const inventory = read(validation + 'phase34-inventory.json');
const skills = catalog('skills/data');
const items = catalog('items/items');
const tree = catalog('tree/tree');
const augments = catalog('augments/index');

// Only use the frozen binding table if every source tuple, level and disposition
// still matches the independently enumerated current skill members.
const { members } = runJson('audit-poe2-phase33-skill-components', '--phase34-members');
const saved = inventory.families.flatMap(family => family.members.map(
  ([gem, def, stat, index, levels, status]) =>
    keyOf(gem, def, stat, family.section, index, family.ids, family.shape, status, levels),
));
assert.deepEqual(members.map(row => keyOf(...row)).sort(), saved.sort());
const { counts } = spiritAudit(skills, items, tree);
const equipment = [...items.bases, ...items.uniques];
const count = (rows, size) => rows.reduce((total, row) => total + size(row), 0);
const additional = {
  baseStats: equipment.length,
  implicit: count(equipment, item => item.implicit.length),
  explicit: count(equipment, item => item.explicit.length),
  skillsGranted: count(equipment, item => item.skillsGranted.length),
  augment: count(augments.entries, entry => entry.targets.length),
  override: count(Object.values(tree.classNodeOverrides), nodes => Object.keys(nodes).length),
  variant: count(Object.values(tree.nodes), node => node.variantEffects?.length ?? 0),
};
assert.equal(inventory.additionalState, 'missing mechanical evidence');
console.log(JSON.stringify({
  matchedSkillMembers: members.length,
  unlinkedLegacyOperations: checkBindings(inventory.families),
  supportChildren: inventory.families.filter(family =>
    family.members.some(member => member[5] === 'deferred-support-child-actor')).length,
  additionalSourcesAwaitingEvidence: count(Object.values(additional), n => n),
  additional,
  additionalSpiritEvidence: (counts['additional/missing-base-or-parent'] ?? 0) +
    (counts['additional/missing-context'] ?? 0),
  spiritCounts: counts,
}, null, 2));
