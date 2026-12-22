import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { activeHitPrerequisite } from './phase33-active-prerequisites.ts';

test('source-described targeting and variant prerequisites remain unknown without context', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const power = gems.find((gem: { name: string }) => gem.name === 'Power Siphon');
  assert.match(power.description, /can only target enemies in culling range/i);
  assert.ok(activeHitPrerequisite('power_siphon', 'PowerSiphonPlayer'));
  assert.ok(activeHitPrerequisite('power_siphon', 'PowerSiphonPlayer', { targetInCullingRange: false }));
  assert.equal(activeHitPrerequisite('power_siphon', 'PowerSiphonPlayer', { targetInCullingRange: true }), undefined);
  assert.ok(activeHitPrerequisite('comet', 'CometFireInfusionPlayer'));
  assert.equal(activeHitPrerequisite('comet', 'CometFireInfusionPlayer', { fireInfusion: true }), undefined);
  assert.ok(activeHitPrerequisite('ice_nova', 'IceNovaPlayerOnFrostbolt'));
  assert.ok(activeHitPrerequisite('ice_nova', 'IceNovaPlayer'));
});

test('Comet requires the selected infusion state, including the base variant', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const comet = gems.find((gem: { name: string }) => gem.name === 'Comet').skillDefinitions[0];
  assert.deepEqual(comet.statSets.map((set: { id: string }) => set.id), ['CometPlayer','CometFireInfusionPlayer']);
  assert.match(comet.description, /Consumes a Fire Infusion/);
  assert.ok(activeHitPrerequisite('comet', 'CometPlayer'));
  assert.equal(activeHitPrerequisite('comet', 'CometPlayer', { fireInfusion: false }), undefined);
  assert.ok(activeHitPrerequisite('comet', 'CometPlayer', { fireInfusion: true }));
  assert.ok(activeHitPrerequisite('comet', 'CometFireInfusionPlayer', { fireInfusion: false }));
});

test('Ice Nova requires the selected origin and infusion; combinations without a source set stay unresolved', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const nova = gems.find((gem: { name: string }) => gem.name === 'Ice Nova').skillDefinitions[0];
  assert.deepEqual(nova.statSets.map((set: { id: string }) => set.id),
    ['IceNovaPlayer','IceNovaPlayerOnFrostbolt','IceNovaColdInfusedPlayer']);
  assert.match(nova.description, /near a Frostbolt Projectile/);
  assert.match(nova.description, /Consumes a Cold Infusion/);
  const check = (id: string, coldInfusion?: boolean, nearFrostbolt?: boolean) =>
    activeHitPrerequisite('ice_nova', id, { coldInfusion, nearFrostbolt });
  assert.equal(check('IceNovaPlayer', false, false), undefined);
  assert.equal(check('IceNovaPlayerOnFrostbolt', false, true), undefined);
  assert.equal(check('IceNovaColdInfusedPlayer', true, false), undefined);
  assert.ok(check('IceNovaPlayer', undefined, false));
  assert.ok(check('IceNovaPlayerOnFrostbolt', true, true));
  assert.ok(check('IceNovaColdInfusedPlayer', true, true));
});
