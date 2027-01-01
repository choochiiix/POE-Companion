import { playable } from './discovery/build-around/eligible';
import type { Seed, Family } from './discovery/build-around/model';
import { ActionMenu } from '@/components/ui/action-menu';
import { EquipmentCard, EquipmentSummary } from './EquipmentCard';
import { Artwork } from './Artwork';
import { interactions, pairingConflict, takeSkill } from './interactions';
import { neutralEncounter, useSandbox } from './theory-lab/useSandbox';
import { SkillChooser } from './theory-lab/SkillChooser';
import { analyzeSupports } from './theory-lab/support-analysis';
import type { PoE2SkillGroup } from './skills-types';
import { supportAssessment } from './skills-model';
import type { SkillGroupSave } from './theorycrafting-skill-handoff';
import { prepareSkill } from './advisor/setup';
import { itemFit } from './advisor/item-fit';
import { activeProfile } from './advisor/profile';
import { checkLink } from './advisor/links';
import { sendToNotes } from './notes/send';
import { ArrowUpRight, Compass, FlaskConical, Gem, ItemLibraryIcon, Layers, Network, NotebookPen, Workflow } from '@/components/ui/icons';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { Props } from './platform';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { SkillLinks } from './theory-lab/SkillLinks';
import { UniqueIndex } from './theory-lab/UniqueIndex';
import type { SandboxTab } from './theory-lab/Sandbox';
import {
  envelopeVersion,
  loadPoe2ReferenceData,
  recordSourceLabel,
  treeNodes,
  type ItemRecord,
  type Poe2ReferenceData,
  type SkillRecord,
  type TheoryRelation,
  type TreeNode,
} from './theory-data';
import './theorycrafting.css';
import { MechanicBrowser } from './theory-lab/MechanicBrowser';
import { mechanicCatalogVersion, mechanics } from './mechanics-model';
import { useLab } from './intelligence/lab';
import { ColdSpellEvidence } from './ColdSpellEvidence';
import { InteractionMap } from './interaction-map/InteractionMap';
import { openItem, useTool, focusSection } from './tools';
import type { MapFocus } from './interaction-map/ResearchWorkspace';

const Sandbox = lazy(() => import('./theory-lab/Sandbox').then(module => ({ default: module.Sandbox })));
const Experiment = lazy(() => import('./theory-lab/Experiment').then(module => ({ default: module.Experiment })));
const BuildAround = lazy(() => import('./discovery/build-around/BuildAround'));
const ConnectionPreview = lazy(() => import('./discovery/build-around/BuildAround')
  .then(module => ({default: module.ConnectionPreview})));
type ConnectionStart = Seed & { family?: Family };
const Explorer = lazy(() => import('./discovery/Explorer'));
const ConceptAdvice = lazy(() => import('./advisor/ConceptAdvice').then(module => ({default: module.ConceptAdvice})));
type StartMode = 'connections' | 'discover' | 'skill' | 'unique' | 'mechanic';

function skillRows(data?: Poe2ReferenceData['skills']) {
  return (data?.gems || []).filter(row => typeof row.id === 'string' && typeof row.name === 'string');
}

function isSupportGem(skill: SkillRecord) { return skill.kind === 'support' && !/DNT|UNUSED/i.test(skill.name); }
function itemText(item: ItemRecord) {
  return [...(item.implicit || []), ...(item.explicit || [])].map(mod => mod.text || mod.name || '').filter(Boolean).join('\n');
}

function sourceReferences(relation: TheoryRelation) {
  return relation.sourceRefs.map(source => recordSourceLabel(source)).join(' · ') || 'No source reference supplied';
}

function goToTree(nodeId: string) {
  if (location.hash.slice(1) === 'tree') {
    window.dispatchEvent(new CustomEvent('poe2:tree:select-node', { detail: { nodeId } }));
    return;
  }
  try {
    sessionStorage.setItem('poe2.tree.pendingNodeId', nodeId);
  } catch {
    // The tree route still opens when session storage is unavailable.
  }
  location.hash = 'tree';
}

