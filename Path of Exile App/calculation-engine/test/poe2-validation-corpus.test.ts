import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { calculatePoe2 } from '../poe2/engine.ts';
import { poe2ReferenceFixtures } from '../poe2/reference-fixtures.ts';

test('PoE2 analytical reference fixtures are deterministic and do not mutate inputs', () => {
  for (const fixture of poe2ReferenceFixtures) {
    const before = structuredClone(fixture.input);
    const first = calculatePoe2(fixture.input);
    const second = calculatePoe2(fixture.input);
    assert.deepEqual(fixture.input, before, `${fixture.id} input immutability`);
    assert.deepEqual(first, second, `${fixture.id} deterministic result`);
    if (fixture.expected.dps !== undefined) assert.equal(first.offence?.dps, fixture.expected.dps, fixture.id);
    if (fixture.expected.fireResistance !== undefined) assert.equal(first.resistances.fire.effective, fixture.expected.fireResistance, fixture.id);
    if (fixture.expected.armourReduction !== undefined) {
      const physical = first.incomingHit?.byType.physical;
      assert.ok(physical && physical.afterDefences !== null, fixture.id);
      assert.equal(physical.raw ? 100 * (1 - physical.afterDefences / physical.raw) : 0, fixture.expected.armourReduction, fixture.id);
    }
  }
});

test('machine-readable validation corpus never marks missing external captures as passing', async () => {
  const report = JSON.parse(await readFile(new URL('../poe2/validation/report.json', import.meta.url), 'utf8'));
  assert.ok(report.fixtures.some((row: { status: string }) => row.status === 'unverified'));
  assert.ok(report.fixtures.every((row: { status: string }) => row.status !== 'pass'));
});
