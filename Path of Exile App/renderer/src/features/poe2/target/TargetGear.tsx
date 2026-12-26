import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Copy } from '@/components/ui/icons';
import { EquipmentSummary } from '../EquipmentCard';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { openItem, openTool } from '../tools';
import { itemStableId, type Poe2ItemRecord } from '../character-model';
import type { Build } from '../platform';
import { targetGearChecklist, targetGearPlan, targetGearStatus, type TargetGearRow } from './gear-model';
import { requestVaultEntryFocus } from './navigation';
import './gear.css';

type Props = { current: Build; target: Build; focusEntryId?: string };

export function TargetGear({ current, target, focusEntryId }: Props) {
  useItemDataDemand();
  const { data } = useItems();
  const vault = useItemVault();
  const [showAll, show] = useState(false);
  const [notice, report] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const copyBox = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLElement>(null);
  const vaultReady = Boolean(data && vault.status !== 'conflict' && vault.status !== 'loading');
  const plan = useMemo(() => targetGearPlan(current, target, vaultReady ? vault.entries : [], data),
    [current, target, vaultReady, vault.entries, data]);
  const changes = plan.rows.filter(row => !row.matched);
  const toAcquire = changes.filter(row => row.target);
  const ready = toAcquire.filter(row => row.assigned);
  const checklist = targetGearChecklist(plan.rows, vaultReady);
  const groups = [{ label: 'Shared gear', rows: plan.rows.filter(row => !row.set) }, ...plan.sets.map(set => ({
    label: 'Weapon set ' + set + (set === plan.targetSet ? ' · Target active' : '') + (set === plan.currentSet ? ' · Current active' : ''),
    rows: plan.rows.filter(row => row.set === set),
  }))];
  useEffect(() => {
    if (!focusEntryId) return;
    const button = root.current?.querySelector<HTMLButtonElement>('[data-vault-entry="' + CSS.escape(focusEntryId) + '"]');
    if (button) {
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: 'center' });
    }
  }, [focusEntryId, plan]);

  function itemWithArt(item: Poe2ItemRecord) {
    const source = data?.uniques?.find(row => row.id === item.itemId) ?? data?.catalog.bases.find(row => row.id === item.baseId);
    return { ...item, icon: item.icon ?? source?.icon };
  }
  function itemFacts(item: Poe2ItemRecord) {
    return [typeof item.itemLevel === 'number' ? 'iLvl ' + item.itemLevel : '',
      typeof item.quality === 'number' ? item.quality + '% quality' : '',
      Array.isArray(item.sockets) ? item.sockets.length + ' sockets' : ''].filter(Boolean).join(' · ');
  }
  function inspectSource(row: TargetGearRow) {
    const item = row.target;
    if (!item) return;
    if (item.rarity === 'Unique' && data?.uniques?.some(source => source.id === itemStableId(item)))
      openItem('Unique', itemStableId(item));
    else if (typeof item.baseId === 'string' && data?.catalog.bases.some(source => source.id === item.baseId))
      openItem('Base', item.baseId);
    else openTool('items');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(checklist);
      report('Copied target gear checklist.');
      setManualCopy(false);
    } catch {
      setManualCopy(true);
      report('Clipboard unavailable. Select and copy the checklist below.');
      requestAnimationFrame(() => { copyBox.current?.focus(); copyBox.current?.select(); });
    }
  }

  function renderRow(row: TargetGearRow) {
    return <article key={row.key} className="target-gear-row"
      data-status={row.matched ? 'matched' : row.assigned ? 'ready' : row.target ? 'needed' : 'empty'}>
      <div className="target-gear-slot"><strong>{row.label}</strong>{row.lockedSet && <small>Current set locked</small>}</div>
      <div className="target-gear-item"><small>Current</small>{row.current ? <EquipmentSummary item={itemWithArt(row.current)}><small>{itemFacts(row.current)}</small></EquipmentSummary> : <span>Empty</span>}</div>
      <div className="target-gear-item"><small>Target</small>{row.target ? <EquipmentSummary item={itemWithArt(row.target)}><small>{itemFacts(row.target)}</small></EquipmentSummary> : <span>Empty</span>}</div>
      <div className="target-gear-action">
        <strong>{targetGearStatus(row, vaultReady)}</strong>
        {row.assigned && <small>{row.assigned.label} · {row.assigned.snapshot.status}</small>}
        {!row.assigned && row.related.length > 0 && <small>{row.related.length} related Vault {row.related.length === 1 ? 'copy' : 'copies'}</small>}
        {!row.matched && row.target && <Button size="sm" variant="outline"
          {...(row.assigned ? { 'data-vault-entry': row.assigned.id, 'aria-label': 'Open exact Vault copy ' + row.assigned.label + ' for ' + row.label } : {})}
          onClick={() => {
            if (row.assigned) { requestVaultEntryFocus(row.assigned.id); openTool('loadout'); }
            else if (row.exact.length || row.related.length) openTool('loadout');
            else inspectSource(row);
          }}>
          {row.assigned ? 'Open exact Vault copy' : row.exact.length || row.related.length ? 'Open loadout studio' : 'Find item source'}
        </Button>}
        {!row.target && !row.matched && <Button size="sm" variant="ghost" onClick={() => openTool('character')}>Open gear</Button>}
      </div>
      {!row.matched && <details className="target-gear-diff">
        <summary>{row.diff.added.length} target lines · {row.diff.removed.length} replaced lines
          {!row.diff.added.length && !row.diff.removed.length ? ' · other source fields differ' : ''}</summary>
        <div className="target-gear-diff-cols">
          <div><strong>Target lines</strong>{row.diff.added.length ? <ul>{row.diff.added.map((line, index) =>
            <li key={index}><small>{line.band}</small>{' ' + line.text}</li>)}</ul> : <p>None added.</p>}</div>
          <div><strong>Replaced lines</strong>{row.diff.removed.length ? <ul>{row.diff.removed.map((line, index) =>
            <li key={index}><small>{line.band}</small>{' ' + line.text}</li>)}</ul> : <p>None replaced.</p>}</div>
        </div>
        {row.diff.unchanged.length > 0 && <details><summary>{row.diff.unchanged.length} retained target lines</summary>
          <ul>{row.diff.unchanged.map((line, index) => <li key={index}>{line.text}</li>)}</ul></details>}
        {row.exact.length > 0 && <p>Exact stored evidence · {row.exact.map(entry => entry.label).join(', ')}</p>}
        {row.related.length > 0 && <p>Related base references · {row.related.map(entry => entry.label).join(', ')}</p>}
        {row.assigned?.snapshot.warnings.length ? <div><strong>Vault source notes</strong>
          {row.assigned.snapshot.warnings.map((warning, index) => <p key={index}>{warning}</p>)}</div> : null}
      </details>}
    </article>;
  }

  return <section ref={root} className="target-gear" aria-label="Target equipment checklist">
    <header className="target-gear-heading">
      <h3>Equipment checklist</h3>
      <div className="target-gear-tools">
        <Button size="sm" variant="outline" disabled={!changes.length} onClick={() => void copy()}><Copy size={14} aria-hidden="true"/> Copy checklist</Button>
        <Button size="sm" variant="outline" onClick={() => openTool('loadout')}>Open loadout studio</Button>
        <Button size="sm" variant="ghost" onClick={() => openTool('character')}>Open gear</Button>
      </div>
    </header>
    <div className="target-gear-summary">
      <div><strong>{changes.length}</strong><small>Slot changes</small></div>
      <div><strong>{vaultReady ? ready.length : '—'}</strong><small>Exact Vault copies</small></div>
      <div><strong>{vaultReady ? toAcquire.length - ready.length : '—'}</strong><small>Items still needed</small></div>
      <div><strong>{changes.length - toAcquire.length}</strong><small>Target empty slots</small></div>
    </div>
    <p>Matching uses stored item evidence and verified slot destinations. One Vault copy is allocated per target position. Review source and equipment requirements in the loadout studio before applying.</p>
    {!data && <ItemLoading/>}
    {vault.warning && <p role="alert">{vault.warning}</p>}
    {notice && <p role="status">{notice}</p>}
    {manualCopy && <textarea ref={copyBox} aria-label="Target gear checklist text" readOnly rows={8} value={checklist}/>}
    <div className="target-gear-tools">
      <Button size="sm" variant="outline" aria-pressed={showAll} onClick={() => show(value => !value)}>{showAll ? 'Hide matching slots' : 'Show all slots'}</Button>
      <small>{plan.rows.length} target equipment positions across {plan.sets.length} weapon sets.</small>
    </div>
    {groups.map(group => {
      const rows = showAll ? group.rows : group.rows.filter(row => !row.matched);
      return <section key={group.label} className="target-gear-group">
        <header><h4>{group.label}</h4><small>{group.rows.filter(row => !row.matched).length} {group.rows.filter(row => !row.matched).length === 1 ? 'change' : 'changes'}</small></header>
        {rows.length ? rows.map(renderRow) : <p>No equipment changes planned.</p>}
      </section>;
    })}
  </section>;
}
