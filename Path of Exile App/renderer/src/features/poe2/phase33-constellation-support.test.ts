import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveConstellationSupport as resolve } from './phase33-constellation-support.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const lines = gems.find((g: { name: string }) => g.name === "Uhtred's Constellation")
  .skillDefinitions[0].statSets[0].staticLines;
test('pinned Constellation separates cooldown timing and distinct-skill hit scaling', () => {
  assert.deepEqual(resolve(lines[0], 'u', { nonInstantCooldownSkill: true }), { kind: 'cooldownUses', additionalUses: 2 });
  assert.equal(resolve(lines[0], 'u', {}), undefined);
  assert.deepEqual(resolve(lines[1], 'u', {}), { kind: 'cooldownRecovery', factor: 0.5 });
  assert.deepEqual(resolve(lines[2], 'u', { playerHit: true, distinctCooldownSkillsInPast8Seconds: 3 }),
    { kind: 'hit', modifiers: [{ id: 'u', stat: 'damage', kind: 'MORE', value: 24 }] });
  assert.equal(resolve(lines[2], 'u', { playerHit: true }), undefined);
  assert.equal(resolve(lines[2], 'u', { playerHit: true, distinctCooldownSkillsInPast8Seconds: -1 }), undefined);
  assert.equal(resolve({ ...lines[2], text: lines[2].text + ' always' }, 'u',
    { playerHit: true, distinctCooldownSkillsInPast8Seconds: 3 }), undefined);
});
test('Bunkerbuster is a source-compatible non-instant cooldown hit witness', () => {
  const skills = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const active = skills.gems.find((g: { name: string }) => g.name === 'Bunkerbuster');
  const support = skills.gems.find((g: { name: string }) => g.name === "Uhtred's Constellation");
  const grant = active.skillDefinitions[0];
  assert.ok(grant.manuallyCasted && grant.types.includes('Hit') && grant.types.includes('Cooldown'));
  assert.equal(grant.types.includes('Instant'), false);
  const result = resolveGroupSupports(active, grant.id, [{ instanceId: support.id, gem: support, level: 1, quality: 0 }], skills.skillTypes);
  assert.equal(result.state, 'eligible');
  assert.deepEqual(result.activeInstanceIds, [support.id]);
});
