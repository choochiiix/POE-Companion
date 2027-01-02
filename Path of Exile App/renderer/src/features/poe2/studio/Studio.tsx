import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import {
  Workflow, Dices, Target, FlaskConical, ArrowRight, ArrowUpRight, Check, Gauge, Columns2, GitFork, Plus, Layers, GitCompareArrows, Milestone,
  Shield, SkillTreeIcon, SkillsIcon, CraftingIcon, ItemLibraryIcon, CompendiumIcon, ChevronDown,
  TheorycraftingIcon, History, Archive, BookOpenText, Upload, SearchIcon,
} from '@/components/ui/icons';
import type { Build, Props } from '../platform';
import { activeEquipmentBuild, availableEquipmentSlots, characterPortrait, type Poe2CharacterClass, type Poe2CharacterData } from '../character-model';
import { useLab } from '../intelligence/lab';
import { ProgressionRoadmap } from '../intelligence/ProgressionRoadmap';
import { useCalculationData, Comparison, fmt } from '../Comparison';
import type { Poe2CalculationData } from '../calculations-adapter';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { resolveSelectedSkillGroup } from '../selected-skill-group';
import type { SkillsSnapshot } from '../skills-types';
import type { ItemCatalogData } from '../items-types';
import { Artwork } from '../Artwork';
import { ForeignTransfer } from '../ForeignTransfer';
import { describeBuild, differentDomains, newCharacter, remixBuild, starts, starterGrant, startOptions, type Domain } from './model';
import { useStarterData, type StarterData } from './starter-data';
import { StarterReadiness } from './StarterReadiness';
import { useHistory } from './BuildHistory';
import { QuickFork } from './QuickFork';
import { Projection } from './Projection';
import { ComparisonBoard } from './ComparisonBoard';
import { BuildCard } from './BuildCard';
import { RecentNotes } from './RecentNotes';
import { Spotlight } from './Spotlight';
import { openTool, useTool } from '../tools';
import { useTarget } from '../target/useTarget';
import './studio.css';

const TargetScreen = lazy(() => import('../target/TargetScreen'));
const Guide = lazy(() => import('../guide/Guide'));

type Catalogs = Poe2CalculationData & { characters: Poe2CharacterData; skills: SkillsSnapshot; items: ItemCatalogData };
type StudioTab = 'Target' | 'Overview' | 'New build' | 'Remix' | 'Compare' | 'Projection' | 'Progression' | 'Guide';
const tabs = [
  ['Overview', Layers], ['New build', Plus], ['Target', Target],
] as const;
const planningTools = [
  ['Remix', GitCompareArrows, 'Combine parts of saved builds'],
  ['Compare', Columns2, 'Review differences between builds'],
  ['Projection', Gauge, 'Preview changes to this build'],
  ['Progression', Milestone, 'Plan leveling milestones'],
  ['Guide', BookOpenText, 'Prepare a shareable guide'],
] as const;
function Portrait({ source, ascendancy = '' }: { source?: Poe2CharacterClass; ascendancy?: string }) {
  const art = characterPortrait(source, ascendancy);
  return art ? <span className="studio-portrait" data-portrait={art.name} aria-hidden="true"
    style={{ backgroundImage: 'url("' + art.url + '")', backgroundSize: art.size, backgroundPosition: art.position }} /> : null;
}

