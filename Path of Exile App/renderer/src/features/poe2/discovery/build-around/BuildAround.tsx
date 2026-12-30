import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, ChevronRight, Compass, FlaskConical, Gem, ItemLibraryIcon, Layers, Network, Shield, SkillTreeIcon } from '@/components/ui/icons';
import { Select } from '@/components/ui/select';
import { SkillChooser } from '../../theory-lab/SkillChooser';
import { Artwork } from '../../Artwork';
import { PassiveArt } from '../../canvas/SourceCard';
import type { Poe2ReferenceData, TreeNode } from '../../theory-data';
import { buildAround, type Family, type Recommendation, type Seed } from './model';
import './build-around.css';

type Props = {
  data: Poe2ReferenceData;
  start: Seed & { family?: Family };
  onBack: () => void;
  onExplore: (id: string) => void;
  onBuild: (seed: Seed) => void;
  onTree: (id: string) => void;
  onItem: (id: string) => void;
  onTry: (skillId: string, itemId?: string, supportId?: string) => string;
  excluded?: ReadonlySet<string>;
};

const categories = [
  ['skill', 'Skills', Gem],
  ['support', 'Supports', Layers],
  ['unique', 'Uniques', ItemLibraryIcon],
  ['notable', 'Notables', SkillTreeIcon],
  ['ascendancy', 'Ascendancies', Shield],
] as const;
const labels = Object.fromEntries(categories.map(([key, label]) => [key, label]));

function Picture({ row, tree }: { row: Recommendation; tree: Map<string, TreeNode> }) {
  const node = (row.kind === 'notable' || row.kind === 'ascendancy') && tree.get(row.id);
  return node ? <PassiveArt key={node.id} node={node}/> :
    <Artwork name={row.name} src={row.icon} kind={row.kind === 'skill' ? 'skill' : row.kind === 'support' ? 'support' : 'item'}/>;
}

function Citation({ name, text, url }: { name: string; text: string; url?: string }) {
  const publisher = url?.startsWith('https://raiddex.com/') ? 'RaidDex'
    : url?.startsWith('https://mobalytics.gg/') ? 'Mobalytics' : 'PoE2DB';
  return <div><dt>{name}</dt><dd>{text}</dd>
    {url && <dd><a href={url} target="_blank" rel="noopener noreferrer">{publisher} · effect summary ↗</a></dd>}
  </div>;
}

function rowLabel(row: Recommendation, overview: boolean) {
  const subtitle = row.host ? 'For ' + row.host.name : row.detail;
  if (!overview) return subtitle;
  return subtitle === 'Notable' ? labels[row.kind] : labels[row.kind] + ' · ' + subtitle;
}

const keyOf = (row: Recommendation) => row.kind + ':' + row.id;

export function ConnectionPreview({ data, id, onOpen }: {
  data: Poe2ReferenceData; id: string; onOpen: (family: Family) => void;
}) {
  const { groups, context } = useMemo(() => buildAround(data, { kind: 'unique', id }), [data, id]);
  return <section className="ba-preview" aria-label="Suggested connections">
    <h3>{context ? 'Examples to explore' : 'Build connections'}</h3>
    {context && <p>{context}</p>}
    {categories.map(([key, label, Icon]) => {
      const row = groups[key][0];
      return row && <button key={key} type="button" onClick={() => onOpen(key)}>
        <Icon size={15}/><span>{label}</span><strong>{row.name}</strong><ChevronRight size={14}/>
      </button>;
    })}
  </section>;
}

