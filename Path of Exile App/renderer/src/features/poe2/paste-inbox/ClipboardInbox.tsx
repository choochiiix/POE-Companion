import { useMemo, useState, useSyncExternalStore, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { EquipmentCard, EquipmentSummary } from '../EquipmentCard';
import { ItemDestination } from '../ItemDestination';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { EQUIPMENT_SLOTS } from '../character-model';
import { clipboardInbox, draftEntries, maxInboxItems, referenceSnapshot, reviewEntry, type ReviewedEntry } from './model';
import './inbox.css';

export function ClipboardInbox() {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const vault = useItemVault();
  const state = useSyncExternalStore(clipboardInbox.subscribe, clipboardInbox.getSnapshot);
  const input = useRef<HTMLTextAreaElement>(null);
  const [focused, focus] = useState('');
  const [selected, select] = useState<string[]>([]);
  const [message, report] = useState('');
  const draft = useMemo(() => {
    try { return { rows: draftEntries(state.draft, state.savedDraft), error: '' }; }
    catch (error) { return { rows: [], error: String(error) }; }
  }, [state.draft, state.savedDraft]);
  const reviewed = useMemo(() => catalog ?
    [...draft.rows, ...state.entries].map(row => reviewEntry(row, catalog)) : [],
  [draft.rows, state.entries, catalog]);
  const current = reviewed.find(row => row.id === focused) ?? reviewed[0];
  const focusedSnapshot = useMemo(() => current?.parsed ? referenceSnapshot(current) : undefined, [current]);
  const accepted = reviewed.filter(row => row.parsed && !row.saved);
  const chosen = accepted.filter(row => selected.includes(row.id));
  const recognizedCount = reviewed.filter(row => row.parsed).length;
  const rejectedCount = reviewed.length - recognizedCount;
  const unresolvedCount = reviewed.reduce((count, row) => count + (row.parsed?.unknown.length ?? 0), 0);
  const savedCount = reviewed.filter(row => row.saved).length;
  const canSave = Boolean(data && vault.status !== 'loading' && vault.status !== 'conflict');
  const stageFull = draft.rows.length + state.entries.length > maxInboxItems;

  function edit(raw: string) {
    clipboardInbox.edit(raw);
    select(old => old.filter(id => !id.startsWith('draft-')));
    focus('draft-0');
    report('');
  }
  function add() {
    try {
      const first = clipboardInbox.add();
      select(old => old.filter(id => !id.startsWith('draft-')));
      focus(first ?? '');
      report('Added to inbox. Paste another item to continue.');
      input.current?.focus();
    } catch (error) { report(String(error)); }
  }
  function save(rows: ReviewedEntry[]) {
    if (!canSave || !rows.length) return;
    const result = vault.createMany(rows.filter(row => row.parsed && !row.saved).map(row => ({
      source: 'clipboard' as const,
      label: row.parsed!.instance.name.slice(0, 120),
      snapshot: referenceSnapshot(row),
    })));
    if (result.ok) {
      clipboardInbox.markSaved(rows);
      select(old => old.filter(id => !rows.some(row => row.id === id)));
      report('Saved ' + result.entries.length + ' item' + (result.entries.length === 1 ? '' : 's') + ' to Item Vault.');
    } else report(result.error);
  }

  return <section className="clipboard-inbox" aria-label="Clipboard inbox">
    <div className="clipboard-input">
      <label htmlFor="clipboard-inbox-text">English item text</label>
      <textarea id="clipboard-inbox-text" aria-label="English item text" ref={input}
        rows={6} placeholder="Paste a copied item, or several full item texts."
        value={state.draft} onChange={e => edit(e.target.value)}
        onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && state.draft.trim()) { e.preventDefault(); add(); } }}/>
      <div className="clipboard-actions">
        <Button disabled={!draft.rows.length || stageFull || Boolean(draft.error)} onClick={add}>Add to inbox</Button>
        <small>Ctrl+Enter adds the current text. {state.entries.length}/{maxInboxItems} queued.</small>
        {!!state.draft && <Button variant="ghost" onClick={() => edit('')}>Clear text</Button>}
      </div>
      {draft.error && <p role="alert">{draft.error}</p>}
      {stageFull && <p role="alert">Inbox limit is {maxInboxItems}. Remove queued entries before adding this text.</p>}
      {(!data || !catalog) && <ItemLoading/>}
    </div>

    {reviewed.length > 0 && <div className="clipboard-dashboard" aria-label="Inbox status">
      <span><strong>{recognizedCount}</strong> recognized</span>
      <span data-status={rejectedCount ? 'warning' : undefined}><strong>{rejectedCount}</strong> unsupported items</span>
      <span data-status={unresolvedCount ? 'warning' : undefined}><strong>{unresolvedCount}</strong> unresolved lines</span>
      <span><strong>{savedCount}</strong> saved</span>
    </div>}

    {reviewed.length > 0 && <div className="clipboard-grid">
      <section className="clipboard-queue" aria-label="Review items">
        <div className="clipboard-actions">
          <h3>Review queue</h3>
          <Button size="sm" variant="ghost" disabled={!accepted.length} onClick={() => select(accepted.map(row => row.id))}>Select recognized</Button>
          {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => select([])}>Clear selection</Button>}
        </div>
        <div className="clipboard-rows">
          {reviewed.map((row, index) => {
            const duplicate = reviewed.some((other, i) => i < index && other.raw.trim() === row.raw.trim());
            const isDraft = row.id.startsWith('draft-');
            const label = String(row.parsed?.instance.name ?? 'Unsupported item ' + (index + 1));
            return <article key={row.id} className="clipboard-row" data-focused={current?.id === row.id}>
              <label className="clipboard-check">
                <input type="checkbox" aria-label={'Select ' + label + ' (' + (index + 1) + ')'}
                  disabled={!row.parsed || row.saved} checked={chosen.some(entry => entry.id === row.id)}
                  onChange={e => select(old => e.target.checked ? [...old, row.id] : old.filter(id => id !== row.id))}/>
              </label>
              <button className="clipboard-inspect" type="button" aria-pressed={current?.id === row.id}
                onClick={() => focus(row.id)}>
                {row.parsed ? <EquipmentSummary item={{ ...row.parsed.instance, icon: row.parsed.record.icon }}>
                  <small>{row.parsed.instance.modifiers.length} accepted lines · {row.parsed.unknown.length} unresolved</small>
                </EquipmentSummary> : <span><strong>{label}</strong><small>{row.error}</small></span>}
                <small>{row.saved ? 'Saved to Vault' : isDraft ? 'Current text' : 'Queued'}{duplicate ? ' · repeated text' : ''}</small>
              </button>
              {!isDraft && <Button variant="ghost" size="sm" aria-label={'Remove ' + label + ' from inbox'} onClick={() => {
                clipboardInbox.remove(row.id);
                select(old => old.filter(id => id !== row.id));
              }}>Remove</Button>}
            </article>;
          })}
        </div>
        <div className="clipboard-actions">
          <Button disabled={!chosen.length || !canSave} onClick={() => save(chosen)}>Save selected to Vault ({chosen.length})</Button>
          {state.entries.some(row => row.saved) && <Button variant="ghost" size="sm" onClick={() => clipboardInbox.removeSaved()}>Remove saved from inbox</Button>}
        </div>
        <small>{vault.entries.length}/100 Vault items · Selected references save together in one operation.</small>
      </section>

      {current && <section className="clipboard-review" aria-label="Focused item">
        <div className="clipboard-review-heading">
          <h3>{current.parsed?.instance.name ?? 'Unsupported source'}</h3>
          <small>{current.saved ? 'Saved reference' : current.parsed ? 'Recognized reference' : 'Review required'}</small>
        </div>
        {current.parsed ? <>
          <EquipmentCard item={current.parsed.instance} source="Clipboard"/>
          <div className="clipboard-review-coverage">
            <details open>
              <summary>{current.parsed.instance.modifiers.length} accepted modifier lines</summary>
              {current.parsed.instance.modifiers.length ? <ul>{current.parsed.instance.modifiers.map((row, index) =>
                <li key={index}>{row.text}</li>)}</ul> : <p>No accepted modifier lines.</p>}
            </details>
            <details open>
              <summary>{current.parsed.unknown.length} unresolved source lines</summary>
              {current.parsed.unknown.length ? <ul>{current.parsed.unknown.map((line, index) => <li key={index}>{line}</li>)}</ul>
                : <p>No unresolved lines reported.</p>}
            </details>
          </div>
          <small>Allowed destinations · {EQUIPMENT_SLOTS.filter(slot => current.parsed!.slots.includes(slot.key)).map(slot => slot.label).join(', ')}</small>
          <Button variant="outline" disabled={current.saved || !canSave} onClick={() => save([current])}>{current.saved ? 'Saved to vault' : 'Save to vault'}</Button>
          {focusedSnapshot && <ItemDestination key={current.id + current.raw} snapshot={focusedSnapshot}/>}
        </> : <p role="alert">{current.error}</p>}
        <details className="clipboard-source">
          <summary>Original text</summary>
          <pre>{current.raw}</pre>
        </details>
        {!current.id.startsWith('draft-') && <Button size="sm" variant="ghost" disabled={Boolean(state.draft.trim())}
          onClick={() => { edit(current.raw); input.current?.focus(); }}>Copy text to editor</Button>}
      </section>}
    </div>}
    {message && <p role="status" className="clipboard-notice">{message}</p>}
    {vault.warning && <p role="alert">{vault.warning}</p>}
  </section>;
}
