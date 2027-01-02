import { NotebookPen } from '@/components/ui/icons';
import { SupportSockets } from './SupportSockets';
import { resolveSelectedSkillGroup, selectedSkillGroups } from './selected-skill-group.ts';
import { hasHexblastScenario } from './skills-model';
import { GemCardView } from './GemCardView';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { Select } from '@/components/ui/select';
import type { Props } from './platform';
import { duplicateSkillGroup, readSkillGroups, supportAssessment, socketedSkillKind, isSocketableSpiritSkill, skillInfusionOptions, hasFrostboltOriginOption, hasFrostboltTargetOptions, hasMinionCountOption, hasFrenzyChargeOption, hasFlickerStrikeChargeOption, hasSalvoSealOption, projectileHitLimit, hasStealthProjectileOption, hasDarknessProjectileOption } from './skills-model';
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
import { GemLibrary } from './skill-index/GemLibrary';
import { indexGemLibrary } from './skill-index/gem-library';
import { sendToNotes } from './notes/send';

function attributeRequirement(gem: SkillGem) {
  const weights = gem.requirementWeights;
  const total = weights.strength + weights.dexterity + weights.intelligence;
  if (!total) return 'No attribute requirement in source record';
  return `Attribute alignment · ${[
    ['Strength', weights.strength], ['Dexterity', weights.dexterity], ['Intelligence', weights.intelligence],
  ].filter(([, value]) => value).map(([name, value]) => `${name} ${Math.round(Number(value) / total * 100)}%`).join(' · ')}`;
}

const gemLabels = { active: 'Skill gem', spirit: 'Spirit gem', support: 'Support gem' };

function GemSource({ gem, role, version }: { gem: SkillGem; role: SkillGem['gemType']; version: string }) {
  return (
    <details className="poe2-skill-source-details"><summary>Gem details</summary>
      <code>{gem.id}</code>
      <p>Base gem values. Quality effects are shown for reference and excluded from calculated totals.</p>
      <p>{gemLabels[role]} · {gem.releaseState} · {version}</p>
      <div className="poe2-skill-tags">{gem.tagLabels.map((tag, index) => <span key={`${gem.tags[index]}:${index}`}>{tag}</span>)}</div>
      <p className="poe2-skill-requirement">{attributeRequirement(gem)}</p>
      <p className="poe2-skill-requirement">Grants: {gem.grantIds.length ? gem.grantIds.join(', ') : 'none in source record'}</p>
    </details>
  );
}

function SupportReference({ gem, version, onClose }: { gem: SkillGem; version: string; onClose: () => void }) {
  const [level, setLevel] = useState(1);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="support-reference" aria-describedby={undefined}>
      <DialogTitle>Support gem</DialogTitle>
      <GemCardView selectedGem={gem} role="support" level={level} quality={0} controls={null} tools={<>
        <details className="skills-tools-disclosure">
          <summary>Gem tools</summary>
          <div className="skills-experiment-tools">
            <GemProgression gem={gem} current={level} editing={false} onApply={setLevel}/>
            <Button size="sm" variant="outline" onClick={() => sendToNotes({
              kind: 'support', sourceId: gem.id, title: gem.name,
            }, 'Gem preview · Level ' + level + ' · Quality 0%')}><NotebookPen size={14}/> Add to Notes</Button>
          </div>
        </details>
        <GemSource gem={gem} role="support" version={version}/>
      </>}/>
    </DialogContent>
  </Dialog>;
}

