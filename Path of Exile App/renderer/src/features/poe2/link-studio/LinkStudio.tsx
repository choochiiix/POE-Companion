import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Plus, TheorycraftingIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { gemCard, gemParts } from '../gem-card';
import { ProposalPreview } from '../ProposalPreview';
import { supportSockets } from '../skills-model';
import type { SkillGem } from '../skills-types';
import type { Build } from '../platform';
import { adviceBaseline, buildWithLinks, editLink, linkChanges, readLinks, type LinkDraft, type Links } from './model';
import { LinkComparison } from './LinkComparison';
import { PresetLibrary } from './PresetLibrary';
import { precisePresetCheck, sourcePresetCanReplace, type LinkPreset } from './preset-model';
import { ConceptAdvice } from '../advisor/ConceptAdvice';
import { activeProfile } from '../advisor/profile';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import { loadPoe2ReferenceData, type Poe2ReferenceData, type SkillRecord } from '../theory-data';

type SupportOption = { gem: SkillGem; assessment: { state: string } };
type StudioProps = {
  skill: SkillGem; gems: SkillGem[]; options: SupportOption[]; group?: Record<string, unknown>;
  groups: Record<string, unknown>[]; set: number; level: number; quality: number;
  build: Build; active: boolean; onSave: (groups: Record<string, unknown>[]) => void;
  drafts: LinkDraft[]; onDraftsChange: (drafts: LinkDraft[]) => void;
  skillTypes: string[]; openRequested?: boolean; onOpenRequestHandled?: () => void;
};

function GemMark({ gem }: { gem?: SkillGem }) {
  return <span className="link-studio-mark">{gem ? <Artwork name={gem.name} src={gem.icon} kind="support"/> : <Plus size={15}/>}</span>;
}

function LinkEffects({ links, gems, options }: { links: Links; gems: SkillGem[]; options: SupportOption[] }) {
  return <details className="link-studio-effects"><summary>Effects and source costs</summary>
    {!links.supports.length && <p>No linked supports.</p>}
    {links.supports.map(id => {
      const gem = gems.find(row => row.id === id);
      const metadata = links.supportMetadata?.[id];
      const part = gem && metadata?.statSetId ? gemParts(gem).find(row => row.set.id === metadata.statSetId) : undefined;
      const card = gem && gemCard(gem, metadata?.level ?? 1, metadata?.quality ?? 0, part);
      const compatible = options.some(row => row.gem.id === id) && metadata?.verified !== false;
      const rule = gem?.skillDefinitions.find(def => def.supportRules)?.supportRules;
      return <div key={id} className="link-studio-effect">
        <strong>{gem?.name ?? id}</strong>
        <small>Displayed level {metadata?.level ?? 1} · quality {metadata?.quality ?? 0}%{part ? ' · ' + part.name : ''}</small>
        <span className="link-studio-cost">{metadata?.enabled === false ? 'Disabled' : !compatible ? 'Compatibility unverified' : rule?.costMultiplier != null ? `Source cost multiplier ${rule.costMultiplier}%` : 'Source cost multiplier unspecified'}</span>
        {metadata?.enabled !== false && <ul>{[...card?.effects ?? [], ...(metadata?.quality ? card?.qualityEffects ?? [] : [])].map(line => <li key={line}>{line}</li>)}</ul>}
        {metadata?.enabled !== false && !card?.effects.length && <small>Direct modifier text unavailable.</small>}
      </div>;
    })}
  </details>;
}

