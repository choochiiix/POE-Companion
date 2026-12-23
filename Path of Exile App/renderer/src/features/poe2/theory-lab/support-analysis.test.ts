import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { analyzeSupports } from './support-analysis.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillSupportRules } from '../skills-types.ts';

function support(id: string, rule: Partial<SkillSupportRules>, text = ''): SkillRecord {
  return { id, name: id, kind: 'support', grantIds: [id], skillDefinitions: [{ id, primary: true,
    supportRules: { allowedTypes: null, excludedTypes: null, addedTypes: null, supportsGemsOnly: false, ...rule },
    statSets: [{ staticLines: text ? [{ text }] : [], qualityLines: [], levels: [] }] }] } as unknown as SkillRecord;
}
const skill = { id: 'active', name: 'active', kind: 'active', itemClass: 'Skill Gem', grantIds: ['active'], recommendedSupportIds: ['adds-area'],
  skillDefinitions: [{ id: 'main', displayName: 'Main', primary: true, types: ['Spell'], statSets: [{ id: 'main-set' }] }] } as unknown as SkillRecord;
const adds = support('adds-area', { allowedTypes: ['Spell'], addedTypes: ['Area'] });
const requires = support('needs-area', { allowedTypes: ['Area'] }, '20% increased Area Damage');
const excludes = support('no-area', { allowedTypes: ['Spell'], excludedTypes: ['Area'] });
const types = ['Spell', 'Area'];

test('source-backed added types enable new support and recheck existing exclusions', () => {
  const rows = analyzeSupports(skill, [adds, requires, excludes], types, ['adds-area']);
  assert.equal(rows[0].state, 'eligible');
  assert.equal(rows[0].recommended, true);
  assert.equal(rows[1].state, 'eligible');
  assert.deepEqual(rows[1].goals, ['clear','damage']);
  assert.equal(rows[2].state, 'ineligible');
  const reverse = analyzeSupports(skill, [adds, requires, excludes], types, ['no-area']);
  assert.equal(reverse[0].state, 'ineligible');
});

test('disabled or unverified linked support cannot contribute its source-added types', () => {
  const disabled = analyzeSupports(skill, [adds, requires], types, ['adds-area'], { supportMetadata: { 'adds-area': { enabled: false } } });
  assert.equal(disabled[0].disabled, true);
  assert.equal(disabled[1].state, 'ineligible');
  const unknown = analyzeSupports(skill, [adds, requires], types, ['adds-area'], { supportMetadata: { 'adds-area': { verified: false } } });
  assert.equal(unknown[1].state, 'unverified');
  assert.equal(analyzeSupports(skill, [requires], types, ['unknown'])[0].state, 'unverified');
});

test('a support cannot establish its own prerequisite and missing selected part stays unknown', () => {
  const circular = support('circular', { allowedTypes: ['Area'], addedTypes: ['Area'] });
  assert.equal(analyzeSupports(skill, [circular], types, [])[0].state, 'ineligible');
  assert.equal(analyzeSupports(skill, [adds], types, [], { skillPart: 2 })[0].state, 'unverified');
});
