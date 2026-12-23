import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createItem, parseCatalog } from '../poe2/engine.ts';
import { AUGMENT_RULES } from '../poe2/augment-rules.ts';
import { augmentCategoryMatches, canonicalAugment, canonicalSocketCap, socketCanonicalAugment,
  validateCanonicalAugmentTarget } from '../poe2/augments.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const make = (itemClass: string, level = 85) => {
  const base = catalog.bases.find((row) => row.itemClass === itemClass)!;
  assert.ok(base, `missing base class ${itemClass}`);
  return createItem(base, level);
};

test('pinned registry preserves every released augment identity and actual legal categories', () => {
  const publicCatalog = JSON.parse(readFileSync('renderer/public/poe2/augments/index.json', 'utf8'));
  assert.equal(Object.keys(AUGMENT_RULES).length, publicCatalog.report.included);
  for (const entry of publicCatalog.entries) {
    const rule = canonicalAugment(entry.id);
    assert.ok(rule, entry.id);
    assert.equal(rule.name, entry.name);
    assert.deepEqual(rule.targets, entry.targets);
    assert.ok(rule.targets.some((target) => target.effects.length > 0), entry.id);
  }
});

test('all target categories have generated legal base witnesses and rejected classes', () => {
  const matrix = JSON.parse(readFileSync('data-sources/poe2/augments/target-matrix.json', 'utf8'));
  assert.ok(Object.keys(matrix.categories).length >= 35);
  for (const [category, evidence] of Object.entries(matrix.categories) as [string, {
    witnesses: {id: string; itemClass: string; tags: string[]}[]; rejectedClasses: string[];
  }][]) {
    assert.ok(evidence.witnesses.length > 0, `no base witness for ${category}`);
    assert.ok(evidence.rejectedClasses.length > 0, `no negative witness for ${category}`);
    for (const witness of evidence.witnesses)
      assert.equal(augmentCategoryMatches(category, witness.itemClass, witness.tags), true, witness.id);
    for (const itemClass of evidence.rejectedClasses)
      assert.equal(augmentCategoryMatches(category, itemClass), false, `${category} -> ${itemClass}`);
  }
});

test('canonical apply ignores forged effects, checks target and item level, and allows replacement', () => {
  const id = Object.keys(AUGMENT_RULES).find((key) => AUGMENT_RULES[key]!.targets.some((target) => target.category === 'Bow'))!;
  const bow = make('Bow');
  const empty = Object.freeze({ ...bow, sockets: Object.freeze([null]) });
  const accepted = validateCanonicalAugmentTarget(empty, 0, id);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return;
  assert.deepEqual(accepted.augment.effects, canonicalAugment(id)!.targets.find((target) => target.category === 'Bow')!.effects);
  const applied = socketCanonicalAugment(empty, 0, id);
  assert.deepEqual(applied.sockets[0]?.effects, accepted.augment.effects);
  assert.throws(() => socketCanonicalAugment(applied, 0, id), /already/);
  const other = Object.keys(AUGMENT_RULES).find(k => k !== id && validateCanonicalAugmentTarget(applied, 0, k).ok)!;
  const replacement = socketCanonicalAugment(applied, 0, other);
  assert.equal(replacement.sockets[0]?.id, other);
  assert.equal(applied.sockets[0]?.id, id);
  assert.equal(validateCanonicalAugmentTarget({ ...empty, base: make('Ring').base }, 0, id).ok, false);
  assert.equal(validateCanonicalAugmentTarget(empty, 4, id).ok, false);
});

test('socket cap excludes jewellery, respects armour and two-hand weapon categories', () => {
  assert.equal(canonicalSocketCap(make('Ring')), 0);
  assert.equal(canonicalSocketCap(make('Helmet')), 1);
  assert.equal(canonicalSocketCap(make('Bow')), 2);
});

test('shared limit is evaluated on other sockets but replacement does not conflict with itself', () => {
  const candidates = Object.values(AUGMENT_RULES).filter((rule) => rule.limit && rule.limit !== '1' && rule.targets.some((target) =>
    target.category === 'Bow'));
  const first = candidates[0]!;
  const second = candidates.find((rule) => rule.id !== first.id && rule.limit === first.limit);
  assert.ok(second, 'pinned records should have multiple shared-limit members');
  const bow = make('Bow');
  const occupied = Object.freeze({ ...bow, sockets: Object.freeze([
    { id: first.id, name: first.name, effects: first.targets[0]!.effects, icon: first.icon, limit: first.limit! }, null,
  ]) });
  assert.equal(validateCanonicalAugmentTarget(occupied, 1, second.id).ok, false);
  assert.equal(validateCanonicalAugmentTarget(occupied, 0, second.id).ok, true);
});

test('shared and target-specific effects are preserved together without global category leakage', () => {
  const row = Object.values(AUGMENT_RULES).find((rule) => rule.targets.some((target) => target.category === 'All') &&
    rule.targets.some((target) => target.category === 'Armour') &&
    rule.targets.some((target) => target.category === 'Martial Weapon'))!;
  assert.ok(row);
  const item = Object.freeze({ ...make('Bow'), sockets: Object.freeze([null]) });
  const accepted = validateCanonicalAugmentTarget(item, 0, row.id);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return;
  assert.deepEqual(accepted.augment.effects, [...new Set(row.targets
    .filter((target) => target.category === 'All' || target.category === 'Martial Weapon')
    .flatMap((target) => target.effects))]);
  const wrong = Object.freeze({ ...make('Ring'), sockets: Object.freeze([null]) });
  const wandEffects = validateCanonicalAugmentTarget(wrong, 0, row.id);
  assert.equal(wandEffects.ok, false);
});
