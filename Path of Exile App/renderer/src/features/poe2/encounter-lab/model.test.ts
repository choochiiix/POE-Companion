import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePenalty, parsePositive, runStressTest, sampledThreshold, refineBreakpoint, runBreakpointSweep, parseScenarioDamage, runDefensiveComparison, parseHitSizes, scaleDamage, runMixedThreshold, type HitPoint } from './model.ts';

const point = (raw: number, taken: number | null, preview: number | null = null): HitPoint =>
  ({ raw, taken, preview, reason: '' });

test('threshold reports only observed samples and includes exact-budget hits', () => {
  const points = [point(2000, 1100), point(500, 250), point(1000, 700)];
  assert.deepEqual(sampledThreshold(points, 1000), { below: 1000, reached: 2000 });
  assert.deepEqual(sampledThreshold(points, 250), { below: undefined, reached: 500 });
  assert.deepEqual(sampledThreshold(points, 1200), { below: 2000, reached: undefined });
  assert.equal(sampledThreshold([...points, point(3000, null, 2000)], 1000), null);
});

test('validates finite positive hits and campaign penalty ranges', () => {
  for (const value of ['', ' ', 'Infinity', '0', '-1', '1000000001']) {
    assert.equal(parsePositive(value), null);
  }
  assert.equal(parsePositive('1000.5'), 1000.5);
  assert.equal(parsePenalty('-60'), -60);
  for (const value of ['', '-201', '0.01']) assert.equal(parsePenalty(value), null);
});

test('stress test keeps provisional engine results distinct from verified damage and leaves build untouched', () => {
  const build = { className: 'Warrior', level: 10, calculation: { movementState: 'moving' } };
  const data = { characters: { classes: [{
    name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }] } };
  const result = runStressTest(build, data, [
    { penalty: 0, movement: 'moving' }, { penalty: -60, movement: 'stationary' },
  ], [100, 1000], ['fire', 'chaos'], 0, undefined);
  assert.equal(build.calculation.movementState, 'moving');
  assert.equal(result.length, 2);
  assert.equal(result[0].types[0].points.length, 2);
  assert.equal(result[0].types[0].points[0].taken, null);
  assert.equal(sampledThreshold(result[0].types[0].points, 100), null);
  assert.equal(result[0].types[0].points[0].preview, 100);
  assert.equal(result[1].types[0].points[0].preview, 160);
});

test('breakpoint refinement is bounded by measured values and refuses provisional or nonmonotonic results', () => {
  const sample = (raw: number) => point(raw, raw / 2);
  const coarse = [sample(10), sample(100), sample(200)];
  const bracket = refineBreakpoint(coarse, 70, sample)!;
  assert.ok(bracket.below! < 140 && bracket.reached! >= 140);
  assert.ok(bracket.reached! - bracket.below! <= 1);
  assert.equal(refineBreakpoint(coarse, 70, raw => point(raw, null, raw / 2)), null);
  assert.equal(refineBreakpoint([sample(10), sample(100), point(200, 20)], 40, sample), null);
});

test('sweep records exact user exposures and withholds provisional crossings', () => {
  const data = { characters: { classes: [{
    name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }] } };
  const result = runBreakpointSweep({ className: 'Warrior', level: 10 }, data,
    [{ penalty: -60, movement: 'build' }], 'fire', 2000, [333], 400, 0, undefined);
  const hit = result[0].points.find(point => point.raw === 333)!;
  assert.equal(hit.taken, null);
  assert.equal(hit.preview, 533);
  assert.equal(result[0].breakpoint, null);
});

test('mixed scenario inputs reject all-zero or nonfinite and over-budget raw totals', () => {
  const empty = { physical: '', fire: '', cold: '', lightning: '', chaos: '' };
  assert.equal(parseScenarioDamage(empty), null);
  assert.equal(parseScenarioDamage({ ...empty, physical: '-3' }), null);
  assert.equal(parseScenarioDamage({ ...empty, physical: 'Infinity' }), null);
  assert.equal(parseScenarioDamage({ ...empty, physical: '1000000000', fire: '1' }), null);
  assert.deepEqual(parseScenarioDamage({ ...empty, fire: '100', cold: '25.5' }), { fire: 100, cold: 25.5 });
});

test('defensive comparison independently measures identical mixed hits and withholds unsupported reductions', () => {
  const data = { characters: { classes: [{
    name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }] } };
  const first = { className: 'Warrior', level: 10, calculation: { movementState: 'moving' } };
  const second = { ...first, level: 20 };
  const rows = runDefensiveComparison([{ id: 'a', name: 'A', build: first }, { id: 'b', name: 'B', build: second }],
    data, { penalty: -60, movement: 'stationary' }, [{ id: 'mixed', name: 'Mixed hit', damage: { fire: 100, chaos: 50 } }], 0, undefined);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].hits?.[0].raw, 150);
  assert.equal(rows[1].hits?.[0].raw, 150);
  assert.equal(rows[0].hits?.[0].taken, null);
  assert.equal(rows[0].hits?.[0].preview, 210);
  assert.equal(rows[0].hits?.[0].byType, undefined);
  assert.equal(first.calculation.movementState, 'moving');
});

test('mixed threshold samples preserve composition, total and validation bounds', () => {
  assert.deepEqual(parseHitSizes('200, 100 300'), [100, 200, 300]);
  assert.equal(parseHitSizes('100, 100'), null);
  assert.equal(parseHitSizes('100, Infinity'), null);
  assert.deepEqual(scaleDamage({ fire: 30, cold: 20 }, 100), { fire: 60, cold: 40 });
  const mix = scaleDamage({ physical: 8, fire: 1, lightning: 2 }, 123)!;
  assert.equal(Object.values(mix).reduce((sum, value) => sum + value, 0), 123);
});
test('mixed curves use independent actual engine samples and retain unavailable pool/mitigation evidence', () => {
  const data = { characters: { classes: [{
    name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }] } };
  const build = { className: 'Warrior', level: 10 };
  const curves = runMixedThreshold([{ id: 'a', name: 'A', build }, { id: 'b', name: 'B', build }],
    data, { penalty: -60, movement: 'stationary' }, { fire: 2, chaos: 1 }, [150, 300], 0, undefined);
  assert.deepEqual(curves[0].points.map(point => point.raw), [150, 300]);
  assert.deepEqual(curves[0].points.map(point => point.preview), [210, 420]);
  assert.ok(curves.every(column => column.points.every(point => point.taken === null && point.byType === undefined)));
});
