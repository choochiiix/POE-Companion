import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePoe2, poe2CalculationProvider } from '../poe2/provider.ts';
import { poe2ReferenceFixtures } from '../poe2/reference-fixtures.ts';

test('PoE2 provider identifies the limited fallback and evaluates changed inputs', () => {
  const [armourFixture, resistanceFixture] = poe2ReferenceFixtures;
  assert.ok(armourFixture && resistanceFixture);
  const first = evaluatePoe2(armourFixture.input);
  const second = evaluatePoe2(resistanceFixture.input);

  assert.equal(first.provider, poe2CalculationProvider);
  assert.deepEqual(first.provider, {
    id: 'companion-subset',
    version: 1,
    reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0',
    mode: 'limited-typescript-fallback',
    parity: 'defence-primitives-only',
  });
  assert.equal(first.result.incomingHit?.afterDefences, 50);
  assert.equal(second.result.incomingHit, null);
  assert.equal(second.result.resistances.fire.effective, 75);
});
