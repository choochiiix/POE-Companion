import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';

const campaignRewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;

test('fire resistance uncertainty propagates through resistance conversion', () => {
  const input = {
    version: 1 as const, ruleset: poe2Rules.id, pools: {}, campaignRewards,
    incomingHit: { damage: { cold: 100 } },
    sources: [
      { id: 'fire', kind: 'equipment' as const, modifiers: [], unsupportedIssues: [
        { effect: 'Fire Resistance while a Totem is present', domains: ['fireResistance' as const] },
      ] },
    ],
  };
  const without = calculatePoe2(input);
  assert.equal(without.validity['resistances.cold']?.status, 'verified');
  assert.equal(without.validity['incomingHit.afterDefences']?.status, 'verified');
  const withConversion = calculatePoe2({ ...input, sources: [...input.sources, {
    id: 'conversion', kind: 'passive', modifiers: [
      { id: 'conversion', stat: 'fireResistanceGrantsColdLightningHalf', kind: 'BASE', value: 1 },
    ],
  }] });
  for (const id of ['resistances.fire', 'resistances.cold', 'resistances.lightning', 'incomingHit.afterDefences']) {
    assert.equal(withConversion.validity[id]?.status, 'unsupported', id);
  }
  assert.equal(withConversion.validity['resistances.chaos']?.status, 'verified');
});

test('unknown fire campaign rewards propagate through resistance conversion', () => {
  const rewards = { ...campaignRewards };
  delete rewards['act3.blackjaw.fire-resistance'];
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {}, campaignRewards: rewards,
    incomingHit: { damage: { lightning: 100 } },
    sources: [{ id: 'conversion', kind: 'passive', modifiers: [
      { id: 'conversion', stat: 'fireResistanceGrantsColdLightningHalf', kind: 'BASE', value: 1 },
    ] }],
  });
  for (const id of ['resistances.fire', 'resistances.cold', 'resistances.lightning', 'incomingHit.afterDefences']) {
    assert.equal(result.validity[id]?.status, 'conditional', id);
  }
});
