import { Axe, BowArrow, CloseIcon, Crosshair, Flame, Hammer, Leaf, NotebookPen, Skull, Sword, Wand } from '@/components/ui/icons';
import { SupportSockets } from './SupportSockets';
import { resolveSelectedSkillGroup, selectedSkillGroups } from './selected-skill-group.ts';
import { hasHexblastScenario } from './skills-model';
import { gemCard, gemParts } from './gem-card';
import { ComponentDetails } from './ComponentDetails';
import { Artwork } from './Artwork';
import { useCallback, useId, useEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { Select } from '@/components/ui/select';
import type { Props } from './platform';
import { supportSockets, duplicateSkillGroup, readSkillGroups, supportAssessment, socketedSkillKind, isSocketableSpiritSkill, skillInfusionOptions, hasFrostboltOriginOption, hasFrostboltTargetOptions, hasMinionCountOption, hasFrenzyChargeOption, hasFlickerStrikeChargeOption, hasSalvoSealOption, projectileHitLimit, hasStealthProjectileOption, hasDarknessProjectileOption } from './skills-model';
import type { SkillGem, SkillsSnapshot, PoE2SkillGroup } from './skills-types';
import { weaponSetsFor } from './weaponSets';
import './skills.css';
import { ProposalPreview } from './ProposalPreview';
import { LinkStudio } from './link-studio/LinkStudio';
import { useLab } from './intelligence/lab';
import { GemProgression } from './link-studio/GemProgression';
import { ShoppingSheet } from './link-studio/ShoppingSheet';
import type { LinkDraft } from './link-studio/model';
import { useTool } from './tools';
import { SkillFinder, useSkillFinder } from './skill-index/SkillFinder';
import { emptyCriteria } from './skill-index/finder-model';
import { sendToNotes } from './notes/send';

const skillClasses = [
  ['Elemental', Flame], ['Occult', Skull], ['Primal', Leaf],
  ['Flail', 'M4 21 14 8m0 0 2-3 3 1 1 4m3 4-2 3h-4l-2-3 2-3h4z'],
  ['Mace', Hammer], ['Axe', Axe], ['Crossbow', Crosshair], ['Sword', Sword],
  ['Spear', 'M3 21 15 9m-2 2 2-6 7-3-3 7-6 2ZM3 17l4 4'],
  ['Bow', BowArrow], ['Quarterstaff', Wand],
  ['Dagger & Trap', 'M3 21l5-5m-4-4 8 8m-6-6L18 3l4-1-1 5-11 11'],
] as const;

type KindFilter = 'main' | 'all' | 'active' | 'spirit' | 'support';

function GemIcon({ gem }: { gem: SkillGem }) {
  return <Artwork name={gem.name} src={gem.icon} kind={gem.kind === 'support' ? 'support' : 'skill'} />;
}

function EffectRows({ lines }: { lines: string[] }) {
  return <ul className="gem-effect-rows">
    {lines.map(line => <li key={line}>
      {line.split(/([+−-]?\d+(?:\.\d+)?%?)/g).map((part, i) =>
        i % 2 ? <strong key={i}>{part}</strong> : part)}
    </li>)}
  </ul>;
}

function LinkedEffects({ group, gems, options }: {
  group: Record<string, unknown>;
  gems: SkillGem[];
  options: { gem: SkillGem }[];
}) {
  const ids = group.supports as string[];
  if (!ids?.length) return null;
  const metadata = group.supportMetadata as PoE2SkillGroup['supportMetadata'];
  const slots = [...supportSockets(ids, metadata), ...ids.slice(5)];
  return <section className="gem-effects linked-effects" aria-label="Socketed support effects">
    <h4>Support effects</h4>
    {slots.map((id, index) => {
      if (!id) return null;
      const gem = gems.find(row => row.id === id);
      const settings = metadata?.[id];
      const status = settings?.enabled === false ? 'Disabled'
        : settings?.verified === false || !options.some(row => row.gem.id === id)
          ? 'Compatibility unverified' : undefined;
      const card = gem && gemCard(gem, settings?.level ?? 1, settings?.quality ?? 0);
      const extra = gem ? gemParts(gem).filter(part => !part.skill.supportRules).map(part => ({
        name: part.name, lines: gemCard(gem, settings?.level ?? 1, settings?.quality ?? 0, part).effects,
      })).filter(part => part.lines.length) : [];
      const cost = card?.facts.find(([label]) => label === 'Cost multiplier')?.[1];
      const source = (index < 5 ? 'Socket ' + (index + 1) : 'Imported') + ' · ' + (gem?.name ?? id);
      return <div className="linked-effect" key={id} role="group" aria-label={source} title={source}>
        <span className="effect-slot" aria-hidden="true">{index < 5 ? index + 1 : '+'}</span>
        <div>
        {status ? <p>{gem?.name ?? id} · {status}</p> : <>
          {cost && <small className="effect-cost">Cost multiplier {cost}</small>}
          {card?.effects.length
            ? <EffectRows lines={[...card.effects, ...(settings?.quality ? card.qualityEffects : [])]}/>
            : <p>Direct modifier text unavailable in the source data.</p>}
          {extra.map(part => <div key={part.name} className="effect-part">
            <span>{part.name} · </span>
            <EffectRows lines={part.lines}/>
          </div>)}
        </>}
        </div>
      </div>;
    })}
  </section>;
}

function GemCardView({ selectedGem, level, quality, tools, controls, children }: {
  children?: React.ReactNode;
  tools?: React.ReactNode;
  controls?: React.ReactNode;
  selectedGem: SkillGem; level: number; quality: number;
}) {
  const uid = useId();
  const [current, setCurrent] = useState(0);
  const parts = useMemo(() => gemParts(selectedGem), [selectedGem]);
  const part = parts[current];
  const card = gemCard(selectedGem, level, quality, part);
  const definition = part?.skill ?? selectedGem.skillDefinitions.find(d => d.primary) ?? selectedGem.skillDefinitions[0];
  const selectedSet = part?.set ?? definition?.statSets[0];
  return (
    <article className="gem-card" data-gem-role={selectedGem.gemType}>
      <div className="poe2-skill-detail-title"><GemIcon gem={selectedGem}/>
        <div><h3>{selectedGem.name}</h3><span>{card.type}</span>
          {card.tags && <span className="gem-tags"> · {card.tags}</span>}
        </div>
      </div>
      {controls}
      {tools}
      {card.facts.length > 0 && <dl>{card.facts.map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      <p className="gem-flavour">{part?.skill.description || selectedGem.description || selectedGem.skillDefinitions[0]?.description}</p>
      {parts.length > 1 && <div className="gem-tabs" role="tablist" aria-label="Skill parts">
        {parts.map((entry, index) => <button type="button" role="tab" key={index}
          id={uid + '-tab-' + index} aria-selected={index === current} aria-controls={uid + '-effects'}
          tabIndex={index === current ? 0 : -1} onClick={() => setCurrent(index)}
          onKeyDown={event => {
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? parts.length - 1
              : event.key === 'ArrowRight' ? (index + 1) % parts.length
              : event.key === 'ArrowLeft' ? (index + parts.length - 1) % parts.length : -1;
            if (next < 0) return;
            event.preventDefault();
            setCurrent(next);
            document.getElementById(uid + '-tab-' + next)?.focus();
          }}>{entry.name}</button>)}
      </div>}
      <div id={uid + '-effects'} role={parts.length > 1 ? 'tabpanel' : undefined}
        aria-labelledby={parts.length > 1 ? uid + '-tab-' + current : undefined}>
      {!card.effects.length && <p className="gem-effects">No modifier text supplied for this part at this level.</p>}
      {card.effects.length > 0 && <div className="gem-effects"><h4>{selectedGem.kind === 'support' ? 'Support effects' : 'Skill effects'}</h4><EffectRows lines={card.effects}/></div>}
      {(card.qualityEffects.length > 0 || (current === 0 && selectedGem.qualityApplicable)) && <div className="gem-quality">
        <strong>Quality · </strong>
        {card.qualityEffects.length ? <EffectRows lines={card.qualityEffects}/> : <p>Quality text unavailable</p>}
      </div>}
      </div>
      {children}
      {selectedSet && definition && <ComponentDetails gem={selectedGem} preview selection={{
        gemId: selectedGem.id, definitionId: definition.id, setId: selectedSet.id,
        level, quality, additional: false,
      }} />}
    </article>
  );
}

function attributeRequirement(gem: SkillGem) {
  const weights = gem.requirementWeights;
  const total = weights.strength + weights.dexterity + weights.intelligence;
  if (!total) return 'No attribute requirement in source record';
  return `Attribute alignment · ${[
    ['Strength', weights.strength], ['Dexterity', weights.dexterity], ['Intelligence', weights.intelligence],
  ].filter(([, value]) => value).map(([name, value]) => `${name} ${Math.round(Number(value) / total * 100)}%`).join(' · ')}`;
}

export default function Skills({ build, patch, active }: Props) {
  const {id:characterId} = useLab();
  const [catalog, setCatalog] = useState<SkillsSnapshot>();
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('main');
  const [skillClass, setSkillClass] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(180);
  const [selectedId, setSelectedId] = useState('');
  const workspace = useRef<HTMLDivElement>(null);
  const jump = useCallback((panel: 'library' | 'detail' | 'sockets') => {
    const root = workspace.current;
    if (!root?.querySelector<HTMLElement>('.skills-jump')?.offsetWidth) return;
    const selector = {
      library: '.poe2-skill-browser',
      detail: '.poe2-skill-detail',
      sockets: '.socket-panel',
    }[panel];
    const target = root.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  }, []);
  const inspectGem = useCallback((id: string) => {
    setSelectedId(id);
    requestAnimationFrame(() => jump('detail'));
  }, [jump]);
  useEffect(() => {
    const reveal = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind === 'Gem' && typeof detail.id === 'string') inspectGem(detail.id);
    };
    window.addEventListener('poe2:reveal', reveal);
    return () => window.removeEventListener('poe2:reveal', reveal);
  }, [inspectGem]);
  const [replacementIds, setReplacementIds] = useState<Record<string, string>>({});
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [preview, setPreview] = useState({ id: '', level: 1, quality: 0 });
  const [status, setStatus] = useState('');
  const [linkDrafts, setLinkDrafts] = useState<Record<string, LinkDraft[]>>({});
  const [linkOpenTarget, setLinkOpenTarget] = useState<string>();
  const [socketSearchRequest, setSocketSearchRequest] = useState<{ skillId: string; supportId: string }>();

  useEffect(() => {
    if (!active || catalog) return;
    let current = true;
    fetchJson<SkillsSnapshot>('/poe2/skills/data.json').then(data => {
      if (current && data.game === 'poe2' && Array.isArray(data.gems)) {
        setCatalog(data);
        setSelectedId(current => current || data.gems.find(gem => gem.name === 'Fireball' && gem.kind === 'active')?.id || '');
        setLoadError('');
      }
    }).catch(() => { if (current) setLoadError('The offline PoE2 skill catalog could not load. Retry the local data read.'); });
    return () => { current = false; };
  }, [active, catalog, retry]);

  useEffect(() => {
    if (!catalog) return;
    setGroups(readSkillGroups(build.poe2Skills, catalog.gems) as Array<Record<string, unknown>>);
  }, [catalog, build.poe2Skills]);

  useEffect(() => {
    const rows = Array.isArray(build.poe2Skills) ? build.poe2Skills as Array<Record<string, unknown>> : [];
    const group = resolveSelectedSkillGroup(rows, Number(build.weaponSet ?? 1));
    if (typeof group?.skillId === 'string') setSelectedId(group.skillId);
  }, [build.poe2Skills, build.weaponSet]);

  const gems = useMemo(() => catalog?.gems.filter(gem => gem.name !== 'Coming Soon') ?? [], [catalog]);
  const finder = useSkillFinder(gems, build, active);
  function clearFilters() {
    setQuery('');
    setKind('main');
    setSkillClass('');
    finder.setCriteria(emptyCriteria);
  }
  // The editor must retain access to a disabled group's controls so it can be
  // enabled again. Calculation requires an enabled, unambiguous selection.
  const editingGroups = selectedSkillGroups(groups, Number(build.weaponSet ?? 1));
  const selectedGroup = editingGroups.length === 1 ? editingGroups[0] : undefined;
  const selectedGem = gems.find(gem => gem.id === selectedId) ?? gems.find(gem => gem.id === selectedGroup?.skillId);
  const directGroups = selectedSkillGroups(Array.isArray(build.poe2Skills) ? build.poe2Skills as Array<Record<string, unknown>> : [], Number(build.weaponSet ?? 1));
  const selectedSocketGroup = directGroups.length === 1 ? directGroups[0] : undefined;
  const selectedSocketSkill = gems.find(gem => gem.id === selectedSocketGroup?.skillId && gem.kind === 'active' && gem.selectable);
  const selectedSupportAlreadyLinked = selectedGem?.kind === 'support' && Array.isArray(selectedSocketGroup?.supports)
    && (selectedSocketGroup.supports as string[]).includes(selectedGem.id);
  const selectedSupportAssessment = selectedGem?.kind === 'support' && selectedSocketSkill
    ? supportAssessment(selectedSocketSkill, selectedGem, catalog?.skillTypes ?? []) : undefined;
  const directTarget = gems.find(gem => gem.id === (directGroups[0]?.skillId ?? selectedGroup?.skillId) && gem.kind === 'active' && gem.selectable)
    ?? (selectedGem?.kind === 'active' && selectedGem.selectable ? selectedGem : undefined)
    ?? gems.find(gem => gem.kind === 'active' && gem.selectable);
  useTool('links', () => {
    if (!directTarget) return;
    setSelectedId(directTarget.id);
    setLinkOpenTarget(directTarget.id);
  }, active && !!catalog && !!directTarget);
  const comingSoon = skillClass && kind === 'main' &&
    !gems.some(gem => gem.kind === 'active' && gem.craftingTypes?.includes(skillClass)) &&
    catalog?.gems.some(gem => gem.name === 'Coming Soon' && gem.craftingTypes?.includes(skillClass));
  const matching = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const matches = gems.filter(gem => {
      if (!finder.matches.has(gem.id)) return false;
      if (skillClass && !gem.craftingTypes?.includes(skillClass)) return false;
      if (kind === 'main' ? gem.gemType === 'support' : kind !== 'all' && gem.gemType !== kind) return false;
      if (!term) return true;
      return `${gem.name} ${gem.id} ${gem.tags.join(' ')} ${gem.tagLabels.join(' ')} ${gem.skillDefinitions.map(def => `${def.displayName} ${def.description}`).join(' ')}`.toLocaleLowerCase().includes(term);
    });
    if (skillClass) matches.sort((a, b) => (a.craftingLevel ?? 99) - (b.craftingLevel ?? 99));
    return matches;
  }, [gems, kind, query, skillClass, finder.matches]);
  const supportOptions = useMemo(() => selectedGem?.kind !== 'active' ? [] : gems.filter(gem => gem.gemType === 'support').map(gem => ({
    gem,
    assessment: supportAssessment(selectedGem, gem, catalog?.skillTypes ?? []),
  })).filter(row => row.assessment.state === 'eligible' || row.assessment.state === 'recommended')
    .sort((a, b) => Number(b.assessment.state === 'recommended') - Number(a.assessment.state === 'recommended')), [catalog?.skillTypes, gems, selectedGem]);
  const socketKind = selectedGroup && typeof selectedGroup.skillId === 'string'
    ? socketedSkillKind(selectedGroup.skillId) : undefined;
  const socketedIds = Array.isArray(selectedGroup?.socketedSkillIds)
    ? selectedGroup.socketedSkillIds as string[] : undefined;
  const socketOptions = socketKind ? gems.filter(gem => isSocketableSpiritSkill(gem, socketKind)) : [];
  const selectedSupports = Array.isArray(selectedGroup?.supports) ? selectedGroup.supports as string[] : [];

  useEffect(() => { setVisibleLimit(180); }, [query, kind, skillClass, finder.criteria]);

  function saveGroups(next: Array<Record<string, unknown>>) {
    setGroups(next);
    patch({ poe2Skills: next });
    setStatus('Saved');
  }

  function activateGroup(group: Record<string, unknown>) {
    if (!active || typeof group.groupId !== 'string') return;
    const weaponSet = Number(build.weaponSet ?? 1);
    const next = groups.map(row => row.weaponSet === weaponSet ? { ...row, selected: row.groupId === group.groupId } : row);
    saveGroups(next);
    if (typeof group.skillId === 'string') setSelectedId(group.skillId);
  }

  function addGemAsGroup(gem: SkillGem, separate = false, links?: Pick<PoE2SkillGroup, 'supports' | 'supportMetadata'>) {
    if (!active || !gem.selectable || gem.kind !== 'active') return;
    const weaponSet = Number(build.weaponSet ?? 1);
    const matchingIndex = separate ? -1 : groups.findIndex(group => group.skillId === gem.id && group.weaponSet === weaponSet);
    if (matchingIndex >= 0) {
      activateGroup(groups[matchingIndex]);
      return;
    }
    if (groups.length >= 100) return;
    let suffix = 1;
    let groupId = `skill-${gem.id}`;
    while (groups.some(group => group.groupId === groupId)) groupId = `skill-${gem.id}-${suffix++}`;
    const next = groups.map(row => row.weaponSet === weaponSet ? { ...row, selected: false } : row);
    const row = {
      groupId,
      name: groups.some(group => group.name === gem.name) ? `${gem.name} ${suffix}` : gem.name,
      skillId: gem.id,
      level,
      quality,
      supports: [],
      ...links,
      selected: true,
      weaponSet,
    };
    next.push(row);
    saveGroups(next);
    setSelectedId(gem.id);
  }

  function removeGroup(group: Record<string, unknown>) {
    if (!active) return;
    const remaining = groups.filter(row => row.groupId !== group.groupId);
    const wasSelected = group.selected === true;
    let selectedNext = false;
    const next = remaining.map(row => {
      if (wasSelected && !selectedNext && row.weaponSet === group.weaponSet) {
        selectedNext = true;
        return { ...row, selected: true };
      }
      return row;
    });
    saveGroups(next);
  }

  function duplicateGroup(group: Record<string, unknown>) {
    if (!active || groups.length >= 100 || typeof group.groupId !== 'string') return;
    const next = duplicateSkillGroup(groups, { ...group, weaponSet: Number(group.weaponSet ?? build.weaponSet ?? 1) });
    saveGroups(next);
    if (typeof group.skillId === 'string') setSelectedId(group.skillId);
  }

  function updateSelected(change: Record<string, unknown>) {
    if (!selectedGroup) return;
    if (Array.isArray(change.supports) && selectedGroup.supportMetadata && typeof selectedGroup.supportMetadata === 'object') {
      const metadata = selectedGroup.supportMetadata as Record<string, unknown>;
      change = { ...change, supportMetadata: Object.fromEntries(change.supports.filter((id): id is string => typeof id === 'string' && Object.hasOwn(metadata, id)).map(id => [id, metadata[id]])) };
    }
    saveGroups(groups.map(group => group.groupId === selectedGroup.groupId ? { ...group, ...change } :
      change.weaponSet !== undefined && group.weaponSet === change.weaponSet ? { ...group, selected: false } : group));
  }

  function updateSupportMetadata(id: string, change: Record<string, unknown>) {
    if (!selectedGroup) return;
    const all = selectedGroup.supportMetadata && typeof selectedGroup.supportMetadata === 'object' ? selectedGroup.supportMetadata as Record<string, Record<string, unknown>> : {};
    const next = { ...all[id], ...change };
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
    updateSelected({ supportMetadata: { ...all, [id]: next } });
  }

  function openSelectedSupportSockets() {
    if (!selectedGem || selectedGem.kind !== 'support' || !selectedSocketSkill) return;
    const canFilterToSupport = selectedSupportAssessment?.state === 'eligible' || selectedSupportAssessment?.state === 'recommended';
    setSocketSearchRequest(canFilterToSupport && !selectedSupportAlreadyLinked
      ? { skillId: selectedSocketSkill.id, supportId: selectedGem.id } : undefined);
    setSelectedId(selectedSocketSkill.id);
    requestAnimationFrame(() => jump('sockets'));
  }

  const editing = selectedGroup && selectedGroup.skillId === selectedGem?.id;
  const weaponSet = Number(build.weaponSet ?? 1);
  const socketGroup = editing ? selectedGroup : groups.find(group =>
    group.weaponSet === weaponSet && group.skillId === selectedGem?.id);
  const draftKey = JSON.stringify([characterId,selectedGem?.id,weaponSet,socketGroup?.groupId,
    socketGroup?.skillDefinitionId,socketGroup?.statSetId]);
  const level = editing ? Number(selectedGroup.level ?? 1) : preview.id === selectedId ? preview.level : 1;
  const quality = editing ? Number(selectedGroup.quality ?? 0) : preview.id === selectedId ? preview.quality : 0;
  function adjust(key: 'level' | 'quality', value: number) {
    if (!selectedGem) return;
    const limit = key === 'level' ? selectedGem.maxLevel ?? 40 : selectedGem.maxQuality;
    const next = Math.max(key === 'level' ? 1 : 0, Math.min(limit, Math.trunc(value)));
    if (editing) updateSelected({ [key]: next });
    else setPreview({ id: selectedGem.id, level, quality, [key]: next });
  }

  return <div className="poe2-skills" ref={workspace}>
    <header className="poe2-skills-header">
      <div className="skills-title-block"><h1>Skills</h1>{catalog && <div className="skills-catalog-stats" aria-label="Gem catalog totals"><span data-role="active">{gems.filter(gem => gem.gemType === 'active').length} active</span><span data-role="spirit">{catalog.gemCounts.spirit} spirit</span><span data-role="support">{gems.filter(gem => gem.gemType === 'support').length} support</span></div>}</div>
      {catalog && <ShoppingSheet saved={build.poe2Skills} gems={gems} skillTypes={catalog.skillTypes}/>}
    </header>
    {loadError && <Panel title="Skill data unavailable"><p role="alert">{loadError}</p><Button variant="outline" onClick={() => { setCatalog(undefined); setRetry(value => value + 1); }}>Retry</Button></Panel>}
    {!catalog && !loadError && <p role="status">Loading the offline PoE2 gem catalog…</p>}
    {catalog && <div className={`poe2-skills-layout${selectedGem?.kind === 'active' ? ' has-sockets' : ''}`}>
      <section className="poe2-skill-browser" tabIndex={-1} aria-label="PoE2 gem catalog">
        <header className="skill-panel-heading">
          <h2>Gem library</h2>
          {skillClass && <Button variant="ghost" size="xs" className="skill-filter-active"
            aria-label={'Clear ' + skillClass + ' class'} onClick={() => setSkillClass('')}>
            {skillClass} <CloseIcon size={12} aria-hidden />
          </Button>}
          <span role="status">{matching.length} {matching.length === 1 ? 'gem' : 'gems'}</span>
        </header>
        <div className="poe2-skill-filters">
          <label>Search gems<Input type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Name or tag" title="Search by name, ID, tag or effect" /></label>
          <label>Gem type<Select aria-label="Gem type" value={kind} onChange={event => setKind(event.target.value as KindFilter)}>
            <option value="main">Skill gems</option>
            <option value="active">Active</option>
            <option value="spirit">Spirit</option>
            <option value="support">Support</option>
            <option value="all">All types</option>
          </Select></label>
        </div>
        <SkillFinder state={finder}/>
        <details className="skill-class-disclosure" open={Boolean(skillClass)}>
          <summary>{skillClass ? `Class · ${skillClass}` : 'Filter by class or weapon'}</summary>
          <div className="skill-classes" role="group" aria-label="Skill class">
            <button type="button" aria-pressed={!skillClass} onClick={() => setSkillClass('')}>All gems</button>
            {skillClasses.map(([name, Icon]) => <button type="button" key={name}
              aria-pressed={skillClass === name} title={name} onClick={() => setSkillClass(name)}>
              {typeof Icon === 'string'
                ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={Icon}/></svg>
                : <Icon aria-hidden="true"/>}
              {name === 'Dagger & Trap' ? 'Dagger' : name}
            </button>)}
          </div>
        </details>
        <div key={JSON.stringify([skillClass, kind, query, finder.criteria])} className="poe2-skill-results" role="list" aria-label={`${matching.length} gems`}>
          {matching.slice(0, visibleLimit).map(gem => <button type="button" role="listitem" className={`poe2-skill-result${selectedGem?.id === gem.id ? ' is-selected' : ''}`} key={gem.id} data-gem-role={gem.gemType} aria-current={selectedGem?.id === gem.id ? 'true' : undefined} title={gem.name} onClick={() => inspectGem(gem.id)}>
            {skillClass && gem.craftingLevel && <small className="skill-tier">T{gem.craftingLevel}</small>}
            <GemIcon gem={gem} /><span className="skill-gallery-info"><strong>{gem.name}</strong><small className="skill-gallery-role">{gem.gemType === 'spirit' ? 'Spirit gem' : gem.gemType === 'support' ? 'Support gem' : 'Active skill'}{!gem.selectable ? ' · granted/internal' : ''}</small></span>
          </button>)}
          {!matching.length && <p className="skill-empty">
            {comingSoon ? skillClass + ' skills are coming soon.' : 'No gems match these filters.'}
            <Button variant="outline" size="sm" onClick={clearFilters}>Reset filters</Button>
          </p>}
          {matching.length > visibleLimit && <Button variant="ghost" onClick={() => setVisibleLimit(value => Math.min(matching.length, value + 180))}>Load more gems ({matching.length - visibleLimit} remaining)</Button>}
        </div>
      </section>
      {selectedGem ? <section key={selectedGem.id} className="poe2-skill-detail" tabIndex={-1} data-gem-role={selectedGem.gemType} data-editing={Boolean(editing)} aria-label={`${selectedGem.name} details`}>
        <header className="skill-panel-heading">
          <h2>{selectedGem.kind === 'active' ? 'Selected skill' : 'Selected support'}</h2>
          <span className={`skills-selection-state${editing ? ' is-committed' : ' is-preview'}`}>
            {editing ? `Committed group · Set ${Number(selectedGroup?.weaponSet ?? weaponSet)}` : `Catalog preview · Set ${weaponSet}`}
          </span>
          <div className="skills-jump">
            <Button size="xs" variant="outline" onClick={() => jump('library')}>Library</Button>
            {selectedGem.kind === 'active' &&
              <Button size="xs" variant="outline" onClick={() => jump('sockets')}>Sockets</Button>}
          </div>
        </header>
        <GemCardView selectedGem={selectedGem} level={level} quality={quality} tools={<details className="skills-tools-disclosure">
          <summary>Gem tools</summary>
          <div className="skills-experiment-tools">
            <GemProgression gem={selectedGem} current={level} editing={Boolean(editing)} onApply={value => adjust('level', value)}/>
            {selectedGem.kind === 'active' && selectedGem.selectable && <LinkStudio key={draftKey}
              skill={selectedGem} gems={gems} options={supportOptions} group={socketGroup}
              groups={groups} set={weaponSet} level={level} quality={quality} build={build}
              active={active} onSave={saveGroups} drafts={linkDrafts[draftKey] ?? []}
              skillTypes={catalog.skillTypes} openRequested={linkOpenTarget === selectedGem.id}
              onOpenRequestHandled={() => setLinkOpenTarget(undefined)}
              onDraftsChange={drafts => setLinkDrafts(rows => ({ ...rows, [draftKey]: drafts }))}/>}
            <Button size="sm" variant="outline" onClick={()=>sendToNotes({kind:selectedGem.kind==='support'?'support':'skill',sourceId:selectedGem.id,title:selectedGem.name},
              (editing?'Selected group':'Gem preview')+' · Level '+level+' · Quality '+quality+'%')}><NotebookPen size={14}/> Add to Notes</Button>
          </div>
        </details>} controls={selectedGem.kind === 'support' ? <div className="skills-support-route">
          <div>
            <strong>{selectedSocketSkill ? `Support sockets · ${selectedSocketSkill.name}` : 'Support sockets'}</strong>
            <p>{!selectedSocketSkill ? 'Select one active skill group to manage its sockets.'
              : selectedSupportAlreadyLinked ? `${selectedGem.name} is already linked in this group.`
                : selectedSupportAssessment?.state === 'eligible' || selectedSupportAssessment?.state === 'recommended'
                  ? `Check this support in ${selectedSocketSkill.name} sockets. Nothing saves until you choose it.`
                  : `Compatibility with ${selectedSocketSkill.name} is not confirmed. It will not appear as an addable support.`}</p>
          </div>
          {selectedSocketSkill && <Button size="sm" variant="outline" disabled={!active}
            aria-label={`${selectedSupportAlreadyLinked ? 'Review' : 'Open'} support sockets for ${selectedSocketSkill.name}`}
            onClick={openSelectedSupportSockets}>{selectedSupportAlreadyLinked ? 'Review sockets' : 'Open sockets'}</Button>}
          {!active && selectedSocketSkill && <small>Activate this pane to edit the build.</small>}
        </div> : selectedGem.kind === 'active' && <div className="skills-quick-controls">
          <label>{editing ? 'Skill level' : 'Preview level'}<Input type="number" min="1" max={selectedGem.maxLevel ?? 40} value={level} onChange={event => adjust('level', Number(event.target.value))}/></label>
          {selectedGem.qualityApplicable && <label>Quality (%)<Input type="number" min="0" max={selectedGem.maxQuality} value={quality} onChange={event => adjust('quality', Number(event.target.value))}/></label>}
          {selectedGem.selectable && !editing && <Button disabled={!socketGroup && groups.length >= 100}
            onClick={() => addGemAsGroup(selectedGem)}>
            {socketGroup ? 'Select existing group' : 'Add to this set'}
          </Button>}
        </div>}>
          {socketGroup && <LinkedEffects group={socketGroup} gems={gems} options={supportOptions}/>}
        </GemCardView>
        {selectedGem.kind === 'active' && <div className="poe2-skill-controls">          {editing && hasMinionCountOption(selectedGem) && <label>Active minions
            <Input type="number" min="0" step="1" aria-label="Active minions"
              value={typeof selectedGroup.activeMinionCount === 'number' ? selectedGroup.activeMinionCount : ''}
              onChange={event => {
                const value = event.target.valueAsNumber;
                updateSelected({ activeMinionCount: Number.isSafeInteger(value) && value >= 0 ? value : undefined });
              }} />
          </label>}
          {editing && skillInfusionOptions(selectedGem).length > 0 && <label>Consumed infusion
            <Select aria-label="Consumed infusion" value={String(selectedGroup.skillInfusion ?? '')}
              onChange={event => updateSelected({ skillInfusion: event.target.value || undefined })}>
              <option value="">Unknown</option>
              {skillInfusionOptions(selectedGem).map(option => <option key={option} value={option}>
                {option === 'none' ? 'None' : option === 'fire' ? 'Fire' : option === 'cold' ? 'Cold' : 'Lightning'}
              </option>)}
            </Select>
          </label>}
          {editing && hasFrostboltOriginOption(selectedGem) && <label>Nova origin
            <Select aria-label="Nova origin" value={typeof selectedGroup.nearFrostbolt === 'boolean'
              ? selectedGroup.nearFrostbolt ? 'frostbolt' : 'player' : ''}
              onChange={event => updateSelected({ nearFrostbolt: event.target.value === ''
                ? undefined : event.target.value === 'frostbolt' })}>
              <option value="">Unknown</option>
              <option value="player">Player</option>
              <option value="frostbolt">Frostbolt</option>
            </Select>
          </label>}
          {editing && selectedGem.skillDefinitions.some(definition => definition.id === 'bone_cage') && <label>One spike hits the target per cast
            <Select aria-label="One spike hits the target per cast" value={typeof selectedGroup.boneCageSingleSpike === 'boolean' ? selectedGroup.boneCageSingleSpike ? 'yes' : 'no' : ''}
              onChange={event => updateSelected({ boneCageSingleSpike: event.target.value === '' ? undefined : event.target.value === 'yes' })}>
              <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
            </Select>
          </label>}
          {editing && hasHexblastScenario(selectedGem) && <>
            {([
              ['hexblastIsolatedTarget', 'Only one cursed target'],
              ['hexblastCurseReapplied', 'Curse reapplied before every cast'],
            ] as const).map(([key, label]) => <label key={key}>{label}
              <Select aria-label={label} value={typeof selectedGroup[key] === 'boolean' ? selectedGroup[key] ? 'yes' : 'no' : ''}
                onChange={event => updateSelected({ [key]: event.target.value === '' ? undefined : event.target.value === 'yes' })}>
                <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
              </Select>
            </label>)}
            <label>Curse duration expired
              <Select aria-label="Curse duration expired" value={typeof selectedGroup.hexblastCurseExpiredFraction === 'number'
                ? selectedGroup.hexblastCurseExpiredFraction >= 0.5 ? 'mature' : 'fresh' : ''}
                onChange={event => updateSelected({ hexblastCurseExpiredFraction: event.target.value === ''
                  ? undefined : event.target.value === 'mature' ? 0.5 : 0 })}>
                <option value="">Unknown</option><option value="fresh">Less than half</option><option value="mature">At least half</option>
              </Select>
            </label>
            <p>Hexblast requires zero quality for this calculation. Curse application time is excluded.</p>
          </>}
          {editing && hasFrostboltTargetOptions(selectedGem) && ([
            ['firstEnemyHit', 'First enemy hit by Frostbolt'],
            ['terrainExplosionHitsTarget', 'Terrain explosion hits target'],
          ] as const).map(([key, label]) => <label key={key}>{label}
            <Select aria-label={label} value={typeof selectedGroup[key] === 'boolean'
              ? selectedGroup[key] ? 'yes' : 'no' : ''}
              onChange={event => updateSelected({ [key]: event.target.value === ''
                ? undefined : event.target.value === 'yes' })}>
              <option value="">Unknown</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </Select>
          </label>)}
          {editing && hasFrenzyChargeOption(selectedGem) && <label>Frenzy Charges before use
            <Input aria-label="Frenzy Charges before use" type="number" min="0" step="1"
              value={typeof selectedGroup.frenzyCharges === 'number' ? selectedGroup.frenzyCharges : ''} placeholder="Unknown"
              onChange={event => {
                const value = event.target.valueAsNumber;
                if (event.target.value === '') updateSelected({ frenzyCharges: undefined });
                else if (Number.isSafeInteger(value) && value >= 0) updateSelected({ frenzyCharges: value });
              }} />
          </label>}
          {editing && hasFlickerStrikeChargeOption(selectedGem) && <label>Power Charges before use
            <Input aria-label="Power Charges before use" type="number" min="0" step="1"
              value={typeof selectedGroup.powerCharges === 'number' ? selectedGroup.powerCharges : ''} placeholder="Unknown"
              onChange={event => {
                const value = event.target.valueAsNumber;
                if (event.target.value === '') updateSelected({ powerCharges: undefined });
                else if (Number.isSafeInteger(value) && value >= 0) updateSelected({ powerCharges: value });
              }} />
          </label>}
          {editing && hasSalvoSealOption(selectedGem) && <label>Seals before use
            <Select aria-label="Seals before use" value={String(selectedGroup.seals ?? '')}
              onChange={event => updateSelected({ seals: event.target.value === '' ? undefined : Number(event.target.value) })}>
              <option value="">Unknown</option>
              {Array.from({ length: 11 }, (_, count) => <option key={count} value={count}>{count}</option>)}
            </Select>
          </label>}
          {editing && projectileHitLimit(selectedGem) !== undefined && <label>Projectile hits
            <Select aria-label="Projectile hits" value={String(selectedGroup.projectileHits ?? '')}
              onChange={event => updateSelected({ projectileHits: event.target.value === ''
                ? undefined : Number(event.target.value) })}>
              <option value="">Unknown</option>
              {Array.from({ length: projectileHitLimit(selectedGem)! }, (_, index) => index + 1)
                .map(count => <option key={count} value={count}>{count}</option>)}
            </Select>
          </label>}
          {editing && hasStealthProjectileOption(selectedGem) && <label>Used from Stealth
            <Select aria-label="Used from Stealth" value={typeof selectedGroup.fromStealth === 'boolean'
              ? selectedGroup.fromStealth ? 'yes' : 'no' : ''}
              onChange={event => updateSelected({ fromStealth: event.target.value === ''
                ? undefined : event.target.value === 'yes' })}>
              <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
            </Select>
          </label>}
          {editing && hasDarknessProjectileOption(selectedGem) && <label>Darkness spent
            <Input aria-label="Darkness spent" type="number" min="0" step="1"
              value={typeof selectedGroup.darknessSpent === 'number' ? selectedGroup.darknessSpent : ''} placeholder="Unknown"
              onChange={event => {
                const value = event.target.valueAsNumber;
                if (event.target.value === '') updateSelected({ darknessSpent: undefined });
                else if (Number.isSafeInteger(value) && value >= 0) updateSelected({ darknessSpent: value });
              }} />
          </label>}
          {editing && <label>Weapon set<Select aria-label="Skill weapon set" value={String(selectedGroup.weaponSet ?? build.weaponSet ?? 1)} onChange={event => updateSelected({ weaponSet: Number(event.target.value) })}>
            {weaponSetsFor(build).map(set => <option key={set} value={set}>Set {set}</option>)}
          </Select></label>}
          {editing && <label>Calculated part (PoB index)<Input type="number" min="1" max="100" value={Number(selectedGroup.skillPart ?? 1)} onChange={event => updateSelected({ skillPart: Math.max(1, Math.min(100, Math.trunc(Number(event.target.value)) || 1)) })} /></label>}
        </div>}
        {selectedGem.kind === 'active' && selectedGem.selectable && (socketGroup || groups.length >= 100) &&
          <div className="poe2-skill-group-tools">
            {groups.length >= 100
              ? <span role="status">100 groups saved. Remove a group to add another.</span>
              : <Button variant="outline" onClick={() => addGemAsGroup(selectedGem, true)}>Add as new group</Button>}
          </div>}
        <details className="poe2-skill-source-details"><summary>Gem details</summary>
          <code>{selectedGem.id}</code>
          <p>Base gem values. Quality effects are shown for reference and excluded from calculated totals.</p>

          <p>{selectedGem.itemClass} · {selectedGem.releaseState} · {catalog.sourceVersion}</p>
          <div className="poe2-skill-tags">{selectedGem.tagLabels.map((tag, index) => <span key={`${selectedGem.tags[index]}:${index}`}>{tag}</span>)}</div>
          <p className="poe2-skill-requirement">{attributeRequirement(selectedGem)}</p>
          <p className="poe2-skill-requirement">Grants: {selectedGem.grantIds.length ? selectedGem.grantIds.join(', ') : 'none in source record'}</p>
        </details>
        {!selectedGem.selectable && selectedGem.kind !== 'support' && <p className="poe2-skill-note">{selectedGem.selectabilityReason}</p>}
        {selectedGem.kind === 'active' && selectedGem.selectable && <>
          <section className="poe2-skill-groups" aria-label="Saved skill groups"><h4>Skill groups · Set {String(build.weaponSet ?? 1)}</h4>
            {groups.filter(group => group.weaponSet === Number(build.weaponSet ?? 1)).length ? groups.filter(group => group.weaponSet === Number(build.weaponSet ?? 1)).map(group => <div className={`poe2-skill-group-row${group.selected ? ' is-selected' : ''}`} key={String(group.groupId)}>
              <Button variant={group.selected ? 'secondary' : 'ghost'} onClick={() => activateGroup(group)}>{String(group.name ?? group.skillId)}</Button>
              <Button variant="ghost" disabled={groups.length >= 100} aria-label={`Duplicate ${String(group.name ?? group.skillId)}`} onClick={() => duplicateGroup(group)}>Duplicate</Button>
              <Button variant="ghost" aria-label={`Remove ${String(group.name ?? group.skillId)}`} onClick={() => removeGroup(group)}>Remove</Button>
              {group.selected === true && <Input aria-label="Rename selected skill group" value={String(group.name ?? '')} onChange={event => updateSelected({ name: event.target.value })} />}
              {group.selected === true && <label><input type="checkbox" checked={group.enabled !== false} onChange={event => updateSelected({ enabled: event.target.checked })} /> Enabled</label>}
            </div>) : <p>No skill groups in this weapon set yet.</p>}
          </section>
          {selectedGroup?.skillId === selectedGem.id && socketKind && <div className="poe2-skill-supports">
            <h4>Socketed {socketKind} skills</h4>
            {socketedIds === undefined ? <>
              <p>Socketed skills are unknown. Configure them to calculate Spirit reservation.</p>
              <Button variant="outline" onClick={() => updateSelected({ socketedSkillIds: [] })}>Configure socketed skills</Button>
            </> : <>
              <p>Select the skills actually socketed in this gem.</p>
              {socketOptions.map(gem => <label key={gem.id}>
                <input type="checkbox" checked={socketedIds.includes(gem.id)}
                  onChange={event => updateSelected({ socketedSkillIds: event.target.checked
                    ? [...socketedIds, gem.id] : socketedIds.filter(id => id !== gem.id) })} />
                {' '}{gem.name}
              </label>)}
            </>}
          </div>}
          {selectedGroup?.skillId === selectedGem.id && selectedSupports.length > 0 && <details className="poe2-skill-supports">
            <summary>Support settings · {selectedSupports.length} linked</summary>
            {selectedSupports.length ? <ul>{selectedSupports.map(id => {
              const gem = gems.find(row => row.id === id);
              const assessment = gem ? supportAssessment(selectedGem, gem, catalog.skillTypes) : undefined;
              const replacement = replacementIds[id] ?? '';
              const replacementGem = selectedGem?.id===selectedGroup?.skillId&&!selectedSupports.includes(replacement)?supportOptions.find(row => row.gem.id === replacement)?.gem:undefined;
              const nextSupports = replacementGem && selectedGroup
                ? selectedSupports.map(value => value === id ? replacementGem.id : value)
                : [];
              const nextGroups = groups.map(group => group.groupId === selectedGroup?.groupId ? { ...group, supports: nextSupports } : group);
              const metadata = selectedGroup?.supportMetadata && typeof selectedGroup.supportMetadata === 'object' ? (selectedGroup.supportMetadata as Record<string, Record<string, unknown>>)[id] : undefined;
              return <li key={id}><span><strong>{gem?.name ?? id}</strong>{assessment?.state !== 'eligible' && assessment?.state !== 'recommended' && <small className="poe2-skill-support-state">{assessment?.message ?? 'Support unavailable.'}</small>}{metadata?.verified === false && <small className="poe2-skill-support-state">Imported compatibility is unverified; effects are excluded.</small>}</span><label><input type="checkbox" checked={metadata?.enabled !== false} onChange={event => updateSupportMetadata(id,{enabled:event.target.checked})}/> Enabled</label><label>Level <Input type="number" min="1" max="100" placeholder="Unspecified" value={typeof metadata?.level==='number'?metadata.level:''} onChange={event=>{const value=Number(event.target.value);if(!event.target.value)updateSupportMetadata(id,{level:undefined});else if(Number.isInteger(value)&&value>=1&&value<=100)updateSupportMetadata(id,{level:value})}}/></label><label>Quality <Input type="number" min="0" max="100" placeholder="Unspecified" value={typeof metadata?.quality==='number'?metadata.quality:''} onChange={event=>{const value=Number(event.target.value);if(!event.target.value)updateSupportMetadata(id,{quality:undefined});else if(Number.isInteger(value)&&value>=0&&value<=100)updateSupportMetadata(id,{quality:value})}}/></label><Button variant="ghost" onClick={() => updateSelected({ supports: selectedSupports.filter(value => value !== id) })}>Remove</Button>
                {selectedGroup && <><Select aria-label={`Replace ${gem?.name ?? id}`} value={replacement} onChange={event => setReplacementIds(rows => ({ ...rows, [id]: event.target.value }))}><option value="">Choose replacement</option>{supportOptions.filter(row => !selectedSupports.includes(row.gem.id)).map(row => <option key={row.gem.id} value={row.gem.id}>{row.gem.name}</option>)}</Select>{replacementGem && <ProposalPreview build={build} changes={{ poe2Skills: nextGroups }} label={`Test ${replacementGem.name} for ${gem?.name ?? id}`}/>}</>}
              </li>;
            })}</ul> : null}
          </details>}
        </>}
        {status && selectedGroup?.skillId === selectedGem.id && <p role="status" className="poe2-skills-status">{status}</p>}
      </section> : <Panel title="Select a gem" />}
      {selectedGem?.kind === 'active' && <SupportSockets
        key={selectedGem.id + ':' + weaponSet + ':' + String(socketGroup?.groupId ?? '')}
        skill={selectedGem} gems={gems} options={supportOptions} skillTypes={catalog?.skillTypes ?? []}
        onInspectSkill={() => jump('detail')}
        group={socketGroup} set={weaponSet} full={groups.length >= 100}
        searchForId={socketSearchRequest?.skillId === selectedGem.id ? socketSearchRequest.supportId : undefined}
        onSearchIntentHandled={() => setSocketSearchRequest(undefined)}
        onChange={links => {
          if (!active) return;
          setSocketSearchRequest(undefined);
          if (!socketGroup) return addGemAsGroup(selectedGem, true, links);
          saveGroups(groups.map(group => group === socketGroup
            ? { ...group, ...links, selected: true }
            : group.weaponSet === weaponSet ? { ...group, selected: false } : group));
        }}
      />}
    </div>}
  </div>;
}
