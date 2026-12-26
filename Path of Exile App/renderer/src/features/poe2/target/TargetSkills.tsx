import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Artwork } from '../Artwork';
import { useCalculationData } from '../Comparison';
import { openTool } from '../tools';
import type { Build } from '../platform';
import type { SkillsSnapshot } from '../skills-types';
import { configuration, gemChecklist, placement, targetGemPlan, type GemAction, type TargetGemRow } from './gems-model';
import './gems-target.css';

const actions: Array<{ id: GemAction; label: string }> = [
  { id: 'acquire', label: 'Acquire' },
  { id: 'upgrade', label: 'Improve configuration' },
  { id: 'move', label: 'Reassign' },
  { id: 'review', label: 'Review' },
  { id: 'ready', label: 'Ready' },
];

function GemTargetRow({ row, checked, onCheck, level }: { level: number; row: TargetGemRow; checked: boolean; onCheck: () => void }) {
  const target = row.target;
  const current = row.current;
  const actionLabel = actions.find(action => action.id === row.action)?.label;
  return <article className="target-gem-row" data-action={row.action} data-checked={checked} data-target-gem-key={target.key} tabIndex={-1}>
    <input type="checkbox" aria-label={'Check ' + target.name + ', ' + placement(target)} checked={checked} onChange={onCheck} />
    <Artwork kind={target.kind} name={target.name} src={target.gem?.icon}/>
    <div className="target-gem-copy">
      <div><strong>{target.name}</strong><span className="target-gem-action">{actionLabel}</span></div>
      <small>{configuration(target)} · {placement(target)}{!target.active && ' · Inactive'}</small>
      {target.role === 'main' && <small>{target.requiredLevel == null
        ? 'Check in game · The saved gem has no confirmed level requirement.'
        : !Number.isFinite(level) || level < target.requiredLevel
          ? 'Needs a prerequisite · Reach character level ' + target.requiredLevel + ' before linking this gem.'
          : 'Character level requirement met · Level ' + target.requiredLevel}</small>}
      {current && <small>Current {configuration(current)} · {placement(current)}{!current.active && ' · Inactive'}</small>}
      <small>{row.reason}{row.moves && row.action !== 'move' ? ' Reassign to target placement.' : ''}</small>
      {target.sourceStatus !== 'Saved' && target.sourceStatus !== 'Source types compatible' && <small className="target-gem-source-status">{target.sourceStatus}</small>}
    </div>
  </article>;
}

