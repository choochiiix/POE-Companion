import assert from 'node:assert/strict';
import test from 'node:test';
import { mapOrdinaryPassiveStatLine } from '../poe2/passive-stat-lines.ts';

test('channel and triggered spell passives require known selected-skill context', () => {
  const channel = '[Channelling] Skills deal 12% increased Damage';
  const triggered = '[Trigger|Triggered] [Spell|Spells] deal 18% increased [Spell] Damage';
  assert.equal(mapOrdinaryPassiveStatLine(channel, 'p'), undefined);
  assert.equal(mapOrdinaryPassiveStatLine(triggered, 'p', { skillId: 's', skillKind: 'spell' }), undefined);
  assert.deepEqual(mapOrdinaryPassiveStatLine(channel, 'p', { skillId: 's', channel: false }), []);
  assert.deepEqual(mapOrdinaryPassiveStatLine(triggered, 'p', { skillId: 's', skillKind: 'attack', triggered: true }), []);
  assert.deepEqual(mapOrdinaryPassiveStatLine(channel, 'p', { skillId: 's', channel: true }), [{
    id: 'p', stat: 'damage', kind: 'INC', value: 12, scope: 'global', skillId: 's',
  }]);
  assert.deepEqual(mapOrdinaryPassiveStatLine(triggered, 'p', { skillId: 's', skillKind: 'spell', triggered: true }), [{
    id: 'p', stat: 'spellDamage', kind: 'INC', value: 18, scope: 'global', skillId: 's', skillKind: 'spell',
  }]);
  assert.equal(mapOrdinaryPassiveStatLine(channel + ' while moving', 'p', { skillId: 's', channel: true }), undefined);
});
