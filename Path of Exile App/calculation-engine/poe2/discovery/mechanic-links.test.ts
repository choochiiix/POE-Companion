import assert from 'node:assert/strict';
import test from 'node:test';
import { fullConversions, profile, type ResearchKind } from './link-signals.ts';
import { mechanicIndex } from './mechanic-links.ts';

function make(name: string, lines: string[], tags: string[] = [], kind: ResearchKind = 'skill') {
  return profile({ id: name, name, kind, tags, lines });
}

test('charge gain has a direction and a temporary lock is visible in both directions', () => {
  const spender = make('Spend', ['Consume all Power Charges', 'You cannot gain Power Charges while using this Skill']);
  const gain = make('Gain', ['Gain a Power Charge when you consume an Elemental Infusion']);
  const others = [
    make('Wrong resource', ['Gain a Frenzy Charge']),
    make('Another spender', ['Consume a Power Charge']),
    make('Waived', ['Skill does not consume a Power Charge']),
    make('Ceiling', ['+1 to maximum number of Power Charges']),
    make('Blocked', ['Cannot gain Power Charges']),
  ];
  const lookup = mechanicIndex([spender, gain, ...others]);
  assert.deepEqual([...lookup(spender).keys()], [gain]);
  assert.match(lookup(spender).get(gain)?.condition ?? '', /while using this Skill/);
  assert.equal(lookup(gain).get(spender)?.source, gain.lines[0]);
  assert.equal(lookup(gain).get(spender)?.evidence, spender.lines[0]);
  assert.ok(!lookup(gain).has(others[2]!));
});

test('an Infusion must be created and consumed, with the same element', () => {
  const giver = make('Seed', ['Creates a Fire Infusion Remnant']);
  const spender = make('Consumer', ['Consumes a Fire Infusion']);
  const other = make('Other', ['Consumes a Cold Infusion']);
  const exchange = make('Exchange', ['Create Fire Infusion Remnants instead of Cold'], [], 'notable');
  const lookup = mechanicIndex([giver, spender, other, exchange]);
  assert.deepEqual([...lookup(spender).keys()], [giver]);
  assert.deepEqual([...lookup(giver).keys()], [spender]);
});

test('projectile scope, minion targets and attribute roll size affect recommendations', () => {
  const bow = profile({ id: 'bow', name: 'Bow skill', kind: 'skill', lines: [],
    requirements: ['Bow'], tags: ['Attack', 'Hit', 'Projectile'] });
  const fragment = make('Fragment', ['Fragment Skills fire 1 additional Projectiles'], [], 'notable');
  const extra = make('Extra', ['Bow Attacks have +24% Surpassing chance to fire an additional Projectile'], [], 'notable');
  const minions = make('Summon', ['Activate to summon Reviving Skeletal Warriors.'], ['Minion', 'Undead']);
  const ally = make('Ally', ['+50 to Armour per Undead Minion'], [], 'unique');
  const foe = make('Foe', ['Chance is doubled against Undead enemies'], [], 'ascendancy');
  const small = make('Small', ['+10 to Strength'], [], 'unique');
  const large = make('Large', ['+(80-100) to all Attributes'], [], 'unique');
  const stack = make('Stack', ['10% increased Weapon Damage per 10 Strength'], [], 'unique');
  const lookup = mechanicIndex([bow, fragment, extra, minions, ally, foe, small, large, stack]);
  assert.deepEqual([...lookup(bow).keys()], [extra]);
  assert.deepEqual([...lookup(minions).keys()], [ally]);
  assert.ok(lookup(stack).get(large)!.score > lookup(stack).get(small)!.score);
  assert.ok(lookup(stack).get(small)!.score > lookup(small).get(stack)!.score);
});

test('only unqualified complete conversions displace an input type', () => {
  assert.deepEqual([...fullConversions([
    '100% of Parry Physical Damage Converted to Cold Damage',
    '80% of Physical Damage Converted to Lightning Damage',
    '100% of Lightning Damage Converted to Chaos Damage',
  ])], [['Lightning', 'Chaos']]);
  const all = fullConversions(['100% of Elemental Damage Converted to Chaos Damage']);
  assert.deepEqual([...all.keys()], ['Fire', 'Cold', 'Lightning']);
});
