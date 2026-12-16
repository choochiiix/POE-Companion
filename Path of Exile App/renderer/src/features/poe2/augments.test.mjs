import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { augmentTarget, conflictsWithLimit } from './augments.ts';

const root = new URL('../../../public/', import.meta.url);
const {entries, report} = JSON.parse(readFileSync(new URL('poe2/augments/index.json', root)));
const row = name => entries.find(entry => entry.name === name);

test('every pinned augment has a stable base ID and local art or a missing-art entry', () => {
  const raw = JSON.parse(readFileSync(new URL('../../../../data-sources/poe2/items/raw/augments.json', import.meta.url)));
  assert.deepEqual(entries.map(entry => entry.id), Object.keys(raw));
  for (const entry of entries) {
    if (!entry.icon) assert.ok(report.missing.includes(entry.id));
    else assert.ok(existsSync(new URL(entry.icon.slice(1), root)));
  }
});

test('a rune has distinct armour, spell and martial effects and cannot target a ring', () => {
  const iron = row('Iron Rune');
  assert.deepEqual(augmentTarget(iron, 'Bow', ['weapon']).effects, ['16% increased Physical Damage']);
  assert.deepEqual(augmentTarget(iron, 'Wand', ['wand']).effects, ['40% increased Spell Damage']);
  assert.deepEqual(augmentTarget(iron, 'Talisman', ['weapon', 'two_hand_weapon']).effects, ['16% increased Physical Damage']);
  assert.match(augmentTarget(iron, 'Boots', ['armour']).effects[0], /Evasion/);
  assert.equal(augmentTarget(iron, 'Ring', ['ring']), undefined);
});

test('generic weapon tags do not make caster weapons martial targets', () => {
  const iron = row('Iron Rune');
  const wandTarget = augmentTarget(iron, 'Wand', ['weapon']);
  assert.deepEqual(wandTarget.effects, ['40% increased Spell Damage']);
  assert.equal(wandTarget.category, 'Wand or Staff');
  assert.equal(augmentTarget(iron, 'FishingRod', ['weapon']), undefined);
});

test('a universal ordinary effect combines with class-specific Bonded effects', () => {
  const target = augmentTarget(row('Adept Rune'), 'Gloves', ['armour']);
  assert.deepEqual(target.effects, ['+9 to Dexterity']);
  assert.ok(target.bonded.includes('+20 to maximum Life'));
});

test('ancient augment limits are shared while unrestricted runes may repeat', () => {
  const ancient = entries.filter(entry => entry.limit === '1 Ancient Augment');
  assert.equal(conflictsWithLimit(ancient[0], ancient[1]), true);
  assert.equal(conflictsWithLimit(row('Iron Rune'), row('Iron Rune')), false);
});