export default function BuildAround(props: Props) {
  const { data, start, excluded } = props;
  const [tab, setTab] = useState<Family | 'all'>(start.family ?? 'all');
  const [picked, select] = useState('');
  const [host, setHost] = useState<string>();
  const [example, setExample] = useState<string>();
  const [error, inform] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const tree = useMemo(() => new Map(Object.values(data.tree?.nodes ?? {}).map(node => [node.id, node])), [data.tree]);
  const result = useMemo(() => buildAround(data, start, excluded, host, example), [data, start, excluded, host, example]);
  const { seed, groups, context, noSockets, exampleSkills, focus } = result;
  if (!seed) return <div className="ba-empty">
    <p>This source is unavailable in the current catalog.</p>
    <Button variant="outline" onClick={props.onBack}>Back</Button>
  </div>;
  const rows = tab === 'all' ? categories.flatMap(([key]) => groups[key].slice(0, 1)) : groups[tab];
  const selected = rows.find(row => keyOf(row) === picked) ?? rows[0];
  const skill = selected?.host?.id ?? (selected?.kind === 'skill' ? selected.id : seed.skill?.id);
  const item = seed.item?.id ?? (selected?.kind === 'unique' ? selected.id : undefined);
  function switchTab(next: typeof tab, focusList = false) {
    setTab(next);
    select('');
    inform('');
    if (list.current) list.current.scrollTop = 0;
    if (focusList) requestAnimationFrame(() => list.current?.querySelector('button')?.focus());
  }
  function inspect(row: Recommendation, open = false) {
    select(keyOf(row));
    inform('');
    if (open && detail.current && list.current &&
        detail.current.getBoundingClientRect().top >= list.current.getBoundingClientRect().bottom - 1) {
      requestAnimationFrame(() => {
        detail.current?.focus({ preventScroll: true });
        detail.current?.scrollIntoView({ block: 'start' });
      });
    } else if (detail.current) detail.current.scrollTop = 0;
  }
  const warning = selected?.condition?.replace(selected.evidence, '').trim();
  const canTry = selected && skill && (selected.kind === 'unique' || selected.kind === 'skill' || selected.kind === 'support');
  function planWith(id?: string) {
    setHost(id);
    if (!id) setExample(undefined);
    switchTab('all', true);
    requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'nearest' }));
  }
  const hostLabel = selected?.host?.name ?? (selected?.kind === 'skill' ? selected.name : seed.name);
  const hostPicker = (noSockets || seed.item && groups.skill.length > 1) && groups.skill.length > 0 && (tab === 'support' || selected?.kind === 'support');
  return (
    <section className="build-around" aria-label="Build connections">
      <header className="ba-header">
        <Button variant="ghost" size="icon-sm" aria-label="Back from connections" title="Back" onClick={props.onBack}><ArrowLeft size={17}/></Button>
        <Artwork name={seed.name} src={seed.item?.icon ?? seed.skill?.icon} kind={seed.item ? 'item' : 'skill'}/>
        <div className="ba-title">
          <small>Build around · {seed.item ? seed.equipment : seed.skill?.gemType === 'spirit' ? 'Spirit gem' : seed.skill?.craftingLevel ? 'Skill gem' : 'Special skill'}</small>
          <h2>{seed.name}</h2>
          {!!result.topics.length && <p>{result.topics.slice(0, 4).join(' · ')}</p>}
        </div>
        <Button variant="outline" size="sm" onClick={() => props.onExplore(start.id)}><Network size={15}/>Search mechanic chains<ArrowRight size={14}/></Button>
      </header>
      {seed.availability && <p className="ba-context">{seed.availability}</p>}
      {context && <div className="ba-context">
        <span>{context}</span>
        {!!exampleSkills?.length && <SkillChooser skills={exampleSkills} equipped={[]}
          selected={exampleSkills.find(row => row.id === focus?.id)}
          onSelect={id => { setExample(id); setHost(undefined); switchTab('all'); }}/>}
      </div>}
      {focus && <div className="ba-focus">
        <Gem size={16}/><span role="status">Planning with <strong>{focus.name}</strong></span>
        <Button variant="ghost" size="sm" onClick={() => planWith()}>Clear focus</Button>
      </div>}
      {noSockets && <div className="ba-context">
        <span>{seed.name} has no support sockets. Choose a companion skill to explore its links.</span>
        {tab !== 'support' && <Button size="sm" variant="outline" onClick={() => switchTab('support')}>Choose companion</Button>}
      </div>}
      <nav aria-label="Connection types">
        <Button variant="ghost" size="sm" aria-pressed={tab === 'all'} onClick={() => switchTab('all')}>Overview</Button>
        {categories.map(([key,label,Icon]) => (
          <Button key={key} variant="ghost" size="sm" aria-pressed={tab === key} onClick={() => switchTab(key)}>
            <Icon size={15}/>{label}
          </Button>
        ))}
      </nav>
      {hostPicker && <div className="ba-host">
        <span>{seed.item ? 'Plan and link with' : 'Link supports to'}</span>
        <Select aria-label="Support host skill" value={result.hostId ?? ''} onChange={event => {
          setHost(event.currentTarget.value || undefined);
          switchTab('support');
        }}>
          {noSockets && <option value="">Choose a companion skill</option>}
          {groups.skill.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </Select>
      </div>}
      {selected ? <div className="ba-body">
        <div className="ba-rows" ref={list} role="group" aria-label={tab === 'all' ? 'Top connections' : labels[tab]}>
          {rows.map((row, i) => <button key={keyOf(row)} type="button" data-kind={row.kind}
            aria-pressed={selected === row} onClick={() => inspect(row,true)}
            onKeyDown={event => {
              const next = event.key === 'ArrowDown' ? i + 1 : event.key === 'ArrowUp' ? i - 1 :
                event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : undefined;
              if (next == null) return;
              event.preventDefault();
              if (rows[next]) {
                inspect(rows[next]);
                (list.current?.children[next] as HTMLButtonElement)?.focus();
              }
            }}>
            <Picture row={row} tree={tree}/>
            <span>
              <small>{rowLabel(row, tab === 'all')}</small>
              <strong>{row.name}</strong>
              <span>{row.relationship === 'Pairing' && !row.host ? row.reason : row.evidence}</span>
            </span>
            <ChevronRight size={16}/>
          </button>)}
        </div>
        <article className="ba-inspect" tabIndex={-1} ref={detail} aria-label="Connection details">
          <header data-kind={selected.kind}>
            <Picture row={selected} tree={tree}/>
            <div aria-live="polite">
              <small>{selected.host ? 'Support for ' + selected.host.name : selected.detail + ' · ' + selected.relationship}</small>
              <h3>{selected.name}</h3>
            </div>
          </header>
          <p className="ba-reason">{selected.reason}</p>
          <dl>
            <Citation name={seed.name} text={selected.source} url={seed.note?.url}/>
            {selected.bridge && <Citation name={selected.bridge.name} text={selected.bridge.line} url={selected.bridge.url}/>}
            {selected.via && <Citation name={selected.via.name} text={selected.via.line} url={selected.via.url}/>}
            <Citation name={selected.name} text={selected.evidence} url={selected.url}/>
          </dl>
          {selected.availability && <p className="ba-warning">{selected.availability}</p>}
          {warning && <p className="ba-warning">{warning}</p>}
          {selected.kind === 'ascendancy' && <p className="ba-warning">Requires {selected.detail}. Check the branch and path before allocating points.</p>}
          <div className="ba-actions">
            {seed.item && selected.kind === 'skill' && selected.id !== focus?.id &&
              <Button size="sm" onClick={() => planWith(selected.id)}><Gem size={15}/>Focus on this skill</Button>}
            {canTry && <Button size="sm" variant={seed.item && selected.kind === 'skill' && selected.id !== focus?.id ? 'outline' : 'default'} onClick={() => inform(props.onTry(skill!, item, selected.host ? selected.id : undefined))}>
              <FlaskConical size={15}/>{selected.host ? 'Try link in Sandbox' : item ? 'Try with ' + hostLabel : 'Open skill in Sandbox'}
            </Button>}
            {(selected.kind === 'notable' || selected.kind === 'ascendancy') &&
              <Button size="sm" onClick={() => props.onTree(selected.id)}>View on skill tree<ArrowRight size={14}/></Button>}
            {selected.kind === 'unique' && <Button size="sm" variant="outline" onClick={() => props.onItem(selected.id)}>Inspect item</Button>}
            {(selected.kind === 'unique' || selected.kind === 'skill') && <Button size="sm" variant="outline" onClick={() => props.onBuild({
              kind: selected.kind === 'skill' ? 'skill' : 'unique', id: selected.id,
            })}><Compass size={14}/>Build around {selected.name}</Button>}
          </div>
          {error && <p role="alert" className="ba-warning">{error}</p>}
          {tab === 'all' && <Button className="ba-all" size="sm" variant="ghost" onClick={() => switchTab(selected.kind, true)}>
            See all {labels[selected.kind].toLowerCase()}<ArrowRight size={14}/>
          </Button>}
          <Button className="ba-return" size="sm" variant="ghost" onClick={() =>
            list.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()}>Back to list</Button>
        </article>
      </div> : noSockets && tab === 'support' && !host ? null : <div className="ba-empty">
        <h3>{tab === 'support' ? 'No verified support links for this skill' : 'No matching sources for this category'}</h3>
        <p>{tab === 'support' ? 'Try a different host skill or inspect the companion skills.' : 'Choose another category or check the available source data.'}</p>
        <Button size="sm" variant="outline" onClick={() => switchTab('skill', true)}>See companion skills</Button>
      </div>}
      <p className="ba-caption">{tab !== 'all' && rows.length > 0 ? rows.length + ' suggestions · ' : ''}Check each pairing separately. Gear, resources and passive paths depend on the full build.</p>
    </section>
  );
}
