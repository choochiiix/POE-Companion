import assert from 'node:assert/strict';
import test from 'node:test';
import { targetGemPlan } from './gems-model.ts';
import type { SkillGem } from '../skills-types.ts';

function gem(id: string, kind: 'active' | 'support'): SkillGem {
  return {
    id, name: id, kind, gemType: kind, itemClass: 'Skill Gem', releaseState: 'released', selectable: true,
    tags: [], tagLabels: [], description: '', grantIds: [], requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 },
    weaponTypes: [], maxLevel: kind === 'support' ? 1 : 40, maxQuality: kind === 'support' ? 0 : 20,
    qualityApplicable: kind === 'active', skillDefinitions: [], recommendedSupportIds: [],
  };
}
const gems = [gem('Fireball','active'), gem('Fast','support'), gem('Curse','active')];
const group = (groupId: string, level: number, quality: number, weaponSet = 1, supports: string[] = []) =>
  ({ groupId, skillId: 'Fireball', level, quality, weaponSet, name: groupId, supports });

test('target allocates each copy once, prefers exact placement and identifies additional support copies', () => {
  const current = [group('A', 10, 0, 1, ['Fast']), group('B', 20, 5, 2)];
  const target = [group('A', 20, 5, 1, ['Fast']), group('B', 15, 10, 2, ['Fast'])];
  const plan = targetGemPlan(current, target, gems, []);
  const a = plan.rows.find(row => row.target.group === 'A' && row.target.role === 'main')!;
  const b = plan.rows.find(row => row.target.group === 'B' && row.target.role === 'main')!;
  assert.equal(a.action, 'move');
  assert.equal(a.current?.group, 'B');
  assert.equal(b.action, 'upgrade');
  assert.equal(b.current?.group, 'A');
  const supports = plan.rows.filter(row => row.target.role === 'support');
  assert.equal(supports[0].action, 'ready');
  assert.equal(supports[1].action, 'acquire');
});

test('unknown embedded skill configuration stays unspecified and source caps are respected', () => {
  const target = [
    { ...group('A', 41, 0), socketedSkillIds: ['Curse'] },
    { ...group('B', 20, 0), skillId: 'Missing' },
  ];
  const plan = targetGemPlan([], target, gems, []);
  assert.equal(plan.rows[0].action, 'review');
  assert.equal(plan.rows[1].target.role, 'socketed');
  assert.equal(plan.rows[1].target.level, undefined);
  assert.equal(plan.rows[1].action, 'acquire');
  assert.equal(plan.rows[2].action, 'review');
});
