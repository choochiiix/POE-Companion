import assert from 'node:assert/strict';
import test from 'node:test';
import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/index.ts';
import { assessment } from './constraints.ts';
import { evaluateBuildForMetric } from '../evaluation.ts';

function result(overrides: { life?: number | null; resistance?: number; dps?: number; diagnostics?: string[] } = {}) {
  const resistance = overrides.resistance ?? 75;
  const trust = (unsupported = false) => ({ status: unsupported ? 'unsupported' as const : 'verified' as const,
    reasons: unsupported ? (overrides.diagnostics ?? []) : [] });
  return {
    resources: { life: { value: overrides.life === undefined ? 3000 : overrides.life } },
    resistances: Object.fromEntries(['fire', 'cold', 'lightning', 'chaos'].map(type => [type, { effective: resistance }])),
    offence: { dps: overrides.dps ?? 101 },
    diagnostics: (overrides.diagnostics ?? []).map(effect => ({ effect, sourceId: 'fixture' })),
    requirements: [],
    validity: {
      'resources.life': trust(),
      'resistances.fire': trust(), 'resistances.cold': trust(), 'resistances.lightning': trust(),
      'offence.dps': trust(Boolean(overrides.diagnostics?.length)),
    },
  } as unknown as Poe2CalculationResult;
}

test('blocks ranking when synthetic numeric results lack registered evidence and legality', () => {
  const reasons = assessment(result({ dps: 100 }), result({ dps: 110 }), 5);
  assert.ok(reasons.some(reason => reason.includes('Baseline hit DPS is not eligible')));
  assert.ok(reasons.some(reason => reason.includes('Candidate hit DPS is not eligible')));
  assert.ok(reasons.some(reason => reason.includes('Life is not eligible')));
  assert.ok(reasons.some(reason => reason.includes('canonical build evaluation is required')));
});

test('constraints reject legality claims or evaluations belonging to a different result', () => {
  const { evaluation, eligibility } = evaluateBuildForMetric({}, {}, 'resources.life');
  assert.notEqual(eligibility.status, 'eligible');
  const before = result({ dps: 100 });
  const after = result({ dps: 110 });
  const reasons = assessment(before, after, 0,
    { legality: { equipment: 'verified', passives: 'verified' } } as never, evaluation);
  assert.ok(reasons.some(reason => reason.includes('canonical build evaluation is required')));
});

test('rejects invalid and unknown passive costs', () => {
  const before = result();
  const after = result({ dps: 110 });
  for (const cost of [-1, 6, 1.5, Number.NaN]) assert.ok(assessment(before, after, cost).some(reason => reason.includes('cost')));
});

test('rejects resistance or life constraint violations and unknown life', () => {
  const before = result();
  assert.ok(assessment(before, result({ dps: 110, resistance: 74 }), 0).some(reason => reason.includes('resistance')));
  assert.ok(assessment(before, result({ dps: 110, life: 2999 }), 0).some(reason => reason.includes('Life')));
  assert.ok(assessment(before, result({ dps: 110, life: null }), 0).some(reason => reason.includes('Life')));
});

test('rejects unknown or non-increasing DPS and unsupported objective effects', () => {
  const before = result({ dps: 100 });
  assert.ok(assessment(before, result({ dps: Number.NaN }), 0).some(reason => reason.includes('DPS')));
  assert.ok(assessment(before, result({ dps: 100, diagnostics: ['unsupported modifier'] }), 0).some(reason => reason.includes('unsupported modifier')));
});
