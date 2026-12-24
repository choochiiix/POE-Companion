import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { SkillTreeIcon } from '@/components/ui/icons';
import type { Sources } from '../canvas/types';
import type { Build } from '../platform';
import { useLab } from '../intelligence/lab';
import { stagePassiveBudget } from '../theory-lab/passive-context';
import type { Note } from './types';
import { linkedPassiveGoals, notePassivePlan, noteRouteVariant, prepareNoteTree } from './to-tree-model';
import './to-tree-style.css';

interface Props { note: Note; data: Sources }

export function ToTree({ note, data }: Props) {
  const lab = useLab();
  const linked = useMemo(() => linkedPassiveGoals(note), [note]);
  const goalNames = useMemo(() => new Map(linked.map(link => [link.sourceId, link.title])), [linked]);
  const [open, setOpen] = useState(false);
  const [base, setBase] = useState<Build>();
  const [baseName, setBaseName] = useState('');
  const [budgetPatch, setBudgetPatch] = useState<Build>();
  const [goals, setGoals] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [passiveBudget, setPassiveBudget] = useState('0');
  const [ascendancyBudget, setAscendancyBudget] = useState('8');
  const [feedback, setFeedback] = useState('');
  const draft = useMemo(() => base ? { ...base, ...budgetPatch } : undefined, [base, budgetPatch]);
  const prepared = useMemo<ReturnType<typeof prepareNoteTree>>(() => open && draft ? prepareNoteTree(draft, data.tree) : {}, [open, draft, data.tree]);
  const context = prepared.context;
  const plan = useMemo(() => context ? notePassivePlan(context, goals) : undefined, [context, goals]);
  const canCreate = !!(plan?.canApply && context?.budgetKnown && goals.length && name.trim() && name.trim().length <= 200);
  const budgetValid = passiveBudget.trim() !== '' && ascendancyBudget.trim() !== '' &&
    Number.isInteger(Number(passiveBudget)) && Number(passiveBudget) >= 0 && Number(passiveBudget) <= 500 &&
    Number.isInteger(Number(ascendancyBudget)) && Number(ascendancyBudget) >= 0 && Number(ascendancyBudget) <= 8;

  if (!linked.length) return null;
  const openDialog = () => {
    const initial = prepareNoteTree(lab.build, data.tree).context;
    setBase(lab.build);
    setBaseName(lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active build');
    setBudgetPatch(undefined);
    setGoals(linked.map(link => link.sourceId));
    setName((note.title || 'Note').slice(0, 170) + ' · passive route');
    setPassiveBudget(String(initial?.snapshot.passivePointBudget ?? Math.max(0, Number(lab.build.level ?? 1) - 1)));
    setAscendancyBudget(String(initial?.snapshot.ascendancyPointBudget ?? 8));
    setFeedback('');
  };
  const move = (index: number, offset: number) => {
    setGoals(ids => { const next = [...ids]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; return next; });
    setFeedback('');
  };
  const useBudget = () => {
    if (!draft || !budgetValid) return;
    const result = stagePassiveBudget(draft, data.tree, Number(passiveBudget), Number(ascendancyBudget));
    if (!result.changes) { setFeedback(result.error ?? 'This point budget cannot be used.'); return; }
    setBudgetPatch(result.changes);
    setFeedback('Manual planning budget used for this preview.');
  };
  const create = () => {
    if (!draft || !canCreate) return;
    if (goals.some(id => !goalNames.has(id))) { setFeedback('The note references changed. Review the current linked waypoints.'); return; }
    const next = noteRouteVariant(draft, data.tree, goals);
    if (!next) { setFeedback('The route no longer passes validation. Review its allocations and point budget.'); return; }
    try {
      if (!lab.create(name.trim(), next)) { setFeedback('The Lab could not save this variant. Review its storage status and retry.'); return; }
      setOpen(false);
    } catch (error) { setFeedback(error instanceof Error ? error.message : 'The Lab variant could not be created.'); }
  };

  return <Dialog open={open} onOpenChange={value => { setOpen(value); if (value) openDialog(); }}>
    <DialogTrigger asChild><Button size="sm" variant="outline"><SkillTreeIcon size={15} aria-hidden="true"/> Plan passives</Button></DialogTrigger>
    <DialogContent className="poe2-note-to-tree-dialog">
      <DialogHeader>
        <DialogTitle>Plan linked passive nodes</DialogTitle>
        <DialogDescription>Build one connected route from {baseName || 'the active build'} using the passive references in “{note.title}”.</DialogDescription>
      </DialogHeader>
      {prepared.error ? <p role="alert" className="poe2-note-to-tree-warning">{prepared.error}</p> :
        context && plan && <>
          <div className="poe2-note-to-tree-budget">
            <div>
              <strong>{context.budgetKnown ? context.snapshot.pointBudgetProvenance === 'verified' ? 'Verified point budget' : 'Manual point budget' : 'Unverified point budget'}</strong>
              <p>Review planning values for the separate variant.</p>
            </div>
            <label>Passive points<Input type="number" min="0" max="500" step="1" value={passiveBudget}
              onChange={event => { setPassiveBudget(event.target.value); setFeedback(''); }}/></label>
            <label>Ascendancy points<Input type="number" min="0" max="8" step="1" value={ascendancyBudget}
              onChange={event => { setAscendancyBudget(event.target.value); setFeedback(''); }}/></label>
            <Button size="sm" variant="outline" disabled={!budgetValid} onClick={useBudget}>Use manual budget</Button>
          </div>
          <div className="poe2-note-to-tree-metrics" aria-live="polite">
            <div><span>Passive points</span><strong data-over={plan.after.passive > plan.after.passiveBudget}>{plan.before.passive} → {plan.after.passive} / {plan.after.passiveBudget}</strong></div>
            <div><span>Ascendancy points</span><strong data-over={plan.after.ascendancy > plan.after.ascendancyBudget}>{plan.before.ascendancy} → {plan.after.ascendancy} / {plan.after.ascendancyBudget}</strong></div>
            <div><span>New nodes</span><strong>{plan.rows.reduce((sum, row) => sum + row.path.length, 0)}</strong></div>
          </div>
          <div className="poe2-note-to-tree-waypoints-heading">
            <strong>Ordered waypoints</strong><span>{goals.length} of {linked.length} linked passives</span>
            <Button size="sm" variant="ghost" onClick={() => { setGoals(linked.map(link => link.sourceId)); setFeedback(''); }}>Reset waypoints</Button>
          </div>
          <ol className="poe2-note-to-tree-waypoints">
            {plan.rows.map((row, index) => {
              const title = context.nodes.get(row.id)?.name || goalNames.get(row.id) || row.id;
              return <li key={row.id}>
                <span className="poe2-note-to-tree-index">{index + 1}</span>
                <div className="poe2-note-to-tree-waypoint">
                  <strong>{title}</strong>
                  <small data-error={!!row.error}>{row.error ?? (row.path.length ? row.passive + ' passive · ' + row.ascendancy + ' ascendancy points' : 'Already connected')}</small>
                  {!!row.path.length && <details>
                    <summary>{row.path.length} connected node{row.path.length === 1 ? '' : 's'}</summary>
                    <ol>{row.path.map(id => <li key={id}>{context.nodes.get(id)?.name || id}</li>)}</ol>
                  </details>}
                </div>
                <div className="poe2-note-to-tree-order">
                  <Button size="sm" variant="outline" aria-label={'Move ' + title + ' earlier'} disabled={!index} onClick={() => move(index, -1)}>↑</Button>
                  <Button size="sm" variant="outline" aria-label={'Move ' + title + ' later'} disabled={index === goals.length - 1} onClick={() => move(index, 1)}>↓</Button>
                  <Button size="sm" variant="ghost" aria-label={'Remove ' + title} onClick={() => setGoals(ids => ids.filter(id => id !== row.id))}>Remove</Button>
                </div>
              </li>;
            })}
          </ol>
          <p className="poe2-note-to-tree-caveat">Shared allocation route. Existing weapon-set-only paths are excluded. New generic attributes default to Strength, and new variants use their first effect.</p>
          {!context.budgetKnown && <p role="status" className="poe2-note-to-tree-warning">Enter a manual budget to validate a variant from this estimated route.</p>}
          {!!plan.errors.length && <p role="status" className="poe2-note-to-tree-warning">{plan.errors[0]}.</p>}
          {plan.rows.some(row => row.error) && <p role="status" className="poe2-note-to-tree-warning">Resolve or remove unavailable waypoints before creating the variant.</p>}
          <label className="poe2-note-to-tree-name">New Lab variant name<Input value={name} maxLength={200} onChange={event => setName(event.target.value)}/></label>
        </>}
      {feedback && <p role="status" className="poe2-note-to-tree-warning">{feedback}</p>}
      <footer className="poe2-note-to-tree-actions">
        <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
        <Button disabled={!canCreate} onClick={create}>Create Lab variant</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
