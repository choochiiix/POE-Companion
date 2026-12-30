import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { SkillContext } from './SkillContext';
import { EncounterDial } from './EncounterDial';
import { Readiness } from './Readiness';
import { Isolate } from './Isolate';
import { activeProfile } from '../advisor/profile';
import { checkLink } from '../advisor/links';
import { Advisor } from '../advisor/Advisor';
import { ConceptAdvice } from '../advisor/ConceptAdvice';
import { conceptPieces, type SupportGoal } from '../advisor/concept-advice-model';
import type { AdvisorConceptContext } from '../advisor/types';
import { PowerCurve } from './PowerCurve';
import { ChevronDown, ScanSearch, ChartNoAxesCombined, Target } from '@/components/ui/icons';
import { useTrialSession } from './session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GitFork, Pin, Undo2, Redo2, RotateCcw, SkillTreeIcon, SkillsIcon, ItemLibraryIcon, CloseIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useCalculationData } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { mergePoe2Build, validateBuild, type Build } from '../platform';
import { supportSockets } from '../skills-model';
import type { PoE2SkillGroup } from '../skills-types';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { ItemRecord, Poe2ReferenceData, SkillRecord, TheoryRelation, TreeNode } from '../theory-data';
import { analyzeSupports } from './support-analysis';
import { SupportTrial } from './SupportTrial';
import { UniqueTrialBrowser } from './UniqueTrialBrowser';
import { PassiveTrial } from './PassiveTrial';
import { ImpactPreview } from './ImpactPreview';
import { ChangeLedger } from './ChangeLedger';
import './experiment.css';

type Inputs = { skill: SkillRecord; supports: SkillRecord[]; types: string[];
  items: ItemRecord[]; nodes: TreeNode[]; relations: TheoryRelation[] };
const sections = [['Advisor', Target], ['Links', SkillsIcon], ['Passives', SkillTreeIcon], ['Uniques', ItemLibraryIcon], ['Curve', ChartNoAxesCombined], ['Isolate', ScanSearch]] as const;
const groups = (build: Build) => (build.poe2Skills ?? []) as SkillGroupSave[];

