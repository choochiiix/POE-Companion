import { useMemo, useState } from 'react';
import { Artwork } from '../Artwork';
import { gemCard } from '../gem-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, Plus, SearchIcon, Trash2 } from '@/components/ui/icons';
import type { SupportAnalysisRow, SupportGoal } from './support-analysis';
import './support-trial.css';

type StateFilter = 'eligible' | 'linked' | 'unverified' | 'ineligible' | 'all';
const states: { id: StateFilter; label: string }[] = [
  { id: 'eligible', label: 'Compatible' }, { id: 'linked', label: 'Linked' },
  { id: 'unverified', label: 'Needs review' }, { id: 'ineligible', label: 'Blocked' }, { id: 'all', label: 'All' },
];
const goals: { id: SupportGoal; label: string }[] = [
  { id: 'clear', label: 'Clear' }, { id: 'speed', label: 'Speed' }, { id: 'damage', label: 'Damage' },
  { id: 'resource', label: 'Resource' }, { id: 'utility', label: 'Utility' },
];

function matchesState(row: SupportAnalysisRow, state: StateFilter) {
  return state === 'all' || (state === 'linked' ? row.linked : row.state === state);
}

function stateLabel(row: SupportAnalysisRow) {
  if (row.disabled) return 'Linked · disabled';
  if (row.state === 'eligible') return row.linked ? 'Linked · compatible' : 'Compatible';
  return row.state === 'ineligible' ? 'Blocked' : 'Needs review';
}

