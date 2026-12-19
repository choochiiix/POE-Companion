import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePoe2, poe2CalculationProvider } from '../poe2/provider.ts';
import { poe2ReferenceFixtures } from '../poe2/reference-fixtures.ts';

test('PoE2 provider identifies the independent engine and evaluates changed inputs', () => {
  const [armourFixture, resistanceFixture] = poe2ReferenceFixtures;
  assert.ok(armourFixture && resistanceFixture);
  const first = evaluatePoe2(armourFixture.input);
  const second = evaluatePoe2(resistanceFixture.input);

  assert.equal(first.provider, poe2CalculationProvider);
  const { implemented, externallyCompared, limitations, ...identity } = first.provider;
  assert.deepEqual(identity, {
    id: 'companion-subset',
    version: 2,
    reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0',
    mode: 'independent-typescript',
    parity: 'selected-reference-cases-only',
  });
  assert.ok(implemented.some(item => item.includes('Exact selected gem level/stat-set')));
  assert.deepEqual(externallyCompared, [
    'Life', 'Mana', 'Spirit', 'EnergyShield', 'Armour', 'Evasion',
    'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist',
  ]);
  assert.ok(limitations.some(limit => limit.includes('full Path of Building parity')));
  assert.equal(first.result.incomingHit?.afterDefences, 50);
  assert.equal(second.result.incomingHit, null);
  assert.equal(second.result.resistances.fire.effective, 75);
});
