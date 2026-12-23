import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevelingGuide, escapeGuideHtml, guideStages, levelingGuideHtml, levelingGuideMarkdown } from './progression-guide.ts';
import { progressionPlan, type ProgressionMilestone } from './progression.ts';
import type { SkillGem } from '../skills-types.ts';
import type { Poe2TreeData } from '../tree-types.ts';

const snapshot = (id: string, level: number, additions: Record<string, unknown> = {}): ProgressionMilestone => ({ id, name: id, level, notes: '', done: [], build: { level, className: 'Warrior', equipment: {}, weaponSets: {}, poe2Skills: [], tree: { className: 'Warrior', ascendancy: 'None', allocatedNodeIds: ['1'], nodeWeaponSets: {}, attributeSelections: {}, variantSelections: {}, masterySelections: {} }, ...additions } });

test('guide scope preserves saved order and previous snapshot context for an isolated stage', () => {
  const a = snapshot('Start', 15);
  const b = snapshot('Act 2', 10, { equipment: { helmet: { id: 'helm', name: 'New helmet', requirements: { level: 15 } } } });
  const c = snapshot('Act 3', 40);
  const plan = progressionPlan([a, b, c]);
  assert.deepEqual(guideStages(plan, 'through', 1).map(stage => stage.milestone.name), ['Start', 'Act 2']);
  assert.deepEqual(guideStages(plan, 'remaining', 1).map(stage => stage.milestone.name), ['Act 2', 'Act 3']);
  assert.deepEqual(guideStages(plan, 'selected', -1), []);
  const guide = createLevelingGuide({ name: 'Route', notes: '', milestones: [a, b, c], scope: 'selected', selectedIndex: 1 });
  assert.equal(guide.stages.length, 1);
  assert.equal(guide.stages[0].number, 2);
  assert.ok(guide.stages[0].sections.some(section => section.title === 'Equipment changes from Start' && section.rows.some(row => row.detail.includes('Empty → New helmet'))));
  assert.ok(guide.stages[0].warnings.some(warning => warning.includes('preceding saved milestone')));
  assert.ok(guide.stages[0].warnings.some(warning => warning.includes('above the target')));
});

test('guide resolves names from local catalog and records unresolved campaign states without inventing acts', () => {
  const first = snapshot('Stage A', 20, { poe2Skills: [{ groupId: 'g', skillId: 'skill-id', supports: ['support-id'], level: 1, weaponSet: 1 }], equipment: { helmet: { id: 'helm' } }, calculation: { campaignRewards: { 'act1.beira.cold-resistance': 'present' } } });
  const index = {
    gems: new Map<string, SkillGem>([['skill-id', { name: 'Local active', skillDefinitions: [] } as unknown as SkillGem], ['support-id', { name: 'Local support', skillDefinitions: [] } as unknown as SkillGem]]),
    items: new Map([['helm', { id: 'helm', name: 'Local helm' }]]),
    tree: { nodes: { '1': { name: 'Local passive' } }, classNodeOverrides: {} } as unknown as Poe2TreeData,
  };
  const guide = createLevelingGuide({ name: 'Route', notes: '', milestones: [first], scope: 'all', selectedIndex: 0, index });
  const md = levelingGuideMarkdown(guide);
  assert.match(md, /Local active/);
  assert.match(md, /Local support/);
  assert.match(md, /Local helm/);
  assert.match(md, /Local passive/);
  assert.match(md, /Beira: \+10% Cold Resistance/);
  assert.match(md, /King in the Mists: unknown/);
  assert.match(md, /do not establish which act/);
});

test('HTML guide is standalone, script-free, printable and escapes all saved content', () => {
  const hostile = '<script>alert(1)</script><img src=x onerror=alert(2)>';
  const stage = { ...snapshot(hostile, 3), notes: hostile };
  const guide = createLevelingGuide({ name: hostile, notes: hostile, milestones: [stage], scope: 'all', selectedIndex: 0 });
  const html = levelingGuideHtml(guide);
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /@media print/);
  assert.match(html, /href="#stage-1"/);
  assert.ok(html.includes(escapeGuideHtml(hostile)));
  assert.doesNotMatch(html, /<script|<img|onerror="/i);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(levelingGuideMarkdown(guide), /<script|<img/i);
});
