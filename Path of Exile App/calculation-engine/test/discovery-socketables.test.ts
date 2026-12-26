import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { socketableRules } from '../poe2/discovery/socketables.ts';
import type { Clause, Entity, RuleSpec } from '../poe2/discovery/types.ts';

const augments = JSON.parse(
  readFileSync(new URL('../../renderer/public/poe2/augments/index.json', import.meta.url), 'utf8'),
) as { entries: Record<string, any>[] };
const items = JSON.parse(
  readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'),
) as { mods: Record<string, any>[] };

function augment(id: string, type: string, line: string, bonded = false): Entity {
  const source = augments.entries.find((row) => row.id === id);
  assert.ok(source, `pinned augment source ${id} exists`);
  const clause: Clause = {
    id: `${id}:fixture`,
    text: line,
    original: line,
    refs: [id],
    stats: {},
    statIds: [],
    definition: `${bonded ? 'bonded' : 'effect'}:${type}`,
  };
  return {
    id: `augment:${id}`,
    rawId: id,
    kind: 'augment',
    name: source.name,
    artifact: 'augments/index.json',
    revision: 'fixture',
    clauses: [clause],
  };
}

function affix(id: string, text: string, statId: string, min: number, max: number): Entity {
  const source = items.mods.find((row) => row.id === id);
  assert.ok(source, `pinned affix source ${id} exists`);
  const clause: Clause = {
    id,
    text,
    original: text,
    refs: [id],
    stats: { [statId]: min },
    statIds: [statId],
    ranges: [[min, max]],
  };
  return {
    id: `affix:${id}`,
    rawId: id,
    kind: 'affix',
    name: source.name,
    artifact: 'items/items.json#mods',
    revision: 'fixture',
    clauses: [clause],
  };
}

function mapped(entity: Entity): Array<{ clause: Clause; spec: RuleSpec }> {
  const result: Array<{ clause: Clause; spec: RuleSpec }> = [];
  socketableRules(entity, (clause, spec) => result.push({ clause, spec }));
  return result;
}

test('keeps per-Rune random-element gain conditional on actual equipped socket count', () => {
  const source = augment(
    'Metadata/Items/SoulCores/EmergentPossibility',
    'Gloves',
    'Gain 1% of Damage as Extra Damage of a random Element per\nRune Socketed in Equipped Items',
  );
  const result = mapped(source);
  assert.equal(result.length, 1);
  assert.equal(result[0]!.spec.gives, 'damage:extra-random-element');
  assert.deepEqual(result[0]!.spec.threshold, { key: 'augment:socketed-rune', min: 1 });
  assert.equal(result[0]!.spec.mapping, 'partial');
  assert.ok(result[0]!.spec.gaps?.some((gap) => gap.includes('random element')));
  assert.equal(
    mapped(augment(source.rawId, 'Body Armour', source.clauses[0]!.text)).length,
    0,
    'wrong target does not map',
  );
  const bonded = mapped(augment(source.rawId, 'Gloves', '20% increased Elemental Damage', true));
  assert.equal(bonded.length, 1, 'the bonded line is separately recognized');
  assert.equal(bonded[0]!.spec.gives, 'damage:elemental-increased');
});

test('maps socket destruction as a same-item socket tradeoff', () => {
  const source = augment(
    'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket',
    'Gloves',
    'Destroys all Augment Sockets on the item to create a Jewel Socket',
  );
  const result = mapped(source);
  assert.equal(result.length, 2);
  assert.equal(result[1]!.spec.gives, 'jewel:access');
  assert.deepEqual(result[1]!.spec.needs, ['item:gloves:jewel-socket']);
  assert.equal(result[0]!.spec.gives, 'item:gloves:jewel-socket');
  assert.deepEqual(result[0]!.spec.forbids, ['item:gloves:augment-sockets']);
  assert.ok(result[0]!.spec.gaps?.some((gap) => gap.includes('same concrete Gloves item')));
});

test('maps exact jewel ailment stats with eligibility, roll, and socket prerequisites', () => {
  const magnitude = mapped(
    affix(
      'JewelAilmentEffect',
      '(8-12)% increased Magnitude of Ailments you inflict',
      'ailment_effect_+%',
      8,
      12,
    ),
  )[0]!;
  assert.equal(magnitude.spec.gives, 'ailment:magnitude');
  assert.deepEqual(magnitude.spec.needs, [
    'affix:compatible-item:JewelAilmentEffect',
    'affix:rolled:JewelAilmentEffect',
    'jewel:socketed:JewelAilmentEffect',
    'jewel:access',
  ]);
  assert.deepEqual(magnitude.clause.ranges, [[8, 12]]);

  const threshold = mapped(
    affix(
      'JewelAilmentThresholdfromEnergyShield',
      'Add (8-12)% of maximum Energy Shield to your Ailment Threshold',
      'add_%_maximum_energy_shield_to_ailment_threshold',
      8,
      12,
    ),
  )[0]!;
  assert.equal(threshold.spec.gives, 'defence:ailment-threshold');
  assert.ok(threshold.spec.needs?.includes('defence:maximum-energy-shield'));

  assert.equal(
    mapped(
      affix(
        'JewelAilmentEffect',
        '(8-12)% increased Magnitude of Ailments you inflict',
        'wrong_stat',
        8,
        12,
      ),
    ).length,
    0,
  );
  const wrongRange = affix(
    'JewelAilmentEffect',
    '(8-12)% increased Magnitude of Ailments you inflict',
    'ailment_effect_+%',
    8,
    12,
  );
  wrongRange.clauses[0]!.ranges = [[8, 13]];
  assert.equal(mapped(wrongRange).length, 0, 'wrong range is rejected');
});

test('maps Carved Majesty Spirit scaling only with a socketed Idol count', () => {
  const source = augment(
    'Metadata/Items/SoulCores/CarvedMajesty',
    'Body Armour',
    '+3 to Spirit per Idol socketed in your Equipment',
  );
  const result = mapped(source);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0]!.spec.threshold, { key: 'augment:socketed-idol', min: 1 });
  assert.equal(result[0]!.spec.gives, 'resource:spirit');
});

test('does not infer anoint mechanics from Raven-Touched label-only evidence', () => {
  const source = augments.entries.find(
    (row) => row.id === 'Metadata/Items/SoulCores/AugmentAnoint',
  );
  assert.ok(source);
  assert.equal(mapped(augment(source.id, 'Helmet', 'Raven-Touched')).length, 0);
});