function StartBuild({ data, onCreated, compareGuide }: { data: StarterData; onCreated: () => void; compareGuide: () => void }) {
  const lab = useLab();
  const classes = data.characters.classes;
  const form = useRef<HTMLFormElement>(null);
  // Keep both drafts when switching paths, but defer the import catalogs until first use.
  const [importing, setImporting] = useState(false);
  const [visitedImport, setVisitedImport] = useState(false);
  const [selected, select] = useState(String(lab.build.className || 'Warrior'));
  const source = classes.find(row => row.name === selected) ?? classes[0];
  const [ascendancy, ascend] = useState('');
  const [level, setLevel] = useState(1);
  const [gemId, choose] = useState<string>();
  const [name, setName] = useState('');
  const [error, fail] = useState('');
  const options = useMemo(() => startOptions(source, data.skills.gems, data.items), [source, data]);
  const gem = gemId === undefined ? options.skills[0] : options.skills.find(row => row.id === gemId);
  const grant = gem && options.weapon ? starterGrant(source,gem,options.weapon) : undefined;
  const suggested = [ascendancy || source.name, gem?.name].filter(Boolean).join(' · ');
  const availableClasses = Object.keys(starts).flatMap(key => classes.filter(row => row.name === key));
  const part = grant?.statSet.label?.split(' · ').at(-1);
  const showPart = grant && grant.definition.statSets.length > 1 && part && part !== 'Base';
  const heavyStun = grant?.statSet.id === 'BoneshatterShockwavePlayer';
  const description = gem?.description?.trim() ?? '';
  const splitAt = description.length > 160 ? description.search(/[.!?]\s/) : -1;
  return <section className="studio-start" data-importing={!!importing}>
    <div className="studio-start-art" hidden={importing}>
      <Portrait source={source} ascendancy={ascendancy}/>
      <div className="studio-start-story">
        <span className="studio-kicker">Level {level || 1} · New character</span>
        <h2>{source.name}</h2>
        {ascendancy && <span className="studio-start-ascendancy">{ascendancy}</span>}
        <div className="studio-attributes">{['strength','dexterity','intelligence'].map(key =>
          <span key={key}>{key.slice(0, 3)} <b>{String(source.baseStats?.[key] ?? '—')}</b></span>)}</div>
        <p>{source.description}</p>
      </div>
    </div>
    <div className="studio-start-setup">
      <div className="studio-entry-actions" role="group" aria-label="Start a Studio workflow">
        <Button type="button" variant="outline" aria-pressed={!importing} onClick={() => {
          setImporting(false);
          requestAnimationFrame(() => form.current?.querySelector<HTMLButtonElement>('.studio-classes [aria-pressed="true"]')?.focus());
        }}><Plus size={16}/> Start fresh</Button>
        <Button type="button" variant="outline" aria-pressed={!!importing} onClick={() => { setVisitedImport(true); setImporting(true); }}>
          <Upload size={15}/> Import my character
        </Button>
        <Button type="button" variant="outline" onClick={compareGuide}><GitCompareArrows size={16}/> Compare with a guide</Button>
      </div>
      {visitedImport && <div className="studio-import" hidden={!importing}>
        <h2>Import a character</h2>
        <p>Open a file or paste a build, then review it before saving.</p>
        <ForeignTransfer initiallyOpen purpose="character"/>
      </div>}
      <form ref={form} className="studio-fresh" hidden={importing} onSubmit={event => {
        event.preventDefault();
        try {
          const build = newCharacter(source, ascendancy, level, options, gem?.id ?? '');
          if (lab.create(name.trim() || suggested, build)) onCreated();
        } catch (reason) { fail(String(reason)); }
      }}>
        <h2 className="studio-start-intro">Choose your class</h2>
        <div className="studio-classes" role="group" aria-label="Starting class">
          {availableClasses.map(row =>
            <button type="button" key={row.name} aria-pressed={source === row} onClick={() => {
              select(row.name); ascend(''); choose(undefined); fail('');
            }}><Portrait source={row}/><span>{source === row && <Check size={14} aria-hidden="true"/>}{row.name}</span></button>)}
        </div>
        {options.skills.length > 0 && <div className="studio-starter">
            <div className="studio-section-title">
              <h3>Starter skill</h3>
              <span>{gem?.card?.tags}</span>
            </div>
            <div className="studio-kits" role="group" aria-label="Starting skill">
              {options.skills.map(row => <button type="button" key={row.id} aria-pressed={gem === row} onClick={() => choose(row.id)}>
                <Artwork kind="skill" name={row.name} src={row.icon}/>{row.name}</button>)}
              <button type="button" aria-pressed={!gem} onClick={() => choose('')}>Blank</button>
            </div>
            <section className="studio-loadout" aria-label="Starter loadout" aria-live="polite" aria-atomic="true">
              {gem && options.weapon ? <>
                <div className="studio-loadout-art" aria-hidden="true">
                  <Artwork kind="item" name={options.weapon.name} src={options.weapon.icon}/>
                  <Artwork kind="skill" name={gem.name} src={gem.icon}/>
                </div>
                <div>
                  <div className="studio-loadout-title">
                    <strong>{gem.name}</strong><span>with {options.weapon.name}</span>
                  </div>
                  {description && <p>{splitAt < 0 ? description : description.slice(0, splitAt + 1)}</p>}
                  {splitAt >= 0 && <details key={gem.id}>
                    <summary>More about this skill</summary>
                    <p>{description.slice(splitAt + 1).trim()}</p>
                  </details>}
                  {(showPart || heavyStun) && <div className="studio-loadout-part">
                    {showPart && <span>Skill part &middot; {part}</span>}
                    {heavyStun && <span>Requires a Heavy Stun.</span>}
                  </div>}
                </div>
              </> : <>
                <SkillsIcon size={24} aria-hidden="true"/>
                <div><strong>Blank build</strong><p>Start without a skill or weapon. You can add both later.</p></div>
              </>}
            </section>
        </div>}
        <details className="studio-start-customize">
          <summary>
            <strong>Level and ascendancy</strong>
            <small>Level {level || 1} · {ascendancy || 'Base class'}</small>
            <ChevronDown size={17} aria-hidden="true"/>
          </summary>
          <div className="studio-customize-body">
            <div className="studio-start-fields">
              <label>Ascendancy<SpringSelect value={ascendancy} onChange={event => ascend(event.target.value)}>
                <option value="">Base class</option>
                {source.ascendancies.map(row => <option key={row.id} value={row.name}>{row.name}</option>)}
              </SpringSelect></label>
              <label>Level<Input type="number" required min="1" max="100" onInvalid={event => {
                  const details = event.currentTarget.closest('details');
                  if (details) details.open = true;
                }} value={level || ''}
                onChange={event => setLevel(Number(event.target.value))}/></label>
            </div>
          </div>
        </details>
        <div className="studio-create">
          <label>Build name<Input maxLength={200} placeholder={suggested} value={name} onChange={event => setName(event.target.value)}/></label>
          <Button type="submit">Create build <ArrowRight size={16}/></Button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </div>
  </section>;
}

