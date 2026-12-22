import assert from 'node:assert/strict';
import { normalizeComponent } from '../calculation-engine/poe2/components/source.ts';
import { evaluateComponent, matchComponent, resolvers } from '../calculation-engine/poe2/components/registry.ts';

// Prove a finite run through the same checked evaluator as the renderer before
// assigning a source line to it. The independent expected-value tests are
// separate. No representative build or saved report can enable a runtime rule.
export function componentWitness(source, diagnose = false) {
  const selected = matchComponent(source);
  if (!selected) {
    if (diagnose) {
      const matches = Object.keys(resolvers).filter(k => resolvers[k](source));
      assert.ok(matches.length <= 1, 'Duplicate ' + source.ids.join('+') + ' in ' + matches);
    }
    return;
  }
  const { equation: rule, domain } = selected;
  const { inputs, outputs, scope, formula, operation } = rule;
  assert.ok(scope && formula && operation && outputs.length && outputs.every(s => s.trim()));
  assert.ok(inputs.every(x => x.label.trim() && Number.isFinite(x.min) && Number.isFinite(x.max) &&
    x.min <= x.max && typeof x.integer === 'boolean'), source.ids.join('+'));
  // Prefer a nonzero example, including asymmetric inputs for caps and
  // shortfalls. A real prohibition can have a zero result for every input.
  // Keep that result visible and exercise the same invalid-input checks.
  function* candidates() {
    const clamp = (n, spec) => Math.min(spec.max, Math.max(spec.min, n));
    for (const n of [3, 1, 100, 1000, 0, 20, 2000, 10000, 1000000]) {
      yield inputs.map(spec => clamp(n, spec));
    }
    for (const [a,b] of [[1,0],[0,1],[1000,1],[1,1000],[1000000,0],[0,1000000]]) {
      yield inputs.map((spec,i) => clamp(i % 2 === 0 ? a : b, spec));
      for (let i = 0; i < inputs.length; ++i) {
        yield inputs.map((spec,j) => clamp(i === j ? a : b, spec));
      }
    }
  }
  let run;
  for (const values of candidates()) {
    const result = evaluateComponent(selected, true, values);
    if (result.state !== 'calculated') continue;
    run ??= { values, result };
    if (result.values.some(n => n !== 0)) {
      run = { values, result };
      break;
    }
  }
  if (run) {
    const { values, result } = run;
    if (diagnose) {
      assert.equal(evaluateComponent(selected, undefined, values).state, 'unconfirmed');
      assert.equal(evaluateComponent(selected, false, values).state, 'inactive');
      assert.equal(evaluateComponent(selected, true, [...values, 1]).state, 'invalid');
      for (const [index, spec] of inputs.entries()) {
        for (const invalid of [NaN, Infinity, spec.min - 1, spec.max + 1, ...(spec.integer ? [0.5] : [])]) {
          const altered = values.slice();
          altered[index] = invalid;
          assert.equal(evaluateComponent(selected, true, altered).state, 'invalid', source.ids.join('+'));
        }
      }
    }
    return { domain, operation, scope, formula, inputs, outputs, values, result: result.values };
  }
  if (diagnose) throw new Error('No executable scenario ' + source.setId + ' ' + source.ids.join('+'));
}

export function sourcesAt(gem, definition, set, level, quality = 20) {
  const normalized = normalizeComponent(gem, {
    gemId: gem.id, definitionId: definition.id, setId: set.id,
    level: level.level, quality, additional: true,
  });
  assert.ok(normalized, 'Cannot normalize ' + set.id + ' level ' + level.level);
  const byPosition = new Map();
  for (const source of normalized.sources) {
    const key = source.section + '/' + source.index;
    assert.ok(!byPosition.has(key));
    byPosition.set(key, source);
  }
  return byPosition;
}
