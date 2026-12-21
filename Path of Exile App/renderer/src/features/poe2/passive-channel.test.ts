import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../public/poe2/' + path, import.meta.url), 'utf8'));
const tree = read('tree/tree.json');
const skills = read('skills/data.json');
const flameblast = 'Metadata/Items/Gems/SkillGemFlameblast';
const fireball = 'Metadata/Items/Gem/SkillGemFireball';
const build = (skillId: string, supports: string[] = []) => ({
  tree: { allocatedNodeIds: ['2653'] },
  poe2Skills: [{ skillId, selected: true, level: 1, supports }],
});

test('channel damage passive applies only to the selected channel skill', () => {
  const channel = adaptPoe2Build(build(flameblast), { tree, skills });
  const ordinary = adaptPoe2Build(build(fireball), { tree, skills });
  const source = (input: typeof channel) => input.sources.find(row => row.id === 'passive:2653')!;
  const damage = source(channel).modifiers.filter(modifier => modifier.stat === 'damage');
  assert.equal(damage.length, 1);
  assert.deepEqual([damage[0]!.kind, damage[0]!.value], ['INC', 8]);
  assert.equal(source(ordinary).modifiers.some(modifier => modifier.stat === 'damage'), false);
});

test('a spell with unresolved support context does not assume triggered status', () => {
  const triggerTree = { nodes: { p: { id: 'p', stats: ['Triggered Spells deal 20% increased Spell Damage'] } } };
  const input = adaptPoe2Build({ ...build(flameblast, ['unknown-support']),
    tree: { allocatedNodeIds: ['p'] } }, { tree: triggerTree, skills });
  const passive = input.sources.find(row => row.id === 'passive:p')!;
  assert.equal(passive.modifiers.some(modifier => modifier.stat === 'spellDamage'), false);
  assert.ok(passive.unsupported?.length || passive.unsupportedIssues?.length);
});