function VitalStats({ evaluation }: { evaluation: ReturnType<typeof evaluateBuild> | null }) {
  if (!evaluation) return <p role="status">Open Character to review missing calculation inputs.</p>;
  const { resources, resistances } = evaluation.result;
  const stats = [['life','Life'],['mana','Mana'],['energyShield','Energy shield'],['armour','Armour'],['evasion','Evasion']] as const;
  function status(key: string, value: number | null) {
    if (value == null) return 'Unavailable';
    const eligibility = evaluateBuildMetricEligibility(evaluation!, key);
    const validity = evaluation!.result.validity[key]?.status;
    return eligibility.status === 'eligible' ? 'Verified' : validity && validity !== 'verified' ? validity : 'Preview';
  }
  const pools = stats.map(([key, label]) => {
    const amount = resources[key].value;
    return { key, label, amount, state: status('resources.' + key, amount) };
  });
  const elements = Object.entries(resistances).map(([key, row]) => ({
    key, row, state: status('resistances.' + key, row.effective),
  }));
  const allVerified = [...pools, ...elements].every(metric => metric.state === 'Verified');
  return <>
    {allVerified && <p className="studio-snapshot-status"><Check size={14} aria-hidden="true"/> Resources and resistances verified</p>}
    <dl className="studio-vitals">{pools.map(({ key, label, amount, state }) => {
      return <div key={key}><dt>{label}</dt><dd>{fmt(amount)}</dd>
        {!allVerified && <dd className="studio-status">{state}</dd>}</div>;
    })}</dl>
    <dl className="studio-resistances">{elements.map(({ key, row, state }) => {
      const percent = row.effective == null || !row.maximum ? 0 : Math.min(100,Math.max(0,100 * row.effective / row.maximum));
      return <div key={key} style={{ '--element': 'var(--' + key + ')' } as CSSProperties}>
        <dt>{key}</dt>
        <dd className="studio-resistance-value">
          <b>{row.effective == null ? '—' : fmt(row.effective) + '%'}</b>
          <small>Cap {fmt(row.maximum)}%</small>
          <span className="studio-bar" aria-hidden="true"><i style={{ width: percent + '%' }}/></span>
        </dd>
        {!allVerified && <dd className="studio-status">{state}</dd>}
      </div>;
    })}</dl>
  </>;
}

function ActiveBuildName({ name }: { name: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const heading = title.current;
    if (!heading || expanded) return;
    const measure = () => setClipped(heading.scrollHeight > heading.clientHeight + 1);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(heading);
    return () => resize.disconnect();
  }, [expanded, name]);
  return <>
    <h2 id={id} ref={title} data-expanded={expanded}>{name}</h2>
    {clipped && <button type="button" className="studio-name-toggle" aria-expanded={expanded}
      aria-controls={id} onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Collapse name' : 'Show full name'} <ChevronDown size={14} aria-hidden="true"/>
    </button>}
  </>;
}

