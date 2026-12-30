import assert from 'node:assert/strict';
import test from 'node:test';
import { compareProfiles, plainLine, profile, type ResearchKind } from './link-signals.ts';

function make(kind: ResearchKind, lines: string[], tags: string[] = []) {
  return profile({ kind, id: 'test', name: 'Fire Shock Power Charge', lines, tags });
}

test('names, immunities, mitigation, negative wording and enemy stats cannot supply offensive mechanics', () => {
  const item = make('unique', [
    'Cannot be Poisoned', 'You cannot inflict Shock', 'Cannot Evade Enemy Attacks',
    '20% increased Cold Resistance', '10% less Lightning Damage taken', 'Fire an Arrow',
    'Targets Cursed by you have 100% reduced Life Regeneration Rate',
  ]);
  for (const topic of ['Fire damage', 'Lightning damage', 'Poison', 'Power Charges', 'Cold damage',
    'Shock', 'Evasion', 'Attacks', 'Life regeneration']) assert.equal(item.signals.has(topic), false, topic);
  assert.ok(item.signals.has('Cold resistance'));
  assert.ok(item.blocks.has('Shock'));
  assert.equal(plainLine('[Shock] and [ChilledGround|Chilled Ground]'), 'Shock and Chilled Ground');
});

test('a charge generator ranks as a condition and two spenders do not feed one another', () => {
  const spender = make('skill', ['Consume all Power Charges']);
  const second = make('skill', ['Consume a Power Charge']);
  const wrong = make('skill', ['Gain a Frenzy Charge']);
  const source = make('notable', ['Gain a Power Charge when you consume an Elemental Infusion']);
  assert.equal(compareProfiles(spender, source)?.relationship, 'Condition');
  assert.equal(compareProfiles(spender, wrong), undefined);
  assert.equal(compareProfiles(spender, second), undefined);
});

test('scope, final damage and resource direction remain distinct', () => {
  const spell = make('skill', ['Deals 20 Fire Damage'], ['Spell', 'Fire']);
  const minion = make('unique', ['Minions deal 20% more Fire Damage']);
  const attack = make('unique', ['Adds 3 to 5 Fire Damage to Attacks']);
  assert.equal(compareProfiles(spell, minion), undefined);
  assert.equal(compareProfiles(spell, attack), undefined);
  const mana = make('ascendancy', ['Regenerate Mana equal to 6% of maximum Life per second']);
  assert.ok(mana.signals.has('Mana regeneration'));
  assert.ok(!mana.signals.has('Life regeneration'));
  const conversion = make('skill', ['Converts 80% of Physical Damage to Fire Damage']);
  const physical = make('skill', ['Deals 10 to 20 Physical Damage']);
  assert.notEqual(compareProfiles(conversion, physical)?.relationship, 'Condition');
  assert.equal(conversion.signals.get('Physical damage')?.role, 'uses');
  assert.equal(conversion.signals.get('Fire damage')?.role, 'provides');
});
