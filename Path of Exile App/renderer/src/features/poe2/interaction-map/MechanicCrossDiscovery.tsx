import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ArrowRight, GitFork } from '@/components/ui/icons';
import {
  mechanics, mechanicSources, readableMechanicText, sharedMechanicSources, shortestMechanicTrail,
  type MechanicSource, type MechanicSourceInput,
} from '../mechanics-model';
import { recordSourceLabel, type TheoryTerm } from '../theory-data';
import './mechanic-cross-discovery.css';

type Props = {
  mechanicId: string;
  sourceRows: MechanicSourceInput[];
  terms: TheoryTerm[];
  renderSourceArt: (source: MechanicSource) => ReactNode;
  renderSourceAction: (source: MechanicSource) => ReactNode;
};

function label(value: string) { return value.replaceAll('-', ' '); }
const kinds = [
  { id: 'skill', name: 'Skills' }, { id: 'support', name: 'Supports' },
  { id: 'item', name: 'Uniques' }, { id: 'passive', name: 'Passives' },
] as const;

function CrossDiscovery({ mechanicId, sourceRows, terms, renderSourceArt, renderSourceAction }: Props) {
  const [leftId, setLeftId] = useState(mechanicId);
  const [rightId, setRightId] = useState(mechanicId === 'shock' ? 'freeze' : 'shock');
  const [directed, setDirected] = useState(false);
  const [sameClause, setSameClause] = useState(false);
  const [kind, setKind] = useState<MechanicSource['type'] | 'all'>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(8);
  const left = mechanics.find(row => row.id === leftId) ?? mechanics[0]!;
  const right = mechanics.find(row => row.id === rightId) ?? mechanics[1]!;
  const distinct = left.id !== right.id;
  const shared = useMemo(() => distinct ? sharedMechanicSources(
    mechanicSources(left, sourceRows), mechanicSources(right, sourceRows),
  ) : [], [left, right, sourceRows, distinct]);
  const trail = useMemo(() => distinct ? shortestMechanicTrail(left.id, right.id, directed) : undefined,
    [left, right, directed, distinct]);
  const termIndex = useMemo(() => new Map(terms.map(term => [term.id, term])), [terms]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = shared.filter(row => (kind === 'all' || row.left.type === kind)
    && (!sameClause || row.commonClauses.length)
    && words.every(word => [row.left.name, ...row.left.matchedClauses, ...row.right.matchedClauses].join(' ').toLowerCase().includes(word)));

  return <div className="mechanic-cross-body">
    <div className="mechanic-cross-selectors">
      <label>First mechanic<Select value={leftId} onChange={event => { setLeftId(event.target.value); setLimit(8); }}>
        {mechanics.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
      </Select></label>
      <button type="button" className="mechanic-cross-swap" aria-label="Swap mechanics" onClick={() => {
        setLeftId(rightId); setRightId(leftId); setLimit(8);
      }}><GitFork aria-hidden="true" /></button>
      <label>Second mechanic<Select value={rightId} onChange={event => { setRightId(event.target.value); setLimit(8); }}>
        {mechanics.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
      </Select></label>
    </div>
    {!distinct ? <p className="mechanic-cross-empty">Choose two different mechanics to find shared source effects and documented relationships.</p> : <>
      <div className="mechanic-cross-summary">
        <div><strong>{shared.length}</strong><span>Shared source records</span></div>
        <div><strong>{shared.filter(row => row.commonClauses.length).length}</strong><span>Matching the same clause</span></div>
        <div><strong>{trail?.length ?? '—'}</strong><span>{trail ? 'Documented steps' : 'No documented trail'}</span></div>
      </div>
      <section className="mechanic-cross-trail" aria-label="Documented relation trail">
        <header><div><h4>Shortest documented relation trail</h4><p>Arrows preserve the documented direction of every relation.</p></div>
          <label><input type="checkbox" checked={directed} onChange={event => setDirected(event.target.checked)} /> Forward edges only</label>
        </header>
        {trail?.length ? <div className="mechanic-cross-trail-steps">
          {trail.map((step, index) => <article key={index} className="mechanic-cross-step">
            <div className="mechanic-cross-step-direction">
              <strong>{label(step.edge.from)}</strong>
              <span><ArrowRight aria-hidden="true" /><small>{step.edge.kind}</small></span>
              <strong>{label(step.edge.to)}</strong>
            </div>
            {!step.forward && <span className="mechanic-cross-reverse">Trail crosses this edge in reverse</span>}
            <p>{step.edge.note}</p>
            <p><strong>Condition:</strong> {step.edge.condition}</p>
            <details className="poe2-reference-source"><summary>Documented keyword evidence</summary>
              {step.edge.sourceIds.map(id => {
                const term = termIndex.get(id);
                return <div key={id}>
                  <strong>{term?.name ?? id}</strong>
                  {term ? <><p>{readableMechanicText(term.definition)}</p>{term.sourceRefs.map((source, i) => <small key={i}>{recordSourceLabel(source)}</small>)}</> :
                    <p>Reference record unavailable in this snapshot.</p>}
                </div>;
              })}
            </details>
          </article>)}
        </div> : <p className="mechanic-cross-empty">{trail ? 'The mechanics share a documented endpoint.' : directed
          ? 'No directed trail in this catalog. Turn off Forward edges only to inspect shared dependencies.'
          : 'No documented relationship trail connects these mechanics in the current catalog.'}</p>}
      </section>
      <section className="mechanic-cross-sources" aria-label="Shared source records">
        <header><h4>Source intersection</h4><p>These records mention both mechanics in independently matched effect text. Check the full effect and actor conditions.</p></header>
        <div className="mechanic-cross-filters" role="group" aria-label="Shared source category">
          <Button size="sm" variant={kind === 'all' ? 'secondary' : 'ghost'} aria-pressed={kind === 'all'} onClick={() => { setKind('all'); setLimit(8); }}>All · {shared.length}</Button>
          {kinds.map(row => <Button size="sm" key={row.id} variant={kind === row.id ? 'secondary' : 'ghost'} aria-pressed={kind === row.id} onClick={() => { setKind(row.id); setLimit(8); }}>{row.name} · {shared.filter(source => source.left.type === row.id).length}</Button>)}
        </div>
        <div className="mechanic-cross-search">
          <label>Find shared effect<Input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(8); }} placeholder="Name or effect wording" /></label>
          <label><input type="checkbox" checked={sameClause} onChange={event => { setSameClause(event.target.checked); setLimit(8); }} /> Same clause only</label>
        </div>
        <div className="mechanic-cross-count" role="status">{matches.length} matching records · {Math.min(matches.length, limit)} shown</div>
        <div className="mechanic-cross-records">
          {matches.slice(0, limit).map(row => <article className="mechanic-cross-record" key={row.id}>
            <header>{renderSourceArt(row.left)}<div><strong>{row.left.name}</strong><small>{row.left.type} · {row.commonClauses.length ? 'Same clause' : 'Separate clauses'}</small></div></header>
            {row.commonClauses.length ? <div className="mechanic-cross-match">
              <strong>Shared effect wording</strong>
              {row.commonClauses.slice(0, 2).map((clause, index) => <blockquote key={index}>{clause}</blockquote>)}
            </div> : <div className="mechanic-cross-clause-pair">
              <div><strong>{left.name}</strong><blockquote>{row.left.matchedText}</blockquote></div>
              <div><strong>{right.name}</strong><blockquote>{row.right.matchedText}</blockquote></div>
            </div>}
            <div className="mechanic-cross-actions">{renderSourceAction(row.left)}</div>
            <details className="poe2-reference-source"><summary>All matching clauses and record ID</summary>
              <strong>{left.name}</strong><ul>{row.left.matchedClauses.map((clause, index) => <li key={index}>{clause}</li>)}</ul>
              <strong>{right.name}</strong><ul>{row.right.matchedClauses.map((clause, index) => <li key={index}>{clause}</li>)}</ul>
              <small>{row.left.id}</small>
            </details>
          </article>)}
        </div>
        {!matches.length && <p className="mechanic-cross-empty">{shared.length ? 'No shared records match these filters.' : 'No source record contains an explicit matching effect clause for both mechanics.'}</p>}
        {matches.length > limit && <Button size="sm" variant="outline" onClick={() => setLimit(value => value + 12)}>Show more ({matches.length - limit})</Button>}
      </section>
      <p className="source-note">A shared record or documented trail is research evidence. Its individual conditions govern whether effects can interact in a particular build.</p>
    </>}
  </div>;
}

export function MechanicCrossDiscovery(props: Props) {
  const [open, setOpen] = useState(false);
  return <section className="mechanic-cross" aria-label="Cross-mechanic discovery">
    <header><div><h3>Cross-mechanic discovery</h3><p>Find shared source effects and the shortest documented relationship trail between two mechanics.</p></div>
      <Button size="sm" variant={open ? 'secondary' : 'outline'} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Close comparison' : 'Compare mechanics'}</Button>
    </header>
    {open && <CrossDiscovery {...props} />}
  </section>;
}
