import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { evaluateActionLimit, type ActionLimit, type LimitResult } from '../../../../calculation-engine/poe2/action-limits.ts';

const prompts = {
  interval: 'Active window (ms)', lockout: 'Active window (ms)',
  delay: 'Elapsed since activation (ms)', duration: 'Observed time since onset (ms)',
  maximum: 'Requested duration (ms)', minimum: 'Use time before minimum (ms)',
  perCharge: 'Charges consumed', grace: 'Channelling time (ms)', glory: 'Available Glory',
  fixed: 'Proposed extra projectiles', chain: 'Proposed chains', fork: 'Proposed forks', split: 'Proposed splits',
};
function describe(result: LimitResult, mode: ActionLimit['operation']) {
  switch (result.kind) {
    case 'events': return (result.maximum ? 'At most ' : '') + result.count + ' event opportunities' +
      (result.lastMs === null ? '' : ' · last slot at ' + result.lastMs + ' ms');
    case 'duration': return (mode === 'grace' ? 'Time subject to Rage cost' :
      mode === 'minimum' ? 'Use time' : mode === 'duration' ? 'Observed active time' : 'Duration') +
      ' · ' + result.ms + ' ms';
    case 'delay': return result.ready ? 'Delay elapsed' : result.remainingMs + ' ms remaining';
    case 'glory': return result.ready ? 'Glory threshold met' : result.deficit + ' more Glory required';
    case 'blocked': return '0 allowed · ' + result.prevented + ' prevented by this restriction';
  }
}

export function ActionWindow({ term, component, level }: { term: ActionLimit; component: string; level: number }) {
  const [value, setValue] = useState('');
  const [first, setFirst] = useState('');
  const repeats = term.operation === 'interval' || term.operation === 'lockout';
  const result = value ? evaluateActionLimit(term, Number(value), first ? Number(first) : undefined) : undefined;
  return <details className="poe2-calc-breakdown" style={{ overflowWrap: 'anywhere' }}>
    <summary>Action limit · {term.label}</summary>
    <p>{component} · level {level} · <code>{term.id}</code> · {term.raw} {term.unit}</p>
    <p>Base component only. Other effects, available targets and total DPS are excluded.</p>
    {repeats && <p>Count from the first opportunity in steps of {term.raw} ms, excluding the window end.
      Assume the condition holds throughout. Extra triggers are excluded.</p>}
    <div className="poe2-calc-scenario">
      <label>{prompts[term.operation]}<Input type="number" min="0" step="1" value={value}
        onChange={event => setValue(event.target.value)} /></label>
      {repeats && <label>First opportunity (ms)<Input type="number" min="0" step="1" value={first}
        onChange={event => setFirst(event.target.value)} /></label>}
    </div>
    <p role="status">{result ? describe(result, term.operation) : 'Enter nonnegative whole amounts.'}</p>
  </details>;
}
