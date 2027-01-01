import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { CloseIcon, Copy } from '@/components/ui/icons';
import { SwapContext } from '../decisions/SwapOverview';
import { Artwork } from '../Artwork';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useLab } from '../intelligence/lab';
import { useItemVault } from '../item-vault/provider';
import { EQUIPMENT_SLOTS, type Poe2EquipmentSlot } from '../character-model';
import { clipboardInbox, draftEntries, maxInboxItems, referenceSnapshot, reviewEntry, reviewGroup,
  rejectionFeedback, sourceLineFeedback, type ReviewGroup, type ReviewedEntry } from './model';
import { LootComparison } from './LootComparison';
import './inbox.css';

const groups: Array<{ key: ReviewGroup; label: string }> = [
  { key: 'accepted', label: 'Accepted references' },
  { key: 'review', label: 'Source review' },
  { key: 'saved', label: 'Saved to Vault' },
];

function slots(row: ReviewedEntry) {
  return EQUIPMENT_SLOTS.filter(slot => row.parsed?.slots.includes(slot.key)).map(slot => slot.label).join(' / ');
}

export function ClipboardInbox({ initialSlot, onNavigate }: {
  initialSlot?: Poe2EquipmentSlot; onNavigate?: () => void;
}) {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const { id: buildId } = useLab();
  const vault = useItemVault();
  const state = useSyncExternalStore(clipboardInbox.subscribe, clipboardInbox.getSnapshot);
  const input = useRef<HTMLTextAreaElement>(null);
  const pasted = useRef(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const focusAfterCommit = useRef<'edit' | 'notice' | null>(null);
  const copyBox = useRef<HTMLTextAreaElement>(null);
  const [focused, focus] = useState('');
  const [staged, setStaged] = useState<{ id: string; draftKey: string }>();
  const [selected, select] = useState<string[]>([]);
  const [message, report] = useState('');
  const [filter, chooseFilter] = useState<ReviewGroup | 'all'>('all');
  const [query, search] = useState('');
  const [copyText, setCopyText] = useState('');
  const [editing, setEditing] = useState(true);
  const [batchOpen, setBatchOpen] = useState(false);
  const draft = useMemo(() => {
    try { return { rows: draftEntries(state.draft, state.savedDraft), error: '' }; }
    catch (error) { return { rows: [], error: String(error) }; }
  }, [state.draft, state.savedDraft]);
  const reviewed = useMemo(() => catalog ?
    [...draft.rows, ...state.entries].map(row => reviewEntry(row, catalog)) : [],
  [draft.rows, state.entries, catalog]);
  const visible = reviewed.filter(row => (filter === 'all' || reviewGroup(row) === filter) &&
    [row.parsed?.instance.name, row.parsed?.record.name, slots(row), row.raw].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const current = visible.find(row => row.id === focused) ?? visible[0];
  // One draft keeps its mounted comparison when queued. The next draft gets a fresh
  // identity even if its pasted text is identical to the preceding item.
  const draftKey = 'draft-0:' + (staged?.id ?? '');
  const sourceKey = current?.id === 'draft-0' ? draftKey :
    staged && current?.id === staged.id ? staged.draftKey : current?.id;
  const chosen = reviewed.filter(row => row.parsed && !row.saved && selected.includes(row.id));
  const visibleAccepted = visible.filter(row => row.parsed && !row.saved);
  const feedbackRows = visible.filter(row => !row.parsed || row.parsed.unknown.length > 0);
  // A single item's comparison can recover lines flagged by the clipboard parser.
  // Keep those counts with the source evidence and reserve totals for batches.
  const reviewCount = reviewed.filter(row => reviewGroup(row) === 'review').length;
  const showReview = reviewCount > 0 && (reviewed.length > 1 || !reviewed[0].parsed);
  const flaggedCount = reviewed.length > 1 ?
    reviewed.reduce((count, row) => count + (row.parsed?.unknown.length ?? 0), 0) : 0;
  const savedCount = reviewed.filter(row => row.saved).length;
  const canSave = Boolean(data && vault.status !== 'loading' && vault.status !== 'conflict');
  const stageFull = draft.rows.length + state.entries.length > maxInboxItems;
  const currentLines = useMemo(() => current ? sourceLineFeedback(current) : [], [current]);
  const reviewLines = currentLines.filter(line => line.status === 'unresolved' || line.status === 'unreviewed');
  const hasQueue = reviewed.length > 1 || state.entries.length > 0 ||
    (batchOpen && reviewed.length > 0 && (filter !== 'all' || !!query));
  const showQueue = hasQueue && batchOpen;
  const completeDraft = draft.rows.length === 1 && current?.id === draft.rows[0].id &&
    !!current.parsed?.instance.itemLevel && !current.parsed.unknown.length && !stageFull;
  const queueCount = state.entries.length + draft.rows.length;

  function edit(raw: string) {
    clipboardInbox.edit(raw);
    select(old => old.filter(id => !id.startsWith('draft-')));
    chooseFilter('all'); search('');
    focus('draft-0');
    report('');
  }
  function hideEditor() {
    focusAfterCommit.current = 'edit';
    setEditing(false);
  }
  // Staging removes the trigger. A successful save disables it, so focus the
  // confirmation where another Enter cannot activate a different action.
  useLayoutEffect(() => {
    if (!focusAfterCommit.current) return;
    const target = focusAfterCommit.current === 'edit' ? editButton.current : notice.current;
    if (!target) return;
    focusAfterCommit.current = null;
    if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) target.focus();
  }, [editing, state.draft, reviewed.length, savedCount, message]);
  // Collapse a complete single paste. Keep the editor in place during typing and repairs.
  useEffect(() => {
    if (!pasted.current || !catalog) return;
    pasted.current = false;
    if (completeDraft) hideEditor();
  }, [current, catalog, completeDraft]);

  function add() {
    try {
      const draftCount = draft.rows.length;
      const first = clipboardInbox.add();
      if (first && draftCount === 1 && current?.id === draft.rows[0].id) {
        setStaged({ id: first, draftKey });
      }
      select(old => old.filter(id => !id.startsWith('draft-')));
      chooseFilter('all'); search('');
      focus(first ?? '');
      report(draftCount > 1 ? 'Items added to the batch.' : 'Item added to the batch.');
      hideEditor();
      setBatchOpen(state.entries.length + draftCount > 1);
    } catch (error) { report(String(error)); }
  }
  function save(rows: ReviewedEntry[]) {
    const savable = rows.filter(row => row.parsed && !row.saved);
    if (!canSave || !savable.length) return;
    const result = vault.createMany(savable.map(row => ({
      source: 'clipboard' as const,
      label: row.parsed!.instance.name.slice(0, 120),
      snapshot: referenceSnapshot(row),
    })));
    if (result.ok) {
      focusAfterCommit.current = 'notice';
      clipboardInbox.markSaved(savable);
      select(old => old.filter(id => !savable.some(row => row.id === id)));
      report('Saved ' + result.entries.length + ' item' + (result.entries.length === 1 ? '' : 's') + ' to Item Vault.');
    } else report(result.error);
  }
  async function copyFeedback(rows: ReviewedEntry[]) {
    const text = 'Clipboard parser report\n\n' + rejectionFeedback(rows);
    try {
      await navigator.clipboard.writeText(text);
      setCopyText('');
      report('Copied source review feedback.');
    } catch {
      setCopyText(text);
      report('Clipboard unavailable. Copy the review text below.');
      requestAnimationFrame(() => { copyBox.current?.focus(); copyBox.current?.select(); });
    }
  }

  const addToBatch = <Button variant="outline" disabled={!draft.rows.length || stageFull || Boolean(draft.error)} onClick={add}>
    {draft.rows.length > 1 ? 'Add ' + draft.rows.length + ' items to batch' : 'Add to batch'}
  </Button>;
  const lines = current && <section className="clipboard-line-review">
      <div className="clipboard-review-heading"><h4>{current.parsed && reviewLines.length ?
        <>Clipboard parser · <span>{reviewLines.length} unresolved</span></> : 'Source evidence'}</h4>
        <Button size="sm" variant="outline" onClick={() => void copyFeedback([current])}>Copy feedback</Button></div>
      {current.parsed && reviewLines.length > 0 &&
        <div className="clipboard-line-list" aria-label="Lines needing review">
          {reviewLines.map(line => <div key={line.number}>
            <span>{line.number}</span><div><strong>{line.text}</strong><small>{line.reason}</small></div>
          </div>)}
        </div>}
      <details className="clipboard-source"><summary>All source lines · {currentLines.length}</summary>
        <div className="clipboard-line-list">{currentLines.map(line => <div key={line.number}><span>{line.number}</span>
          <div><strong>{line.text}</strong><small>{line.status} · {line.reason}</small></div></div>)}</div>
      </details>
      <details className="clipboard-source"><summary>Original pasted text</summary><pre>{current.raw}</pre>
        <Button size="sm" variant="ghost" disabled={Boolean(state.draft.trim())} onClick={() => {
          edit(current.raw); setEditing(true); requestAnimationFrame(() => input.current?.focus());
        }}>Edit this source text</Button>
      </details>
    </section>;
  return <section className="clipboard-inbox" aria-label="Clipboard inbox" data-populated={reviewed.length > 0} data-batch={showQueue}>
    <header className="clipboard-intake-bar">
      <DialogTitle>Paste item</DialogTitle>
      <DialogDescription>{reviewed.length ? <SwapContext/> :
        'Compare drops without changing your equipment.'}</DialogDescription>
      {!editing && reviewed.length > 0 && <div className="clipboard-actions">
        <Button ref={editButton} variant="ghost"
          onKeyDown={event => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && state.draft.trim()) {
              event.preventDefault(); add();
            }
          }}
          onClick={() => { setEditing(true); requestAnimationFrame(() => input.current?.focus()); }}>
          {state.draft ? 'Edit text' : 'Paste another item'}
        </Button>
        {state.draft && addToBatch}
      </div>}
      {(hasQueue || showReview || savedCount > 0) &&
        <div className="clipboard-compact-summary" aria-label="Batch summary">
        {hasQueue && <span><b>{reviewed.length}</b> item{reviewed.length === 1 ? '' : 's'}</span>}
        {showReview && <span data-status="warning">
          {reviewed.length > 1 ? reviewCount + ' for source review' : 'Needs review'}
        </span>}
        {flaggedCount > 0 && <span>Parser flagged {flaggedCount} line{flaggedCount === 1 ? '' : 's'}</span>}
        {savedCount > 0 && <span>{savedCount} saved</span>}
        {hasQueue && <Button variant="ghost" size="sm" aria-expanded={showQueue}
          onClick={() => { setBatchOpen(!showQueue); chooseFilter('all'); search(''); }}>{showQueue ? 'Close batch queue' : 'Open batch queue'}</Button>}
      </div>}
    </header>

    {(editing || !reviewed.length) && <section className="clipboard-input" aria-label="Paste item text">
      <label htmlFor="clipboard-inbox-text">English item text
        <small>{queueCount} / {maxInboxItems} items</small>
      </label>
      <textarea id="clipboard-inbox-text" aria-label="English item text" ref={input}
        rows={reviewed.length ? 3 : 5} placeholder="Paste one or more complete items, including item level and rolls."
        value={state.draft} onChange={event => {
          pasted.current = (event.nativeEvent as InputEvent).inputType === 'insertFromPaste';
          setEditing(true);
          edit(event.target.value);
        }}
        onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && state.draft.trim()) {
          event.preventDefault(); add();
        } }}/>
      <div className="clipboard-actions">
        {addToBatch}
        {!!state.draft && <Button variant="ghost" onClick={() => edit('')}>Clear text</Button>}
        {reviewed.length > 0 && <Button variant="ghost" disabled={!!draft.error || stageFull} onClick={hideEditor}>Hide text</Button>}
        <small>Ctrl+Enter adds to batch</small>
      </div>
      {draft.error && <p role="alert">{draft.error}</p>}
      {stageFull && <p role="alert">Inbox limit is {maxInboxItems}. Remove queued entries before adding this text.</p>}
      {(!data || !catalog) && <ItemLoading/>}
    </section>}

    {reviewed.length > 0 && <div className="clipboard-workspace">
      {showQueue && <section className="clipboard-queue" aria-label="Batch queue">
        <div className="clipboard-queue-heading"><h3>Batch queue</h3><small>{visible.length} of {reviewed.length} shown</small>
          <div className="clipboard-queue-tools">
            <Input type="search" aria-label="Search clipboard items" value={query} placeholder="Search items or slots"
              onChange={event => search(event.target.value)}/>
            <SpringSelect aria-label="Clipboard review filter" value={filter} onChange={event => chooseFilter(event.target.value as ReviewGroup | 'all')}>
              <option value="all">All items</option>{groups.map(group => <option key={group.key} value={group.key}>{group.label}</option>)}
            </SpringSelect>
          </div>
        </div>
        <div className="clipboard-rows">
          {!visible.length && <p className="clipboard-empty">No items match these filters.</p>}
          {groups.map(group => {
            const entries = visible.filter(row => reviewGroup(row) === group.key);
            if (!entries.length) return null;
            return <section key={group.key} className="clipboard-group" aria-label={group.label}>
              <header data-group={group.key}><strong>{group.label}</strong><small>{entries.length}</small></header>
              {entries.map(row => {
                const index = reviewed.indexOf(row);
                const duplicate = reviewed.some((other, otherIndex) => otherIndex < index && other.raw.trim() === row.raw.trim());
                const isDraft = row.id.startsWith('draft-');
                const label = String(row.parsed?.instance.name ?? 'Unsupported item ' + (index + 1));
                return <article key={row.id} className="clipboard-row" data-focused={current.id === row.id}>
                  <label className="clipboard-check"><input type="checkbox" aria-label={'Select ' + label + ' (' + (index + 1) + ')'}
                    disabled={!row.parsed || row.saved} checked={chosen.some(entry => entry.id === row.id)}
                    onChange={event => select(old => event.target.checked ? [...old, row.id] : old.filter(id => id !== row.id))}/></label>
                  <button className="clipboard-inspect" type="button" aria-pressed={current.id === row.id} onClick={() => focus(row.id)}>
                    {row.parsed && <Artwork kind="item" name={label} src={row.parsed.record.icon}/>}
                    <span data-item-rarity={row.parsed?.instance.rarity}>
                      <strong>{label}</strong>
                      {row.parsed ? <>
                        <small>{row.parsed.instance.rarity} {row.parsed.record.baseType} · {slots(row) || 'No recognized slot'}</small>
                        <small>Clipboard parser · {row.parsed.instance.modifiers.length} recognized
                          {!!row.parsed.unknown.length && <span> · {row.parsed.unknown.length} flagged</span>}
                        </small>
                      </> : <small>{row.error}</small>}
                      {(isDraft || duplicate) && <small>{[isDraft && 'Current text', duplicate && 'Repeated text'].filter(Boolean).join(' · ')}</small>}
                    </span>
                  </button>
                  {!isDraft && <Button variant="ghost" size="icon-sm" title="Remove from inbox" aria-label={'Remove ' + label + ' from inbox'} onClick={() => {
                    clipboardInbox.remove(row.id); select(old => old.filter(id => id !== row.id));
                  }}><CloseIcon size={15} aria-hidden="true"/></Button>}
                </article>;
              })}
            </section>;
          })}
        </div>
        <div className="clipboard-queue-controls">
          <Button size="sm" variant="ghost" disabled={!visibleAccepted.length}
            onClick={() => select(old => [...new Set([...old, ...visibleAccepted.map(row => row.id)])])}>Select visible recognized</Button>
          {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => select([])}>Clear selection</Button>}
          {feedbackRows.length > 0 &&
            <Button variant="outline" size="sm" onClick={() => void copyFeedback(feedbackRows)}>
              <Copy size={14} aria-hidden="true"/> Copy review feedback
            </Button>}
          {state.entries.some(row => row.saved) && <Button variant="ghost" size="sm" onClick={() => clipboardInbox.removeSaved()}>Remove saved from inbox</Button>}
          <div><Button disabled={!chosen.length || !canSave} onClick={() => save(chosen)}>Save selected to Vault ({chosen.length})</Button>
            <small>{vault.entries.length}/100 in Vault</small></div>
        </div>
      </section>}

      {current ? <section className="clipboard-review" aria-label="Focused item">
        {current.parsed ?
          <LootComparison key={buildId + ':' + sourceKey + ':' + current.raw} row={current}
            initialSlot={initialSlot} onNavigate={onNavigate}
            onCompare={editing && completeDraft ? () => setEditing(false) : undefined}
            sourceLines={current.parsed.unknown.length ? lines :
              <details><summary>Source evidence</summary>{lines}</details>}
            action={<Button variant="outline" disabled={current.saved || !canSave}
              onClick={() => save([current])}>{current.saved ? 'Saved to Vault' : 'Save to vault'}</Button>}/>
          : <div className="clipboard-repair" role="alert">
              <div><h3>Unsupported source</h3><p>{current.error}</p></div>
              <Button disabled={!current.id.startsWith('draft-') && !!state.draft.trim()} onClick={() => {
                // The split rows retain their separators. Select the original block without rewriting siblings.
                const index = draft.rows.findIndex(row => row.id === current.id);
                const start = index < 0 ? 0 : draft.rows.slice(0, index).reduce((sum, row) => sum + row.raw.length, 0);
                if (index < 0) edit(current.raw);
                setEditing(true);
                requestAnimationFrame(() => {
                  input.current?.focus();
                  input.current?.setSelectionRange(start, start + current.raw.trimEnd().length);
                });
              }}>Repair pasted text</Button>
            </div>}
        {!current.parsed && lines}
      </section> : <p role="status">No matching item. Change the queue search or filter.</p>}
    </div>}
    {message && <p ref={notice} tabIndex={-1} role="status" className="clipboard-notice">{message}</p>}
    {copyText && <textarea className="clipboard-feedback-copy" ref={copyBox} aria-label="Source review feedback" readOnly rows={7} value={copyText}/>}
    {vault.warning && <p role="alert">{vault.warning}</p>}
  </section>;
}