function LinkColumn({ links, current, gems, options, draft, onEdit }: {
  links: Links; current: Links; gems: SkillGem[]; options: SupportOption[];
  draft?: LinkDraft; onEdit?: (slot: number, id: string) => void;
}) {
  const changes = linkChanges(current, links);
  const slots = supportSockets(links.supports, links.supportMetadata);
  const unverified = links.supports.filter(id => !options.some(row => row.gem.id === id) || links.supportMetadata?.[id]?.verified === false);
  return <>
    <div className="link-studio-rack" aria-label={`${draft?.name ?? 'Current'} sockets`}>
      {slots.map((id, index) => {
        const gem = gems.find(row => row.id === id);
        const metadata = links.supportMetadata?.[id];
        const available = options.filter(row => row.gem.id === id || !links.supports.includes(row.gem.id));
        const known = available.some(row => row.gem.id === id);
        const multiplier = gem?.skillDefinitions.find(row => row.supportRules)?.supportRules?.costMultiplier;
        return <div className="link-studio-slot" key={index} data-added={changes.added.includes(id)}>
          <GemMark gem={gem}/><div>
            {draft && onEdit ? <Select aria-label={`${draft.name || 'Variant'} socket ${index + 1}`} value={id}
              disabled={links.supports.length > 5} onChange={event => onEdit(index, event.target.value)}>
              <option value="">Empty socket {index + 1}</option>
              {id && !known && <option value={id}>{gem?.name ?? id} (retained)</option>}
              {available.map(({ gem }) => <option key={gem.id} value={gem.id}>{gem.name}</option>)}
            </Select> : <strong>{gem?.name ?? (id || `Empty socket ${index + 1}`)}</strong>}
            {id && <small>{metadata?.enabled === false ? 'Disabled' : unverified.includes(id) ? 'Unverified' : 'Type rules allow pairing'}{metadata?.enabled !== false && multiplier != null ? ` · Source cost ${multiplier}%` : ''}</small>}
          </div>
        </div>;
      })}
    </div>
    {links.supports.length > 5 && <p className="link-studio-note">{links.supports.length - 5} additional imported links retained. Edit them in Support settings before changing this combination.</p>}
    {draft && <div className="link-studio-diff">
      <p><b>Added</b><span>{changes.added.map(id => gems.find(g => g.id === id)?.name ?? id).join(', ') || 'None'}</span></p>
      <p><b>Removed</b><span>{changes.removed.map(id => gems.find(g => g.id === id)?.name ?? id).join(', ') || 'None'}</span></p>
    </div>}
    <LinkEffects links={links} gems={gems} options={options}/>
  </>;
}