export default function Skills({ build, patch, active }: Props) {
  const {id:characterId} = useLab();
  const [catalog, setCatalog] = useState<SkillsSnapshot>();
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [supportReference, setSupportReference] = useState<SkillGem>();
  useEffect(() => { if (!active) setSupportReference(undefined); }, [active]);
  const workspace = useRef<HTMLDivElement>(null);
  const supportSearch = useRef<HTMLInputElement>(null);
  const jump = useCallback((panel: 'library' | 'detail' | 'sockets', force = false) => {
    const root = workspace.current;
    if (!root) return;
    const stacked = !!root.querySelector<HTMLElement>('.skills-jump')?.offsetWidth;
    if (!force && !stacked) return;
    const selector = {
      library: '.poe2-skill-browser',
      detail: '.poe2-skill-detail',
      sockets: '.socket-panel',
    }[panel];
    const target = root.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (stacked) target.scrollIntoView({ block: 'start' });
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
  const pages = useMemo(() => indexGemLibrary(gems), [gems]);
  // The editor must retain access to a disabled group's controls so it can be
  // enabled again. Calculation requires an enabled, unambiguous selection.
  const editingGroups = selectedSkillGroups(groups, Number(build.weaponSet ?? 1));
  const selectedGroup = editingGroups.length === 1 ? editingGroups[0] : undefined;
  const selectedGem = gems.find(gem => gem.id === selectedId) ?? gems.find(gem => gem.id === selectedGroup?.skillId);
  const selectedGrant = selectedGem?.skillDefinitions.find(grant => selectedGroup?.skillDefinitionId
    ? grant.id === selectedGroup.skillDefinitionId : grant.primary) ??
    (selectedGem?.skillDefinitions.length === 1 ? selectedGem.skillDefinitions[0] : undefined);
  const components = selectedGrant?.statSets ?? [];
  const selectedRole = selectedGem && pages.spirit.includes(selectedGem) ? 'spirit'
    : selectedGem?.kind === 'support' ? 'support' : 'active';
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
  useTool('skills', () => {
    if (typeof selectedGroup?.skillId !== 'string') return;
    setSelectedId(selectedGroup.skillId);
    requestAnimationFrame(() => {
      const target = workspace.current?.querySelector<HTMLElement>(
        '[aria-label="Consumed infusion"], [aria-label="Nova origin"]');
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center' });
      } else jump('detail');
    });
  }, active && !!catalog && !!selectedGroup);
  useTool('links', () => {
    if (!directTarget) return;
    setSelectedId(directTarget.id);
    setLinkOpenTarget(directTarget.id);
  }, active && !!catalog && !!directTarget);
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
  const weaponGroups = groups.filter(group => group.weaponSet === weaponSet);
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
      <div className="skills-title-block">
        <h1>Skills</h1>
        {catalog && <span className="skills-set-count">Set {weaponSet} · {weaponGroups.length} {weaponGroups.length === 1 ? 'group' : 'groups'}</span>}
        {selectedSocketSkill && selectedSocketSkill.id !== selectedGem?.id &&
          <Button size="sm" variant="ghost" className="skills-return"
            onClick={() => {
              setSelectedId(selectedSocketSkill.id);
              requestAnimationFrame(() => jump('detail', true));
            }}>Back to {selectedSocketSkill.name}</Button>}
      </div>
      {catalog && <ShoppingSheet saved={build.poe2Skills} gems={gems} skillTypes={catalog.skillTypes}/>}
    </header>
    {loadError && <Panel title="Skill data unavailable"><p role="alert">{loadError}</p><Button variant="outline" onClick={() => { setCatalog(undefined); setRetry(value => value + 1); }}>Retry</Button></Panel>}
    {!catalog && !loadError && <p role="status">Loading the offline PoE2 gem catalog…</p>}
    {active && catalog && supportReference && <SupportReference gem={supportReference}
      version={catalog.sourceVersion} onClose={() => setSupportReference(undefined)}/>}
    {catalog && <div className={`poe2-skills-layout${selectedGem?.kind === 'active' ? ' has-sockets' : ''}`}>
      <GemLibrary pages={pages} catalog={catalog} build={build} active={active} groups={groups}
        weaponSet={weaponSet} selectedGem={selectedGem} onInspect={inspectGem}/>
      {selectedGem ? <section key={selectedGem.id} className="poe2-skill-detail" tabIndex={-1} data-gem-role={selectedRole} data-editing={Boolean(editing)} aria-label={`${selectedGem.name} details`}>
        <header className="skill-panel-heading">
          <h2 className="sr-only">{selectedRole === 'spirit' ? 'Selected spirit gem' : selectedRole === 'support' ? 'Selected support' : 'Selected skill'}</h2>
          <span className={`skills-selection-state${editing ? ' is-committed' : ' is-preview'}`}>
            {editing ? `Editing group · Set ${Number(selectedGroup?.weaponSet ?? weaponSet)}` : `Catalog preview · Set ${weaponSet}`}
          </span>
          <GemProgression gem={selectedGem} current={level} editing={Boolean(editing)} onApply={value => adjust('level', value)}/>
          <div className="skills-jump">
            <Button size="xs" variant="outline" onClick={() => jump('library')}>Library</Button>
            {selectedGem.kind === 'active' &&
              <Button size="xs" variant="outline" onClick={() => jump('sockets')}>Sockets</Button>}
          </div>
        </header>
        <GemCardView selectedGem={selectedGem} role={selectedRole} level={level} quality={quality} tools={<>
          <details className="skills-tools-disclosure">
            <summary>Gem tools</summary>
            <div className="skills-experiment-tools">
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
          </details>
          <GemSource gem={selectedGem} role={selectedRole} version={catalog.sourceVersion}/>
        </>} controls={selectedGem.kind === 'support' ? <div className="skills-support-route">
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
        </div>}/>
        {selectedGem.kind === 'active' && <div className="poe2-skill-controls">
          {editing && hasMinionCountOption(selectedGem) && <label>Active minions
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
          {editing && components.length > 1 && <label>Calculated part
            <Select aria-label="Calculated part" value={String(selectedGroup.skillPart ?? 1)}
              onChange={event => {
                const skillPart = Number(event.target.value);
                const component = components[skillPart - 1];
                if (component) updateSelected({ skillPart, statSetId: component.id });
              }}>
              {!components[Number(selectedGroup.skillPart ?? 1) - 1] &&
                <option value={String(selectedGroup.skillPart)}>Unknown part · {String(selectedGroup.skillPart)}</option>}
              {components.map((component, index) => <option key={component.id} value={String(index + 1)}>
                {index + 1} · {[...new Set(component.label.split(' · ').filter(Boolean))].join(' · ') ||
                  (component.id === 'TempestBellPlayer' ? 'Place Bell (no hit)' : selectedGem.name)}
              </option>)}
            </Select>
          </label>}
          {editing && selectedGrant?.id === 'tempest_bell' && <p className="poe2-skill-note">
            Impact is the placement hit. Shockwave is one hit from striking the Bell.
            Each has separate damage and timing. Select a hit to inspect it.
          </p>}
        </div>}
        {!selectedGem.selectable && selectedGem.kind !== 'support' && <p className="poe2-skill-note">{selectedGem.selectabilityReason}</p>}
        {selectedGem.kind === 'active' && selectedGem.selectable && <>
          <section className="poe2-skill-groups" aria-label="Saved skill groups">
            <header className="poe2-skill-group-tools">
              <h4>Skill groups · Set {weaponSet}</h4>
              {groups.length >= 100
                ? <span role="status">100 groups saved. Remove a group to add another.</span>
                : socketGroup && <Button variant="outline" onClick={() => addGemAsGroup(selectedGem, true)}>Add as new group</Button>}
            </header>
            {weaponGroups.length ? weaponGroups.map(group => <div className={`poe2-skill-group-row${group.selected ? ' is-selected' : ''}`} key={String(group.groupId)}>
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
        search={supportSearch}
        skill={selectedGem} gems={gems} options={supportOptions} skillTypes={catalog?.skillTypes ?? []}
        onInspectSkill={() => jump('detail')} onInspectSupport={setSupportReference}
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
