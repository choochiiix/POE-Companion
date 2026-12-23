import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GitFork, Undo2, Redo2, RotateCcw, SkillTreeIcon, SkillsIcon, ItemLibraryIcon, CloseIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useCalculationData } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { mergePoe2Build, validateBuild, type Build } from '../platform';
import { supportSockets } from '../skills-model';
import type { PoE2SkillGroup } from '../skills-types';
import { theorycraftingSkillHandoff, type SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { ItemRecord, SkillRecord, TheoryRelation, TreeNode } from '../theory-data';
import { analyzeSupports } from './support-analysis';
import { SupportTrial } from './SupportTrial';
import { UniqueTrialBrowser } from './UniqueTrialBrowser';
import { PassiveTrial } from './PassiveTrial';
import { ImpactPreview } from './ImpactPreview';
import { ChangeLedger } from './ChangeLedger';
import './experiment.css';

type Inputs = { skill: SkillRecord; supports: SkillRecord[]; types: string[];
  items: ItemRecord[]; nodes: TreeNode[]; relations: TheoryRelation[] };
type Step = { label: string; build: Build };
const sections = [['Links', SkillsIcon], ['Passives', SkillTreeIcon], ['Uniques', ItemLibraryIcon]] as const;
const groups = (build: Build) => (build.poe2Skills ?? []) as SkillGroupSave[];

function initialDraft(base: Build, skill: SkillRecord): Step {
  const set = base.weaponSet === 2 || base.weaponSet === 3 ? base.weaponSet : 1;
  const next = theorycraftingSkillHandoff(groups(base), skill, set);
  return { label: 'Starting setup', build: next ? { ...base, poe2Skills: next } : base };
}

export function Experiment({ skill, supports, types, items, nodes, relations }: Inputs) {
  const lab = useLab();
  const { data, error } = useCalculationData();
  const [base, setBase] = useState(lab.build);
  const [steps, setSteps] = useState<Step[]>(() => [initialDraft(lab.build, skill)]);
  const [cursor, go] = useState(0);
  const [tab, select] = useState<typeof sections[number][0]>('Links');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const draft = steps[cursor].build;
  const set = draft.weaponSet === 2 || draft.weaponSet === 3 ? draft.weaponSet : 1;
  const group = groups(draft).find(row => row.selected && row.skillId === skill.id && (row.weaponSet ?? 1) === set);
  const linked = group?.supports ?? [];
  const rows = useMemo(() => analyzeSupports(skill, supports, types, group?.supports ?? [], group as PoE2SkillGroup),
    [skill, supports, types, group]);
  const slots = supportSockets(linked, group?.supportMetadata);
  const stale = lab.build !== base && JSON.stringify(base) !== JSON.stringify(lab.build);
  const enabledCount = rows.filter(row => row.state === 'eligible').length;
  function stage(changes: Build, label: string) {
    try {
      const next = validateBuild(mergePoe2Build(draft, changes));
      if (JSON.stringify(next) === JSON.stringify(draft)) return;
      const history = [...steps.slice(0, cursor + 1), { label, build: next }];
      if (history.length > 30) history.splice(1, 1);
      setSteps(history); go(history.length - 1); setNotice('');
    } catch (reason) { setNotice(String(reason)); }
  }
  function reset() {
    setBase(lab.build); setSteps([initialDraft(lab.build, skill)]); go(0); setNotice('');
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
      const next = theorycraftingSkillHandoff(groups(draft), skill, set, id);
      if (next) stage({ poe2Skills: next }, 'Linked ' + row.support.name);
    }
  }
  function adjust(field: 'level' | 'quality', value: number) {
    if (!Number.isInteger(value) || value < (field === 'level' ? 1 : 0) ||
        value > (field === 'level' ? skill.maxLevel ?? 40 : skill.maxQuality)) return;
    stage({ poe2Skills: groups(draft).map(row => row === group ? { ...row, [field]: value } : row) },
      (field === 'level' ? 'Gem level ' : 'Quality ') + value);
  }
  if (!group) return <p role="alert">The build has reached its skill group limit. Remove an unused group in Skills to try a new skill.</p>;
  return <div className="theory-trial">
    <div className="trial-top">
      <div className="trial-links">
        <Artwork name={skill.name} src={skill.icon} kind="skill"/>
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
            else event.currentTarget.value = String(group[field]);
          }}/></label>)}
      <div className="trial-toolbar">
        <Button variant="ghost" size="icon-sm" aria-label="Undo trial change" disabled={!cursor} onClick={() => go(cursor - 1)}><Undo2 size={16}/></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Redo trial change" disabled={cursor === steps.length - 1} onClick={() => go(cursor + 1)}><Redo2 size={16}/></Button>
        <Button size="sm" variant="outline" onClick={reset}><RotateCcw size={14}/> Reset trial</Button>
      </div>
    </div>
    {stale && <p className="trial-warning" role="status">The active build changed. This trial still uses your earlier snapshot. Reset the trial to use the latest build.</p>}
    {linked.length > 5 && <p className="trial-warning">This imported group has extra sockets. All {linked.length} links are preserved.</p>}
    {notice && <p role="status" className="trial-warning">{notice}</p>}
    <div className="trial-body">
      <div className="trial-options">
        <nav aria-label="Experiment inputs">{sections.map(([label, Icon]) =>
          <Button key={label} size="sm" variant="ghost" aria-pressed={tab === label} onClick={() => select(label)}><Icon size={15}/>{label}</Button>)}
        </nav>
        {tab === 'Links' ? <SupportTrial rows={rows} onToggle={toggle}/> : !data ? <p>{error || 'Opening local sources…'}</p> :
          tab === 'Passives' ? <PassiveTrial build={draft} tree={data.tree} relations={relations} nodes={nodes}
            onStage={changes => stage(changes, 'Added passive path')}/> :
          <UniqueTrialBrowser build={draft} data={data} items={items} relations={relations}
            onStage={changes => stage(changes, 'Changed equipment')}/>}
      </div>
      <div className="trial-impact">
        <div className="trial-save"><div><strong>Trial · {skill.name}</strong><small>Set {set} · {enabledCount} type-compatible supports</small></div>
          <div className="trial-current" role="status">{steps[cursor].label}</div>
          <form onSubmit={event => {
            event.preventDefault();
            try {
              if (lab.create(name.trim() || (skill.name + ' · Trial ' + lab.entries.length), draft)) {
                setNotice('Trial saved as the active variant.'); setName('');
              }
            } catch (reason) { setNotice(String(reason)); }
          }}>
            <Input aria-label="Trial name" value={name} placeholder="Name this setup" maxLength={200} onChange={event => setName(event.target.value)}/>
            <Button type="submit" size="sm"><GitFork size={15}/> Save variant</Button>
          </form>
          <small>Only the copy changes. Your trial compares against this skill before edits.</small>
        </div>
        {data && cursor > 0 && <ChangeLedger before={steps[0].build} after={draft} data={data}/>}
        <ImpactPreview before={steps[0].build} after={draft}/>
      </div>
    </div>
  </div>;
}
