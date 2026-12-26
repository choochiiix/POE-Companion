import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShareableGuide, shareableGuide, type ShareGoals } from './share-model.ts';

test('shareable guide exports selected stages and validated goals without private source fields', () => {
  const result = shareableGuide('Guide', { className: 'Monk', level: 20, weaponSet: 1, notes: 'private', pobSource: { xml: ['secret'] } }, [
    { name: 'Later', level: 40, build: { className: 'Monk', level: 40 } },
    { name: 'Early', level: 12, build: { className: 'Monk', level: 12 } },
    { name: 'Invalid', level: 0, build: {} },
  ], { life: 120, cold: 35, spirit: 0, bad: 10, chaos: Number.NaN } as unknown as ShareGoals);
  assert.deepEqual(result.stages.map(row => row.name), ['Early', 'Later']);
  assert.deepEqual(result.goals, { cold: 35, life: 120, spirit: 0 });
  assert.deepEqual(result.sessionChecklist.map(row => row.stage), ['Early', 'Later']);
  assert.equal(result.sessionChecklist[0].items[0].status, 'Check in game');
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.equal('notes' in result, false);
  assert.equal('pobSource' in result, false);
  assert.ok(result.assumptions.length > 0);
  assert.ok(result.knownGaps.length > 0);
  assert.equal(parseShareableGuide(JSON.stringify(result)).title, 'Guide');
});

test('shareable guide parser rejects unknown versions and oversized input', () => {
  assert.throws(() => parseShareableGuide('{"format":"poe-companion-shareable-guide","version":2}'), /Unsupported/);
  assert.throws(() => parseShareableGuide(' '.repeat(1_000_001)), /exceeds/);
});