export function Experiment({ skill, supports, types, items, nodes, relations }: Inputs) {
  const lab = useLab();
  const { data, error } = useCalculationData();
  const session = useTrialSession(lab.id, lab.build, skill);
  const { base, steps, cursor, tab, name, draft, pins, reference, update, baseline, append } = session;
  const [notice, setNotice] = useState('');
  const set = draft.weaponSet === 2 || draft.weaponSet === 3 ? draft.weaponSet : 1;
  const group = groups(draft).find(row => row.selected && row.skillId === skill.id && (row.weaponSet ?? 1) === set);
  const linked = group?.supports ?? [];
  const rows = useMemo(() => analyzeSupports(skill, supports, types, group?.supports ?? [], group as PoE2SkillGroup),
    [skill, supports, types, group]);
  const profile = useMemo(() => group ? activeProfile(skill, group, draft) : undefined, [skill, group, draft]);
  const conceptData = useMemo<Poe2ReferenceData>(() => ({
    skills: { gems: [skill, ...supports], skillTypes: types } as Poe2ReferenceData['skills'],
    catalog: { uniques: items } as Poe2ReferenceData['catalog'],
    tree: { nodes } as Poe2ReferenceData['tree'], issues: [],
  }), [skill, supports, types, items, nodes]);
  const scope = JSON.stringify([lab.id, set, skill.id, group?.groupId, group?.skillDefinitionId, group?.statSetId]);
  const [chosen, setChosen] = useState<{ scope: string; goal: SupportGoal }>();
  const goal = chosen?.scope === scope ? chosen.goal : 'infer';
  const concept = useMemo<AdvisorConceptContext>(() => ({
    goal, pieces: conceptPieces(draft, conceptData),
  }), [goal, draft, conceptData]);
  const slots = supportSockets(linked, group?.supportMetadata);
  const stale = lab.build !== base && JSON.stringify(base) !== JSON.stringify(lab.build);
  const enabledCount = rows.filter(row => row.state === 'eligible').length;
  function stage(changes: Build, label: string) {
    try {
      const next = validateBuild(mergePoe2Build(draft, changes));
      append({ label, build: next });
      setNotice('');
    } catch (reason) { setNotice(String(reason)); }
  }
  function reset() {
    session.reset(); setNotice('');
  }
  function toggle(id: string) {
    const row = rows.find(candidate => candidate.support.id === id);
    if (!group || !row) return;
    if (linked.includes(id)) {
      const metadata = { ...group.supportMetadata };
      delete metadata[id];
      const next = groups(draft).map(entry => entry === group
        ? { ...entry, supports: linked.filter(link => link !== id), supportMetadata: metadata } : entry);
      stage({ poe2Skills: next }, 'Removed ' + row.support.name);
    } else if (row.state === 'eligible' && row.socketAvailable) {
      if (!profile) return;
      const check = checkLink(profile, row.support, supports, types);
      if (!check.next || check.state !== 'eligible') {
        setNotice(check.reasons.join(' ') || 'Unable to confirm this complete link set.');
        return;
      }
      stage({ poe2Skills: groups(draft).map(entry => entry === group ? check.next : entry) }, 'Linked ' + row.support.name);
    }
  }
  function adjust(field: 'level' | 'quality', value: number) {
    if (!Number.isInteger(value) || value < (field === 'level' ? 1 : 0) ||
        value > (field === 'level' ? skill.maxLevel ?? 40 : skill.maxQuality)) return;
    stage({ poe2Skills: groups(draft).map(row => row === group ? { ...row, [field]: value } : row) },
      (field === 'level' ? 'Gem level ' : 'Quality ') + value);
  }
  if (!group || !profile) return <p role="alert">The build has reached its skill group limit. Remove an unused group in Skills to try a new skill.</p>;
  return <div className="theory-trial">
    <div className="trial-configuration">
    <details className="trial-setup">
      <summary><span><ChevronDown size={15} aria-hidden="true"/>Trial setup</span><small>Set {set} · {linked.length}/5 supports · Level {group.level ?? 1} · Quality {group.quality ?? 0}%</small></summary>
      <div className="trial-top">
        <div className="trial-links">
          <span className="trial-set">Set {set}<small>{linked.length} linked</small></span>
          {slots.map((id, index) => {
            const row = rows.find(r => r.support.id === id);
            return id ? <button key={id} className="trial-socket" onClick={() => toggle(id)} disabled={!row}
              title={row?.support.name ?? id} aria-label={'Remove ' + (row?.support.name ?? id)}>
              <Artwork name={row?.support.name ?? id} src={row?.support.icon} kind="support"/><CloseIcon size={13}/>
            </button> : <span className="trial-socket" key={index}>{index + 1}</span>;
          })}
        </div>
        {(['level', 'quality'] as const).map(field => <label key={field}>{field === 'level' ? 'Gem level' : 'Quality %'}
          <Input key={String(group[field])} type="number" min={field === 'level' ? 1 : 0}
            max={field === 'level' ? skill.maxLevel ?? 40 : skill.maxQuality}
            defaultValue={Number(group[field] ?? (field === 'level' ? 1 : 0))}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
            onBlur={event => {
              if (event.currentTarget.value && event.currentTarget.validity.valid) adjust(field, Number(event.currentTarget.value));
              else event.currentTarget.value = String(group[field] ?? (field === 'level' ? 1 : 0));
            }}/></label>)}
        <div className="trial-toolbar">
          <EncounterDial/>
          <Button variant="ghost" size="icon-sm" aria-label="Undo trial change" disabled={!cursor} onClick={() => update({ cursor: cursor - 1 })}><Undo2 size={16}/></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Redo trial change" disabled={cursor === steps.length - 1} onClick={() => update({ cursor: cursor + 1 })}><Redo2 size={16}/></Button>
          <Button size="sm" variant="outline" onClick={reset}><RotateCcw size={14}/> Reset trial</Button>
        </div>
      </div>
    </details>
    <SkillContext skill={skill} group={group} build={draft} onStage={(replacement, label) =>
      stage({ poe2Skills: groups(draft).map(row => row === group ? replacement : row) }, label)}/>
    </div>
    {stale && <p className="trial-warning" role="status">The active build changed. This trial still uses your earlier snapshot. Reset the trial to use the latest build.</p>}
    {linked.length > 5 && <p className="trial-warning">This imported group has extra sockets. All {linked.length} links are preserved.</p>}
    {notice && <p role="status" className="trial-warning">{notice}</p>}
    <div className="trial-body">
      <div className="trial-options">
        <nav aria-label="Experiment inputs">{sections.map(([label, Icon]) =>
          <Button key={label} size="sm" variant="ghost" aria-pressed={tab === label} onClick={() => update({ tab: label })}><Icon size={15}/>{label}</Button>)}
        </nav>
        {tab === 'Links' ? <SupportTrial rows={rows} onToggle={toggle}/> : !data ? <p>{error || 'Opening local sources…'}</p> :
          tab === 'Advisor' ? <><ConceptAdvice compact key={scope} build={draft} data={conceptData} skill={skill} profile={profile} collapsed
            goal={goal} onGoalChange={value=>setChosen({scope,goal:value})}
            onTry={stale ? undefined : (ids,next)=>stage({poe2Skills:groups(draft).map(row=>row===group?next:row)},
              'Trying '+ids.map(id=>supports.find(s=>s.id===id)?.name??id).join(' + '))}/>
            <Advisor profile={profile} supports={supports} data={data} types={types} rows={rows} concept={concept}
              onStage={stage} onBrowse={() => update({ tab:'Links' })}/></> :
          tab === 'Curve' ? <PowerCurve skill={skill} draft={draft} group={group} onStage={stage}/> :
          tab === 'Isolate' ? <Isolate draft={draft} onStage={stage}/> :
          tab === 'Passives' ? <PassiveTrial profile={profile} build={draft} tree={data.tree} relations={relations} nodes={nodes}
            onStage={changes => stage(changes, 'Added passive path')}/> :
          <UniqueTrialBrowser profile={profile} build={draft} data={data} items={items} relations={relations}
            onStage={changes => stage(changes, 'Changed equipment')}/>}
      </div>
      <div className="trial-impact">
        <div className="trial-save"><div className="trial-preview-heading">
          <span className="trial-preview-label">Character preview</span>
          <strong>Trial · {skill.name}</strong>
          <small>Set {set} · {enabledCount} type-compatible supports · saving creates a Lab variant</small>
        </div>
          {cursor > 0 && <div className="trial-current" role="status">{steps[cursor].label}</div>}
          <form onSubmit={event => {
            event.preventDefault();
            try {
              if (lab.create(name.trim() || (skill.name + ' · Trial ' + lab.entries.length), draft)) {
                setNotice('Trial saved as the active variant.'); update({ name: '' });
              }
            } catch (reason) { setNotice(String(reason)); }
          }}>
            <Input aria-label="Trial name" value={name} placeholder="Name this setup" maxLength={200} onChange={event => update({ name: event.target.value })}/>
            <Button type="button" variant="outline" size="sm" onClick={session.pin} disabled={pins.length === 4} title="Keep this setup as the comparison baseline in this window"><Pin size={14}/> Pin</Button>
            <Button type="submit" size="sm"><GitFork size={15}/> Save variant</Button>
          </form>
          {pins.length ? <div className="trial-pins">
            <label>Compare against<SpringSelect value={reference} onChange={event => update({ reference: event.target.value })}>
              <option value="">Starting setup</option>
              {pins.map(pin => <option key={pin.id} value={pin.id}>{pin.label}</option>)}
            </SpringSelect></label>
            <Button size="sm" variant="outline" onClick={() => append({ label: 'Recalled ' + baseline.label, build: baseline.build })}>Recall</Button>
            {!!reference && <Button size="icon-sm" variant="ghost" aria-label="Unpin baseline" title="Unpin baseline" onClick={() => session.remove(reference)}><CloseIcon size={14}/></Button>}
            <small>{pins.length} / 4 pinned · Recall a setup, then change the baseline to compare. Pins last until refresh.</small>
          </div> : <small>Pin this setup to compare changes. Pins last until reload.</small>}
        </div>
        {data && (cursor > 0 || reference) && baseline.build !== draft && <ChangeLedger before={baseline.build} after={draft} data={data}/>}
        <ImpactPreview before={baseline.build} after={draft}/>
        <Readiness draft={draft} onStage={stage}/>
      </div>
    </div>
  </div>;
}
