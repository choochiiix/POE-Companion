import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { FlaskConical, GitFork } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useLab } from '../intelligence/lab';
import { useCalculationData } from '../Comparison';
import { resolveSelectedSkillGroup } from '../selected-skill-group';
import type { Sources } from '../canvas/types';
import type { Note } from './types';
import { usedLinks } from './indexing';
import { defaultOption, existingGroup, reviewNoteTrial, selectableGem, sourceOptions } from './to-trial-model';
import './to-trial.css';

type Props = { note: Note; data: Sources };

export function ToTrial({ note, data }: Props) {
    const references = useMemo(() => [...new Map(usedLinks(note)
    .filter(link => link.kind === 'skill' || link.kind === 'support')
    .map(link => [link.kind + ':' + link.sourceId, link] as const)).values()], [note]);
  if (!references.length) return null;
  return <TrialDialog key={note.id} note={note} data={data} references={references}/>;
}

function TrialDialog({ note, data, references }: Props & { references: ReturnType<typeof usedLinks> }) {
  const lab = useLab();
  const [open, setOpen] = useState(false);
  const catalog = data.skills?.gems ?? [];
  const activeMentions = references.filter(link => link.kind === 'skill');
  const supportMentions = references.filter(link => link.kind === 'support');
  const activeSet = lab.build.weaponSet === 2 || lab.build.weaponSet === 3 ? lab.build.weaponSet : 1;
  const selectedCurrent = resolveSelectedSkillGroup(lab.build.poe2Skills, activeSet);
  const fallback = !activeMentions.length ? catalog.find(row => row.id === selectedCurrent?.skillId) : undefined;
  const options = activeMentions.map(link => ({ link, gem: catalog.find(row => row.id === link.sourceId) }));
  const supports = supportMentions.map(link => ({ link, gem: catalog.find(row => row.id === link.sourceId) }));
  const [skillId, setSkillId] = useState('');
  const candidate = catalog.find(row => row.id === skillId);
  const skill = selectableGem(candidate, 'active') ? candidate : undefined;
  const [partKey, setPartKey] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [reviewed, setReviewed] = useState<{ signature: string; result: ReturnType<typeof reviewNoteTrial> }>();
  const { data: calculationData, error } = useCalculationData(open);
  const signature = JSON.stringify([lab.build, lab.encounter, skillId, partKey, selected]);
  const report = reviewed?.signature === signature ? reviewed.result : undefined;
  const existing = skill && existingGroup(lab.build, skill);
  const parts = skill ? sourceOptions(skill) : [];
  function chooseSkill(id: string) {
    setSkillId(id);
    const gem = catalog.find(row => row.id === id);
    setPartKey(selectableGem(gem, 'active') ? defaultOption(lab.build, gem) : '');
    setSelected([]);
    setReviewed(undefined);
  }
  function start(opened: boolean) {
    setOpen(opened);
    if (!opened) return;
    setMessage('');
    setReviewed(undefined);
    const valid = options.filter(row => selectableGem(row.gem, 'active'));
    const initial = valid.length === 1 ? valid[0].gem : !options.length ? fallback : undefined;
    chooseSkill(initial?.id ?? '');
    setName(('Note trial · ' + note.title).slice(0, 200));
  }
  function check() {
    if (!calculationData || !skill || !partKey) return;
    const result = reviewNoteTrial(lab.build, skill.id, partKey, selected, calculationData, lab.encounter);
    setReviewed({ signature, result });
    setMessage('');
  }
  function create() {
    if (!report?.proposal || !calculationData || !skill || !name.trim()) return;
    try {
      const latest = reviewNoteTrial(lab.build, skill.id, partKey, selected, calculationData, lab.encounter);
      setReviewed({ signature, result: latest });
      if (!latest.proposal) { setMessage('The exact proposal needs review again.'); return; }
      if (lab.create(name.trim(), latest.proposal)) {
        setOpen(false); setMessage('Trial variant created from this note.');
      } else setMessage('The trial variant could not be created.');
    } catch (error) { setMessage(String(error)); }
  }
  return <div className="notes-to-trial">
    <Dialog open={open} onOpenChange={start}>
      <DialogTrigger asChild><Button variant="outline" size="sm"><FlaskConical size={14}/> To Trial</Button></DialogTrigger>
      <DialogContent className="notes-to-trial-dialog">
        <DialogHeader><DialogTitle>Create trial from note</DialogTitle>
          <DialogDescription>Choose an exact skill and proposed support links. The original build remains available in Lab.</DialogDescription></DialogHeader>
        <div className="notes-to-trial-body">
          <div className="notes-to-trial-section"><h3>1. Choose a skill</h3>
            {activeMentions.length ? <div className="notes-to-trial-options">{options.map(({ link, gem }) => {
              const eligible = selectableGem(gem, 'active');
              return <label key={link.sourceId} className={skillId === link.sourceId ? 'is-selected' : ''}>
                <input type="radio" name="note-trial-skill" value={link.sourceId} checked={skillId === link.sourceId} disabled={!eligible}
                  onChange={() => chooseSkill(link.sourceId)}/>
                <Artwork kind="skill" name={gem?.name ?? link.title} src={gem?.icon}/><span><strong>{gem?.name ?? link.title}</strong>
                  <small>{eligible ? 'Selectable active gem' : 'Unavailable, mismatched or granted source'}</small></span>
              </label>;
            })}</div> : <p>{selectableGem(fallback, 'active') ? 'Using current selected skill: ' + fallback.name : 'No selectable active gem is established in the current weapon set.'}</p>}
            {skill && <label>Exact source part<SpringSelect value={partKey} onChange={event => { setPartKey(event.target.value); setReviewed(undefined); }}>
              <option value="">Choose source grant and part…</option>{parts.map(part => <option key={part.key} value={part.key}>{part.name}</option>)}
            </SpringSelect></label>}
          </div>
          <div className="notes-to-trial-section"><h3>2. Choose support mentions</h3>
            <p>Existing links remain in the draft. Proposed new supports use their level 1 source row, zero quality and free standard sockets.</p>
            {!supports.length ? <p>No support mentions in this note. Review the chosen skill by itself.</p> :
              <div className="notes-to-trial-options">{supports.map(({ link, gem }) => {
                const linked = existing?.supports?.includes(link.sourceId);
                const eligible = selectableGem(gem, 'support') && !linked;
                return <label key={link.sourceId} className={selected.includes(link.sourceId) ? 'is-selected' : ''}>
                  <input type="checkbox" checked={linked || selected.includes(link.sourceId)} disabled={!eligible || !skill}
                    onChange={event => setSelected(previous => event.target.checked ? [...previous, link.sourceId] : previous.filter(id => id !== link.sourceId))}/>
                  <Artwork kind="support" name={gem?.name ?? link.title} src={gem?.icon}/><span><strong>{gem?.name ?? link.title}</strong>
                    <small>{linked ? 'Existing link · preserved' : eligible ? 'Choose for canonical review' : 'Unavailable, mismatched or granted source'}</small></span>
                </label>;
              })}</div>}
          </div>
          <section className="notes-to-trial-section notes-to-trial-review"><header><h3>3. Review canonical proposal</h3>
            <Button variant="outline" size="sm" disabled={!skill || !partKey || !calculationData} onClick={check}>Check setup</Button></header>
            {!calculationData && <p role="status">{error || 'Loading pinned calculation and requirement sources…'}</p>}
            {!report && calculationData && <p>Run the check for this exact skill, source part, supports and current build.</p>}
            {report && <>
              <div className={report.proposal ? 'notes-to-trial-ready' : 'notes-to-trial-blocked'}>{report.proposal ? 'Canonical link and requirement checks passed' : 'Proposal blocked · review exact source checks'}</div>
              {!!report.accepted.length && <p>Sequentially accepted links: {report.accepted.join(' · ')}</p>}
              {!!report.blocked.length && <ul className="notes-to-trial-issues">{report.blocked.map(reason => <li key={reason}>{reason}</li>)}</ul>}
              {!!report.warnings.length && <details open><summary>Conditional effect warnings · {report.warnings.length}</summary>
                <p>These effects are inactive or unresolved in the supplied encounter. Linking a support does not establish a damage gain.</p>
                <ul>{report.warnings.map(reason => <li key={reason}>{reason}</li>)}</ul></details>}
              {!!report.costs.length && <details><summary>Source cost & canonical Mana facts</summary><ul>{report.costs.map(cost => <li key={cost}>{cost}</li>)}</ul></details>}
            </>}
          </section>
          <div className="notes-to-trial-footer">
            <label>New trial variant name<Input value={name} maxLength={200} onChange={event => setName(event.target.value)}/></label>
            <Button disabled={!report?.proposal || !name.trim()} onClick={create}><GitFork size={15}/> Create trial variant</Button>
          </div>
          {message && <p role="status">{message}</p>}
          <p className="notes-to-trial-note">Only this new variant will be created. No existing build is overwritten, no equipment is equipped, and nothing is claimed as an improvement.</p>
        </div>
      </DialogContent>
    </Dialog>
    {!open && message && <small role="status">{message}</small>}
  </div>;
}