function BuildLibrary({ data, onNew }: { data: Catalogs; onNew: () => void }) {
  const lab = useLab();
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const gems = useMemo(() => new Map(data.skills.gems.map(gem => [gem.id, gem])), [data.skills]);
  const words = query.trim().toLowerCase().split(/\s+/);
  const rows = lab.entries.flatMap(entry => {
    const info = describeBuild(entry.build);
    const source = data.characters.classes.find(row => row.name === info.className);
    const group = resolveSelectedSkillGroup(entry.build.poe2Skills, info.set);
    const gem = typeof group?.skillId === 'string' ? gems.get(group.skillId) : undefined;
    const text = [entry.name, info.className, info.title, gem?.name].join(' ').toLowerCase();
    return words.every(word => text.includes(word)) ? [{ entry, info, source, gem }] : [];
  });
  const canSearch = lab.entries.length > 1 || !!query;
  return <section className="studio-surface studio-library" aria-label="My builds">
    <div className="studio-section-title">
      <h2>My builds</h2>
      <Button size="sm" variant="ghost" onClick={onNew}><Plus size={14}/> New</Button>
    </div>
    {canSearch && <div className="studio-build-search">
      <SearchIcon size={15} aria-hidden/>
      <Input ref={field} type="search" aria-label="Filter my builds" placeholder="Name, class or skill"
        value={query} onChange={event => setQuery(event.target.value)}/>
      <span role="status">{rows.length} / {lab.entries.length}<span className="sr-only"> builds</span></span>
    </div>}
    <div className="studio-list" key={query}>
      {rows.map(({ entry, info, source, gem }) => <button type="button" key={entry.id} title={entry.name}
        aria-pressed={entry.id === lab.id} onClick={() => lab.select(entry.id)}>
        <span className="studio-face"><Portrait source={source} ascendancy={String(entry.build.ascendancy || '')}/></span>
        <span>
          <strong>{entry.name}</strong>
          <small>Lv. {info.level} · {info.title} · {info.nodes} passives</small>
          {gem && <span className="studio-build-gem">
            <Artwork kind="skill" name={gem.name} src={gem.icon}/>
            <span>{gem.name}</span>
          </span>}
        </span>
        {entry.id === lab.id && <Check size={16} aria-hidden/>}
      </button>)}
      {!rows.length && <div className="studio-build-empty">
        No matching builds
        <Button size="sm" variant="ghost" onClick={() => { setQuery(''); field.current?.focus(); }}>Clear search</Button>
      </div>}
    </div>
  </section>;
}