function TrialCard({ row, onToggle }: { row: SupportAnalysisRow; onToggle: (id: string) => void }) {
  const gem = row.support;
  const card = gemCard(gem, 1, 0);
  const effect = card.effects[0];
  const canToggle = row.linked || row.state === 'eligible' && row.socketAvailable;
  const badge = stateLabel(row);
  const sourceRule = gem.skillDefinitions.find(row => row.supportRules)?.supportRules;
  return <article className="support-trial-card" data-state={row.state} data-linked={row.linked}>
    <div className="support-trial-card-top">
      <Artwork name={gem.name} src={gem.icon} kind="support"/>
      <div className="support-trial-card-name"><h4>{gem.name}</h4>
        <div className="support-trial-labels"><span className="support-trial-state" data-state={row.state}>{row.linked && <Check size={12}/>} {badge}</span>
          {row.recommended && <span className="support-trial-recommended">Source recommended</span>}
          {row.costMultiplier !== undefined && row.costMultiplier !== 100 && <span>Cost {row.costMultiplier}%</span>}
        </div>
      </div>
      <Button variant={row.linked ? 'secondary' : 'outline'} size="sm" disabled={!canToggle} onClick={() => onToggle(gem.id)}
        aria-label={row.linked ? `Remove support ${gem.name}` : `Link support ${gem.name}`}>
        {row.linked ? <Trash2 size={14}/> : <Plus size={14}/>} {row.linked ? 'Remove' : 'Link'}
      </Button>
    </div>
    <p className="support-trial-effect">{effect ?? 'Direct modifier text unavailable in this source.'}</p>
    <div className="support-trial-card-bottom">
      <div className="support-trial-card-goals">{row.goals.map(goal => <span key={goal}>{goals.find(entry => entry.id === goal)?.label}</span>)}</div>
      {!row.socketAvailable && !row.linked && <small>All sockets used</small>}
    </div>
    {row.state !== 'eligible' && row.reasons[0] && <p className="support-trial-reason">{row.reasons[0]}</p>}
    <details className="support-trial-evidence">
      <summary>Source rules and effects</summary>
      <ul>{row.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
      {card.effects.length > 0 && <><h5>Gem effect text · level 1</h5><ul>{card.effects.map(line => <li key={line}>{line}</li>)}</ul></>}
      {sourceRule && <dl>
        {sourceRule.allowedTypes && <div><dt>Required type expression</dt><dd>{sourceRule.allowedTypes.join(' ')}</dd></div>}
        {sourceRule.excludedTypes && <div><dt>Excluded type expression</dt><dd>{sourceRule.excludedTypes.join(' ')}</dd></div>}
        {row.addedTypes.length > 0 && <div><dt>Added skill types</dt><dd>{row.addedTypes.join(', ')}</dd></div>}
        {row.costMultiplier !== undefined && <div><dt>Source cost multiplier</dt><dd>{row.costMultiplier}%</dd></div>}
        {sourceRule.supportsGemsOnly && <div><dt>Restriction</dt><dd>Skill gems only</dd></div>}
      </dl>}
      {row.evidence.length > 0 && <><h5>Source evidence and goal matches</h5><ul>{row.evidence.map(item => <li key={item}>{item}</li>)}</ul></>}
    </details>
  </article>;
}

export function SupportTrial({ rows, onToggle }: { rows: SupportAnalysisRow[]; onToggle: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<StateFilter>('eligible');
  const [goal, setGoal] = useState<SupportGoal | ''>('');
  const [limit, setLimit] = useState(18);
  const term = query.trim().toLowerCase();
  const searchable = useMemo(() => rows.filter(row => !term || [row.support.name, row.support.description, ...row.support.tagLabels,
    ...row.goals, ...row.reasons, ...row.evidence].join(' ').toLowerCase().includes(term)), [rows, term]);
  const filtered = useMemo(() => searchable.filter(row => matchesState(row, state) && (!goal || row.goals.includes(goal)))
    .sort((a, b) => Number(b.linked) - Number(a.linked) || Number(b.recommended) - Number(a.recommended) || a.support.name.localeCompare(b.support.name)), [searchable, state, goal]);
  const stateMatches = searchable.filter(row => matchesState(row, state));
  const linked = rows.filter(row => row.linked).length;

  return <section className="support-trial" aria-label="Support gem research">
    <header className="support-trial-heading"><div><h3>Explore supports</h3><p>Search source effects, review type rules and choose supports for the trial.</p></div>
      <span>{linked} linked · {rows.length} source records</span></header>
    <div className="support-trial-search">
      <SearchIcon size={16} aria-hidden="true"/><Input type="search" aria-label="Search trial supports" value={query} placeholder="Gem, effect, skill type or mechanic" onChange={event => {setQuery(event.target.value);setLimit(18);}}/>
    </div>
    <div className="support-trial-filters" role="group" aria-label="Support compatibility filter">
      {states.map(filter => <button key={filter.id} type="button" aria-pressed={state === filter.id} onClick={() => {setState(filter.id);setLimit(18);}}>
        {filter.label}<small>{searchable.filter(row => matchesState(row, filter.id)).length}</small>
      </button>)}
    </div>
    <div className="support-trial-goal-filters" role="group" aria-label="Support mechanic goal">
      <span>Effect focus</span><button type="button" aria-pressed={!goal} onClick={() => {setGoal('');setLimit(18);}}>All effects</button>
      {goals.map(entry => <button type="button" key={entry.id} aria-pressed={goal === entry.id} onClick={() => {setGoal(goal === entry.id ? '' : entry.id);setLimit(18);}}>{entry.label}<small>{stateMatches.filter(row => row.goals.includes(entry.id)).length}</small></button>)}
    </div>
    <div className="support-trial-results-heading"><span role="status">{filtered.length} matching {filtered.length === 1 ? 'support' : 'supports'}</span>
      <span>Linked and source-recommended first, then A–Z</span></div>
    <div className="support-trial-results">
      {filtered.slice(0, limit).map(row => <TrialCard row={row} key={row.support.id} onToggle={onToggle}/>)}
    </div>
    {filtered.length === 0 && <div className="support-trial-empty"><strong>No supports match these filters.</strong><Button variant="outline" onClick={() => {setQuery('');setState('eligible');setGoal('');setLimit(18);}}>Reset support filters</Button></div>}
    {filtered.length > limit && <Button variant="outline" className="support-trial-more" onClick={() => setLimit(value => value + 18)}>Show more supports · {filtered.length - limit} remaining</Button>}
  </section>;
}
