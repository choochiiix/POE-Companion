import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Copy, ListChecks } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { SkillGem } from '../skills-types';
import { createShoppingSheet, shoppingChecklist, type ShoppingAssignment } from './ShoppingModel';
import './shopping-sheet.css';

function Assignment({ row }: { row: ShoppingAssignment }) {
  return <div className="shopping-assignment" data-inactive={!row.active}>
    {row.gem ? <Artwork name={row.name} src={row.gem.icon} kind={row.kind}/> : <span className="shopping-missing-art">?</span>}
    <div><strong>{row.name}</strong><small>Level {row.level ?? '?'} · quality {row.quality === undefined ? '?' : `${row.quality}%`}</small></div>
    <span>{row.status}{row.multiplier !== undefined && ` · cost ${row.multiplier}%`}</span>
  </div>;
}

export function ShoppingSheet({ saved, gems, skillTypes }: { saved: unknown; gems: SkillGem[]; skillTypes: string[] }) {
  const [open, setOpen] = useState(false);
  const [weaponSet, setWeaponSet] = useState<number>();
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [status, setStatus] = useState('');
  const filtered = useMemo(() => Array.isArray(saved) && weaponSet !== undefined
    ? saved.filter(group => group && typeof group === 'object' && (group.weaponSet ?? 1) === weaponSet) : saved, [saved, weaponSet]);
  const data = useMemo(() => open ? createShoppingSheet(filtered, gems, skillTypes) : undefined, [open, filtered, gems, skillTypes]);
  const sets = [...new Set(data?.groups.map(row => row.set) ?? [])].sort();
  const assignments = data?.lines.reduce((total, row) => total + row.quantity, 0) ?? 0;
  const inactive = data?.lines.reduce((total, row) => total + row.quantity - row.activeQuantity, 0) ?? 0;
  const completed = data?.lines.filter(row => checked.has(row.key)).length ?? 0;

  async function copy() {
    if (!data) return;
    try { await navigator.clipboard.writeText(shoppingChecklist(data.lines, checked, data.groups)); setStatus('Shopping checklist copied.'); }
    catch { setStatus('Clipboard unavailable. Select and copy the displayed checklist.'); }
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline" className="shopping-sheet-trigger"><ListChecks size={16}/> Gem shopping sheet</Button></DialogTrigger>
    <DialogContent className="experiment-dialog shopping-sheet-dialog">
      <DialogTitle>Gem shopping sheet</DialogTitle>
      <DialogDescription>Saved gem assignments, source requirements and link checks for the current build. Quantities count each saved assignment; a shared identity across sets may be reusable.</DialogDescription>
      <div className="shopping-summary"><div><b>{assignments}</b><span>Assignments</span></div><div><b>{data?.lines.length ?? 0}</b><span>Gem configurations</span></div><div><b>{inactive}</b><span>Inactive assignments</span></div><div><b>{data?.conflicts.length ?? 0}</b><span>Source link conflicts</span></div></div>
      <div className="shopping-filters" role="group" aria-label="Shopping weapon set">
        <Button variant={weaponSet === undefined ? 'secondary' : 'outline'} aria-pressed={weaponSet === undefined} onClick={() => setWeaponSet(undefined)}>All sets</Button>
        {[1,2,3].map(set => <Button key={set} variant={weaponSet === set ? 'secondary' : 'outline'} aria-pressed={weaponSet === set} onClick={() => setWeaponSet(set)}>Set {set}</Button>)}
        <Button variant="outline" onClick={copy} disabled={!data?.lines.length}><Copy size={14}/> Copy checklist</Button>
      </div>
      <div className="shopping-sheet-grid">
        <section className="shopping-pane" aria-label="Gem checklist"><header><h3>Checklist</h3><span>{completed} / {data?.lines.length ?? 0} checked</span></header>
          {!data?.lines.length && <p>No saved gem assignments in this selection.</p>}
          {data?.lines.map(line => {
            const row = line.assignment;
            return <label className="shopping-check-row" key={line.key} data-checked={checked.has(line.key)}>
              <input type="checkbox" checked={checked.has(line.key)} onChange={event => setChecked(previous => {const next = new Set(previous); if (event.target.checked) next.add(line.key); else next.delete(line.key); return next;})}/>
              {row.gem ? <Artwork name={row.name} src={row.gem.icon} kind={row.kind}/> : <span className="shopping-missing-art">?</span>}
              <div><strong>{row.name}</strong><small>L{row.level ?? '?'} · quality {row.quality === undefined ? '?' : `${row.quality}%`}</small><small>{line.groups.join(' · ')}</small>{line.activeQuantity !== line.quantity && <small>{line.activeQuantity} active · {line.quantity - line.activeQuantity} inactive</small>}</div>
              <b className="shopping-quantity">×{line.quantity}</b>
            </label>;
          })}
        </section>
        <section className="shopping-pane" aria-label="Skill groups and source requirements"><header><h3>Skill groups</h3><span>{data?.groups.length ?? 0} saved groups</span></header>
          {sets.map(set => <section key={set} className="shopping-set"><h4>Weapon set {set}</h4>{data?.groups.filter(group => group.set === set).map(group => <details className="shopping-group" key={group.key} open>
            <summary>{group.name} <small>{group.active ? `${group.supports.length} linked` : 'Inactive group'}</small></summary>
            {group.skill && <Assignment row={group.skill}/>}
            <dl className="shopping-facts"><div><dt>Base source cost</dt><dd>{group.cost}</dd></div><div><dt>Source reservation</dt><dd>{group.reservation}</dd></div><div><dt>Requirements</dt><dd>{group.requirements}</dd></div></dl>
            {group.warnings.map(warning => <p key={warning} className="shopping-warning">{warning}</p>)}
            {group.supports.map((row, index) => <Assignment key={`${row.id}:${index}`} row={row}/>)}
          </details>)}</section>)}
        </section>
      </div>
      <details className="shopping-issues" open={!!data?.conflicts.length}><summary>Source compatibility conflicts · {data?.conflicts.length ?? 0}</summary>
        {data?.conflicts.length ? <ul>{data.conflicts.map(issue => <li key={issue}>{issue}</li>)}</ul> : <p>No explicit source incompatibilities detected in the selected assignments.</p>}</details>
      <details className="shopping-issues"><summary>Unverified or missing source links · {data?.unresolved.length ?? 0}</summary>
        {data?.unresolved.length ? <ul>{data.unresolved.map(issue => <li key={issue}>{issue}</li>)}</ul> : <p>No unresolved active links.</p>}</details>
      <p className="shopping-note" role="status">{status || 'Base source costs and individual support multipliers are shown separately. Duplicate identities across groups are counted as assignments; source compatibility checks apply to each group.'}</p>
    </DialogContent>
  </Dialog>;
}
