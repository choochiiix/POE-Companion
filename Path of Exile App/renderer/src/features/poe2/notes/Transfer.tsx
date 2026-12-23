import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ArrowLeftRight, Copy, Download, FileJson, FileText, Upload } from '@/components/ui/icons';
import { downloadText } from '../ForeignTransfer';
import { parseNotebook, serializeNotebook, validateNotebook } from './storage';
import { exportSelection, importCopies, notebookMarkdown, outgoingNotes, plainMarkdown } from './transfer-model';
import type { PreparedImport } from './transfer-model';
import { maxNotes, type Note, type Notebook } from './types';
import './transfer.css';

type Props = { notes: Note[]; activeId: string; onImport: (incoming: Notebook) => void };
type ExportFormat = 'json' | 'markdown';
type ImportFormat = 'json' | 'plain';
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

function filename(note: Note | undefined, scope: 'active' | 'all', format: ExportFormat) {
  const label = scope === 'all' ? 'Poe2-notebook' : (note?.title.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'Poe2-note');
  return label + (format === 'json' ? '.json' : '.md');
}

export function Transfer({ notes, activeId, onImport }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [format, setFormat] = useState<ExportFormat>('json');
  const [chosen, setChosen] = useState<string[]>([]);
  const [excludedAliases, setExcludedAliases] = useState<string[]>([]);
  const [importFormat, setImportFormat] = useState<ImportFormat>('json');
  const [raw, setRaw] = useState('');
  const [proposal, setProposal] = useState<PreparedImport>();
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const token = useRef(0);
  const previewInput = useRef<HTMLTextAreaElement>(null);
  const active = notes.find((note) => note.id === activeId);
  const outgoing = outgoingNotes(notes, activeId);
  const selectedCount = scope === 'all' ? notes.length : active ? 1 + outgoing.filter((note) => chosen.includes(note.id)).length : 0;

  function dismiss(next: boolean) {
    setOpen(next);
    if (!next) {
      token.current++;
      setTab('export'); setScope('active'); setChosen([]); setExcludedAliases([]); setRaw(''); setProposal(undefined);
      setImportFormat('json'); setPreview(''); setMessage(''); setError('');
    }
  }

  function clearPreview() { setPreview(''); setMessage(''); setError(''); }

  function exportText() {
    const notebook = exportSelection(notes, activeId, scope, chosen,
      active?.links.filter((link) => !excludedAliases.includes(link.alias)).map((link) => link.alias));
    return format === 'json' ? serializeNotebook(notebook.notes, notebook.activeId) : notebookMarkdown(notebook);
  }

  function download() {
    try {
      setError('');
      downloadText(filename(active, scope, format), exportText());
      setMessage('Local export created.');
    } catch (failure) { setError(errorMessage(failure)); }
  }

  function showPreview() {
    try { setError(''); setPreview(exportText()); setMessage('Export preview ready.'); }
    catch (failure) { setError(errorMessage(failure)); }
  }

  async function copy() {
    try {
      setError('');
      const data = exportText();
      try {
        await navigator.clipboard.writeText(data);
        setMessage('Export copied to clipboard.');
      } catch {
        setPreview(data);
        setMessage('Clipboard unavailable. Select and copy the preview text.');
        requestAnimationFrame(() => { previewInput.current?.focus(); previewInput.current?.select(); });
      }
    } catch (failure) { setError(errorMessage(failure)); }
  }

  function changeRaw(value: string) {
    token.current++;
    setRaw(value); setProposal(undefined); setMessage(''); setError('');
  }

  async function readFile(file: File) {
    const request = ++token.current;
    setProposal(undefined); setRaw(''); setError(''); setMessage('Reading selected file…');
    try {
      const data = await file.text();
      if (request !== token.current) return;
      if (/\.(?:md|markdown)$/i.test(file.name)) setImportFormat('plain');
      else if (/\.json$/i.test(file.name)) setImportFormat('json');
      setRaw(data); setMessage(file.name + ' loaded locally.');
    } catch (failure) {
      if (request === token.current) { setMessage(''); setError(errorMessage(failure)); }
    }
  }

  function inspect() {
    setProposal(undefined); setError(''); setMessage('');
    try {
      const incoming = importFormat === 'json' ? parseNotebook(raw.trim()) : plainMarkdown(raw);
      const next = importCopies(incoming, notes);
      setProposal(next);
      setMessage('Review the import summary before adding the new copies.');
    } catch (failure) { setError(errorMessage(failure)); }
  }

  function confirm() {
    if (!proposal) return;
    try {
      validateNotebook([...notes, ...proposal.incoming.notes], proposal.incoming.activeId);
      onImport(proposal.incoming);
      dismiss(false);
    } catch (failure) { setError(errorMessage(failure)); }
  }

  return (
    <Dialog open={open} onOpenChange={dismiss}>
      <DialogTrigger asChild>
        <Button type="button" size="icon-sm" variant="ghost" title="Import or export notes" aria-label="Import or export notes">
          <ArrowLeftRight size={16} aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="notes-transfer">
        <DialogHeader>
          <DialogTitle>Import or export notes</DialogTitle>
          <DialogDescription>Choose what to share or bring in as new local copies.</DialogDescription>
        </DialogHeader>
        <div className="note-transfer-tabs" role="group" aria-label="Note transfer mode">
          <Button size="sm" variant="ghost" aria-pressed={tab === 'export'} onClick={() => { setTab('export'); setError(''); setMessage(''); }}><Download size={15}/> Export</Button>
          <Button size="sm" variant="ghost" aria-pressed={tab === 'import'} onClick={() => { setTab('import'); setError(''); setMessage(''); }}><Upload size={15}/> Import</Button>
        </div>
        {tab === 'export' ? (
          <div className="notes-transfer-body">
            <fieldset className="notes-transfer-options">
              <legend>Export scope</legend>
              <label><input type="radio" name="notes-export-scope" checked={scope === 'active'} disabled={!active}
                onChange={() => { setScope('active'); clearPreview(); }} />
                <span><strong>Current note</strong><small>{active?.title || 'No note selected'}</small></span>
              </label>
              <label><input type="radio" name="notes-export-scope" checked={scope === 'all'}
                onChange={() => { setScope('all'); clearPreview(); }} />
                <span><strong>Entire notebook</strong><small>{notes.length} notes and their reference metadata</small></span>
              </label>
            </fieldset>
            {scope === 'active' && outgoing.length > 0 && (
              <section className="notes-transfer-linked" aria-label="Outgoing linked notes">
                <header><strong>Include directly linked notes</strong><small>{chosen.filter((id) => outgoing.some((entry) => entry.id === id)).length} selected</small></header>
                <p>Only checked note bodies are included. Outgoing source IDs can be selected below.</p>
                <div>{outgoing.map((note) => (
                  <label key={note.id}><input type="checkbox" checked={chosen.includes(note.id)}
                    onChange={(event) => {
                      setChosen((previous) => event.target.checked ? [...previous, note.id] : previous.filter((id) => id !== note.id));
                      clearPreview();
                    }} />{note.title}</label>
                ))}</div>
              </section>
            )}
            {scope === 'active' && active && active.links.length > 0 && (
              <details className="notes-transfer-linked notes-transfer-references">
                <summary>Choose current note's outgoing references · {active.links.filter((link) => !excludedAliases.includes(link.alias)).length}/{active.links.length} included</summary>
                <p>Uncheck a reference to omit its link metadata. Original note text is preserved.</p>
                <div>{active.links.map((link) => <label key={link.alias}>
                  <input type="checkbox" checked={!excludedAliases.includes(link.alias)} onChange={(event) => {
                    setExcludedAliases((previous) => event.target.checked ? previous.filter((alias) => alias !== link.alias) : [...previous, link.alias]);
                    clearPreview();
                  }} />
                  <span>[[{link.alias}]] · {link.kind} · {link.title}</span>
                </label>)}</div>
              </details>
            )}
            <fieldset className="notes-transfer-options">
              <legend>File format</legend>
              <label><input type="radio" name="notes-export-format" checked={format === 'json'} onChange={() => { setFormat('json'); clearPreview(); }} />
                <FileJson size={17}/><span><strong>Notebook JSON</strong><small>Versioned notes, IDs and links for reimport</small></span>
              </label>
              <label><input type="radio" name="notes-export-format" checked={format === 'markdown'} onChange={() => { setFormat('markdown'); clearPreview(); }} />
                <FileText size={17}/><span><strong>Markdown</strong><small>Original note text with a readable source-ID key</small></span>
              </label>
            </fieldset>
            <div className="notes-transfer-actions">
              <small>{selectedCount} note{selectedCount === 1 ? '' : 's'} selected</small>
              <Button size="sm" variant="ghost" disabled={!selectedCount} onClick={showPreview}>Preview</Button>
              <Button size="sm" variant="outline" disabled={!selectedCount} onClick={copy}><Copy size={15}/> Copy</Button>
              <Button size="sm" disabled={!selectedCount} onClick={download}><Download size={15}/> Download</Button>
            </div>
            {!!preview && <textarea className="notes-transfer-text" aria-label="Export preview" rows={7} readOnly value={preview} ref={previewInput} />}
          </div>
        ) : (
          <div className="notes-transfer-body">
            <fieldset className="notes-transfer-options">
              <legend>Input format</legend>
              <label><input type="radio" name="notes-import-format" checked={importFormat === 'json'}
                onChange={() => { setImportFormat('json'); setProposal(undefined); setError(''); }} />
                <span><strong>Notebook JSON</strong><small>Preserves reference IDs and remaps internal note links</small></span>
              </label>
              <label><input type="radio" name="notes-import-format" checked={importFormat === 'plain'}
                onChange={() => { setImportFormat('plain'); setProposal(undefined); setError(''); }} />
                <span><strong>Markdown or plain text</strong><small>Creates one note; source metadata is not reconstructed</small></span>
              </label>
            </fieldset>
            <label className="notes-transfer-file">Choose a local file
              <input type="file" accept=".json,.md,.markdown,.txt,application/json,text/plain,text/markdown" onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
                event.currentTarget.value = '';
              }} />
            </label>
            <textarea className="notes-transfer-text" aria-label="Notes to import" rows={7} value={raw}
              placeholder="Or paste notebook JSON / Markdown here…" onChange={(event) => changeRaw(event.target.value)} />
            <div className="notes-transfer-actions">
              <small>{notes.length}/{maxNotes} existing notes</small>
              <Button size="sm" variant="outline" disabled={!raw.trim()} onClick={inspect}>Inspect import</Button>
            </div>
            {proposal && (
              <section className="notes-transfer-confirm" aria-label="Import summary">
                <header><strong>{proposal.incoming.notes.length} new note{proposal.incoming.notes.length === 1 ? '' : 's'}</strong>
                  <span>{notes.length + proposal.incoming.notes.length}/{maxNotes} after import</span></header>
                <div className="notes-transfer-summary">
                  <span>{proposal.internalLinks} internal links re-keyed</span>
                  <span>{proposal.externalNoteLinks} external note IDs retained</span>
                  <span>{proposal.sourceLinks} source references preserved</span>
                  <span>{proposal.linkedBuilds} build associations preserved</span>
                </div>
                <ul>{proposal.incoming.notes.slice(0, 8).map((note) => <li key={note.id}>{note.title}</li>)}</ul>
                {proposal.incoming.notes.length > 8 && <small>And {proposal.incoming.notes.length - 8} further notes</small>}
                <p>These will be added as separate notes. Existing notes keep their current IDs and contents.</p>
                <Button size="sm" onClick={confirm}>Import {proposal.incoming.notes.length} new {proposal.incoming.notes.length === 1 ? 'copy' : 'copies'}</Button>
              </section>
            )}
          </div>
        )}
        {message && <p className="notes-transfer-message" role="status">{message}</p>}
        {error && <p className="notes-transfer-error" role="alert">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