function Overview({ data, change }: { data: Catalogs; change: (tab: StudioTab) => void }) {
  const lab = useLab();
  const { build } = lab;
  const { encounter } = useLab();
  const evaluation = useMemo(() => {
    try { return evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter); }
    catch { return null; }
  }, [build, data, encounter]);
  const info = describeBuild(activeEquipmentBuild(build));
  const source = data.characters.classes.find(row => row.name === info.className);
  const group = resolveSelectedSkillGroup(build.poe2Skills, info.set);
  const skill = data.skills.gems.find(row => row.id === group?.skillId);
  const needsPassives = skill && info.level > 1 && info.nodes === 0;
  const skillSummary = skill && `${skill.name} · Level ${String(group?.level ?? '—')}`;
  const nextTask: { label: string; detail: string; action: string; tool: 'tree' | 'skills' } = needsPassives
    ? { label: 'Plan your passive tree', detail: `No passives allocated · ${skillSummary}`, action: 'Open passive tree', tool: 'tree' }
    : skill
      ? { label: skill.name, detail: `Active skill · Level ${String(group?.level ?? '—')}`, action: 'Open Skills', tool: 'skills' }
      : { label: 'Choose an active skill', detail: group ? 'Selected skill unavailable' : 'No skill group selected', action: 'Open Skills', tool: 'skills' };
  const history = useHistory();
  const [checkpoint, setCheckpoint] = useState('');
  const [error, fail] = useState('');
  const activeName = lab.entries.find(entry => entry.id === lab.id)?.name ?? info.title;
  return <div className="studio-overview">
    <div className="studio-left">
      <div className="studio-hero">
        <Portrait source={source} ascendancy={String(build.ascendancy || '')}/>
        <div className="studio-hero-content">
          <span className="studio-kicker">Active build</span>
          <ActiveBuildName key={activeName} name={activeName}/>
          <div className="studio-build-meta"><span>{info.title}</span><span>Level {info.level}</span><span>Weapon set {info.set}</span></div>
          <div className="studio-hero-actions">
            <Button variant="outline" onClick={() => openTool('character')}>Edit character</Button>
            <details className="studio-hero-more">
              <summary>Share or remix <ChevronDown size={15} aria-hidden="true"/></summary>
              <div><Button variant="outline" size="sm" onClick={() => change('Remix')}><GitCompareArrows size={14}/> Remix</Button>
                <BuildCard build={build} name={activeName} data={data}/></div>
            </details>
          </div>
        </div>
        <div className="studio-next-task">
          {skill ? <a href="#skills" className="studio-skill" aria-label={'Open ' + skill.name + ' in Skills'}>
            <Artwork kind="skill" name={skill.name} src={skill.icon}/>
          </a> : <Milestone size={20} aria-hidden="true"/>}
          <div><strong>{nextTask.label}</strong><small>{nextTask.detail}</small></div>
          <Button onClick={() => openTool(nextTask.tool)}>
            {nextTask.action} <ArrowRight size={15}/>
          </Button>
        </div>
      </div>
      <section className="studio-surface studio-snapshot">
        <div className="studio-section-title"><h2>Build snapshot</h2><a href="#character" onClick={event => { event.preventDefault(); openTool('stats'); }}>Calculations <ArrowUpRight size={14}/></a></div>
        <VitalStats evaluation={evaluation}/>
        <div className="studio-links">
          <a href="#items"><ItemLibraryIcon size={16}/> Gear <b>{info.gear.length}/{availableEquipmentSlots(build).length}</b></a>
          <a href="#tree"><SkillTreeIcon size={16}/> Passives <b>{info.nodes}</b></a>
          <a href="#skills"><SkillsIcon size={16}/> Skill groups <b>{info.groups.length}</b></a>
        </div>
      </section>
      <StarterReadiness evaluation={evaluation}/>
      <RecentNotes />
    </div>
    <div className="studio-right">
      <BuildLibrary data={data} onNew={() => change('New build')}/>
      <Spotlight data={data}/>
      <section className="studio-surface studio-progress">
        <details>
          <summary><span><strong>Checkpoints</strong><small>{lab.checkpoints.length} of 20 saved</small></span><ChevronDown size={17} aria-hidden="true"/></summary>
          <div className="studio-progress-body">
            {lab.id === 'working' ? <>
              <p>Checkpoints belong to a saved variant.</p>
              <QuickFork label="Save as variant" />
            </> :
              <form onSubmit={event => {
                event.preventDefault();
                try { lab.checkpoint(checkpoint.trim() || 'Level ' + info.level + ' · ' + (lab.checkpoints.length + 1)); setCheckpoint(''); fail(''); }
                catch (reason) { fail(String(reason)); }
              }}>
                <Input aria-label="Checkpoint name" placeholder="Before a gear swap…" maxLength={200} value={checkpoint} onChange={event => setCheckpoint(event.target.value)}/>
                <Button type="submit" size="sm" variant="outline"><Archive size={14}/> Capture</Button>
              </form>}
            {error && <p role="alert">{error}</p>}
            {lab.checkpoints.length > 0 && <ul>{lab.checkpoints.slice().reverse().map(cp =>
              <li key={cp.id}><span>{cp.name}</span><Button size="xs" variant="ghost" onClick={() => {
                try { lab.restoreCheckpoint(lab.id, cp.id); } catch (reason) { fail(String(reason)); }
              }}>Fork <GitFork size={13}/></Button></li>)}</ul>}
          </div>
        </details>
        <button className="studio-next" onClick={() => change('Progression')}><Milestone size={16}/>
          {lab.milestones.length ? lab.milestones.length + ' milestones' : 'Plan progression'} <ArrowRight size={15}/></button>
      </section>
      {history.cursor > 0 && <div className="studio-recent">
        <History size={15}/>{history.revisions[history.cursor]?.label}
        <span>{history.cursor} {history.cursor === 1 ? 'edit' : 'edits'}</span>
      </div>}
    </div>
  </div>;
}

