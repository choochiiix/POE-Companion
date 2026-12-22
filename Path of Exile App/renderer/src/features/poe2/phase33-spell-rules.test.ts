import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedBaseFireballExplosion, reviewedReapSweep, reviewedUninfusedArc, reviewedBoneBlastRune } from './phase33-spell-rules.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const skill = catalog.gems.find((gem: { name: string }) => gem.name === 'Fireball').skillDefinitions[0];

test('Fireball base explosion is one impact at pinned levels', () => {
  const explosion = skill.statSets[1];
  for (const level of [1, 10, 20, 40]) {
    const source = explosion.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(reviewedBaseFireballExplosion(skill, explosion, source), true);
    assert.equal(reviewedBaseFireballExplosion(skill, skill.statSets[0], source), false);
    assert.equal(reviewedBaseFireballExplosion(skill, skill.statSets[2], source), false);
  }
});

test('unrecognized flags and missing source rows reject the rule', () => {
  const explosion = skill.statSets[1];
  const source = explosion.levels[0];
  assert.equal(reviewedBaseFireballExplosion({ ...skill, types: [...skill.types, 'Channel'] }, explosion, source), false);
  assert.equal(reviewedBaseFireballExplosion(skill, explosion, { level: 999 }), false);
  assert.equal(reviewedBaseFireballExplosion({ ...skill, description: '' }, explosion, source), false);
});

test('Reap duration belongs to weakness and culling follows the sweep', () => {
  const reap = catalog.gems.find((gem: { name: string }) => gem.name === 'Reap').skillDefinitions[0];
  const set = reap.statSets[0];
  for (const level of [1, 10, 20]) {
    const source = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(reviewedReapSweep(reap, set, source), true);
  }
  assert.equal(reviewedReapSweep({ ...reap, types: [...reap.types, 'Channel'] }, set, set.levels[0]), false);
  assert.equal(reviewedReapSweep(reap, { ...set, staticLines: [] }, set.levels[0]), false);
});

test('Arc first strike accepts only the pinned uninfused source profile', () => {
  const arc = catalog.gems.find((gem: { name: string }) => gem.name === 'Arc').skillDefinitions[0];
  const set = arc.statSets[0];
  for (const level of [1, 10, 20]) {
    assert.equal(reviewedUninfusedArc(arc, set, set.levels[level - 1]), true);
  }
  assert.equal(reviewedUninfusedArc({ ...arc, types: [...arc.types, 'Duration'] }, set, set.levels[0]), false);
  assert.equal(reviewedUninfusedArc(arc, set, { level: 1000 }), false);
});

test('Bone Blast has one delayed rune detonation per cast', () => {
  const bone = catalog.gems.find((gem: { name: string }) => gem.name === 'Bone Blast').skillDefinitions[0];
  const set = bone.statSets[0];
  for (const level of [1, 10, 20])
    assert.equal(reviewedBoneBlastRune(bone, set, set.levels[level - 1]), true);
  assert.equal(reviewedBoneBlastRune({ ...bone, types: [...bone.types, 'Limit'] }, set, set.levels[0]), false);
  assert.equal(reviewedBoneBlastRune(bone, { ...set, staticLines: [] }, set.levels[0]), false);
});
