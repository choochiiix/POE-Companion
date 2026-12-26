import { useMemo, useState, useSyncExternalStore, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Copy } from '@/components/ui/icons';
import { EquipmentSummary } from '../EquipmentCard';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { EQUIPMENT_SLOTS } from '../character-model';
import { clipboardInbox, draftEntries, maxInboxItems, referenceSnapshot, reviewEntry, reviewGroup,
  rejectionFeedback, sourceLineFeedback, type ReviewGroup, type ReviewedEntry } from './model';
import { LootComparison } from './LootComparison';
import './inbox.css';

const groups: Array<{ key: ReviewGroup; label: string }> = [
  { key: 'accepted', label: 'Accepted references' },
  { key: 'review', label: 'Needs review' },
  { key: 'saved', label: 'Saved to Vault' },
];

function slots(row: ReviewedEntry) {
  return EQUIPMENT_SLOTS.filter(slot => row.parsed?.slots.includes(slot.key)).map(slot => slot.label).join(' / ');
}

export function ClipboardInbox({ onNavigate }: { onNavigate?: () => void }) {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const vault = useItemVault();
  const state = useSyncExternalStore(clipboardInbox.subscribe, clipboardInbox.getSnapshot);
  const input = useRef<HTMLTextAreaElement>(null);
  const copyBox = useRef<HTMLTextAreaElement>(null);
  const [focused, focus] = useState('');
  const [selected, select] = useState<string[]>([]);
  const [message, report] = useState('');
  const [filter, chooseFilter] = useState<ReviewGroup | 'all'>('all');
  const [query, search] = useState('');
  const [copyText, setCopyText] = useState('');
  const draft = useMemo(() => {
    try { return { rows: draftEntries(state.draft, state.savedDraft), error: '' }; }
    catch (error) { return { rows: [], error: String(error) }; }
  }, [state.draft, state.savedDraft]);
  const reviewed = useMemo(() => catalog ?
    [...draft.rows, ...state.entries].map(row => reviewEntry(row, catalog)) : [],
  [draft.rows, state.entries, catalog]);
  const visible = reviewed.filter(row => (filter === 'all' || reviewGroup(row) === filter) &&
    [row.parsed?.instance.name,row.parsed?.record.name,slots(row),row.raw].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const current = visible.find(row => row.id === focused) ?? visible[0];
  const chosen = reviewed.filter(row => row.parsed && !row.saved && selected.includes(row.id));
  const visibleAccepted = visible.filter(row => row.parsed && !row.saved);
  const reviewCount = reviewed.filter(row => reviewGroup(row) === 'review').length;
  const acceptedCount = reviewed.filter(row => reviewGroup(row) === 'accepted').length;
  const unresolvedCount = reviewed.reduce((count,row)=>count+(row.parsed?.unknown.length??0),0);
  const savedCount = reviewed.filter(row=>row.saved).length;
  const canSave = Boolean(data && vault.status !== 'loading' && vault.status !== 'conflict');
  const stageFull = draft.rows.length + state.entries.length > maxInboxItems;
  const currentLines = useMemo(() => current ? sourceLineFeedback(current) : [], [current]);

  function edit(raw: string) {
    clipboardInbox.edit(raw);
    select(old => old.filter(id => !id.startsWith('draft-')));
    chooseFilter('all'); search('');
    focus('draft-0');
    report('');
  }
  function add() {
    try {
      const first = clipboardInbox.add();
      select(old => old.filter(id => !id.startsWith('draft-')));
      chooseFilter('all'); search('');
      focus(first ?? '');
      report('Added to inbox. Paste another item to continue.');
      input.current?.focus();
    } catch (error) { report(String(error)); }
  }
  function save(rows: ReviewedEntry[]) {
    const savable=rows.filter(row=>row.parsed&&!row.saved);
    if (!canSave || !savable.length) return;
    const result = vault.createMany(savable.map(row => ({
      source: 'clipboard' as const,
      label: row.parsed!.instance.name.slice(0, 120),
      snapshot: referenceSnapshot(row),
    })));
    if (result.ok) {
      clipboardInbox.markSaved(savable);
      select(old => old.filter(id => !savable.some(row => row.id === id)));
      report('Saved ' + result.entries.length + ' item' + (result.entries.length === 1 ? '' : 's') + ' to Item Vault.');
    } else report(result.error);
  }
  async function copyFeedback(rows: ReviewedEntry[]) {
    const text = rejectionFeedback(rows);
    try {
      await navigator.clipboard.writeText(text);
      setCopyText('');
      report('Copied source review feedback.');
    } catch {
      setCopyText(text);
      report('Clipboard unavailable. Copy the review text below.');
      requestAnimationFrame(()=>{copyBox.current?.focus();copyBox.current?.select()});
    }
  }

  return <section className="clipboard-inbox" aria-label="Clipboard inbox" data-populated={reviewed.length>0}>
    <div className="clipboard-input">
      <label htmlFor="clipboard-inbox-text">English item text</label>
      <textarea id="clipboard-inbox-text" aria-label="English item text" ref={input}
        rows={5} placeholder="Paste a copied item, or several full item texts."
        value={state.draft} onChange={e => edit(e.target.value)}
        onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && state.draft.trim()) { e.preventDefault(); add(); } }}/>
      <div className="clipboard-actions">
        <Button disabled={!draft.rows.length || stageFull || Boolean(draft.error)} onClick={add}>Add to inbox</Button>
        {!!state.draft && <Button variant="ghost" onClick={() => edit('')}>Clear text</Button>}
      </div>
      <small>Ctrl+Enter queues the text · {state.entries.length}/{maxInboxItems} queued.</small>
      {draft.error && <p role="alert">{draft.error}</p>}
      {stageFull && <p role="alert">Inbox limit is {maxInboxItems}. Remove queued entries before adding this text.</p>}
      {(!data || !catalog) && <ItemLoading/>}
    </div>

    {reviewed.length > 0 && <div className="clipboard-dashboard" aria-label="Inbox status">
      <button type="button" aria-pressed={filter==='accepted'} onClick={()=>chooseFilter(filter==='accepted'?'all':'accepted')}><strong>{acceptedCount}</strong> Accepted</button>
      <button type="button" aria-pressed={filter==='review'} data-status={reviewCount?'warning':undefined} onClick={()=>chooseFilter(filter==='review'?'all':'review')}><strong>{reviewCount}</strong> Needs review</button>
      <span><strong>{unresolvedCount}</strong> Unresolved lines</span>
      <button type="button" aria-pressed={filter==='saved'} onClick={()=>chooseFilter(filter==='saved'?'all':'saved')}><strong>{savedCount}</strong> Saved</button>
    </div>}

    {reviewed.length > 0 && <div className="clipboard-grid">
      <section className="clipboard-queue" aria-label="Review items">
        <div className="clipboard-actions"><h3>Loot triage</h3><small>{visible.length}/{reviewed.length} shown</small></div>
        <div className="clipboard-filters">
          <Input type="search" aria-label="Search clipboard items" value={query} placeholder="Name, source, slot…" onChange={e=>search(e.target.value)}/>
          <SpringSelect aria-label="Clipboard review filter" value={filter} onChange={e=>chooseFilter(e.target.value as ReviewGroup|'all')}>
            <option value="all">All reviews</option>{groups.map(group=><option key={group.key} value={group.key}>{group.label}</option>)}
          </SpringSelect>
        </div>
        <div className="clipboard-actions">
          <Button size="sm" variant="ghost" disabled={!visibleAccepted.length}
            onClick={()=>select(old=>[...new Set([...old,...visibleAccepted.map(row=>row.id)])])}>Select visible recognized</Button>
          {selected.length>0&&<Button size="sm" variant="ghost" onClick={()=>select([])}>Clear selection</Button>}
        </div>
        <div className="clipboard-rows">
          {!visible.length&&<p className="clipboard-empty">No items match these filters.</p>}
          {groups.map(group=>{
            const entries=visible.filter(row=>reviewGroup(row)===group.key);
            if(!entries.length)return null;
            return <section key={group.key} className="clipboard-group" aria-label={group.label}>
              <header data-group={group.key}><strong>{group.label}</strong><small>{entries.length}</small></header>
              {entries.map(row=>{
                const index=reviewed.indexOf(row);
                const duplicate=reviewed.some((other,i)=>i<index&&other.raw.trim()===row.raw.trim());
                const isDraft=row.id.startsWith('draft-');
                const label=String(row.parsed?.instance.name??'Unsupported item '+(index+1));
                return <article key={row.id} className="clipboard-row" data-focused={current?.id===row.id}>
                  <label className="clipboard-check"><input type="checkbox" aria-label={'Select '+label+' ('+(index+1)+')'}
                    disabled={!row.parsed||row.saved} checked={chosen.some(entry=>entry.id===row.id)}
                    onChange={e=>select(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))}/></label>
                  <button className="clipboard-inspect" type="button" aria-pressed={current?.id===row.id} onClick={()=>focus(row.id)}>
                    {row.parsed?<EquipmentSummary item={{...row.parsed.instance,icon:row.parsed.record.icon}}>
                      <small>{slots(row)||'No recognized slot'}</small>
                      <small>{row.parsed.instance.modifiers.length} accepted · {row.parsed.unknown.length} unresolved</small>
                    </EquipmentSummary>:<span><strong>{label}</strong><small>{row.error}</small></span>}
                    <small>{row.saved?'Saved reference':isDraft?'Current text':'Queued'}{duplicate?' · repeated text':''}</small>
                  </button>
                  {!isDraft&&<Button variant="ghost" size="sm" aria-label={'Remove '+label+' from inbox'} onClick={()=>{
                    clipboardInbox.remove(row.id);select(old=>old.filter(id=>id!==row.id));
                  }}>Remove</Button>}
                </article>;
              })}
            </section>;
          })}
        </div>
        <div className="clipboard-actions">
          <Button disabled={!chosen.length||!canSave} onClick={()=>save(chosen)}>Save selected to Vault ({chosen.length})</Button>
          <Button variant="outline" size="sm" disabled={!visible.some(row=>!row.parsed||row.parsed.unknown.length>0)}
            onClick={()=>void copyFeedback(visible.filter(row=>!row.parsed||row.parsed.unknown.length>0))}><Copy size={14} aria-hidden="true"/> Copy review feedback</Button>
          {state.entries.some(row=>row.saved)&&<Button variant="ghost" size="sm" onClick={()=>clipboardInbox.removeSaved()}>Remove saved from inbox</Button>}
        </div>
        <small>{vault.entries.length}/100 Vault items · {chosen.length-visibleAccepted.filter(row=>chosen.some(entry=>entry.id===row.id)).length>0?
          'Selection includes items outside this view. ':''}Selected references save together in one operation.</small>
      </section>

      {current&&<section className="clipboard-review" aria-label="Focused item">
        <div className="clipboard-review-heading">
          <h3>{current.parsed?.instance.name??'Unsupported source'}</h3>
          <small>{current.saved?'Saved reference':current.parsed?current.parsed.unknown.length?'Review source lines':'Accepted reference':'Review required'}</small>
        </div>
        {current.parsed?<><div className="clipboard-recognition">
          <EquipmentSummary item={{...current.parsed.instance,icon:current.parsed.record.icon}}/>
          <div><small>Pinned base</small><strong>{current.parsed.record.baseType??current.parsed.record.name}</strong><small>{slots(current)}</small></div>
        </div>
        <Button variant="outline" disabled={current.saved||!canSave} onClick={()=>save([current])}>{current.saved?'Saved to vault':'Save to vault'}</Button>
        <LootComparison key={current.id+current.raw} row={current} onNavigate={onNavigate}/>
        </>:<p role="alert">{current.error}</p>}
        <section className="clipboard-line-review">
          <div className="clipboard-review-heading"><h4>Source line review</h4><Button size="sm" variant="outline" onClick={()=>void copyFeedback([current])}>Copy feedback</Button></div>
          {current.parsed&&<small>{current.parsed.instance.modifiers.length} recognized modifier lines · {current.parsed.unknown.length} unresolved</small>}
          {currentLines.filter(line=>line.status==='unresolved'||line.status==='unreviewed').length>0&&
            <div className="clipboard-line-list">{currentLines.filter(line=>line.status==='unresolved'||line.status==='unreviewed').map(line=><div key={line.number}>
              <span>{line.number}</span><div><strong>{line.text}</strong><small>{line.reason}</small></div></div>)}</div>}
          <details className="clipboard-source"><summary>All source lines · {currentLines.length}</summary>
            <div className="clipboard-line-list">{currentLines.map(line=><div key={line.number}><span>{line.number}</span>
              <div><strong>{line.text}</strong><small>{line.status} · {line.reason}</small></div></div>)}</div>
          </details>
        </section>
        <details className="clipboard-source"><summary>Original text</summary><pre>{current.raw}</pre></details>
        {!current.id.startsWith('draft-')&&<Button size="sm" variant="ghost" disabled={Boolean(state.draft.trim())} onClick={()=>{edit(current.raw);input.current?.focus()}}>Copy text to editor</Button>}
      </section>}
    </div>}
    {message&&<p role="status" className="clipboard-notice">{message}</p>}
    {copyText&&<textarea className="clipboard-feedback-copy" ref={copyBox} aria-label="Source review feedback" readOnly rows={7} value={copyText}/>}
    {vault.warning&&<p role="alert">{vault.warning}</p>}
  </section>;
}
