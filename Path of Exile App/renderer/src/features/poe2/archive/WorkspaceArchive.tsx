import { useEffect, useMemo, useRef, useState } from 'react';
import { useItemDataDemand, useItems } from '../ItemWorkspace';
import { omitOriginals } from './privacy';
import { parseVaultArchive } from '../item-vault/store';
import { validateRecipe, parseRecipe } from '../../../../../crafting-engine/poe2/recipe.ts';
import { Download, Upload, ShieldCheck, CircleAlert } from '@/components/ui/icons';
import {
  archiveCategories, archiveCategoryFor, commitArchiveWrites, makeArchive, maxArchiveBytes,
  parseArchive, prepareArchiveWrites, previewRestore, requireRestoreConsent, validateStoreEntry, type ArchiveEntry,
  type WorkspaceArchiveFile,
} from './archive-model.ts';
import './workspace-archive.css';

const storage = () => window.localStorage;
const selectedDefaults = () => new Set(archiveCategories.filter(row => row.defaultIncluded).map(row => row.id));
const id = () => globalThis.crypto?.randomUUID?.() ?? `copy-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function selectedEntry(key: string, selected: Set<string>) {
  const category = archiveCategoryFor(key);
  return !!category && selected.has(category.id);
}
function download(raw: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `poe-companion-workspace-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WorkspaceArchive() {
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState(selectedDefaults);
  const [includeOriginals, setIncludeOriginals] = useState(false);
  const [archive, setArchive] = useState<WorkspaceArchiveFile | null>(null);
  const [consented, setConsented] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [storageWarning, setStorageWarning] = useState('');

  const inventoryResult = useMemo(() => {
    try {
      const port = storage();
      const rows: Array<{ key: string; bytes: number }> = [];
      for (let index = 0; index < port.length; index++) {
        const key = port.key(index);
        if (!key || !archiveCategoryFor(key)) continue;
        const value = port.getItem(key);
        if (value === null) continue;
        rows.push({ key, bytes: new TextEncoder().encode(value).byteLength });
      }
      return { rows, warning: '' };
    } catch {
      return { rows: [] as Array<{ key: string; bytes: number }>, warning: 'Browser storage is unavailable. Some feature changes may exist only for this session and cannot be captured here.' };
    }
  }, []);
  const inventory = inventoryResult.rows;
  useEffect(() => setStorageWarning(inventoryResult.warning), [inventoryResult.warning]);

  const current = useMemo(() => {
    const result = new Map<string, string | null>();
    try { for (const row of inventory) result.set(row.key, storage().getItem(row.key)); } catch { /* The warning above explains unavailable storage. */ }
    return result;
  }, [inventory]);
  const preview = useMemo(() => archive ? previewRestore(archive, current) : null, [archive, current]);
  const needsCatalog = !!archive?.entries.some(entry => ['poe-companion.poe2.item-vault.v1', 'poe-companion.poe2.recipe.v1'].includes(entry.key));
  useItemDataDemand(needsCatalog);
  const items = useItems();
  const prepared = useMemo(() => {
    if (!archive) return null;
    try { return { writes: prepareArchiveWrites(archive, storage(), id) }; }
    catch (cause) { return { problem: String(cause) }; }
  }, [archive]);
  const catalogProblem = useMemo(() => {
    if (!needsCatalog || !prepared?.writes) return '';
    if (!items.data) return items.error || 'Checking items and recipes against the local catalog…';
    try {
      for (const write of prepared.writes) {
        if (write.key === 'poe-companion.poe2.item-vault.v1') parseVaultArchive(write.value, items.data);
        if (write.key === 'poe-companion.poe2.recipe.v1') validateRecipe(items.data.catalog, parseRecipe(write.value));
      }
      return '';
    } catch (cause) { return String(cause); }
  }, [needsCatalog, items.data, items.error, prepared]);

  function toggle(categoryId: string) {
    setSelected(previous => { const next = new Set(previous); if (next.has(categoryId)) next.delete(categoryId); else next.add(categoryId); return next; });
  }
  function createBackup() {
    setError(''); setStatus('');
    try {
      const rows: ArchiveEntry[] = [];
      const port = storage();
      for (let index = 0; index < port.length; index++) {
        const key = port.key(index);
        if (!key || !selectedEntry(key, selected)) continue;
        const raw = port.getItem(key);
        if (raw === null) continue;
        const value: unknown = JSON.parse(raw);
        const entry = { key, value: includeOriginals ? value : omitOriginals(value) };
        validateStoreEntry(entry);
        rows.push(entry);
      }
      if (!rows.length) throw new Error('Choose at least one category with saved records.');
      const checked = makeArchive(rows);
      const raw = JSON.stringify(checked, null, 2);
      if (new TextEncoder().encode(raw).byteLength > maxArchiveBytes) throw new Error('The selected workspace records exceed the 10 MB archive limit.');
      download(raw);
      setStatus(`${rows.length} saved store${rows.length === 1 ? '' : 's'} included. The download stays on this device until you move it.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  async function readFile(file?: File) {
    if (!file) return;
    setError(''); setStatus(''); setArchive(null); setConsented(false);
    try {
      if (file.size > maxArchiveBytes) throw new Error('Workspace archive exceeds the 10 MB limit.');
      const parsed = parseArchive(await file.text());
      parsed.entries.forEach(validateStoreEntry);
      setArchive(parsed);
      setStatus('Archive passed structural checks. Review the included stores and restore preview.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  function restore() {
    if (!archive || busy || !prepared?.writes || catalogProblem) return;
    setBusy(true); setError(''); setStatus('');
    try {
      requireRestoreConsent(consented);
      const port = storage();
      const { writes } = prepared;
      const backupEntries: ArchiveEntry[] = writes.flatMap(write => write.previous === null ? [] : [{ key: write.key, value: JSON.parse(write.previous) as unknown }]);
      if (backupEntries.length) download(JSON.stringify(makeArchive(backupEntries), null, 2));
      commitArchiveWrites(port, writes);
      setStatus(`Restored ${writes.length} store${writes.length === 1 ? '' : 's'} as remapped copies. ${backupEntries.length ? 'A backup of the previous records was requested. ' : ''}Reload the workspace before continuing to edit.`);
      setArchive(null); setConsented(false); if (input.current) input.current.value = '';
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally { setBusy(false); }
  }

  return <section className="workspace-archive" aria-labelledby="workspace-archive-title">
    <header className="workspace-archive__header">
      <div><p className="workspace-archive__eyebrow">Private transfer</p><h2 id="workspace-archive-title">Workspace backup</h2><p>Make a local archive of selected PoE2 workspace stores, then restore saved collections as copies.</p></div>
      <ShieldCheck aria-hidden="true" />
    </header>
    {storageWarning && <p className="workspace-archive__notice" role="status"><CircleAlert aria-hidden="true" />{storageWarning}</p>}
    <div className="workspace-archive__grid">
      <section className="workspace-archive__card" aria-labelledby="archive-create-title">
        <h3 id="archive-create-title">Create a private archive</h3>
        <p>Included stores are read from this browser profile. Credentials, cached catalog data and market pricing history are excluded.</p>
        <fieldset><legend>Choose what to include</legend>{archiveCategories.map(category => <label className="workspace-archive__choice" key={category.id}>
          <input type="checkbox" checked={selected.has(category.id)} onChange={() => toggle(category.id)} />
          <span><strong>{category.label}</strong><small>{category.description}{!category.defaultIncluded ? ' · off by default' : ''}</small></span>
        </label>)}</fieldset>
        <label className="workspace-archive__choice"><input type="checkbox" checked={includeOriginals} onChange={event => setIncludeOriginals(event.currentTarget.checked)} /><span><strong>Include original pasted imports</strong><small>Off by default. Without original text, clipboard items return as read-only references. Include originals to recheck pasted rolls.</small></span></label>
        <p className="workspace-archive__small">Saved stores found: {inventory.length}. Workshop branches and other unsaved live edits are not included; save or export them in their owning screen first.</p>
        <button type="button" className="workspace-archive__button" onClick={createBackup}><Download aria-hidden="true" /> Download archive</button>
      </section>
      <section className="workspace-archive__card" aria-labelledby="archive-restore-title">
        <h3 id="archive-restore-title">Restore a private archive</h3>
        <p>Choose a JSON archive. Validation and collision preview run before any saved data changes.</p>
        <input ref={input} type="file" accept="application/json,.json" onChange={event => void readFile(event.currentTarget.files?.[0])} aria-label="Select workspace archive JSON file" />
        {archive && preview && <div className="workspace-archive__preview" aria-live="polite">
          <strong>Archive preview · PoE2 {archive.gamePatch} · snapshot {archive.snapshotVersion} · {archive.entries.length} stores · {(preview.bytes / 1024).toFixed(1)} KB</strong>
          <ul>{archive.entries.map(entry => <li key={entry.key}>{entry.key}{entry.key === 'poe-companion.poe2.build.v1' ? ' · copy as a new Lab variant' : preview.collisions.includes(entry.key) ? ' · merge copy into existing store' : ' · new local store'}</li>)}</ul>
          {preview.missingLinks.length > 0 && <p className="workspace-archive__notice"><CircleAlert aria-hidden="true" />{preview.missingLinks.length} cross reference(s) point outside the included archive. Review the source selection.</p>}
          <p>Restore remaps saved record IDs and matching internal references. Single-record stores that cannot hold a second copy will stop the restore before writes begin.</p>
          {!!preview.missingLinks.length && <details><summary>Review missing links</summary>
            {preview.missingLinks.map((link, i) => <p key={i}>{link}</p>)}</details>}
          {(prepared?.problem || catalogProblem) && <p role="alert">{prepared?.problem || catalogProblem}</p>}
          <label className="workspace-archive__consent"><input type="checkbox" checked={consented} onChange={event => setConsented(event.currentTarget.checked)} />I reviewed the archive and consent to adding these copies to this browser profile.</label>
          <button type="button" className="workspace-archive__button" disabled={!consented || busy || !prepared?.writes || !!catalogProblem} onClick={restore}><Upload aria-hidden="true" />{busy ? 'Restoring…' : 'Restore as copies'}</button>
        </div>}
      </section>
    </div>
    {status && <p className="workspace-archive__status" role="status">{status}</p>}
    {status.startsWith('Restored ') && <button className="workspace-archive__button" type="button" onClick={() => location.reload()}>Reload workspace</button>}
    {error && <p className="workspace-archive__error" role="alert">{error}</p>}
  </section>;
}