export default function Theorycrafting({ build, patch, active }: Props) {
  const lab = useLab();
  const [data, setData] = useState<Poe2ReferenceData>();
  const [loadError, setLoadError] = useState('');
  const [handoffNotice, setHandoffNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const [mode, setMode] = useState<StartMode>('skill');
  const [connections, setConnections] = useState<{ origin: StartMode; trail: ConnectionStart[]; excluded?: ReadonlySet<string> }>();
  function buildFrom(seed: ConnectionStart, excluded?: ReadonlySet<string>) {
    setConnections(previous => mode === 'connections' && previous
      ? { ...previous, trail: [...previous.trail.slice(-15), seed] }
      : { origin: mode, trail: [seed], excluded });
    setMode('connections');
    focusSection('.poe2-theory-heading');
  }
  function backToSource() {
    if (!connections) return;
    if (connections.trail.length > 1)
      setConnections({ ...connections, trail: connections.trail.slice(0, -1) });
    else setMode(connections.origin);
    focusSection('.poe2-theory-heading');
  }
  const start = connections?.trail.at(-1);
  const [sandbox, setSandbox] = useState(true);
  const [exploration, setExploration] = useState<{ id?: string; free: boolean }>();
  function explore(id?: string) {
    setExploration({ id, free: sandbox });
    setMode('discover');
  }
  useTool('discover', () => explore(), active);
  const [compareAdvice, setCompareAdvice] = useState(false);
  const [view, setView] = useState<'Trial' | 'Map' | 'Supports' | 'Sources'>('Trial');
  const [workspace, setWorkspace] = useState<{ skill: string; tab: SandboxTab }>();
  const [selectedSocket, setSelectedSocket] = useState<number>();
  const [mechanicId, setMechanicId] = useState('freeze');
  const [itemQuery, setItemQuery] = useState('');
  const buildGroups = Array.isArray(build.poe2Skills) ? build.poe2Skills as SkillGroupSave[] : [];
  const weaponSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const setGroups = buildGroups.filter(group => (group.weaponSet ?? 1) === weaponSet);
  const activeGroup = setGroups.find(group => group.selected) || setGroups[0];
  const [skillId, setSkillId] = useState('');
  const [researchFocus, setResearchFocus] = useState<MapFocus>();
  const [uniqueId, setUniqueId] = useState('');

  useEffect(() => setHandoffNotice(''), [mode, skillId, mechanicId, sandbox, view, weaponSet, build.poe2Skills]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    const requested = takeSkill();
    if (requested) {
      setMode('skill');
      setSkillId(requested);
      setResearchFocus(undefined);
    }
    setLoadError('');
    loadPoe2ReferenceData().then(value => {
      if (current) setData(value);
    }).catch(error => {
      if (current) setLoadError(error instanceof Error ? error.message : 'PoE2 reference data could not be loaded.');
    });
    return () => { current = false; };
  }, [active, retry]);

  const skills = useMemo(() => skillRows(data?.skills), [data]);
  const activeSkills = useMemo(() => skills.filter(playable).sort((a, b) => a.name.localeCompare(b.name)), [skills]);
  const supports = useMemo(() => skills.filter(isSupportGem), [skills]);
  const items = useMemo(() => (data?.catalog?.uniques || []).filter(item => typeof item.id === 'string'), [data]);
  const nodes = useMemo(() => treeNodes(data?.tree), [data]);
  const selectedSkill = activeSkills.find(skill => skill.id === skillId);
  const { plan, includeUnique, tryPairing } = useSandbox(selectedSkill, supports, data);
  useTool('trial', () => {
    setMode('skill'); setView('Trial');
    if (!sandbox && activeGroup?.skillId) setSkillId(activeGroup.skillId);
  }, active && !!selectedSkill);
  useTool('interactions', () => {
    setMode('skill'); setView('Map');
    if (!sandbox && activeGroup?.skillId) setSkillId(activeGroup.skillId);
    focusSection('.interaction-map');
  }, active && !!selectedSkill);
  const savedItem = items.find(item => item.id === uniqueId);
  const selectedMechanic = mechanics.find(item => item.id === mechanicId) ?? mechanics[0];
  useTool('mechanics', () => setMode('mechanic'), active);

  useEffect(() => {
    if (selectedSkill) return;
    const savedSkill = sandbox ? undefined : activeGroup?.skillId;
    const candidate = activeSkills.find(skill => skill.id === savedSkill) || activeSkills.find(skill => skill.name === 'Fireball') || activeSkills[0];
    if (candidate) setSkillId(candidate.id);
  }, [sandbox, activeGroup?.skillId, activeSkills, selectedSkill]);

  useEffect(() => {
    if (savedItem) return;
    const buildItem = !sandbox && typeof build.selectedItemId === 'string' ? build.selectedItemId : '';
    const candidate = items.find(item => item.id === buildItem) || items[0];
    if (candidate) setUniqueId(candidate.id);
  }, [sandbox, build.selectedItemId, items, savedItem]);

  const itemOptions = useMemo(() => {
    const query = itemQuery.trim().toLowerCase();
    if (!query) return items;
    const rank = (item: ItemRecord) => {
      const name = item.name.toLowerCase();
      if (name === query) return 0;
      if (name.startsWith(query)) return 1;
      if (name.includes(query)) return 2;
      return 3;
    };
    return items.filter(item =>
      `${item.name} ${item.baseType || ''} ${item.variant || ''} ${itemText(item)}`.toLowerCase().includes(query))
      .sort((a, b) => rank(a) - rank(b));
  }, [items, itemQuery]);
  const selectedItem = itemOptions.find(item => item.id === uniqueId) ?? itemOptions[0];
  const selectedItemId = selectedItem?.id;

  const selectedRelations = useMemo(() => mode === 'discover' || mode === 'connections' || mode === 'mechanic' || (mode === 'unique' && !selectedItemId) ? [] : interactions(
    activeSkills, items, nodes, mode === 'skill' ? skillId : undefined,
    mode === 'unique' ? selectedItemId : undefined,
    mode === 'skill' && view === 'Trial' ? 'tree' : 'summary',
  ), [activeSkills, items, nodes, mode, skillId, selectedItemId, view]);
  const [interactionType, setInteractionType] = useState('all');
  const filteredRelations = selectedRelations.filter(row =>
    mode === 'unique' || interactionType === 'all' || row.kind === interactionType);
  const [visibleCount, setVisibleCount] = useState(12);
  useEffect(() => setVisibleCount(12), [mode, skillId, selectedItemId, interactionType]);
  const sourceRecommendedSupports = useMemo(() => {
    if (!selectedSkill) return [];
    const types = data?.skills?.skillTypes ?? [];
    return supports.filter(support => selectedSkill.recommendedSupportIds.includes(support.id)).map(support => ({support, result: supportAssessment(selectedSkill, support, types)}))

      .sort((a, b) => a.support.name.localeCompare(b.support.name));
  }, [selectedSkill, supports, data]);
  const targetGroup = sandbox ? plan?.group : activeGroup?.skillId === skillId ? activeGroup : setGroups.find(group => group.skillId === skillId);
  const selectedSupportIds = useMemo(() => new Set(targetGroup?.supports || []), [targetGroup]);
  const mapSupports = useMemo(() => {
    if (!selectedSkill) return [];
    const types = data?.skills?.skillTypes ?? [];
    const extraLinks = supports.filter(support => selectedSupportIds.has(support.id)
      && !selectedSkill.recommendedSupportIds.includes(support.id)).map(support => ({
      support, result: supportAssessment(selectedSkill, support, types),
    }));
    return [...sourceRecommendedSupports, ...extraLinks];
  }, [selectedSkill, data, selectedSupportIds, supports, sourceRecommendedSupports]);
  const linkedChecks = useMemo(() => {
    if (!selectedSkill || mode !== 'skill') return undefined;
    return analyzeSupports(selectedSkill, supports, data?.skills?.skillTypes ?? [],
      targetGroup?.supports ?? [], targetGroup as PoE2SkillGroup | undefined);
  }, [selectedSkill, mode, supports, targetGroup, data]);
  const sandboxView = workspace?.skill === skillId ? workspace : undefined;
  // A socket choice is valid only for the current link edit.
  useEffect(() => { setSelectedSocket(undefined); }, [targetGroup, skillId, mode, sandbox]);
  useEffect(() => { if (view !== 'Trial') setSelectedSocket(undefined); }, [view]);
  function browseSupports(socket?: number) {
    if (!sandbox) { setView('Map'); return; }
    setView('Trial');
    setWorkspace({ skill: skillId, tab: 'Links' });
    setSelectedSocket(socket);
  }
  const version = envelopeVersion(data?.skills, data?.catalog, data?.tree, data?.theory);

  function linkSupport(skill: SkillRecord, supportId?: string) {
    if (!sandbox) return useSkillInBuild(skill, supportId);
    if (supportId && plan) {
      const error = plan.toggleLink(supportId);
      setHandoffNotice(error);
    }
  }

  function useSkillInBuild(skill: SkillRecord, supportId?: string, experiment=false) {
    const next = prepareSkill(buildGroups, skill, weaponSet);
    if (!next) {
      setHandoffNotice('Skill group limit reached (100).');
      return;
    }
    if (supportId) {
      const index = next.findIndex(entry => (entry.weaponSet ?? 1) === weaponSet && entry.skillId === skill.id && entry.selected);
      const support = supports.find(row => row.id === supportId);
      if (!support || index < 0) { setHandoffNotice('This skill or support source is unavailable.'); return; }
      const profile = activeProfile(skill, next[index], { ...build, poe2Skills: next });
      const check = checkLink(profile, support, supports, data?.skills?.skillTypes ?? []);
      if (!check.next || check.state !== 'eligible') {
        setHandoffNotice(check.reasons.join(' ') || 'This support cannot be verified in the selected group.');
        return;
      }
      next[index] = check.next;
    }
    setHandoffNotice('');
    if(experiment){
      try {
        lab.create((selectedMechanic.name + ' · ' + skill.name).slice(0, 200), {
          ...build,
          poe2Skills: next,
          poe2MechanicDraft: { id: selectedMechanic.id, catalogVersion: mechanicCatalogVersion },
        });
      } catch (reason) {
        setHandoffNotice(reason instanceof Error ? reason.message : String(reason));
      }
      return
    }
    patch({ poe2Skills: next });
    location.hash = 'skills';
  }

  function explorePair(skill: SkillRecord) {
    if (!selectedItem) return;
    if (!includeUnique(skill, selectedItem)) {
      setHandoffNotice(skill.name + ' has a full shortlist. Remove a pick before adding this unique.');
      return;
    }
    setSkillId(skill.id);
    setMode('skill');
    setView('Trial');
    setResearchFocus(undefined);
    focusSection('.theory-skill-banner');
  }

  function tryConnection(targetId: string, itemId?: string, supportId?: string) {
    const target = activeSkills.find(row => row.id === targetId);
    const item = items.find(row => row.id === itemId);
    const support = supports.find(row => row.id === supportId);
    if (!target || itemId && !item || supportId && !support) return 'This source is no longer available.';
    const error = tryPairing(target, item, support);
    if (error) return error;
    setSandbox(true);
    setSkillId(target.id);
    setWorkspace({ skill: target.id, tab: support ? 'Links' : 'Advisor' });
    setResearchFocus(undefined);
    setSelectedSocket(undefined);
    setMode('skill');
    setView('Trial');
    focusSection('.theory-skill-banner');
    return '';
  }

  function inspectItem(item: ItemRecord) {
    openItem('Unique', item.id);
  }

  function inspectNode(node: TreeNode) {
    goToTree(node.id);
  }

  function buildFit(skill: SkillRecord, item: ItemRecord, relation: TheoryRelation) {
    const group = setGroups.find(row => row.skillId === skill.id) ?? prepareSkill([], skill, weaponSet)?.[0];
    if (!group) return;
    const profile = activeProfile(skill, group, build);
    return itemFit(profile, [item], [relation])[0];
  }

  const relatedRows = filteredRelations.slice(0, visibleCount).map(relation => ({
    relation,
    target: relation.kind === 'skill-item'
      ? items.find(item => item.id === relation.targetId)
      : relation.kind === 'item-skill'
        ? skills.find(skill => skill.id === relation.targetId)
      : relation.kind.includes('passive') || relation.kind.includes('ascendancy')
        ? nodes.find(node => node.id === relation.targetId)
        : skills.find(skill => skill.id === relation.targetId),
  })).filter(row => row.target);

  return (
    <div id="poe2TheorycraftingPanel" className="poe2-theory" data-mode={mode}>
      <header className="page-heading poe2-theory-heading">
        <h1>Theorycrafting</h1>
        {mode !== 'discover' && mode !== 'connections' && <div className="theory-scope" role="group" aria-label="Theorycrafting context">
          <Button size="sm" variant="ghost" aria-pressed={sandbox} onClick={() => setSandbox(true)}
            title="Explore without character, equipment or point requirements">Sandbox</Button>
          <Button size="sm" variant="ghost" aria-pressed={!sandbox} onClick={() => setSandbox(false)}
            title="Check your character’s level, equipment and passive routes">Current build</Button>
        </div>}
        <div className="poe2-theory-modes" role="group" aria-label="Start from">
          <Button variant="ghost" aria-pressed={mode === 'skill'} aria-label="Skill first" onClick={() => setMode('skill')}><Gem size={16}/>Skill</Button>
          <Button variant="ghost" aria-pressed={mode === 'unique'} aria-label="Unique first" onClick={() => setMode('unique')}><ItemLibraryIcon size={16}/>Unique</Button>
          <Button variant="ghost" aria-pressed={mode === 'mechanic'} aria-label="Mechanic first" onClick={() => setMode('mechanic')}><Workflow size={16}/>Mechanic</Button>
          <Button variant="ghost" aria-pressed={mode === 'discover' || mode === 'connections'} onClick={() => explore()}><Compass size={16}/>Discover</Button>
        </div>
      </header>
      {handoffNotice && <p className="source-note" role="status">{handoffNotice}</p>}

      {mode === 'mechanic' && selectedMechanic && data && <>
        <MechanicBrowser mechanicId={mechanicId} onChange={setMechanicId} data={data}
          onSkill={id => { setSkillId(id); setMode('skill'); setView('Map'); }}
          onItem={id => { setItemQuery(''); setUniqueId(id); setMode('unique'); }}
          onNode={inspectNode} actions={<>
        <Button variant="outline" onClick={() => explore(selectedMechanic.name)}><Compass size={15}/>Discover from this mechanic</Button>
        {!sandbox && <Button variant="outline" onClick={() => {
          try { lab.create(selectedMechanic.name + ' experiment', { ...lab.build,
            poe2MechanicDraft: { id: selectedMechanic.id, catalogVersion: mechanicCatalogVersion } }); }
          catch (reason) { setHandoffNotice(String(reason)); }
        }}>Create experiment variant</Button>}
          </>}/>
        {selectedMechanic.id === 'freeze' && <ColdSpellEvidence/>}
      </>}


      {active && !data && !loadError && <p className="source-note" role="status">Loading local PoE2 references…</p>}
      {loadError && <Panel title="Theorycrafting data unavailable"><p role="alert">{loadError}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local data</Button></Panel>}
      {mode !== 'discover' && data && data.issues.length > 0 && (
        <Panel title={`Reference coverage · ${data.issues.length}`}>
          <p>Some offline references are unavailable. Related results only use snapshots that loaded.</p>
          <details className="poe2-reference-source">
            <summary>Show unavailable references</summary>
            <ul className="poe2-theory-issues">
              {data.issues.map((issue) => <li key={issue}>{issue}</li>)}
            </ul>
          </details>
          <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>
            Retry local data
          </Button>
        </Panel>
      )}

      {mode === 'connections' && data && start && <Suspense fallback={<p role="status">Finding connections…</p>}>
        <BuildAround key={start.kind + ':' + start.id} data={data} start={start} excluded={connections?.excluded}
          onBack={backToSource} onBuild={buildFrom} onTry={tryConnection}
          onItem={id => openItem('Unique', id)} onTree={goToTree} onExplore={explore}/>
      </Suspense>}
      {exploration && data && <div hidden={mode !== 'discover'}>
        <Suspense fallback={<p role="status">Opening discovery workspace…</p>}>
          <Explorer build={build} data={data} active={active && mode === 'discover'} start={exploration} onScope={setSandbox} onBuild={buildFrom}
            onRetry={() => setRetry(value => value + 1)}
            onSkill={id => { setResearchFocus(undefined); setSkillId(id); setMode('skill'); setView('Map'); }}
            onNode={goToTree}/>
        </Suspense>
      </div>}
      {mode === 'skill' && selectedSkill && <>
        <section className="theory-skill-banner" data-element={
          ['Lightning', 'Fire', 'Cold', 'Chaos', 'Physical'].find(type => selectedSkill.tagLabels.includes(type))}>
          <div className="theory-identity">
            <div className="theory-gem-frame"><Artwork name={selectedSkill.name} src={selectedSkill.icon} kind="skill"/></div>
            <div className="theory-title" data-long-name={selectedSkill.name.length > 17}>
              <div>
                <h2>{selectedSkill.name}</h2>
                <SkillChooser skills={activeSkills} selected={selectedSkill}
                  equipped={sandbox ? [] : setGroups.flatMap(row => row.skillId ? [row.skillId] : [])}
                  onSelect={id => { setResearchFocus(undefined); setSkillId(id); }}/>
              </div>
              <p>{selectedSkill.tagLabels.filter(label => label && !/^(?:strength|dexterity|intelligence|grants active skill)$/i.test(label))
                .map((tag, index) => <span key={index} data-trait={tag}>{tag}</span>)}</p>
              <details key={selectedSkill.id}><summary>Skill description &amp; source</summary>
                <p>{selectedSkill.description}</p><small>{recordSourceLabel(selectedSkill.source, 'PoE2 gem snapshot')} · {selectedSkill.id}</small>
              </details>
            </div>
          </div>
          <SkillLinks group={targetGroup} rows={linkedChecks ?? []}
            selected={sandbox && view === 'Trial' ? selectedSocket : undefined}
            onBrowse={browseSupports} onRemove={sandbox ? id => setHandoffNotice(plan?.toggleLink(id) ?? '') : undefined}/>
          <div className="theory-choose">
            <Button className="theory-build-around" variant="outline" size="sm" aria-label="Build around this"
              onClick={() => buildFrom({ kind: 'skill', id: selectedSkill.id })}>
              <Compass size={14}/><span>Build around<span> this</span></span>
            </Button>
            {!sandbox && activeGroup?.skillId && activeGroup.skillId !== selectedSkill.id &&
              <Button variant="outline" size="sm" onClick={() => setSkillId(activeGroup.skillId!)}>Load active skill</Button>}
            <Button variant="outline" size="sm" title={sandbox ? 'Open this skill in Skills without copying sandbox links' : undefined}
              onClick={() => useSkillInBuild(selectedSkill)}>Use in Skills<ArrowUpRight size={14}/></Button>
            <Button variant="ghost" size="icon-sm" title="Add to Notes" aria-label="Add skill to Notes"
              onClick={() => sendToNotes({kind:'skill',sourceId:selectedSkill.id,title:selectedSkill.name})}><NotebookPen size={16}/></Button>
          </div>
          <nav aria-label="Skill research">
            <Button variant="ghost" aria-pressed={view === 'Trial'} onClick={() => setView('Trial')}><FlaskConical size={15}/>Experiment</Button>
            <Button variant="ghost" aria-pressed={view === 'Map'} onClick={() => setView('Map')} aria-label="Interaction map">
              <Network size={15}/><span>Interaction map</span><span aria-hidden="true" className="theory-short-label">Map</span>
            </Button>
            <Button variant="ghost" aria-pressed={view === 'Supports'} onClick={() => setView('Supports')}><Layers size={15}/>Source picks</Button>
            <ActionMenu label="More" selected={view === 'Sources' ? 'All matches' : undefined} actions={[
              { label: 'All matches', description: 'Filter all interactions by type', onSelect: () => setView('Sources') },
            ]}/>
          </nav>
        </section>
        {active && view === 'Trial' && <Suspense fallback={<p role="status">Preparing experiment…</p>}>
          {sandbox ? plan && data && <Sandbox key={selectedSkill.id} plan={plan} data={data} supports={supports}
            tab={sandboxView?.tab ?? 'Advisor'} socket={selectedSocket}
            onTab={tab => { setSelectedSocket(undefined); setWorkspace({ skill: skillId, tab }); }}
            items={items} nodes={nodes} relations={selectedRelations} onItem={inspectItem} onNode={inspectNode}/> :
          <Experiment key={lab.id + ':' + selectedSkill.id + ':' + weaponSet}
            skill={selectedSkill} supports={supports} types={data?.skills?.skillTypes ?? []}
            items={items} nodes={nodes} relations={selectedRelations}/>}
        </Suspense>}
        {view === 'Map' && <InteractionMap key={selectedSkill.id} skill={selectedSkill} supports={mapSupports}
          relations={selectedRelations} items={items} nodes={nodes} linkedIds={selectedSupportIds}
          activeSkills={activeSkills} allSupports={supports} skillTypes={data?.skills?.skillTypes ?? []}
          version={version} initialFocus={researchFocus} onExploreSkill={focus => {
            setResearchFocus(focus);

            setSkillId(focus.skillId);
          }}
          sandbox={sandbox} onSkill={linkSupport} onItem={inspectItem} onNode={inspectNode} />}
        {view === 'Supports' && <div className="theory-pick-comparison" data-compare={compareAdvice}>
          <div className="theory-pick-heading">
            <div className="poe2-theory-section-heading">
              <h2 id="poe2-theory-supports">Supports listed by the skill source</h2>
              <p>{sandbox ? 'Add links to your sandbox without changing Skills.' : 'Compare links against the current skill group.'}</p>
            </div>
            <Button size="sm" variant="outline" aria-expanded={compareAdvice}
              onClick={() => setCompareAdvice(value => !value)}>
              <Compass size={14}/>{compareAdvice ? 'Hide advice' : 'Compare with advice'}
            </Button>
          </div>
          {compareAdvice && data && <div className="theory-pick-advice">
            <Suspense fallback={<p role="status">Checking links…</p>}>
              <ConceptAdvice compact key={selectedSkill.id + String(sandbox)} sandbox={sandbox}
                build={sandbox && plan ? plan.draft : build} data={data} skill={selectedSkill}
                encounter={sandbox ? neutralEncounter : undefined} pieces={sandbox ? plan?.pieces : undefined} profile={sandbox ? plan?.profile : undefined}/>
            </Suspense>
          </div>}
          <section className="poe2-theory-section" aria-labelledby="poe2-theory-supports">
            {sourceRecommendedSupports.length ? <div className="poe2-theory-supports">{sourceRecommendedSupports.map(({support, result}) => {
              const alreadySelected = selectedSupportIds.has(support.id);
              const groupCheck = linkedChecks?.find(row => row.support.id === support.id);
              const evidence = result.state !== 'recommended' ? result.message : undefined;
              const groupReason = groupCheck?.state !== 'eligible' && groupCheck?.reasons.find(reason =>
                !evidence || (reason !== evidence && reason !== support.name + ' · ' + evidence));
              const conditions = support.supportEligibility?.conditions || [];
              const action = alreadySelected ? 'Added' : selectedSupportIds.size >= 5 ? 'Group full' : 'Add';
              const addLabel = sandbox ? 'Add to sandbox' : 'Add and inspect in Skills';
              return <article className="poe2-theory-support" key={support.id}>
                <Artwork name={support.name} src={support.icon} kind="support" />
                <div>
                  {support.description ? <details>
                    <summary>{support.name}</summary>
                    <p>{support.description}</p>
                  </details> : <strong>{support.name}</strong>}
                  {result.state !== 'recommended' && <p>
                    <strong className="poe2-support-limit">{result.state}</strong>{evidence && ' · ' + evidence}
                  </p>}
                  {groupReason && <p className="poe2-support-limit">{groupReason}</p>}
                  {conditions.length > 0 && <ul className="poe2-theory-conditions">
                    {conditions.map(condition => <li key={condition}>{condition}</li>)}
                  </ul>}
                </div>
                <Button variant="outline" size="sm"
                  aria-label={action === 'Add' ? addLabel + ' · ' + support.name : action + ' · ' + support.name}
                  title={action === 'Add' ? addLabel : undefined}
                  disabled={action !== 'Add' || result.state !== 'recommended' || groupCheck?.state !== 'eligible'}
                  onClick={() => linkSupport(selectedSkill, support.id)}>{action}</Button>
              </article>;
            })}</div> : <Panel><p>No recommendations for this skill. Browse compatible supports in Skills.</p></Panel>}
          </section>
        </div>}
      </>}

      {mode === 'unique' && data && <div className="theory-unique-layout">
        <UniqueIndex items={itemOptions} selected={selectedItemId} query={itemQuery} onSelect={setUniqueId}
          onQuery={value => {
            setItemQuery(value);
            const exact = items.find(item => item.name.toLowerCase() === value.trim().toLowerCase());
            if (exact) setUniqueId(exact.id);
          }}/>
        {selectedItem && <section id="theory-unique-card" aria-label="Selected unique" tabIndex={-1}>
          <div className="theory-unique-tools">
            <Button variant="outline" className="theory-build-around" onClick={() => buildFrom({ kind: 'unique', id: selectedItem.id })}><Compass size={15}/>Build around this</Button>
            {sandbox && <SkillChooser skills={activeSkills} equipped={[]} onSelect={id => {
              const skill = activeSkills.find(row => row.id === id);
              if (skill) explorePair(skill);
            }}/>}
            <Button variant="ghost" onClick={() => inspectItem(selectedItem)}>Inspect in Item library <ArrowUpRight size={14}/></Button>
          </div>
          <EquipmentCard item={selectedItem} source="Theorycrafting"/>
          <details className="poe2-reference-source" key={selectedItem.id}><summary>Source</summary>
            {recordSourceLabel(selectedItem.source, 'PoE2 item snapshot')} · {selectedItem.id}
          </details>
        </section>}
        {selectedItem && !relatedRows.length && <Suspense fallback={<p role="status">Finding connections…</p>}>
          <ConnectionPreview id={selectedItem.id} data={data}
            onOpen={family => buildFrom({ kind: 'unique', id: selectedItem.id, family })}/>
        </Suspense>}
      </div>}

      {mode === 'skill' && view === 'Sources' && !selectedRelations.length && <p>No direct source matches for this skill.</p>}
      {(mode === 'unique' || (mode === 'skill' && view === 'Sources')) && selectedRelations.length > 0 && <section className="poe2-theory-section" aria-labelledby="poe2-theory-interactions">
        <div className="poe2-theory-section-heading"><h2 id="poe2-theory-interactions">{mode === 'unique' ? 'Matching skills' : 'Interactions'} <span>{selectedRelations.length}</span></h2></div>
        {mode === 'skill' && <div role="group" aria-label="Interaction type" className="poe2-theory-modes">
          {[['all', 'All'], ['skill-item', 'Uniques'], ['skill-passive', 'Passives'], ['skill-ascendancy', 'Ascendancies']].map(([kind, label]) => {
            const count = kind === 'all' ? selectedRelations.length : selectedRelations.filter(row => row.kind === kind).length;
            return <Button key={kind} size="sm" aria-pressed={interactionType === kind}
              variant={interactionType === kind ? 'secondary' : 'ghost'}
              onClick={() => setInteractionType(kind)}>{label} · {count}</Button>;
          })}
        </div>}
        {!relatedRows.length && <p>No matches in this category.</p>}
        <div className="poe2-theory-cards">{relatedRows.map(({ relation, target }) => {
          const targetName = (target as { name?: string }).name || relation.targetId;
          const node = relation.kind.includes('passive') || relation.kind.includes('ascendancy') ? target as TreeNode : undefined;
          const item = relation.kind === 'skill-item' && 'baseType' in target! ? target as ItemRecord : undefined;
          const skill = !node && !item ? target as SkillRecord : undefined;
          const pair = !!skill && !!selectedItem && relation.kind === 'item-skill';
          const conflict = pair && sandbox && pairingConflict(skill, selectedItem);
          const fit = pair && !sandbox ? buildFit(skill, selectedItem, relation) : undefined;
          return <article className="poe2-theory-card" key={relation.id}>
            <div className="poe2-theory-card-title">{item ? <EquipmentSummary item={item}/> : <>{skill && <Artwork name={targetName} src={skill.icon} kind="skill"/>}<h3>{targetName}</h3></>}<span className="poe2-evidence-badge">{relation.status || 'Reviewed rule'}</span></div>
            <p>{relation.explanation}</p>
            <details className="poe2-reference-source"><summary>Conditions and source</summary>
              {!!relation.conditions.length && <ul>{relation.conditions.map(condition => <li key={condition}>{condition}</li>)}</ul>}
              {relation.targetId} · {sourceReferences(relation)}
            </details>
            {item && <Button variant="outline" onClick={() => inspectItem(item)}>Inspect in Item library</Button>}
            {node && <Button variant="outline" onClick={() => inspectNode(node)}>Inspect on Skill tree</Button>}
            {skill && selectedItem && relation.kind === 'item-skill' && <>
              {conflict && <p className="trial-warning">Weapon conflict · {conflict}</p>}
              {fit && <details className="poe2-reference-source">
                <summary>Current build · {fit.status}</summary>
                {fit.risks.map(risk => <p key={risk}>{risk}</p>)}
              </details>}
              {sandbox && <Button variant="outline" onClick={() => explorePair(skill)}>Explore {skill.name}</Button>}
            </>}
            {skill && relation.kind === 'item-skill' && !sandbox && <Button variant="outline" onClick={() => useSkillInBuild(skill)}>Use in Skills</Button>}
          </article>;
        })}</div>
      </section>}

      {(mode === 'unique' || (mode === 'skill' && view === 'Sources')) && filteredRelations.length > visibleCount && <Button variant="outline" onClick={() => setVisibleCount(n => n + 12)}>Show more interactions ({filteredRelations.length - visibleCount} remaining)</Button>}
      {data?.theory && mode !== 'discover' && <details className="poe2-theory-sources"><summary>Sources and evidence limits</summary>
        <p>Rules compare exact modifier clauses with primary skill types and damage records. Skill support rows are labeled source-listed recommendations; support compatibility and numeric performance are not inferred from matching words.</p>
        <p>Bundled source snapshots: {version}.</p>
        {(data.theory.source ? [data.theory.source] : []).map((source, index) => <p key={index}>{typeof source === 'string' ? source : recordSourceLabel(source)}</p>)}
      </details>}
    </div>
  );
}
