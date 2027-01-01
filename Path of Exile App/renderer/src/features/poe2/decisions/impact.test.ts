import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { comparisonGate } from '../evaluation.ts';
import { reviewEntry } from '../paste-inbox/model.ts';
import { checkProtection, compareAll, compareItem, evaluateSetup, previewDecision, type Decision } from './compare.ts';
import { resolveClipboard } from './exact.ts';
import { impactRows } from './impact-rows.ts';
import { defaultGoals } from './goals.ts';
import { impactLabels, verifiedImpact, type ImpactKey } from './impact.ts';

const read = (name: string) => JSON.parse(readFileSync(
  new URL('../../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const items = read('items/items');
const itemData = { catalog: parseCatalog(items), uniques: items.uniques, augments: read('augments/index').entries };
const data = { items, tree: read('tree/tree'), characters: read('character/classes'), skills: read('skills/data') };
const fixture = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
const encounter = { penalty: 0, enemy: 0 };

function pasted(lines: string[]) {
  const entry = reviewEntry({ id: 'impact', raw: lines.join('\n') }, items);
  const snapshot = resolveClipboard(entry, itemData);
  assert.ok(snapshot);
  return snapshot.item;
}

function ring(base: string, implicit: string, ...mods: string[]) {
  return pasted(['Item Class: Rings', 'Rarity: Rare', 'Rune Whorl', base, '--------',
    'Item Level: 82', '--------', implicit + ' (implicit)', '--------', ...mods]);
}

function stat(row: Decision, key: ImpactKey) {
  const result = row.impact?.find(change => change.key === key);
  assert.ok(result, key + ' should be verified');
  return result;
}

const iron = ring('Iron Ring', 'Adds 1 to 4 Physical Damage to Attacks',
  '+120 to maximum Life', '+28 to Strength', '+31% to Cold Resistance');

test('stat rings project both destinations independently of pinned goals and keep unchanged peers', () => {
  const build = structuredClone(fixture);
  build.equipment['ring-one'] = ring('Lazuli Ring', '+25 to maximum Mana',
    '+88 to maximum Mana', '+22 to Intelligence', '+18 to Dexterity');
  build.equipment['ring-two'] = ring('Emerald Ring', '+135 to Accuracy Rating',
    '+34 to maximum Mana', '+32 to Dexterity', '+14 to Intelligence');
  const candidate = ring('Lazuli Ring', '+29 to maximum Mana', '+174 to maximum Mana',
    '+30 to Intelligence', '+28 to Dexterity', '+402 to Accuracy Rating');
  const original = structuredClone(build);
  const rows = compareAll(build, candidate, data, encounter, defaultGoals);
  assert.deepEqual(rows.map(row => row.slot), ['ring-one', 'ring-two']);
  assert.deepEqual(rows.map(row => row.status), ['miss', 'miss']);
  for (const row of rows)
    assert.deepEqual(row.impact?.map(change => change.key), Object.keys(impactLabels));
  for (const [key, before, left, right] of [
    ['mana', 671, 777, 872], ['intelligence', 47, 55, 63], ['dexterity', 61, 71, 57],
    ['accuracy', 1095, 1557, 1338], ['life', 2714, 2714, 2714], ['spirit', 0, 0, 0],
    ['hitDps', 8.544375, 8.544375, 8.544375],
  ] as const) {
    assert.deepEqual(stat(rows[0], key), { key, before, value: left });
    assert.deepEqual(stat(rows[1], key), { key, before, value: right });
  }
  const direct = compareItem(build, candidate, 'ring-one', data, encounter, defaultGoals);
  assert.equal(direct.impact, undefined);
  assert.deepEqual(direct.checks, rows[0].checks);
  assert.deepEqual(build, original);
});

test('without a selected skill, an attack implicit leaves only verified character stats', () => {
  const noSkill = { ...fixture, poe2Skills: [] };
  const [first, second] = compareAll(noSkill, iron, data, encounter, {});
  assert.equal(second.status, 'unknown');
  assert.deepEqual(second.checks, []);
  assert.deepEqual(stat(second, 'life'), { key: 'life', before: 3068, value: 3074 });
  assert.deepEqual(stat(second, 'strength'), { key: 'strength', before: 427, value: 425 });
  assert.equal(second.impact?.some(row => row.key === 'averageHit' || row.key === 'hitDps'), false);
  assert.deepEqual(stat(second, 'cold'), { key: 'cold', before: 75, value: 75,
    beforeUncapped: 105, uncapped: 101, beforeMaximum: 75, maximum: 75 });
  assert.equal(stat(first, 'cold').uncapped, 136);

  const selected = compareAll(fixture, iron, data, encounter, {})[1];
  assert.deepEqual(stat(selected, 'averageHit'), { key: 'averageHit', before: 7.875, value: 10.5 });
  assert.deepEqual(stat(selected, 'hitDps'), { key: 'hitDps', before: 8.544375, value: 11.3925 });
});

test('each metric needs its own evidence and finite values from both setups', () => {
  const before = evaluateSetup(fixture, data, encounter);
  const after = evaluateSetup(fixture, data, encounter);
  const limited = { ...after, result: { ...after.result,
    validity: { ...after.result.validity, 'offence.dps': { status: 'conditional' as const, reasons: ['Unverified rate.'] } },
    resources: { ...after.result.resources, mana: { value: null }, armour: { value: Infinity } },
    resistances: { ...after.result.resistances, cold: { ...after.result.resistances.cold, uncapped: NaN } },
  } };
  for (const [a, b] of [[before, limited], [limited, before]]) {
    const gate = comparisonGate(fixture, fixture, a, b);
    const keys = verifiedImpact(a, b, gate).map(row => row.key);
    assert.ok(keys.includes('averageHit') && keys.includes('fire'));
    for (const key of ['hitDps', 'mana', 'armour', 'cold'] as const) assert.ok(!keys.includes(key));
  }
});

test('unresolved equipment and failed requirements never supply a projection', () => {
  const build = structuredClone(fixture);
  build.equipment['ring-two'].unresolvedLines = ['Unknown effect'];
  for (const rows of [
    compareAll(build, iron, data, encounter, defaultGoals),
    compareAll(fixture, { ...iron, unresolvedLines: ['Unknown effect'] }, data, encounter, defaultGoals),
    compareAll(fixture, { ...iron, quality: 20, qualityType: 'Neural Catalyst' }, data, encounter, defaultGoals),
    compareAll(fixture, { ...iron, requirements: { ...iron.requirements!, strength: 999 } }, data, encounter, defaultGoals),
  ]) {
    assert.equal(rows.length, 2);
    for (const row of rows) assert.equal(row.impact, undefined);
  }
});

test('a protected interaction can block a projection without changing the original decision', () => {
  const rows = compareAll(fixture, iron, data, encounter, defaultGoals);
  const baseline = structuredClone(fixture);
  baseline.equipment.amulet = { itemId: 'unique:270', variantId: 'variant-2', name: 'Yoke of Suffering' };
  const blocked = checkProtection(rows, true, baseline);
  assert.equal(blocked[1].blocker, 'interaction');
  assert.equal(blocked[1].impact, undefined);
  const preview = previewDecision(blocked[1]);
  assert.equal(preview.damage, undefined);
  assert.equal(impactRows([preview]).changes.length, 0);
  assert.ok(preview.checks.every(check => check.status === 'unknown'));
  assert.ok(rows[1].impact?.length);
  assert.equal(rows[1].blocker, undefined);
});

test('a stricter printed requirement suppresses projections even when the character meets it', () => {
  const club = pasted(['Item Class: One Hand Maces', 'Rarity: Rare', 'Ash Knell', 'Torment Club',
    '--------', 'Requirements:', 'Level: 65', 'Str: 86', '--------',
    'Item Level: 82', '--------', '20% reduced Attribute Requirements', '+28 to Strength']);
  for (const level of [61, 65]) {
    const build = { ...fixture, level, poe2Skills: [] };
    const row = compareAll(build, club, data, encounter, { life: 1, strength: 1 }).find(row => row.slot === 'main-hand');
    assert.ok(row?.requirements?.warning);
    assert.equal(row.requirements.blocked, level < 65);
    assert.equal(row.impact, undefined);
    const preview = previewDecision(row);
    const { changes, unverified } = impactRows([preview]);
    assert.deepEqual(changes, []);
    assert.deepEqual(unverified.map(line => [line.key, line.goal]), [['life', 1], ['strength', 1]]);
    assert.ok(preview.checks.every(check => check.value === null && check.status === 'unknown'));
    assert.equal(preview.damage, undefined);
    assert.equal(preview.blocker, level < 65 ? 'requirements' : undefined);
  }
});

test('a trial cannot silently turn an unmet printed level into a verified baseline', () => {
  const club = pasted(['Item Class: One Hand Maces', 'Rarity: Rare', 'Ash Knell', 'Torment Club',
    '--------', 'Requirements:', 'Level: 65', 'Str: 86', '--------',
    'Item Level: 82', '--------', '20% reduced Attribute Requirements', '+28 to Strength']);
  const build = { ...fixture, level: 61, poe2Skills: [] };
  const trial = compareAll(build, club, data, encounter, {}).find(row => row.slot === 'main-hand')?.build;
  assert.ok(trial);
  for (const next of compareAll(trial, iron, data, encounter, { life: 1 })) {
    assert.equal(next.impact, undefined);
    assert.equal(next.damage, undefined);
    assert.equal(next.checks[0].value, null);
    assert.match(next.reasons.join(' '), /Main Hand.*requires level 65.*level 61/);
  }
  const eligible = compareAll({ ...trial, level: 65 }, iron, data, encounter, { life: 1 });
  assert.ok(eligible.every(next => next.impact?.length));
});
