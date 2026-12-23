import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AUGMENT_INFLUENCE_RULES, AUGMENT_INFLUENCE_AUDIT } from '../poe2/augment-influence-rules.ts';
import { augmentInfluencePool } from '../poe2/augment-influence.ts';

const raw = new URL('../../data-sources/poe2/items/raw/base_items.json', import.meta.url);
const bases: Record<string, { item_class: string; tags: string[] }> = JSON.parse(await readFile(raw, 'utf8'));
const witnessUrl = new URL('../poe2/augment-influence-witnesses.generated.json', import.meta.url);
const witnesses: { baseModWitnesses: Record<string, Record<string, string[]>> } = JSON.parse(await readFile(witnessUrl, 'utf8'));
const expected = new Map<string, readonly [number, number, number]>([
  ['chronomancy', [17,192,3264]], ['soul', [21,370,4300]], ['berserking', [30,260,7800]],
  ['marksman', [28,203,5684]], ['decay', [23,203,4669]], ['destruction', [7,507,3155]],
]);

test('all six influence identities have complete target base witnesses and runtime pools', () => {
  let totalPairs = 0;
  for (const rule of AUGMENT_INFLUENCE_RULES) {
    const [count, baseCount, pairCount] = expected.get(rule.tag)!;
    assert.equal(rule.positiveCount, count, rule.tag);
    const baseWitnesses = witnesses.baseModWitnesses[rule.tag]!;
    assert.equal(Object.keys(baseWitnesses).length, baseCount, rule.tag);
    assert.equal(Object.values(baseWitnesses).reduce((n, ids) => n + ids.length, 0), pairCount, rule.tag);
    totalPairs += pairCount;
    for (const [baseId, ids] of Object.entries(baseWitnesses)) {
      const base = bases[baseId]!;
      const result = augmentInfluencePool(baseId, base.item_class, base.tags, [rule.id]);
      assert.equal(result.ok, true, `${rule.tag}/${baseId}`);
      if (result.ok) assert.deepEqual(result.pool.mods.map(mod => mod.id).sort(), [...ids].sort(), `${rule.tag}/${baseId}`);
    }
  }
  assert.equal(totalPairs, 28872);
});

test('first matching raw spawn weight preserves base-local exclusions', () => {
  const rule = AUGMENT_INFLUENCE_RULES.find(row => row.tag === 'soul')!;
  const soulWitnesses = witnesses.baseModWitnesses.soul!;
  const ids = Object.keys(soulWitnesses);
  const restricted = ids.map(id => ({ id, count: soulWitnesses[id]!.length })).sort((a,b) => a.count-b.count)[0]!;
  assert.ok(restricted.count < rule.positiveCount);
  const base = bases[restricted.id]!;
  const result = augmentInfluencePool(restricted.id, base.item_class, base.tags, [rule.id]);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.pool.mods.length, restricted.count);
});

test('Destruction zero-weight rows, levels, wrong classes, unknown IDs and absent targets are handled', () => {
  const destruction = AUGMENT_INFLUENCE_RULES.find(row => row.tag === 'destruction')!;
  assert.equal(destruction.zeroCount, 2);
  const baseId = Object.keys(witnesses.baseModWitnesses.destruction!)[0]!;
  const base = bases[baseId]!;
  const levelData = augmentInfluencePool(baseId, base.item_class, base.tags, [destruction.id]);
  assert.equal(levelData.ok, true);
  if (levelData.ok) assert.ok(levelData.pool.mods.every(mod => mod.requiredLevel === 65 && mod.minimumItemLevel === 65));
  assert.equal(augmentInfluencePool(baseId, 'Body Armour', base.tags, [destruction.id]).ok, false);
  assert.equal(augmentInfluencePool(baseId, base.item_class, base.tags, ['not-an-augment']).ok, false);
  assert.equal(augmentInfluencePool('missing-base', 'Body Armour', base.tags, [destruction.id]).ok, false);
  assert.equal(augmentInfluencePool(baseId, base.item_class, base.tags, []).ok, false);
});

test('glove influence tags may combine while shared modifier groups remain explicit', () => {
  const marksman = AUGMENT_INFLUENCE_RULES.find(row => row.tag === 'marksman')!;
  const decay = AUGMENT_INFLUENCE_RULES.find(row => row.tag === 'decay')!;
  const baseMap = witnesses.baseModWitnesses.marksman!;
  const base = bases[Object.keys(baseMap)[0]!]!;
  const baseId = Object.keys(baseMap)[0]!;
  const result = augmentInfluencePool(baseId, base.item_class, base.tags, [marksman.id, decay.id]);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.ok(result.pool.mods.some(mod => mod.groups.includes('CurseEffectiveness')));
    assert.ok(result.pool.byGroup.CurseEffectiveness!.length > 1);
  }
  assert.equal(augmentInfluencePool(baseId, base.item_class, base.tags, [marksman.id, marksman.id]).ok, false);
});

test('generated pinned mod-level audit has no missing records or disagreements', () => {
  assert.equal(AUGMENT_INFLUENCE_AUDIT.modByBaseLevelAudit.missing, 0);
  assert.equal(AUGMENT_INFLUENCE_AUDIT.modByBaseLevelAudit.differences, 0);
  assert.ok(AUGMENT_INFLUENCE_AUDIT.modByBaseLevelAudit.links > 0);
  for (const rule of AUGMENT_INFLUENCE_RULES) for (const candidate of rule.candidates) {
    assert.equal(candidate.domain, 'item');
    assert.ok(candidate.name);
    assert.ok(candidate.type);
    assert.ok(candidate.generationType === 'prefix' || candidate.generationType === 'suffix');
    assert.ok(Array.isArray(candidate.implicitTags) && Array.isArray(candidate.addsTags));
    assert.ok(Array.isArray(candidate.stats) && Array.isArray(candidate.spawnWeights));
  }
});
