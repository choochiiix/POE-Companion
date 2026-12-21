import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapKeystoneOverrides } from '../poe2/keystone-overrides.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const modifiers = (tree.nodes['56349'].stats as string[]).flatMap(line => line.split('\n'))
  .flatMap((line, index) => mapKeystoneOverrides(line, String(index)) ?? []);
const campaignRewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;

test('Chaos Inoculation overrides life and prevents chaos damage without altering resistance', () => {
  assert.deepEqual(modifiers.map(m => m.stat), ['maximumLifeOverride', 'chaosDamageImmunity', 'bleedingImmunity']);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { life: 1000 }, resistances: { chaos: -50, fire: 20 }, campaignRewards,
    incomingHit: { damage: { chaos: 100, fire: 100 } },
    sources: [{ id: 'ci', kind: 'passive', modifiers },
      { id: 'life', kind: 'passive', modifiers: [
        { id: 'flat', stat: 'life', kind: 'BASE', value: 500 },
        { id: 'inc', stat: 'life', kind: 'INC', value: 100 },
      ] }] });
  assert.equal(result.resources.life.value, 1);
  assert.equal(result.resistances.chaos.effective, -50);
  assert.equal(result.incomingHit?.byType.chaos.afterDefences, 0);
  assert.equal(result.incomingHit?.afterDefences, 80);
});

test('irrelevant unknown life and chaos resistance do not invalidate overridden results', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    incomingHit: { damage: { chaos: 100 } }, sources: [
      { id: 'ci', kind: 'passive', modifiers },
      { id: 'unknown', kind: 'passive', modifiers: [], unsupportedIssues: [
        { effect: 'Unknown life', domains: ['life'] },
        { effect: 'Unknown chaos resistance', domains: ['chaosResistance'] },
      ] },
    ] });
  assert.equal(result.resources.life.value, 1);
  assert.equal(result.validity['resources.life']?.status, 'verified');
  assert.equal(result.validity['incomingHit.afterDefences']?.status, 'verified');
  assert.equal(result.validity['resistances.chaos']?.status, 'unsupported');
  assert.equal(mapKeystoneOverrides('Maximum Life is 1 while moving', 'bad'), undefined);
});
