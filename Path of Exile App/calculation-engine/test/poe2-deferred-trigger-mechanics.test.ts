import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deferredTriggerDomains } from '../poe2/deferred-trigger-mechanics.ts';

test('unmodelled rune tattoo sockets gate all metrics and reject unknown clauses', () => {
  const text = 'Can tattoo [Rune|Runes] onto your body, gaining\nadditional [Rune]-only sockets:\n• 1 Helmet socket\n• 2 Body Armour sockets\n• 1 Gloves socket\n• 1 Boots socket';
  assert.deepEqual(deferredTriggerDomains(text), []);
  assert.equal(deferredTriggerDomains(text + '\nGain 10 to maximum Life'), undefined);
});

test('classifies complete triggered tree clauses by affected metric', () => {
  assert.deepEqual(deferredTriggerDomains('Every [Rage] also grants 1% increased [Armour]'), ['armour']);
  assert.deepEqual(deferredTriggerDomains('4% increased Cast Speed for each different [Spell] you\'ve Cast in the last eight seconds'), ['offence']);
  assert.deepEqual(deferredTriggerDomains('Gain 10 [EnergyShield|Energy Shield] when you Block'), ['recovery']);
  assert.deepEqual(deferredTriggerDomains('Gain [Deflect|Deflection Rating] equal to 20% of [Armour]'), ['mitigation']);
  assert.equal(deferredTriggerDomains('Every Rage also grants 1% increased Armour and Life'), undefined);
  assert.equal(deferredTriggerDomains('Gain something unknown'), undefined);
});

test('recent actions, skill triggers and other actors retain precise domains', () => {
  assert.deepEqual(deferredTriggerDomains("10% increased Damage if you've [Trigger|Triggered] a Skill Recently"), ['offence']);
  assert.deepEqual(deferredTriggerDomains('20% increased Spell Damage if you have Shapeshifted to Human form Recently'), ['offence']);
  assert.deepEqual(deferredTriggerDomains('Projectiles deal 10% increased Damage with Hits for each time they have Pierced'), ['offence']);
  assert.deepEqual(deferredTriggerDomains('10% chance for Projectiles to Pierce Enemies within 3m distance of you'), ['projectile']);
  assert.deepEqual(deferredTriggerDomains('Attacks used by Ballistas have 10% increased Attack Speed'), ['minion']);
  assert.deepEqual(deferredTriggerDomains('10% increased Life Regeneration rate per Hazard Triggered in the past 8 seconds, up to 50%'), ['recovery']);
  assert.equal(deferredTriggerDomains('10% increased Damage if you have Triggered a Skill Recently while moving'), undefined);
});
