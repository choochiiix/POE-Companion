import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight } from '@/components/ui/icons';
import {
  auditing,
  type CatalogAudit,
} from '../../../../../calculation-engine/poe2/discovery/audit.ts';
import { cooperatively } from '../../../../../calculation-engine/poe2/discovery/work.ts';
import type { Index } from '../../../../../calculation-engine/poe2/discovery/types.ts';

const kinds: Record<string, string> = {
  skill: 'Active skills',
  support: 'Supports',
  unique: 'Uniques & variants',
  base: 'Equipment bases',
  passive: 'Passive nodes & choices',
  ascendancy: 'Ascendancies',
  class: 'Classes',
  affix: 'Item modifiers',
  augment: 'Runes & socketables',
  term: 'Keywords',
  grant: 'Granted skills',
};
const limits: Record<string, string> = {
  class:
    'Class records define starting points and access. Their effects are counted under the passive nodes or skills that provide them.',
  ascendancy:
    'Ascendancies constrain the route. The mapped effects of their nodes are counted with passive nodes.',
  base: 'Includes weapon evidence and modifier pools. The pool alone never supplies a roll.',
  affix:
    'Pool, base and item level still matter. A possible modifier contributes nothing until it is rolled.',
  passive:
    'Routes require the right start, points and choices. An instillation recipe alone grants no ability.',
  augment:
    'Effects depend on a compatible item with space. Bonded effects and jewel placement may need separate checks.',
  unique:
    'Historical variants are research references. A record without a modifier cannot prove a grant.',
  skill: 'The selected grant, level and part determine which effects apply.',
  support:
    'These are support rules for connection search. The Advisor separately checks the selected group, linked effects, costs and requirements.',
  term: 'Keyword definitions help explain interactions. They do not supply a skill or item.',
};
const count = (n: number) => n.toLocaleString('en');
type Props = { index: Index; onInspect: (id: string) => void };

export function Coverage({ index, onInspect }: Props) {
  const [open, expand] = useState(false);
  const [audit, setAudit] = useState<CatalogAudit>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!open || audit) return;
    const task = new AbortController();
    fail(false);
    void cooperatively(auditing(index, index), task.signal)
      .then((a) => {
        if (!task.signal.aborted) setAudit(a);
      })
      .catch(() => {
        if (!task.signal.aborted) fail(true);
      });
    return () => task.abort();
  }, [open, index, audit]);
  const coverage = audit?.coverage;
  return (
    <details className="tc-coverage" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>What can the rules verify?</summary>
      {!audit || !coverage ? (
        <p role="status">
          {failed ? 'Counts unavailable. Close and reopen to retry.' : 'Checking local evidence…'}
        </p>
      ) : (
        <>
          <p>
            {count(coverage.rulesByMapping.structured ?? 0)} structured rules ·{' '}
            {count(coverage.rulesByMapping.reviewed ?? 0)} reviewed text rules ·{' '}
            {count(coverage.rulesByMapping.partial ?? 0)} partial rules
          </p>
          <p>
            Each count below shows records with at least one mapped clause out of all indexed
            records, including earlier versions. Open a group for an example that still needs
            research.
          </p>
          <div className="tc-coverage-grid">
            {Object.entries(audit.entitiesByKind).map(([key, k]) => {
              const id = k.examples
                .map((s) => s.split(' · ')[0])
                .find((id) => id && index.byId.has(id));
              const example = id && index.byId.get(id);
              return (
                <details key={key}>
                  <summary>
                    {kinds[key] ?? key}
                    <span>
                      {count(k.mappedRecords)} / {count(k.records)}
                    </span>
                  </summary>
                  <p>
                    {k.mapped ? 'Partial coverage' : 'Reference only'} · {count(k.mapped)} mapped
                    clauses
                  </p>
                  {limits[key] && <p>{limits[key]}</p>}
                  {example && (
                    <Button variant="ghost" size="sm" onClick={() => onInspect(example.id)}>
                      Inspect {example.name}
                      <ArrowRight size={12} />
                    </Button>
                  )}
                </details>
              );
            })}
          </div>
          {index.instillations && (
            <p>
              Amulets · {count(index.instillations.byRecipe.size)} ordered recipes checked
              separately. Inspect an amulet or notable to find a recipe.
            </p>
          )}
          <p>
            Partial mappings can suggest an experiment. A mapped clause alone cannot establish
            uptime, affordability or DPS.
          </p>
          <details>
            <summary>Rules by mechanic</summary>
            <ul>
              {Object.entries(coverage.rulesByFamily)
                .sort()
                .map(([name, r]) => (
                  <li key={name}>
                    <strong>{name[0]?.toUpperCase() + name.slice(1)}</strong> · {count(r.rules)}{' '}
                    rules · {r.structured} structured, {r.reviewed} reviewed, {r.partial} partial
                  </li>
                ))}
            </ul>
          </details>
        </>
      )}
    </details>
  );
}