export function LinkStudio({ skill, gems, options, group, groups, set, level, quality, build, active, onSave, drafts, onDraftsChange, skillTypes, openRequested, onOpenRequestHandled }: StudioProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [pinned, setPinned] = useState<{ links: Links; name: string }>();
  const [conceptData, setConceptData] = useState<Poe2ReferenceData>();
  const [adviceSource, chooseAdviceSource] = useState('current');
  const current = useMemo(() => readLinks(group), [group]);
  const reference = pinned?.links ?? current;
  const adviceDraft = drafts.find(row=>'draft-'+row.id===adviceSource);
  const chosenSource = adviceDraft||adviceSource==='pinned'&&pinned ? adviceSource : 'current';
  const adviceLinks = adviceDraft ?? (chosenSource==='pinned'?reference:current);
  const advice = useMemo(()=>{
    if (!open||!conceptData) return;
    const view=adviceBaseline(groups,group,skill.id,set,adviceLinks,level,quality);
    if(!view)return;
    const draft={...build,weaponSet:set,poe2Skills:view.draft};
    return activeProfile(skill as SkillRecord,view.chosen as SkillGroupSave,draft);
  },[open,conceptData,groups,group,skill,set,adviceLinks,level,quality,build]);
  const knownTypes = useMemo(() => [...new Set([...skillTypes, ...gems.flatMap(gem => gem.skillDefinitions.flatMap(row => row.supportRules?.addedTypes ?? []))])], [skillTypes, gems]);
  const full = groups.length >= 100;
  const rawGroups = Array.isArray(build.poe2Skills) && build.poe2Skills.every(row => row && typeof row === 'object' && !Array.isArray(row))
    ? build.poe2Skills as Record<string,unknown>[] : [];
  const presetTargets = group && typeof group.groupId === 'string' ? rawGroups.filter(row=>row.groupId===group.groupId&&row.skillId===skill.id&&row.weaponSet===set) : [];
  const presetTarget = presetTargets.length===1?presetTargets[0]:undefined;
  const presetCurrent = presetTarget ? readLinks(presetTarget) : current;
  function applyPreset(preset:LinkPreset,copy:boolean) {
    if (!active || !presetTarget || copy&&rawGroups.length>=100 || !copy&&!sourcePresetCanReplace(presetCurrent,gems)) return;
    const check=precisePresetCheck(preset,skill,presetTarget,build,gems,knownTypes);
    if(check.state!=='eligible'){setStatus(check.reasons.join(' '));return;}
    const next=buildWithLinks({groups:rawGroups,group:presetTarget,draft:{...preset,id:0},skillId:skill.id,level,quality,weaponSet:set,copy});
    onSave(next);
    setStatus(copy?`Saved ${preset.name} as a new skill group.`:`Applied ${preset.name} to ${String(presetTarget.name??skill.name)}.`);
  }

  function addDraft(source: Links, name?: string) {
    const nextId = Math.max(0, ...drafts.map(row => row.id)) + 1;
    onDraftsChange([...drafts, { ...readLinks(source), id: nextId, name: name || `Variant ${nextId}` }]);
  }
  function updateDraft(id: number, changes: Partial<LinkDraft>) {
    onDraftsChange(drafts.map(row => row.id === id ? { ...row, ...changes } : row));
  }
  function proposed(draft: LinkDraft, copy: boolean) {
    return buildWithLinks({ groups, group, draft, skillId: skill.id, level, quality, weaponSet: set, copy });
  }

  useEffect(() => {
    if (!openRequested) return;
    if (!drafts.length) addDraft(current);
    setOpen(true);
    onOpenRequestHandled?.();
  }, [openRequested]);
  useEffect(() => {
    if (!open || conceptData) return;
    let current = true;
    loadPoe2ReferenceData().then(value => { if (current) setConceptData(value); });
    return () => { current = false; };
  }, [open, conceptData]);
  return <Dialog open={open} onOpenChange={value => {
    if (value && !drafts.length) addDraft(current);
    setOpen(value);
  }}>
    <DialogTrigger asChild><Button variant="outline" className="link-studio-trigger"><TheorycraftingIcon size={15}/> Link studio{drafts.length ? ` · ${drafts.length}` : ''}</Button></DialogTrigger>
    <DialogContent className="experiment-dialog link-studio-dialog">
      <header className="link-studio-heading">
        <Artwork name={skill.name} src={skill.icon} kind="skill"/>
        <div><DialogTitle>Link studio · {skill.name}</DialogTitle><DialogDescription>Weapon set {set} · {group ? String(group.name ?? skill.name) : 'Unlinked skill preview'}. Explore support combinations in session drafts.</DialogDescription></div>
      </header>
      <div className="link-studio-toolbar">
        <Button variant="outline" disabled={drafts.length >= 4} onClick={() => addDraft(current)}>Copy current</Button>
        <Button variant="outline" disabled={drafts.length >= 4} onClick={() => addDraft({ supports: [] })}>Start empty</Button>
        <Button variant="outline" onClick={() => setPinned({ links: readLinks(current), name: 'Current links' })}>Pin current as A</Button>
        {pinned && <Button variant="ghost" onClick={() => setPinned(undefined)}>Return to live A</Button>}
        <span>Pin the live or a planned combination as reference A. Changes to draft B update its source comparison instantly.</span>
      </div>
      <PresetLibrary current={presetCurrent} drafts={drafts} skill={skill} gems={gems} group={presetTarget??group}
        build={build} knownTypes={knownTypes} active={active} full={full} targetSaved={!!presetTarget} onApply={applyPreset}/>
      <div className="link-studio-advice">
        <label>Advise from<Select aria-label="Advise from" value={chosenSource} onChange={event=>chooseAdviceSource(event.target.value)}>
          <option value="current">{group?'Live links':'Unlinked preview'}</option>
          {pinned&&<option value="pinned">A · {pinned.name}</option>}
          {drafts.map(d=><option key={d.id} value={'draft-'+d.id}>{d.name.trim()||'Variant '+d.id}</option>)}
        </Select></label>
        {!conceptData?<p className="link-studio-note" role="status">Loading local concept references…</p>:advice?
          <ConceptAdvice key={String(group?.groupId??skill.id)+':'+set+':'+chosenSource} collapsed
            build={advice.draft} profile={advice} data={conceptData} skill={skill as SkillRecord}
            onTry={drafts.length>=4?undefined:(_ids,next)=>{addDraft(readLinks(next),'Concept '+(drafts.length+1));setStatus('Added a session draft for comparison.');}}/>
          :<p role="status">Select an enabled, unambiguous group for this skill and weapon set to check support advice.</p>}
        {drafts.length>=4&&<p className="link-studio-note">Discard a draft to make room for a new comparison.</p>}
      </div>
      <div className="link-studio-grid">
        <section className="link-studio-column link-studio-current" aria-label="Reference links">
          <div className="link-studio-column-heading"><h3>A · {pinned ? `Pinned ${pinned.name}` : 'Live current'}</h3><span>{reference.supports.length} linked</span></div>
          <LinkColumn links={reference} current={reference} gems={gems} options={options}/>
        </section>
        {drafts.map(draft => <section key={draft.id} className="link-studio-column" aria-label={draft.name || 'Link variant'}>
          <div className="link-studio-column-heading"><Input aria-label={`Name variant ${draft.id}`} maxLength={80} value={draft.name} onChange={event => updateDraft(draft.id, { name: event.target.value })}/>
            <Button variant="ghost" aria-label={`Discard ${draft.name || 'variant'}`} onClick={() => {
              if (adviceDraft===draft) chooseAdviceSource('current');
              onDraftsChange(drafts.filter(row => row.id !== draft.id));
            }}>Remove</Button></div>
          <LinkColumn links={draft} current={reference} gems={gems} options={options} draft={draft} onEdit={(slot, id) => updateDraft(draft.id, editLink(draft, slot, id))}/>
          <LinkComparison reference={reference} candidate={draft} skill={skill} gems={gems} knownTypes={knownTypes} group={group}/>
          <div className="link-studio-actions">
            <Button variant="outline" onClick={() => setPinned({ links: readLinks(draft), name: draft.name || 'Variant' })}>Pin as A</Button>
            <Button variant="outline" onClick={() => updateDraft(draft.id, readLinks(reference))}>Restore A in draft</Button>
          </div>
          <footer className="link-studio-actions">
            {active && (group || !full) && <ProposalPreview build={build} changes={{ poe2Skills: proposed(draft, false) }} label={`${skill.name} · ${draft.name.trim() || 'Link variant'}`} triggerLabel="Preview & apply"/>}
            <Button variant="outline" disabled={!active || full} onClick={() => {
              onSave(proposed(draft, true));
              setStatus(`Saved ${draft.name.trim() || 'Link variant'} as a skill group in set ${set}.`);
            }}>Save as group</Button>
            <Button variant="ghost" disabled={drafts.length >= 4} onClick={() => addDraft(draft, `${draft.name || 'Variant'} copy`.slice(0, 80))}>Duplicate</Button>
          </footer>
        </section>)}
      </div>
      <p className="link-studio-note" role="status">{status || 'Save as group keeps a named combination available in your skill groups. Preview & apply uses the current build calculation and offers a separate build variant.'}</p>
    </DialogContent>
  </Dialog>;
}