export function TargetSkills({ current, target, focusGemKey }: { current: Build; target: Build; focusGemKey?: string }) {
  const root = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const [set, setSet] = useState<'all' | 1 | 2 | 3>('all');
  const [status, setStatus] = useState<'all' | GemAction>('all');
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [copyStatus, setCopyStatus] = useState('');
  const { data, error } = useCalculationData(open);
  const snapshot = data?.skills as SkillsSnapshot | undefined;
  const plan = useMemo(() => open && snapshot?.gems && Array.isArray(snapshot.gems)
    ? targetGemPlan(current.poe2Skills, target.poe2Skills, snapshot.gems, snapshot.skillTypes ?? []) : undefined,
  [open, snapshot, current.poe2Skills, target.poe2Skills]);
  const rows = plan?.rows ?? [];
  const visible = rows.filter(row => (set === 'all' || row.target.set === set) && (status === 'all' || row.action === status));
  const groups = plan?.targetSheet.groups ?? [];
  const completed = rows.filter(row => checked.has(row.target.key)).length;
  const setRows = (value: number) => groups.filter(group => group.set === value && (set === 'all' || set === value));

  useEffect(() => { if (focusGemKey && root.current) root.current.open = true; }, [focusGemKey]);
  useEffect(() => {
    if (!focusGemKey || !plan) return;
    const frame = requestAnimationFrame(() => {
      const row = root.current?.querySelector<HTMLElement>('[data-target-gem-key="' + CSS.escape(focusGemKey) + '"]');
      row?.focus({ preventScroll: true }); row?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusGemKey, plan]);

  function toggle(key: string) {
    setChecked(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function copy() {
    try { await navigator.clipboard.writeText(gemChecklist(visible, checked)); setCopyStatus('Checklist copied.'); }
    catch { setCopyStatus('Clipboard unavailable. Select and copy the visible checklist.'); }
  }

  return <details ref={root} className="target-gems-panel" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span>Gem shopping and upgrades</span><small>{plan ? rows.length + ' target assignments' : 'Compare skill and support assignments'}</small></summary>
    {open && <>
      {!plan ? <p role="status" className="target-gem-note">{error || 'Loading pinned gem data…'}</p> : <>
        <p className="target-gem-note">Each saved gem assignment counts as a potential copy. Current assignments are allocated once across all target sets; shared identities may be physically reusable. Actual inventory and market availability are unavailable.</p>
        <div className="target-gem-summary">
          {actions.map(action => <button key={action.id} type="button" data-action={action.id} aria-pressed={status === action.id}
            onClick={() => setStatus(value => value === action.id ? 'all' : action.id)}>
            <strong>{rows.filter(row => row.action === action.id).length}</strong><small>{action.label}</small>
          </button>)}
        </div>
        <div className="target-gem-controls">
          <div className="target-gem-sets" role="group" aria-label="Target gem weapon set">
            {(['all', 1, 2, 3] as const).map(value => <Button key={value} size="sm" variant={set === value ? 'secondary' : 'ghost'}
              aria-pressed={set === value} onClick={() => setSet(value)}>{value === 'all' ? 'All sets' : 'Set ' + value}</Button>)}
          </div>
          <Button size="sm" variant="outline" disabled={!visible.length} onClick={copy}>Copy checklist</Button>
          <Button size="sm" variant="outline" onClick={() => openTool('links')}>Open Link Studio</Button>
        </div>
        <div className="target-gem-grid">
          <section aria-label="Target shopping checklist" className="target-gem-pane">
            <header><h3>Assignment checklist</h3><small>{completed}/{rows.length} checked</small></header>
            <div className="target-gem-list">
              {visible.map(row => <GemTargetRow level={Number(current.level)} key={row.target.key} row={row} checked={checked.has(row.target.key)} onCheck={() => toggle(row.target.key)}/>)}
              {!visible.length && <p className="target-gem-note">No target gem assignments in this selection.</p>}
            </div>
          </section>
          <section aria-label="Target skill groups" className="target-gem-pane">
            <header><h3>Target link groups</h3><small>{groups.length} saved</small></header>
            <div className="target-gem-list">
              {[1,2,3].flatMap(weaponSet => setRows(weaponSet).map(group => <details className="target-gem-group" key={group.key}>
                <summary><strong>{group.name}</strong><small>Set {group.set} · {group.active ? 'Enabled' : 'Inactive'}</small></summary>
                <div className="target-gem-facts"><span>Source requirements <b>{group.requirements}</b></span><span>Base cost <b>{group.cost}</b></span><span>Reservation <b>{group.reservation}</b></span></div>
                {rows.filter(row => row.target.groupKey === group.key).map(row => <p key={row.target.key}>
                  <Artwork name={row.target.name} kind={row.target.kind} src={row.target.gem?.icon}/><span>{row.target.name}<small>{configuration(row.target)} · {row.target.role === 'socketed' ? 'Socketed skill' : row.target.role === 'support' ? 'Support' : 'Active'}</small></span>
                  <small>{actions.find(action => action.id === row.action)?.label}</small>
                </p>)}
                {group.warnings.map(warning => <p key={warning} className="target-gem-source-status">{warning}</p>)}
              </details>))}
              {!setRows(1).length && !setRows(2).length && !setRows(3).length && <p className="target-gem-note">No target groups in this selection.</p>}
            </div>
          </section>
        </div>
        <details className="target-gem-extra"><summary>Current assignments outside this allocation ({plan.unallocated.length})</summary>
          {plan.unallocated.map(copy => <p key={copy.key}>{copy.name} · {configuration(copy)} · {placement(copy)}</p>)}
          {!plan.unallocated.length && <p>All current assignments are allocated to the target plan.</p>}
        </details>
        <details className="target-gem-extra"><summary>Target link source conflicts and unresolved references ({plan.targetSheet.conflicts.length + plan.targetSheet.unresolved.length})</summary>
          {[...plan.targetSheet.conflicts, ...plan.targetSheet.unresolved].map((issue, index) => <p key={index}>{issue}</p>)}
          {!plan.targetSheet.conflicts.length && !plan.targetSheet.unresolved.length && <p>No explicit conflicts or unresolved active links in the source comparison.</p>}
        </details>
        {copyStatus && <p role="status" className="target-gem-note">{copyStatus}</p>}
      </>}
    </>}
  </details>;
}
