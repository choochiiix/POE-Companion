import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';
import { mapHighestGemRequirementAttribute } from '../poe2/highest-gem-requirement-attribute.ts';

test('highest attribute satisfies active gems only', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats: string[] }>;
  };
  const flag = mapHighestGemRequirementAttribute(tree.nodes['53108']!.stats[0]!, 'flag');
  assert.ok(flag);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState,
    character: { level: 10, baseAttributes: { strength: 100, dexterity: 10, intelligence: 15 } },
    sources: [{ id: 'tree', kind: 'passive', modifiers: [flag] }],
    equipment: [
      { sourceId: 'active', kind: 'active-gem', slot: 'gem', requirementsKnown: true, requiredAttributes: { dexterity: 80 } },
      { sourceId: 'support', kind: 'support-gem', slot: 'support', requirementsKnown: true, requiredAttributes: { dexterity: 80 } },
      { sourceId: 'item', kind: 'equipment', slot: 'ring', requirementsKnown: true, requiredAttributes: { dexterity: 80 } },
    ],
  });
  assert.deepEqual(result.requirements.map(row => row.status), ['met', 'unmet', 'unmet']);
});

test('highest attribute mapping requires the full source clause', () => {
  assert.equal(mapHighestGemRequirementAttribute('Attribute Requirements of Gems cannot be satisfied by your highest Attribute', 'x'), undefined);
});
