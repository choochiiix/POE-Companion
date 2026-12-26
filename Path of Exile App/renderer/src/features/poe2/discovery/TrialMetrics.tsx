import { fmt } from '../Comparison';
import type { compareTrial } from './comparison';

type TrialComparison = ReturnType<typeof compareTrial>;
const metricNames: Record<string, string> = {
  'offence.averageHit': 'Average hit',
  'offence.dps': 'Hit DPS',
  'resources.life': 'Life',
  'resources.mana': 'Mana',
};

function shortReason(row: TrialComparison['rows'][number], gate: TrialComparison['gate']) {
  if (row.blocked) return row.blocked;
  if (row.id.startsWith('offence.') && (gate.offenceReason || gate.reason))
    return gate.offenceReason || gate.reason;
  const messages = [...row.before.reasons, ...row.after.reasons].join(' ');
  if (/campaign.reward|reward state/i.test(messages)) return 'Confirm campaign rewards.';
  if (/grant|part|skill selection|selected skill/i.test(messages))
    return 'Check the skill, grant and part.';
  if (/budget|passive tree|allocation/i.test(messages)) return 'Check the tree and point budgets.';
  if (/requirement|equipment|weapon/i.test(messages)) return 'Check equipment requirements.';
  return messages
    ? 'Review the calculation checks.'
    : gate.reason || 'Metric context is incomplete.';
}

/** Keep every engine reason available, sharing rows when several metrics
 * require the same check on the same side of the comparison. */
export function TrialMetrics({ comparison }: { comparison: TrialComparison }) {
  const { gate, rows } = comparison;
  const problems = new Map<string, { baseline: string[]; trial: string[] }>();
  for (const row of rows.filter((r) => !r.eligible)) {
    for (const side of ['baseline', 'trial'] as const) {
      const reasons = side === 'baseline' ? row.before.reasons : row.after.reasons;
      for (const reason of new Set([...reasons, ...(row.blocked ? [row.blocked] : [])])) {
        const info = problems.get(reason) ?? { baseline: [], trial: [] };
        info[side].push(metricNames[row.id]!);
        problems.set(reason, info);
      }
    }
  }
  return (
    <section className="tc-trial-metrics" aria-label="Metric eligibility">
      <p>
        {gate.canCompare
          ? 'The builds share a comparison context.'
          : 'Comparison gated · ' +
            (gate.reason ?? gate.offenceReason ?? 'Check each metric below.')}
      </p>
      <div className="tc-metric-list">
        {rows.map((row) => (
          <div key={row.id} data-eligible={row.eligible}>
            <span>
              <strong>{metricNames[row.id]}</strong>
              <b>{row.eligible ? 'Calculated' : 'Unavailable'}</b>
            </span>
            <p>
              {row.eligible
                ? 'Baseline ' + fmt(row.beforeValue) + ' → trial ' + fmt(row.afterValue)
                : shortReason(row, gate)}
            </p>
          </div>
        ))}
      </div>
      {problems.size > 0 && (
        <details>
          <summary>Full calculation checks · {problems.size}</summary>
          <ul>
            {[...problems].map(([message, sides]) => (
              <li key={message}>
                <strong>
                  {sides.baseline.join() === sides.trial.join()
                    ? 'Both · ' + sides.baseline.join(', ')
                    : [
                        sides.baseline.length ? 'Baseline · ' + sides.baseline.join(', ') : '',
                        sides.trial.length ? 'Trial · ' + sides.trial.join(', ') : '',
                      ]
                        .filter(Boolean)
                        .join(' / ')}
                </strong>
                <p>{message}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
