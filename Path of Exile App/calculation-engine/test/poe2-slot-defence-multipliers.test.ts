import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mapArmourDefensePercent, mapSlotDefenceMultiplier, mapSlotDefenceModifiers, slotDefenceContribution } from '../poe2/slot-defence-multipliers.ts';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('pinned slot multipliers apply to matching evasion only', () => {
  const rules = (tree.nodes['63254'].stats as string[]).flatMap(line => {
    const rule = mapSlotDefenceMultiplier(line);
    return rule ? [rule] : [];
  });
  assert.equal(rules.length, 2);
  assert.equal(slotDefenceContribution(100, 0, 0, 1, 1, 'Body Armour', rules), 50);
  assert.equal(slotDefenceContribution(100, 0, 0, 1, 1, 'Helmet', rules), 200);
  assert.equal(slotDefenceContribution(100, 50, 25, 1.2, 0.8, 'Gloves', rules), 336);
  assert.equal(slotDefenceContribution(100, 50, 25, 1, 1, 'Shield', rules), 175);
});

test('armour defense applies to mitigation and accepts only complete clauses', () => {
  assert.equal(mapArmourDefensePercent(tree.nodes['32637'].stats[0]), 200);
  assert.equal(mapArmourDefensePercent('Defend with 200% of Armour while moving'), undefined);
  assert.equal(mapSlotDefenceMultiplier('Evasion Rating from Equipped Body Armour is halved while moving'), undefined);
});

test('slot MORE multiplies local evasion after global and slot increases', () => {
  const rules = (tree.nodes['63254'].stats as string[]).flatMap((line, i) =>
    mapSlotDefenceModifiers(line, String(i)) ?? []);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { evasion: 100 },
    sources: [
      { id: 'body', kind: 'equipment', equipmentClass: 'Body Armour', defenceKnown: true,
        modifiers: [{ id: 'body', stat: 'evasion', kind: 'BASE', value: 100,
          equipmentDefence: { itemClass: 'Body Armour', itemId: 'body' } }] },
      { id: 'helm', kind: 'equipment', equipmentClass: 'Helmet', defenceKnown: true,
        modifiers: [{ id: 'helm', stat: 'evasion', kind: 'BASE', value: 100,
          equipmentDefence: { itemClass: 'Helmet', itemId: 'helm' } }] },
      { id: 'tree', kind: 'passive', modifiers: [...rules,
        { id: 'global', stat: 'evasion', kind: 'INC', value: 50 },
        { id: 'body-inc', stat: 'evasion', kind: 'INC', value: 25, equippedDefenceClass: 'Body Armour' }] },
    ] });
  assert.equal(result.resources.evasion.value, 538);
});

test('ArmourDefense changes physical mitigation without changing displayed armour', () => {
  const mods = mapSlotDefenceModifiers('Defend with 200% of Armour', 'defend')!;
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: { armour: 1000 },
    incomingHit: { damage: { physical: 1000 } },
    sources: [{ id: 'tree', kind: 'passive' as const, modifiers: mods }] };
  const result = calculatePoe2(input);
  assert.equal(result.resources.armour.value, 1000);
  assert.equal(result.incomingHit?.byType.physical.afterDefences, 833);
  assert.equal(calculatePoe2({ ...input, sources: [{ ...input.sources[0]!, modifiers: [
    ...mods, { id: 'lower', stat: 'armourDefense', kind: 'BASE', value: 50 },
  ] }] }).incomingHit?.byType.physical.afterDefences, 833);
});

test('unknown matching equipment defence is gated', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { evasion: 100 },
    sources: [
      { id: 'helm', kind: 'equipment', equipmentClass: 'Helmet', defenceKnown: false, modifiers: [] },
      { id: 'tree', kind: 'passive', modifiers: mapSlotDefenceModifiers(
        'Evasion Rating from Equipped Helmet, Gloves and Boots is doubled', 'slot')! },
    ] });
  assert.equal(result.validity['resources.evasion']?.status, 'unsupported');
});