function Remix({ onCreated }: { onCreated: () => void }) {
  const lab = useLab();
  const history = useHistory();
  const sources = [...lab.entries.filter(entry => entry.id !== lab.id), ...lab.checkpointEntries,
    ...history.revisions.flatMap((row, index) => index === history.cursor ? [] :
      [{ id: 'edit:' + index, name: 'Edit ' + index + ' · ' + row.label, build: row.build }])];
  const { target } = useTarget();
  const [source, setSource] = useState(target?.id ?? '');
  const [selected, setSelected] = useState<Domain[]>([]);
  const [name, setName] = useState('');
  const [error, fail] = useState('');
  const donor = sources.find(entry => entry.id === source) ?? sources[0];
  const domains = donor ? differentDomains(lab.build, donor.build) : [];
  const proposal = useMemo(() => {
    if (!donor || !selected.length) return null;
    try { return { build: remixBuild(lab.build, donor.build, selected) }; }
    catch (reason) { return { error: String(reason) }; }
  }, [donor?.build, selected, lab.build]);
  const active = lab.entries.find(entry => entry.id === lab.id)!;
  return <section className="studio-surface studio-remix">
    <div className="studio-section-title"><h2>Remix {active.name}</h2><GitCompareArrows size={19}/></div>
    {!donor ? <p>Make an edit, create another build or capture a checkpoint to unlock remixing.</p> : <>
      <p>Borrow parts of a second build and preview them together. Both originals stay intact.</p>
      <label>Take changes from<SpringSelect value={donor.id} onChange={event => {
        setSource(event.target.value); setSelected([]); fail('');
      }}>{sources.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect></label>
      <div className="studio-mix-choices">{domains.map(([id,label,keys]) => <label key={id}>
        <input type="checkbox" checked={selected.includes(id)} onChange={event => setSelected(
          event.target.checked ? [...selected, id] : selected.filter(key => key !== id))}/>
        <span>{label}{keys.every(key => donor.build[key] === undefined) && <small>Clear in copy</small>}</span>
      </label>)}</div>
      {!domains.length && <p>These builds already match across the editable sections.</p>}
      {proposal?.error && <p role="alert">{proposal.error}</p>}
      {proposal?.build && <>
        <div className="studio-create">
          <label>New build name<Input value={name} maxLength={200} placeholder="My remix" onChange={event => setName(event.target.value)}/></label>
          <Button onClick={() => {
            try { if (lab.create(name.trim() || (active.name.slice(0, 188) + ' · Remix'), proposal.build)) onCreated(); }
            catch (reason) { fail(String(reason)); }
          }}><GitFork size={15}/> Create remix</Button>
        </div>
        <p>Check weapon sets, skill requirements and passive budgets below. Imported source files stay with their original build.</p>
        <Comparison before={lab.build} after={proposal.build}/>
      </>}
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}

const toolGroups = [
  { label: 'Build and plan', tools: [
    ['draft', Dices, 'Wild draft', 'Deal an unexpected build'],
    ['canvas', Workflow, 'Canvas', 'Connect skills and gear'],
    ['target', Target, 'Target build', 'Track another setup'],
    ['tree', SkillTreeIcon, 'Passive route', 'Queue tree goals'],
    ['campaign', Milestone, 'Campaign rewards', 'Review act choices'],
  ] },
  { label: 'Experiment and research', tools: [
    ['trial', FlaskConical, 'Trial', 'Mix links, uniques and paths'],
    ['interactions', TheorycraftingIcon, 'Skill map', 'Trace build interactions'],
    ['links', SkillsIcon, 'Link studio', 'Compare support sets'],
    ['stress', Shield, 'Defence test', 'Explore incoming hits'],
    ['compendium', CompendiumIcon, 'Compendium', 'Follow source links'],
  ] },
  { label: 'Gear and crafting', tools: [
    ['simulate', CraftingIcon, 'Craft simulation', 'Test up to 5,000 rolls'],
    ['scout', ItemLibraryIcon, 'Item scout', 'Compare a shortlist'],
    ['bench', GitFork, 'Craft branch', 'Compare alternate rolls'],
    ['loadout', Archive, 'Loadout', 'Stage a full outfit'],
  ] },
] as const;

export default function Studio({ active, build }: Props) {
  const lab = useLab();
  const [tab, change] = useState<StudioTab>(() =>
    !Object.keys(build).length && lab.entries.length === 1 ? 'New build' : 'Overview');
  const targetTab = useRef<HTMLButtonElement>(null);
  const starter = useStarterData(active && tab === 'New build');
  const { data, error } = useCalculationData(active && tab !== 'New build');
  useTool('overview', () => change('Overview'), active);
  useTool('target', () => change('Target'), active);
  useTool('new', () => change('New build'), active);
  useTool('remix', () => change('Remix'), active);
  useTool('compare', () => change('Compare'), active);
  useTool('projection', () => change('Projection'), active);
  useTool('roadmap', () => change('Progression'), active);
  useTool('guide', () => change('Guide'), active);
  if (!active && !starter.data) return null;
  const catalogs = data as Catalogs | undefined;
  return <section className="build-studio">
    <header className="studio-title"><h1>Build Studio</h1>
      <div className="studio-tabs" role="group" aria-label="Build Studio tools">
        {tabs.map(([id, Icon]) => <button key={id} ref={id === 'Target' ? targetTab : undefined} aria-pressed={tab === id} onClick={() => change(id)}>
          <Icon size={15}/>{id}</button>)}
        <ActionMenu label="Planning" selected={planningTools.find(([id]) => id === tab)?.[0]}
          actions={planningTools.map(([id, Icon, description]) => ({
            label: id, icon: <Icon size={16}/>, description, onSelect: () => change(id),
          }))}/>
      </div>
    </header>
    {tab === 'New build' && (starter.error ? <p role="alert">Unable to load the pinned starter catalog · {starter.error}</p>
      : !starter.data ? <p role="status">Loading pinned starter choices and validating the local patch…</p> : null)}
    {starter.data && <div hidden={tab !== 'New build'}><StartBuild data={starter.data}
      onCreated={() => change('Overview')} compareGuide={() => {
        change('Target');
        targetTab.current?.focus();
      }}/></div>}
    {tab !== 'New build' && (error ? <p role="alert">{error}</p> : !catalogs ? <p role="status">Loading character, tree, skill, equipment and calculation evidence…</p> :
      tab === 'Overview' ? <Overview data={catalogs} change={change}/> :
      tab === 'Target' ? <Suspense fallback={<p role="status">Opening target plan…</p>}><TargetScreen characters={catalogs.characters}/></Suspense> :
      tab === 'Compare' ? <ComparisonBoard/> :
      tab === 'Guide' ? <Suspense fallback={<p role="status">Preparing your guide…</p>}><Guide key={lab.id} data={catalogs}/></Suspense> :
      tab === 'Projection' ? <Projection/> :
      tab === 'Remix' ? <Remix key={lab.id} onCreated={() => change('Overview')}/> :
      <section className="studio-surface">
        {lab.id === 'working' ? <>
          <div className="studio-progression-intro">
            <Milestone size={25} aria-hidden="true"/>
            <div>
              <h2>Plan a leveling route</h2>
              <p>Save the working character as a variant to track milestones.{lab.entries.length > 1 && ' You can also open a saved build.'}</p>
            </div>
          </div>
          <div className="studio-progression-start">
            <QuickFork label="Save as variant" />
            {lab.entries.length > 1 &&
              <SpringSelect aria-label="Choose a saved build for progression" value=""
                onChange={event => { if (event.target.value) lab.select(event.target.value); }}>
                <option value="" disabled>Open a saved build</option>
                {lab.entries.filter(entry => entry.id !== 'working').map(entry =>
                  <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </SpringSelect>}
          </div>
        </> :
          <ProgressionRoadmap expanded/>}
      </section>)}
    {tab === 'Overview' && <section className="studio-workflows">
      <details>
        <summary><span><strong>More tools</strong><small>Planning, experiments, crafting and tracking</small></span><ChevronDown size={18} aria-hidden="true"/></summary>
        <div className="studio-workflow-groups">{toolGroups.map(group => <section key={group.label}>
          <h3>{group.label}</h3>
          <div>{group.tools.map(([route, Icon, title, hint]) =>
            <button type="button" key={route} onClick={() => openTool(route)}><Icon size={18}/><span><strong>{title}</strong><small>{hint}</small></span><ArrowUpRight size={14}/></button>)}</div>
        </section>)}</div>
      </details>
    </section>}
  </section>;
}
