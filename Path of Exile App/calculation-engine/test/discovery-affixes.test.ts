import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  attributeAffixRules,
  affixCompatibilityFact,
  buildAffixPoolIndex,
  checkAffixEligibility,
} from '../poe2/discovery/affixes.ts';
import type { Clause, Entity, RuleSpec } from '../poe2/discovery/types.ts';

const items = JSON.parse(
  readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'),
) as {
  bases: Record<string, any>[];
  mods: Record<string, any>[];
};
const sourceBase = items.bases.find((base) => base.name === 'Shortsword');
const sourceBow = items.bases.find((base) => base.name === 'Crude Bow');
const sourceStrength = items.mods.find((mod) => mod.id === 'Strength1');
assert.ok(sourceBase && sourceBow && sourceStrength, 'pinned source fixtures exist');

const clause: Clause = {
  id: 'Strength1',
  text: '+(5-8) to Strength',
  original: '+(5-8) to Strength',
  refs: ['Strength1'],
  stats: { additional_strength: 5 },
  statIds: ['additional_strength'],
  ranges: [[5, 8]],
};
const baseEntity = (row: Record<string, any>): Entity => ({
  id: `base:${row.id}`,
  rawId: row.id,
  kind: 'base',
  name: row.name,
  artifact: 'items/items.json',
  revision: 'test',
  clauses: [],
  tags: row.tags.map((tag: string) => tag.replaceAll('_', ' ')),
  sourceTags: row.tags,
  modPoolLinks: row.modPoolLinks,
});
const affixEntity: Entity = {
  id: 'affix:Strength1',
  rawId: 'Strength1',
  kind: 'affix',
  name: sourceStrength.name,
  artifact: 'items/items.json',
  revision: 'test',
  clauses: [clause],
  affixType: sourceStrength.affixType,
  spawnWeights: sourceStrength.spawnWeights,
};

test('binds an exact affix to base pool links, spawn weights, and item-level requirements', () => {
  const item = baseEntity(sourceBase);
  const bow = baseEntity(sourceBow);
  const index = buildAffixPoolIndex([item, bow, affixEntity]);
  const sourceLink = sourceBase.modPoolLinks.find(
    (link: Record<string, unknown>) => link.id === 'Strength1',
  );
  assert.ok(sourceLink);
  assert.equal(
    index.linksByBaseId.get(sourceBase.id)?.get('Strength1'),
    sourceLink,
    'the index retains the source link by reference',
  );
  assert.equal(checkAffixEligibility(index, sourceBase.id, 'Strength1', 1).status, 'eligible');
  assert.equal(
    checkAffixEligibility(index, sourceBase.id, 'Strength1').status,
    'item-level-unverified',
  );
  assert.equal(
    checkAffixEligibility(index, sourceBase.id, 'Strength1', 0).status,
    'item-level-too-low',
  );
  assert.equal(
    checkAffixEligibility(index, sourceBase.id, 'Strength1', 1.5).status,
    'invalid-item-level',
  );
  assert.equal(
    checkAffixEligibility(index, sourceBow.id, 'Strength1', 80).status,
    'not-in-base-pool',
  );
  assert.equal(
    checkAffixEligibility(index, 'missing-base', 'Strength1', 80).status,
    'unknown-base',
  );
  assert.equal(
    checkAffixEligibility(index, sourceBase.id, 'missing-affix', 80).status,
    'unknown-affix',
  );
});

test('maps the exact attribute stat ID and range as a conditional candidate contribution', () => {
  const mapped: Array<{ clause: Clause; spec: RuleSpec }> = [];
  attributeAffixRules(affixEntity, (mappedClause, spec) =>
    mapped.push({ clause: mappedClause, spec }),
  );
  assert.equal(mapped.length, 1);
  const result = mapped[0]!;
  assert.equal(result.spec.gives, 'attribute:strength');
  assert.deepEqual(result.spec.needs, [affixCompatibilityFact('Strength1')]);
  assert.equal(result.spec.mapping, 'structured');
  assert.deepEqual(result.clause.ranges, [[5, 8]]);
  assert.ok(result.spec.summary.includes('5–8 Strength'));
  assert.ok(result.spec.gaps?.some((gap) => gap.includes('not an existing affix roll')));
});

test('does not promote text-only or wrong-stat matches into attribute rules', () => {
  const altered: Entity = { ...affixEntity, clauses: [{ ...clause, statIds: [], stats: {} }] };
  const wrongId: Entity = {
    ...affixEntity,
    clauses: [{ ...clause, statIds: ['additional_dexterity'], stats: { additional_dexterity: 5 } }],
  };
  const ambiguousRange: Entity = {
    ...affixEntity,
    clauses: [
      {
        ...clause,
        statIds: ['additional_strength', 'additional_dexterity'],
        stats: { additional_strength: 5, additional_dexterity: 5 },
        ranges: [
          [5, 8],
          [5, 8],
        ],
      },
    ],
  };
  for (const candidate of [altered, wrongId, ambiguousRange]) {
    let count = 0;
    attributeAffixRules(candidate, () => count++);
    assert.equal(count, 0);
  }
});
