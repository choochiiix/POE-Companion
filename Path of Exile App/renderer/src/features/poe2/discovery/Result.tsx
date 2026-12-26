import { displayItemClass } from '../../../../../calculation-engine/poe2/discovery/labels.ts';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import {
  ArrowRight,
  BookMarked,
  ChevronRight,
  CircleAlert,
  FlaskConical,
  Gem,
  GitCompareArrows,
  Pin,
  ShieldCheck,
  Workflow,
} from '@/components/ui/icons';
import type { Poe2ReferenceData } from '../theory-data';
import type {
  Concept,
  Index,
  Query,
  Report,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { canAssumeFor, factName } from './explorer-model';
import { ItemPeek, PieceArt, type SourceActions } from './SourceSheet';
import {
  describe,
  groupCaveats,
  highlight,
  roleOf,
  shortFact,
  statusOf,
  traceEntities,
} from './presentation';
import { Proof } from './Proof';
import { InteractionChecks } from './InteractionChecks';
import type { Build } from '../platform';

export function ResultList({
  index,
  report,
  selected,
  query,
  onSelect,
}: {
  index: Index;
  report: Report;
  selected: number;
  query: Query;
  onSelect: (id: number) => void;
}) {
  const [more, expand] = useState(false);
  return (
    <nav className="tc-results" aria-label="Discovered connections">
      <header>
        <h3>Connections</h3>
        <small>{report.results.length}</small>
      </header>
      <div className="tc-branches">
        {report.results.slice(0, more ? undefined : 5).map((c, i) => {
          const e = highlight(c, query, index);
          const root = c.steps.at(-1);
          const payoff = root ? index.byId.get(root.rule.entity) : undefined;
          const state = e ? roleOf(c, e) : 'Outside this proof';
          const evidence = statusOf(c, query);
          const label = e?.name ?? c.headline;
          const trigger =
            c.target === 'trigger:fire' && c.steps.find((s) => s.rule.gives === 'payload:fire');
          const summary = trigger
            ? 'Trigger ' + (index.byId.get(trigger.rule.entity)?.name ?? 'a Fire spell')
            : state === 'Outside this proof'
              ? c.headline
              : state;
          const alternate = traceEntities(index, c).filter(
            (candidate) =>
              candidate.id !== e?.id &&
              candidate.id !== payoff?.id &&
              !query.seeds.includes(candidate.id) &&
              !query.locked?.includes(candidate.id),
          );
          const detail = [
            ...alternate
              .filter((row) => !trigger || row.id !== trigger.rule.entity)
              .map((row) => row.name),
            ...(payoff && payoff.id !== e?.id ? [payoff.name] : []),
          ].join(' · ');
          return (
            <button
              className="tc-branch"
              type="button"
              key={c.id}
              onClick={() => onSelect(i)}
              aria-current={selected === i ? 'true' : undefined}
            >
              <PieceArt entity={e} />
              <span>
                <strong>{label}</strong>
                <small>{summary}</small>
                {detail && <small>{detail}</small>}
                <small className="tc-branch-status" data-verified={evidence === 'Rule verified'}>
                  {evidence}
                </small>
              </span>
              <ChevronRight size={15} aria-hidden />
            </button>
          );
        })}
      </div>
      {report.results.length > 5 && (
        <Button size="sm" variant="ghost" className="tc-more" onClick={() => expand(!more)}>
          {more ? 'Show first five' : 'Show ' + (report.results.length - 5) + ' more connections'}
        </Button>
      )}
    </nav>
  );
}

export function Result({
  build,
  buildId,
  index,
  data,
  c,
  query,
  position,
  total,
  onSelect,
  actions,
  onTrial,
  onSave,
  onCompare,
  onBoard,
  onPinAll,
  onRestore,
  canCompare,
}: {
  build: Build;
  buildId: string;
  index: Index;
  data: Poe2ReferenceData;
  c: Concept;
  query: Query;
  position: number;
  total: number;
  onSelect: (index: number) => void;
  actions: SourceActions;
  onTrial: (advice: boolean) => void;
  onSave: () => void;
  onCompare: () => void;
  onBoard: () => void;
  onPinAll: () => void;
  onRestore: () => void;
  canCompare: boolean;
}) {
  const copy = describe(index, c, query);
  const removal = query.mode === 'remove';
  const entities = traceEntities(index, c);
  const conditional = statusOf(c, query);
  const needed = unique(c.missing);
  const gaps = groupCaveats(c.gaps.filter((g) => !needed.some((f) => factName(f) === g)));
  const recipes = entities.filter((e) => e.instillation);
  const requirementCount = needed.length + gaps.length + c.costs.length;
  const hasExtras =
    recipes.length || c.consequences?.length || c.redundant?.length || c.alternatives.length;
  const [proof, setProof] = useState(false);
  const proofId = useId();
  const proofSummary = `${c.steps.length} ${c.steps.length === 1 ? 'step' : 'steps'}`;
  const pathway = entities.filter(
    (e) =>
      !query.locked?.includes(e.id) ||
      c.steps.some((s) => s.rule.entity === e.id) ||
      query.seeds.includes(e.id),
  );
  function rotate(direction: number) {
    onSelect((position + direction + total) % total);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(direction < 0 ? '.tc-prev' : '.tc-next')
        ?.focus({ preventScroll: true }),
    );
  }
  return (
    <article className="tc-result" aria-label="Selected build idea">
      <div className="tc-summary" data-family={c.family}>
        <div className="tc-summary-top">
          <span className="tc-eyebrow">
            {removal
              ? 'Removal check'
              : position === 0
                ? 'Top connection'
                : 'Connection ' + (position + 1)}{' '}
            · {copy.role}
          </span>
          <span className="tc-status" data-verified={conditional === 'Rule verified'}>
            {conditional === 'Rule verified' ? (
              <ShieldCheck size={14} />
            ) : (
              <CircleAlert size={14} />
            )}
            {conditional}
          </span>
        </div>
        <h2 aria-live="polite" aria-atomic="true">
          {copy.title}
        </h2>
        <p>{copy.body}</p>
        <div className="tc-piece-line" aria-label="Pieces in this route">
          {pathway.map((e) => (
            <ItemPeek key={e.id} entity={e} data={data}>
              <button
                data-kind={e.kind}
                type="button"
                onClick={() => actions.onOpen(e.id)}
                aria-label={'Inspect source · ' + e.name}
              >
                <PieceArt entity={e} />
                <span>
                  <small>
                    {query.active?.includes(e.id)
                      ? 'In build'
                      : query.seeds.includes(e.id)
                        ? 'Pinned'
                        : e.kind === 'passive'
                          ? (e.ascendancy ?? 'Passive')
                          : (displayItemClass(e.slot) ?? e.kind)}
                  </small>
                  <strong>{e.name}</strong>
                </span>
              </button>
            </ItemPeek>
          ))}
        </div>
        <p className="tc-caveat">
          <CircleAlert size={15} />
          <span>{copy.caveat}</span>
        </p>
        <div className="tc-actions tc-primary">
          {removal ? (
            <>
              <Button onClick={onRestore}>Restore full route</Button>
              {c.pieces.length > 0 && !query.locked?.includes(query.remove ?? '') && (
                <Button variant="outline" onClick={onPinAll}>
                  Explore remaining pieces
                </Button>
              )}
            </>
          ) : (
            <>
              <Button onClick={() => onTrial(false)}>
                <FlaskConical size={15} />
                Try this idea
              </Button>
              <Button variant="outline" onClick={() => onTrial(true)}>
                <Gem size={15} />
                Supports
              </Button>
            </>
          )}
          {canCompare && (
            <Button variant="outline" onClick={onCompare}>
              <GitCompareArrows size={15} />
              Compare
            </Button>
          )}
          <Button variant="ghost" onClick={onSave}>
            <BookMarked size={15} />
            Save
          </Button>
          <Button variant="ghost" onClick={onBoard}>
            <Workflow size={15} />
            Board
          </Button>
          {total > 1 && (
            <div className="tc-rotate" aria-label="Browse alternatives" role="group">
              <Button
                className="tc-prev"
                size="icon-sm"
                variant="ghost"
                onClick={() => rotate(-1)}
                aria-label="Previous connection"
              >
                <ChevronRight size={16} />
              </Button>
              <span>
                {position + 1} / {total}
              </span>
              <Button
                className="tc-next"
                size="icon-sm"
                variant="ghost"
                onClick={() => rotate(1)}
                aria-label="Next connection"
              >
                <ChevronRight size={16} />
              </Button>
            </div>
          )}
        </div>
      </div>
      {['unique:345@variant-2', 'unique:254', 'unique:270@variant-2'].every((source) =>
        c.pieces.some((piece) => piece.includes(source)),
      ) && (
        <InteractionChecks
          build={build}
          buildId={buildId}
          manage
          onOpenSource={actions.onOpen}
        />
      )}
      <div className="tc-examine">
        {requirementCount || hasExtras ? (
          <details>
            <summary>
              {requirementCount ? (
                <>
                  Requirements and tradeoffs <span>{requirementCount}</span>
                </>
              ) : (
                'Route details'
              )}
            </summary>
            <div className="tc-cost-grid">
              <div>
                {!!needed.length && (
                  <>
                    <h4>Still needed</h4>
                    <ul className="tc-needed">
                      {needed.map((f) => (
                        <li key={f}>
                          <span>{factName(f)}</span>
                          {canAssumeFor(f, query, index) && (
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={'Assume · ' + factName(f)}
                              onClick={() => actions.onAssume(f)}
                            >
                              Assume
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {!!gaps.length && (
                  <>
                    <h4>Unverified</h4>
                    <ul>
                      {gaps.map((gap) => (
                        <li key={gap}>{gap}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              <div>
                {!!c.costs.length && (
                  <>
                    <h4>Tradeoffs</h4>
                    <ul>
                      {c.costs.map((cost) => (
                        <li key={cost}>{cost}</li>
                      ))}
                    </ul>
                  </>
                )}
                {!!recipes.length && (
                  <>
                    <h4>Amulet alternatives</h4>
                    <p>Check recipe order before changing passives.</p>
                    {recipes.map((e) => (
                      <Button
                        key={e.id}
                        size="sm"
                        variant="outline"
                        onClick={() => actions.onOpen(e.id)}
                      >
                        {e.name} <ArrowRight size={13} />
                      </Button>
                    ))}
                  </>
                )}
                {!!c.consequences?.length && (
                  <>
                    <h4>Other effects</h4>
                    <ul>
                      {c.consequences.map((s) => (
                        <li key={s.rule.id}>
                          {s.rule.summary}
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => actions.onOpen(s.rule.entity)}
                          >
                            {index.byId.get(s.rule.entity)?.name} <ArrowRight size={12} />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {!!c.redundant?.length && (
                  <p>
                    Outside this proof ·{' '}
                    {c.redundant.map((id) => index.byId.get(id)?.name).join(', ')}
                  </p>
                )}
                {c.alternatives.length > 0 && (
                  <>
                    <h4>Other sources</h4>
                    <div className="tc-actions">
                      {c.alternatives.map((id) => (
                        <Button
                          size="xs"
                          variant="outline"
                          key={id}
                          onClick={() => actions.onOpen(id)}
                        >
                          {index.byId.get(id)?.name}
                        </Button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </details>
        ) : (
          <p className="tc-help">No mapped requirements or tradeoffs.</p>
        )}
        {!removal && (
          <details>
            <summary>Why it ranked here</summary>
            <p>
              Ranked for {query.intent}. Distinct routes come first. Scores do not predict damage.
            </p>
            <dl className="tc-scores">
              {Object.entries(c.score)
                .filter(([, value]) => value !== 0)
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>
                      {value > 0 ? '+' : ''}
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>
          </details>
        )}
        <div className="tc-actions">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setProof(!proof)}
            aria-expanded={proof}
            aria-controls={proofId}
          >
            {proof ? 'Hide proof' : `Show proof · ${proofSummary}`}
            <ArrowRight size={13} />
          </Button>
          {!removal && (
            <Button size="sm" variant="ghost" onClick={onPinAll}>
              <Pin size={13} />
              Pin route
            </Button>
          )}
        </div>
      </div>
      <div id={proofId} hidden={!proof}>
        {proof && (
          <Proof
            key={JSON.stringify(c.steps.map((step) => step.rule.id))}
            {...actions}
            index={index}
            concept={c}
            query={query}
          />
        )}
      </div>
    </article>
  );
}

export function Comparison({
  index,
  query,
  results,
  selected,
  onSelect,
}: {
  index: Index;
  query: Query;
  results: Concept[];
  selected: number;
  onSelect: (n: number) => void;
}) {
  const [other, choose] = useState(selected === 0 ? 1 : 0);
  const pair = [results[selected], results[other]];
  return (
    <div className="tc-comparison">
      <label className="tc-compare-choice">
        Compare with
        <Select
          aria-label="Choose another connection"
          value={String(other)}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {results.map(
            (c, i) =>
              i !== selected && (
                <option key={c.id} value={i}>
                  {i + 1} · {highlight(c, query, index)?.name ?? shortFact(c.target)} ·{' '}
                  {describe(index, c, query).title}
                </option>
              ),
          )}
        </Select>
      </label>
      <div className="tc-pair">
        {pair.map((c, i) => {
          const rival = pair[1 - i];
          const copy = describe(index, c, query);
          return (
            <article key={c.id}>
              <span className="tc-eyebrow">
                {i ? 'Alternative' : 'Selected'} · {statusOf(c, query)}
              </span>
              <h3>{copy.title}</h3>
              <p>{copy.body}</p>
              <h4>Only on this route</h4>
              {traceEntities(index, c)
                .filter((e) => !rival.pieces.includes(e.id))
                .map((e) => (
                  <div className="tc-only" key={e.id}>
                    <PieceArt entity={e} />
                    {e.name}
                  </div>
                ))}
              <h4>Conditions</h4>
              <ul>
                {(c.missing.length ? c.missing.map(factName) : [copy.caveat]).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {c.costs.length > 0 && (
                <>
                  <h4>Costs</h4>
                  <ul>
                    {c.costs.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </>
              )}
              {i === 1 && (
                <Button onClick={() => onSelect(other)}>
                  Inspect this route
                  <ArrowRight size={15} />
                </Button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
