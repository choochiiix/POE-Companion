import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
  const chosen = reviewed.filter(row => row.parsed && !row.saved && selected.includes(row.id));
  const visibleAccepted = visible.filter(row => row.parsed && !row.saved);
  const reviewCount = reviewed.filter(row => reviewGroup(row) === 'review').length;
  const unresolvedCount = reviewed.reduce((count, row) => count + (row.parsed?.unknown.length ?? 0), 0);
  const savedCount = reviewed.filter(row => row.saved).length;
  const canSave = Boolean(data && vault.status !== 'loading' && vault.status !== 'conflict');
  const stageFull = draft.rows.length + state.entries.length > maxInboxItems;
  const currentLines = useMemo(() => current ? sourceLineFeedback(current) : [], [current]);
  const queueCount = state.entries.length + draft.rows.length;

  function edit(raw: string) {
    clipboardInbox.edit(raw);
    select(old => old.filter(id => !id.startsWith('draft-')));
    chooseFilter('all'); search('');
    focus('draft-0');
    report('');
  }
  function add() {
    try {
      const draftCount = draft.rows.length;
      const first = clipboardInbox.add();
      select(old => old.filter(id => !id.startsWith('draft-')));
      chooseFilter('all'); search('');
      focus(first ?? '');
      report(draftCount > 1 ? 'Items added to the batch.' : 'Item added. The comparison is ready.');
      setEditing(false);
      setBatchOpen(state.entries.length + draftCount > 1);
      input.current?.blur();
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
      requestAnimationFrame(() => { copyBox.current?.focus(); copyBox.current?.select(); });
    }
  }

  return <section className="clipboard-inbox" aria-label="Clipboard inbox" data-populated={reviewed.length > 0} data-batch={batchOpen}>
    {reviewed.length > 0 && <header className="clipboard-intake-bar">
      {!editing && <Button variant="outline" onClick={() => { setEditing(true); requestAnimationFrame(() => input.current?.focus()); }}>
        Paste another item
      </Button>}
      <div className="clipboard-compact-summary" aria-label="Batch summary">
        <span><b>{reviewed.length}</b> item{reviewed.length === 1 ? '' : 's'}</span>
        {reviewCount > 0 && <span data-status="warning">{reviewCount} need review</span>}
        {unresolvedCount > 0 && <span>{unresolvedCount} unresolved</span>}
        {savedCount > 0 && <span>{savedCount} saved</span>}
        {(reviewed.length > 1 || state.entries.length > 0) && <button type="button" aria-expanded={batchOpen}
          onClick={() => { setBatchOpen(value => !value); chooseFilter('all'); search(''); }}>{batchOpen ? 'Close batch queue' : 'Open batch queue'}</button>}
      </div>
    </header>}

    {(editing || !reviewed.length) && <section className="clipboard-input" aria-label="Paste item text">
      <label htmlFor="clipboard-inbox-text">English item text</label>
      <textarea id="clipboard-inbox-text" aria-label="English item text" ref={input}
        rows={reviewed.length ? 3 : 5} placeholder="Paste full item text here. You can paste several items at once."
        value={state.draft} onChange={event => { setEditing(true); edit(event.target.value); }}
        onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && state.draft.trim()) {
          event.preventDefault(); add();
        } }}/>
      <div className="clipboard-actions">
        <Button disabled={!draft.rows.length || stageFull || Boolean(draft.error)} onClick={add}>
          {draft.rows.length > 1 ? 'Add ' + draft.rows.length + ' items to batch' : 'Add to batch'}
        </Button>
        {!!state.draft && <Button variant="ghost" onClick={() => edit('')}>Clear text</Button>}
        {reviewed.length > 0 && <Button variant="ghost" onClick={() => setEditing(false)}>Return to comparison</Button>}
        <small>Ctrl+Enter queues the text · {queueCount}/{maxInboxItems} items.</small>
      </div>
      {draft.error && <p role="alert">{draft.error}</p>}
      {stageFull && <p role="alert">Inbox limit is {maxInboxItems}. Remove queued entries before adding this text.</p>}
      {(!data || !catalog) && <ItemLoading/>}
    </section>}

    {reviewed.length > 0 && <div className="clipboard-workspace">
      {batchOpen && <section className="clipboard-queue" aria-label="Batch queue">
        <div className="clipboard-queue-heading"><div><span className="clipboard-eyebrow">BATCH QUEUE</span><strong>{visible.length} of {reviewed.length} shown</strong></div>
          <div className="clipboard-queue-tools">
            <Input type="search" aria-label="Search clipboard items" value={query} placeholder="Search items or slots"
              onChange={event => search(event.target.value)}/>
            <SpringSelect aria-label="Clipboard review filter" value={filter} onChange={event => chooseFilter(event.target.value as ReviewGroup | 'all')}>
              <option value="all">All items</option>{groups.map(group => <option key={group.key} value={group.key}>{group.label}</option>)}
            </SpringSelect>
          </div>
        </div>
        <div className="clipboard-queue-controls">
          <Button size="sm" variant="ghost" disabled={!visibleAccepted.length}
            onClick={() => select(old => [...new Set([...old, ...visibleAccepted.map(row => row.id)])])}>Select visible recognized</Button>
          {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => select([])}>Clear selection</Button>}
          <Button disabled={!chosen.length || !canSave} onClick={() => save(chosen)}>Save selected to Vault ({chosen.length})</Button>
          <Button variant="outline" size="sm" disabled={!visible.some(row => !row.parsed || row.parsed.unknown.length > 0)}
            onClick={() => void copyFeedback(visible.filter(row => !row.parsed || row.parsed.unknown.length > 0))}>
            <Copy size={14} aria-hidden="true"/> Copy review feedback
          </Button>
          {state.entries.some(row => row.saved) && <Button variant="ghost" size="sm" onClick={() => clipboardInbox.removeSaved()}>Remove saved from inbox</Button>}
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
                    {row.parsed ? <EquipmentSummary item={{ ...row.parsed.instance, icon: row.parsed.record.icon }}>
                      <small>{slots(row) || 'No recognized slot'}</small>
                      <small>{row.parsed.instance.modifiers.length} recognized · {row.parsed.unknown.length} unresolved</small>
                    </EquipmentSummary> : <span><strong>{label}</strong><small>{row.error}</small></span>}
                    <small>{row.saved ? 'Saved reference' : isDraft ? 'Current text' : 'Queued'}{duplicate ? ' · repeated text' : ''}</small>
                  </button>
                  {!isDraft && <Button variant="ghost" size="sm" aria-label={'Remove ' + label + ' from inbox'} onClick={() => {
                    clipboardInbox.remove(row.id); select(old => old.filter(id => id !== row.id));
                  }}>Remove</Button>}
                </article>;
              })}
            </section>;
          })}
        </div>
        <small>{vault.entries.length}/100 Vault items · Selected references save together in one operation.</small>
      </section>}

      {current ? <section className="clipboard-review" aria-label="Focused item">
        <div className="clipboard-review-heading">
          <div><span className="clipboard-eyebrow">{current.saved ? 'SAVED REFERENCE' : current.parsed ? 'PASTED ITEM' : 'SOURCE REVIEW'}</span>
            <h3>{current.parsed?.instance.name ?? 'Unsupported source'}</h3>
            <small>{current.saved ? 'Saved in Item Vault' : current.parsed
              ? current.parsed.unknown.length ? 'Recognized with unresolved source lines' : 'Item level ' + (current.parsed.instance.itemLevel ?? 'unknown') + ' · ' + current.parsed.instance.modifiers.length + ' recognized lines'
              : 'This text needs repair before it can be compared'}</small>
          </div>
          {current.parsed && <Button variant="outline" disabled={current.saved || !canSave}
            onClick={() => save([current])}>{current.saved ? 'Saved to Vault' : 'Save to vault'}</Button>}
        </div>
        {current.parsed ? <>
          <LootComparison key={current.id + current.raw} row={current} onNavigate={onNavigate}/>
        </> : <div className="clipboard-repair" role="alert">
          <strong>{current.error}</strong>
          <p>Keep this source visible while you repair the header or item text. The inbox will not guess a base.</p>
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
        <section className="clipboard-line-review">
          <div className="clipboard-review-heading"><div><h4>Source evidence</h4><small>Recognized and unresolved lines stay attached to the item.</small></div>
            <Button size="sm" variant="outline" onClick={() => void copyFeedback([current])}>Copy feedback</Button></div>
          {current.parsed && currentLines.filter(line => line.status === 'unresolved' || line.status === 'unreviewed').length > 0 &&
            <div className="clipboard-line-list" aria-label="Lines needing review">
              {currentLines.filter(line => line.status === 'unresolved' || line.status === 'unreviewed').map(line => <div key={line.number}>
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
        </section>
      </section> : <p role="status">No matching item. Change the queue search or filter.</p>}
    </div>}
    {message && <p role="status" className="clipboard-notice">{message}</p>}
    {copyText && <textarea className="clipboard-feedback-copy" ref={copyBox} aria-label="Source review feedback" readOnly rows={7} value={copyText}/>}
    {vault.warning && <p role="alert">{vault.warning}</p>}
  </section>;
}
