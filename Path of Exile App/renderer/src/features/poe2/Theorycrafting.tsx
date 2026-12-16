import { Artwork } from './Artwork';
import { interactions, takeSkill } from './interactions';
import { supportAssessment } from './skills-model';
import { useEffect, useMemo, useState } from 'react';
import type { Props } from './platform';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { Select } from '@/components/ui/select';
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
import { mechanicCatalogVersion, mechanics, mechanicSources } from './mechanics-model';
import { useLab } from './intelligence/lab';

type StartMode = 'skill' | 'unique' | 'mechanic';
type SkillGroupSave = {
  groupId?: string;
  name?: string;
  skillId?: string;
  level?: number;
  quality?: number;
  supports?: string[];
  selected?: boolean;
  weaponSet?: 1 | 2 | 3;
};

function skillRows(data?: Poe2ReferenceData['skills']) {
  return (data?.gems || []).filter(row => typeof row.id === 'string' && typeof row.name === 'string');
}

function isActiveGem(skill: SkillRecord) { return skill.kind === 'active' && skill.selectable; }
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
  const [retry, setRetry] = useState(0);
  const [mode, setMode] = useState<StartMode>('skill');
  const [mechanicId, setMechanicId] = useState('freeze');
  const [skillQuery, setSkillQuery] = useState('');
  const [itemQuery, setItemQuery] = useState('');
  const buildGroups = Array.isArray(build.poe2Skills) ? build.poe2Skills as SkillGroupSave[] : [];
  const weaponSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const setGroups = buildGroups.filter(group => (group.weaponSet ?? 1) === weaponSet);
  const activeGroup = setGroups.find(group => group.selected) || setGroups[0];
  const [skillId, setSkillId] = useState(activeGroup?.skillId || '');
  const [uniqueId, setUniqueId] = useState(typeof build.selectedItemId === 'string' ? build.selectedItemId : '');

  useEffect(() => {
    if (!active) return;
    let current = true;
    const requested = takeSkill();
    if (requested) {
      setMode('skill');
      setSkillQuery('');
      setSkillId(requested);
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
  const activeSkills = useMemo(() => skills.filter(isActiveGem).sort((a, b) => a.name.localeCompare(b.name)), [skills]);
  const supports = useMemo(() => skills.filter(isSupportGem), [skills]);
  const items = useMemo(() => (data?.catalog?.uniques || []).filter(item => typeof item.id === 'string'), [data]);
  const nodes = useMemo(() => treeNodes(data?.tree), [data]);
  const selectedSkill = activeSkills.find(skill => skill.id === skillId);
  const selectedItem = items.find(item => item.id === uniqueId);
  const selectedMechanic = mechanics.find(item => item.id === mechanicId) ?? mechanics[0];
  const mechanicMatches = useMemo(() => mechanicSources(selectedMechanic, [
    ...activeSkills.map(row=>({id:row.id,type:'skill' as const,name:row.name,detail:[row.description,...(row.tags??[])].filter(Boolean).join(' ')})),
    ...items.map(row=>({id:row.id,type:'item' as const,name:row.name,detail:itemText(row)})),
    ...nodes.map(row=>({id:row.id,type:'passive' as const,name:row.name??row.id,detail:(row.stats??[]).join(' ')})),
  ]), [selectedMechanic,activeSkills,items,nodes]);

  useEffect(() => {
    if (selectedSkill) return;
    const savedSkill = activeGroup?.skillId;
    const candidate = activeSkills.find(skill => skill.id === savedSkill) || activeSkills.find(skill => skill.name === 'Fireball') || activeSkills[0];
    if (candidate) setSkillId(candidate.id);
  }, [activeGroup?.skillId, activeSkills, selectedSkill]);

  useEffect(() => {
    if (selectedItem) return;
    const savedItem = typeof build.selectedItemId === 'string' ? build.selectedItemId : '';
    const candidate = items.find(item => item.id === savedItem) || items[0];
    if (candidate) setUniqueId(candidate.id);
  }, [build.selectedItemId, items, selectedItem]);

  const skillOptions = useMemo(() => {
    const query = skillQuery.trim().toLowerCase();
    const options = activeSkills.filter(skill => !query || `${skill.name} ${skill.id} ${(skill.tags || []).join(' ')}`.toLowerCase().includes(query));
    if (selectedSkill && !options.some(skill => skill.id === selectedSkill.id)) options.unshift(selectedSkill);
    return options;
  }, [activeSkills, selectedSkill, skillQuery]);
  const itemOptions = useMemo(() => {
    const query = itemQuery.trim().toLowerCase();
    const options = items.filter(item => !query || `${item.name} ${item.baseType || ''} ${item.variant || ''} ${itemText(item)}`.toLowerCase().includes(query));
    if (selectedItem && !options.some(item => item.id === selectedItem.id)) options.unshift(selectedItem);
    return options;
  }, [items, itemQuery, selectedItem]);

  const selectedRelations = useMemo(() => interactions(
    activeSkills, items, nodes, mode === 'skill' ? skillId : undefined,
    mode === 'unique' ? uniqueId : undefined,
  ), [activeSkills, items, nodes, mode, skillId, uniqueId]);
  const [interactionType, setInteractionType] = useState('all');
  const filteredRelations = selectedRelations.filter(row =>
    mode === 'unique' || interactionType === 'all' || row.kind === interactionType);
  const [visibleCount, setVisibleCount] = useState(12);
  useEffect(() => setVisibleCount(12), [mode, skillId, uniqueId, interactionType]);
  const sourceRecommendedSupports = useMemo(() => {
    if (!selectedSkill) return [];
    const types = data?.skills?.skillTypes ?? [];
    return supports.filter(support => selectedSkill.recommendedSupportIds.includes(support.id)).map(support => ({support, result: supportAssessment(selectedSkill, support, types)}))

      .sort((a, b) => a.support.name.localeCompare(b.support.name));
  }, [selectedSkill, supports, data]);
  const targetGroup = activeGroup?.skillId === skillId ? activeGroup : setGroups.find(group => group.skillId === skillId);
  const selectedSupportIds = new Set(targetGroup?.supports || []);
  const version = envelopeVersion(data?.skills, data?.catalog, data?.tree, data?.theory);

  function useSkillInBuild(skill: SkillRecord, supportId?: string, experiment=false) {
    const groups = Array.isArray(build.poe2Skills) ? [...build.poe2Skills as SkillGroupSave[]] : [];
    let index = groups.findIndex(group => (group.weaponSet ?? 1) === weaponSet && group.skillId === skill.id && group.selected);
    if (index < 0) index = groups.findIndex(group => (group.weaponSet ?? 1) === weaponSet && group.skillId === skill.id);
    const existing = index >= 0 ? groups[index] : undefined;
    const supportsForSkill = existing?.skillId === skill.id ? [...(existing.supports || [])] : [];
    if (supportId && !supportsForSkill.includes(supportId)) {
      if (supportsForSkill.length >= 5) return;
      supportsForSkill.push(supportId);
    }
    const group: SkillGroupSave = {
      groupId: existing?.groupId || crypto.randomUUID(),
      name: existing?.name || skill.name,
      skillId: skill.id,
      level: existing?.skillId === skill.id ? existing.level || 1 : 1,
      quality: existing?.skillId === skill.id ? existing.quality || 0 : 0,
      supports: supportsForSkill,
      selected: true,
      weaponSet,
    };
    const next: SkillGroupSave[] = groups.map(row => (row.weaponSet ?? 1) === weaponSet ? { ...row, selected: false } : row);
    if (index >= 0) next[index] = group;
    else next.push(group);
    if(experiment){
      try{lab.create((selectedMechanic.name+' · '+skill.name).slice(0,200),{...build,poe2Skills:next,poe2MechanicDraft:{id:selectedMechanic.id,catalogVersion:mechanicCatalogVersion}})}catch(e){window.alert(String(e))}
      return
    }
    patch({ poe2Skills: next });
    location.hash = 'skills';
  }

  function inspectItem(item: ItemRecord) {
    patch({ selectedItemId: item.id });
    location.hash = 'items';
  }

  function inspectNode(node: TreeNode) {
    goToTree(node.id);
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
    <div id="poe2TheorycraftingPanel" className="poe2-theory">
      <header className="page-heading poe2-theory-heading">
        <div>
          <h1>Theorycrafting</h1>
        </div>
        <span className="poe2-data-version" title="Version of the bundled offline source snapshots">Data · {version}</span>
      </header>

      <Panel>
        <div className="poe2-theory-modes" role="group" aria-label="Starting point type">
          <Button variant={mode === 'skill' ? 'secondary' : 'ghost'} aria-pressed={mode === 'skill'} onClick={() => setMode('skill')}>Skill first</Button>
          <Button variant={mode === 'unique' ? 'secondary' : 'ghost'} aria-pressed={mode === 'unique'} onClick={() => setMode('unique')}>Unique first</Button>
          <Button variant={mode === 'mechanic' ? 'secondary' : 'ghost'} aria-pressed={mode === 'mechanic'} onClick={() => setMode('mechanic')}>Mechanic first</Button>
        </div>
        {mode === 'mechanic' ? <div className="poe2-theory-controls"><label>Mechanic<Select aria-label="Mechanic" value={mechanicId} onChange={event=>setMechanicId(event.target.value)}>{mechanics.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Select></label><p className="source-note">Curated qualitative graph · {mechanicCatalogVersion}</p></div> : mode === 'skill' ? (
          <div className="poe2-theory-controls">
            <label>Find an active skill<Input type="search" value={skillQuery} onChange={event => setSkillQuery(event.target.value)} placeholder="Search name, source ID or tag" /></label>
            <label>Active skill<Select aria-label="Active skill gem" value={skillId} onChange={event => setSkillId(event.target.value)}>
              {skillOptions.length ? skillOptions.map(skill => <option key={skill.id} value={skill.id}>{skill.name}</option>) : <option value="">No matching released active gems</option>}
            </Select></label>
            {selectedSkill && <Button variant="outline" onClick={() => useSkillInBuild(selectedSkill)}>Use in Skills</Button>}
          </div>
        ) : (
          <div className="poe2-theory-controls">
            <label>Find a unique<Input type="search" value={itemQuery} onChange={event => setItemQuery(event.target.value)} placeholder="Search name, base, variant or modifier" /></label>
            <label>Unique item<Select aria-label="Unique item" value={uniqueId} onChange={event => setUniqueId(event.target.value)}>
              {itemOptions.length ? itemOptions.map(item => <option key={item.id} value={item.id}>{item.name}{item.variant ? ` · ${item.variant}` : ''}</option>) : <option value="">No matching unique items</option>}
            </Select></label>
            {selectedItem && <Button variant="outline" onClick={() => inspectItem(selectedItem)}>Inspect in Item library</Button>}
          </div>
        )}
        <p className="source-note">Weapon set {weaponSet}{targetGroup ? " · " + targetGroup.name + " · " + selectedSupportIds.size + "/5 supports" : ""}</p>
      </Panel>

      {mode === 'mechanic' && selectedMechanic && <Panel title={selectedMechanic.name} description={selectedMechanic.summary}>
        <Button variant="outline" onClick={()=>{try{lab.create(`${selectedMechanic.name} experiment`,{...lab.build,poe2MechanicDraft:{id:selectedMechanic.id,catalogVersion:mechanicCatalogVersion}})}catch(e){window.alert(String(e))}}}>Create experiment variant</Button>
        <div className="poe2-theory-cards">{selectedMechanic.edges.map((edge,index)=><article className="poe2-theory-card" key={`${edge.from}-${edge.to}-${index}`}><div className="poe2-theory-card-title"><h3>{edge.from.replaceAll('-',' ')} → {edge.to.replaceAll('-',' ')}</h3><span className="poe2-evidence-badge">{edge.evidence}</span></div><p>{edge.note}</p>{edge.condition&&<p className="poe2-theory-evidence">Condition: {edge.condition}</p>}</article>)}</div>
        {!selectedMechanic.edges.length&&<p>No reviewed edge is currently cataloged for this mechanic.</p>}
        <p className="source-note">Source candidates use keyword matching only and are not verified synergies.</p>
        <div className="poe2-theory-cards">{(['skill','item','passive'] as const).flatMap(kind=>mechanicMatches.filter(s=>s.type===kind).slice(0,10)).map(source=><article className="poe2-theory-card" key={`${source.type}-${source.id}`}><div className="poe2-theory-card-title"><h3>{source.name}</h3><span className="poe2-evidence-badge">candidate</span></div><p>{source.type} · {source.id}</p><p>{source.detail.slice(0,350)}</p><p>{source.condition}</p>{source.type==='skill'&&<Button variant="outline" onClick={()=>useSkillInBuild(activeSkills.find(g=>g.id===source.id)!,undefined,true)}>Seed variant with {source.name}</Button>}{source.type==='passive'&&<Button variant="outline" onClick={()=>goToTree(source.id)}>Inspect in Tree</Button>}</article>)}</div>
        {!mechanicMatches.length&&<p>No text candidates found in the loaded local snapshots.</p>}
      </Panel>}


      {active && !data && !loadError && <p className="source-note" role="status">Loading local PoE2 references…</p>}
      {loadError && <Panel title="Theorycrafting data unavailable"><p role="alert">{loadError}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local data</Button></Panel>}
      {data && data.issues.length > 0 && <Panel title="Reference coverage"><p>Some offline references are unavailable. Related results are limited to the snapshots that loaded.</p><ul className="poe2-theory-issues">{data.issues.map(issue => <li key={issue}>{issue}</li>)}</ul><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Retry local data</Button></Panel>}

      {mode === 'skill' && selectedSkill && <>
        <Panel title={selectedSkill.name} description={selectedSkill.description || 'The source snapshot does not include a description for this skill.'}>
          <div className="poe2-theory-tags">{(selectedSkill.tags || []).filter(tag => tag !== "grants_active_skill").map(tag => <span key={tag}>{tag}</span>)}</div>
          <details className="poe2-reference-source"><summary>Source</summary>{recordSourceLabel(selectedSkill.source, 'PoE2 gem snapshot')} · {selectedSkill.id}</details>
        </Panel>
        <section className="poe2-theory-section" aria-labelledby="poe2-theory-supports">
          <div className="poe2-theory-section-heading"><h2 id="poe2-theory-supports">Recommended supports</h2></div>
          {sourceRecommendedSupports.length ? <div className="poe2-theory-cards">{sourceRecommendedSupports.map(({support, result}) => {
            const alreadySelected = selectedSupportIds.has(support.id);
            const evidence = result.message;
            const conditions = support.supportEligibility?.conditions || [];
            return <article className="poe2-theory-card" key={support.id}>
              <div className="poe2-theory-card-title"><Artwork name={support.name} src={support.icon} kind="support" /><h3>{support.name}</h3><span className="poe2-evidence-badge">{result.state}</span></div>
              {support.description && <p>{support.description}</p>}
              {result.state !== "recommended" && evidence && <p className="poe2-theory-evidence">{evidence}</p>}
              {conditions.length > 0 && <ul className="poe2-theory-conditions">{conditions.map(condition => <li key={condition}>{condition}</li>)}</ul>}
              <Button variant="outline" disabled={alreadySelected || result.state !== 'recommended' || selectedSupportIds.size >= 5} onClick={() => useSkillInBuild(selectedSkill, support.id)}>{alreadySelected ? 'Added' : selectedSupportIds.size >= 5 ? 'Group full' : 'Add and inspect in Skills'}</Button>
            </article>;
          })}</div> : <Panel><p>No recommendations for this skill. Browse compatible supports in Skills.</p></Panel>}
        </section>
      </>}

      {mode === 'unique' && selectedItem && <>
        <Panel title={selectedItem.name} description={`${selectedItem.baseType || selectedItem.itemClass || 'Unique item'}${selectedItem.variant ? ` · ${selectedItem.variant}` : ''}`}>
          {selectedItem.icon && <img className="poe2-theory-item-icon" src={selectedItem.icon} alt="" width={56} height={56} />}
          {itemText(selectedItem) && <div className="poe2-theory-mod-lines">{[...(selectedItem.implicit || []), ...(selectedItem.explicit || [])].map((mod, index) => <p key={mod.id || `${mod.text}-${index}`}>{mod.text || mod.name}</p>)}</div>}
          {selectedItem.flavorText && <blockquote>{selectedItem.flavorText}</blockquote>}
          <details className="poe2-reference-source"><summary>Source</summary>{recordSourceLabel(selectedItem.source, 'PoE2 item snapshot')} · {selectedItem.id}</details>
        </Panel>
      </>}

      {data && mode === 'unique' && selectedItem && relatedRows.length === 0 && <Panel title="No verified skill interaction found"><p>Inspect its modifiers in the Item library.</p></Panel>}

      {selectedRelations.length > 0 && <section className="poe2-theory-section" aria-labelledby="poe2-theory-interactions">
        <div className="poe2-theory-section-heading"><h2 id="poe2-theory-interactions">Interactions</h2></div>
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
          return <article className="poe2-theory-card" key={relation.id}>
            <div className="poe2-theory-card-title">{(item || skill) && <Artwork name={targetName} src={item?.icon || skill?.icon} kind={item ? "item" : "skill"} />}<h3>{targetName}</h3><span className="poe2-evidence-badge">{relation.status || 'Reviewed rule'}</span></div>
            <p>{relation.explanation}</p>
            {!!relation.conditions.length && <div className="poe2-theory-condition-box"><strong>Conditions</strong><ul>{relation.conditions.map(condition => <li key={condition}>{condition}</li>)}</ul></div>}
            <details className="poe2-reference-source"><summary>Source</summary>{relation.targetId} · {sourceReferences(relation)}</details>
            {item && <Button variant="outline" onClick={() => inspectItem(item)}>Inspect in Item library</Button>}
            {node && <Button variant="outline" onClick={() => inspectNode(node)}>Inspect on Skill tree</Button>}
            {skill && relation.kind === 'item-skill' && <Button variant="outline" onClick={() => useSkillInBuild(skill)}>Use in Skills</Button>}
          </article>;
        })}</div>
      </section>}

      {filteredRelations.length > visibleCount && <Button variant="outline" onClick={() => setVisibleCount(n => n + 12)}>Show more interactions ({filteredRelations.length - visibleCount} remaining)</Button>}
      {data?.theory && <details className="poe2-theory-sources"><summary>Sources and evidence limits</summary>
        <p>Rules compare exact modifier clauses with primary skill types and damage records. Skill support rows are labeled source-listed recommendations; support compatibility and numeric performance are not inferred from matching words.</p>
        <p>Bundled source snapshots: {version}.</p>
        {(data.theory.source ? [data.theory.source] : []).map((source, index) => <p key={index}>{typeof source === 'string' ? source : recordSourceLabel(source)}</p>)}
      </details>}
    </div>
  );
}
