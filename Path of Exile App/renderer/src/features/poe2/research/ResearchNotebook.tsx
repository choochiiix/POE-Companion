import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { downloadText } from '../ForeignTransfer';
import { recordSourceLabel, type SourceInfo } from '../theory-data';
import { maxNotes, notebookMarkdown, referenceKey, safeSourceUrl, type NotebookEntry } from './notebook-model';
import type { NotebookController } from './use-notebook';
import './notebook.css';

function filename(name: string) {
  return (name.replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ +/g, '-') || 'Research-notebook');
}

function Sources({ sources }: { sources: SourceInfo[] }) {
  if (!sources.length) return <p className="research-notebook-empty">Source identity was unavailable when saved.</p>;
  return <ul className="research-notebook-sources">{sources.map((source, index) => {
    const url = safeSourceUrl(source.url);
    return <li key={index}>
      {url ? <a href={url} target="_blank" rel="noreferrer">{recordSourceLabel(source)}</a> : <span>{recordSourceLabel(source)}</span>}
      {source.revision !== undefined && <small>Revision {source.revision}</small>}
      {source.license && <small>{source.license}</small>}
    </li>;
  })}</ul>;
}

export function ResearchNotebook({ notebook, buildName, current, pinned, version, available, onRead, destination, onDestination }: {
  notebook: NotebookController;
  buildName: string;
  current?: NotebookEntry;
  pinned: NotebookEntry[];
  version: string;
  available: (id: string, kind: string) => boolean;
  onRead: (id: string) => void;
  destination: (id: string) => string | undefined;
  onDestination: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const { active, reference, collections } = notebook;
  const open = reference && available(reference.id, reference.kind);
  const destinationLabel = open && reference ? destination(reference.id) : undefined;

  return <details className="research-notebook" open={notebook.opened} onToggle={event => notebook.setOpened(event.currentTarget.open)}>
    <summary><span>Build notebook</span><small>{buildName} · {collections.length} collections{active ? ' · ' + active.references.length + ' references' : ''}</small></summary>
    <div className="research-notebook-inner">
      <div className="research-notebook-controls">
        <label>Collection<SpringSelect aria-label="Research collection" value={active?.id ?? ''} onChange={event => notebook.select(event.target.value)}>
          {!collections.length && <option value="">No collections yet</option>}
          {collections.map(collection => <option key={collection.id} value={collection.id}>{collection.name} ({collection.references.length})</option>)}
        </SpringSelect></label>
        <label>New collection<Input maxLength={100} placeholder="e.g. Ignite research" value={name} onChange={event => setName(event.target.value)} /></label>
        <Button variant="outline" disabled={!name.trim() || !notebook.canCreate} onClick={() => { notebook.create(name); setName(''); }}>Create collection</Button>
      </div>
      <div className="research-notebook-actions">
        <Button size="sm" variant="secondary" disabled={!current} onClick={() => current && notebook.add([current], version)}>Save open reference</Button>
        <Button size="sm" variant="outline" disabled={!pinned.length} onClick={() => notebook.add(pinned, version)}>Save pins ({pinned.length})</Button>
        {active && <>
          <Button size="sm" variant="outline" onClick={() => downloadText(filename(active.name) + '.md', notebookMarkdown(active))}>Export Markdown</Button>
          <Button size="sm" variant="outline" onClick={() => downloadText(filename(active.name) + '.json', JSON.stringify({ schemaVersion: 1, collections: [active] }, null, 2))}>Export JSON</Button>
          <Button size="sm" variant="ghost" onClick={notebook.remove}>Delete collection</Button>
        </>}
      </div>
      {(notebook.storage.warning || notebook.message) && <p className="research-notebook-status" role="status">{[notebook.storage.warning, notebook.message].filter(Boolean).join(' · ')}</p>}
      {active ? <>
        <label>Collection name<Input key={active.id} defaultValue={active.name} maxLength={100} onBlur={event => {
          const name = event.target.value.trim();
          if (name && name !== active.name) notebook.updateCollection(collection => ({ ...collection, name }));
          else if (!name) event.target.value = active.name;
        }} /></label>
        <label>Collection notes<textarea rows={2} maxLength={maxNotes} value={active.notes} placeholder="Record notes about this build's mechanic, gear or skill choices…"
          onChange={event => notebook.updateCollection(collection => ({ ...collection, notes: event.target.value }))} /></label>
        <div className="research-notebook-grid">
          <section className="research-notebook-list" aria-label="Saved research references">
            <h3>Saved references <small>{active.references.length}</small></h3>
            {active.references.map(entry => <button type="button" key={referenceKey(entry)} aria-current={reference === entry ? 'true' : undefined}
              onClick={() => notebook.setReferenceId(referenceKey(entry))}>
              <strong>{entry.name}</strong><small>{entry.category}{entry.citations.length ? ' · ' + entry.citations.length + ' citations' : ''}</small>
            </button>)}
            {!active.references.length && <p className="research-notebook-empty">Save a reference or a source citation to start taking notes.</p>}
          </section>
          <section className="research-notebook-reference" aria-label="Notebook reference">
            {reference ? <>
              <header><div><p className="poe2-compendium-category">{reference.category} · {reference.version}</p><h3>{reference.name}</h3></div><Button size="sm" variant="ghost" onClick={() => notebook.removeReference(referenceKey(reference))}>Remove</Button></header>
              <label>Reference notes<textarea rows={3} maxLength={maxNotes} value={reference.notes} onChange={event => notebook.updateReference(event.target.value)}
                placeholder="Questions, build ideas, item or passive targets…" /></label>
              <div className="research-notebook-actions">
                <Button size="sm" variant="outline" disabled={!open} onClick={() => onRead(reference.id)}>Read live reference</Button>
                {destinationLabel && <Button size="sm" variant="outline" onClick={() => onDestination(reference.id)}>{destinationLabel}</Button>}
              </div>
              {!open && <p className="research-notebook-empty">The saved source is outside the current local catalog.</p>}
              {reference.citations.length > 0 && <details className="research-notebook-details" open>
                <summary>Saved source citations ({reference.citations.length})</summary>
                {reference.citations.map((citation, index) => <article key={index} className="research-notebook-citation">
                  <strong>{citation.contextName}</strong><small>{citation.direction === 'mentions' ? 'Source excerpt mentions this reference' : 'This reference mentions the open record'}</small>
                  <blockquote>{citation.evidence}</blockquote><Sources sources={citation.sourceRefs} />
                </article>)}
              </details>}
              <details className="research-notebook-details">
                <summary>Saved source snapshot</summary>
                <p>{reference.id}</p><blockquote>{reference.excerpt || 'No source text was included.'}{reference.excerptTruncated && '\n[Saved excerpt truncated]'}</blockquote>
                <Sources sources={reference.sourceRefs} />
              </details>
            </> : <p className="research-notebook-empty">Select a saved source to read or annotate it.</p>}
          </section>
        </div>
      </> : <p className="research-notebook-empty">Create a named collection for {buildName}, or save the open reference to begin.</p>}
    </div>
  </details>;
}
