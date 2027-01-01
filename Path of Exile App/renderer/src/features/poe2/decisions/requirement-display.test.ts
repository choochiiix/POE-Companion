import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { getEquippedItem, replacementPatch } from '../character-model.ts';
import { evaluateBuild } from '../evaluation.ts';
import { reviewEntry } from '../paste-inbox/model.ts';
import { compareItem, decisionWarnings, previewDecision } from './compare.ts';
import { resolveClipboard } from './exact.ts';
import { comparisonRequirements } from './requirement-display.ts';

const read = (name: string) => JSON.parse(readFileSync(
  new URL('../../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const items = read('items/items');
const itemData = { catalog: parseCatalog(items), uniques: items.uniques, augments: read('augments/index').entries };
const data = { items, tree: read('tree/tree'), characters: read('character/classes'), skills: read('skills/data') };
const fixture = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
const build = { ...fixture, level: 61, poe2Skills: [] };
const source = 'weapon-set-1:main-hand';
const sword = getEquippedItem(build, 'main-hand', 1);
const before = evaluateBuild(build, data);

function club(level: number, strength = 86) {
  const raw = ['Item Class: One Hand Maces', 'Rarity: Magic', 'Torment Club of the Apt',
    '--------', 'Requirements:', 'Level: ' + level, 'Str: ' + strength, '--------',
    'Item Level: 82', '--------', '20% reduced Attribute Requirements'].join('\n');
  const exact = resolveClipboard(reviewEntry({ id: 'club', raw }, items), itemData);
  assert.ok(exact);
  const { item } = exact;
  const { changes } = replacementPatch(build, 'main-hand', 1, item);
  return { item, after: evaluateBuild({ ...build, ...changes }, data) };
}

test('Local attribute reductions retain the stricter item level and flag only under-level previews', () => {
  const { item, after } = club(65);
  const row = after.input.equipment?.find(r => r.sourceId === source);
  assert.equal(row?.requiredLevel, 61);
  assert.equal(row.requiredAttributes?.strength, 86);
  const result = comparisonRequirements(before, after, source, 61, sword, item);
  assert.deepEqual(result.before, sword?.requirements);
  assert.deepEqual(result.after, { level: 65, strength: 86, dexterity: 0, intelligence: 0 });
  assert.match(result.warning ?? '', /level 65.*level 61/i);
  assert.equal(result.blocked, true);
  const eligible = comparisonRequirements(before, after, source, 65, sword, item);
  assert.equal(eligible.warning, result.warning);
  assert.equal(eligible.blocked, false);
  assert.equal(row.requiredLevel, 61);
  assert.deepEqual(item.requirements, { level: 65, strength: 108, dexterity: 0, intelligence: 0 });
});

test('The equipped item uses local requirements without transferring its warning to the candidate', () => {
  const current = club(65);
  const next = club(61);
  const result = comparisonRequirements(current.after, next.after, source, 61, current.item, next.item);
  assert.equal(result.before?.level, 65);
  assert.equal(result.before?.strength, 86);
  assert.equal(result.after?.level, 61);
  assert.equal(result.warning, undefined);
  assert.equal(result.blocked, false);
});

test('Only the swap preview blocks a passing comparison below the printed level', () => {
  const { item } = club(65);
  const compare = (level: number) => compareItem({ ...build, level }, item, 'main-hand',
    data, { penalty: 0, enemy: 0 }, { life: 1 });
  const decision = compare(61);
  const preview = previewDecision(decision);
  assert.equal(preview.requirements?.after?.strength, 86);
  assert.equal(preview.requirements?.after?.level, 65);
  assert.equal(preview.status, 'unknown');
  assert.equal(preview.blocker, 'requirements');
  assert.match(decisionWarnings(preview).join(' '), /level is too low.*level 65.*level 61/i);
  assert.equal(preview.checks[0].goal, 1);
  assert.equal(preview.checks[0].value, null);
  assert.equal(preview.checks[0].status, 'unknown');
  assert.equal(decision.checks[0].status, 'met');
  assert.equal(preview.build, decision.build);
  assert.equal(decision.status, 'met');
  assert.equal(decision.blocker, undefined);
  assert.deepEqual(decision.reasons, []);
  const eligible = previewDecision(compare(65));
  assert.equal(eligible.status, 'unknown');
  assert.equal(eligible.checks[0].value, null);
  assert.equal(eligible.blocker, undefined);
  assert.deepEqual(decisionWarnings(eligible), [decision.requirements?.warning]);
});

test('Missing or conflicting requirements leave the display fallback to the caller', () => {
  const { item, after } = club(61, 110);
  assert.equal(comparisonRequirements(before, after, source, 61, sword, item).after, undefined);
  const absent = comparisonRequirements(before, after, 'weapon-set-2:main-hand', 61, null, item);
  assert.equal(absent.before, undefined);
  assert.equal(absent.after, undefined);
  assert.equal(absent.warning, undefined);
  assert.equal(absent.blocked, false);
});
