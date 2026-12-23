import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ArrowRight, History, Undo2 } from '@/components/ui/icons';
import type { Note } from './types';
import { compactDiff, diffNoteBody, noteHistory, relativeRevisionAge, type NoteRevision } from './history-model';
import './history.css';

export function NoteHistory({ note, onRestore }: { note: Note; onRestore: (prior: Note) => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<NoteRevision[]>([]);
  const [requested, setRequested] = useState<number>();
  const [confirm, setConfirm] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(160);
  const [error, setError] = useState('');

  useEffect(() => {
    noteHistory.observe(note);
    if (open) setRows(noteHistory.revisions(note));
  }, [note, open]);
  useEffect(() => {
    setRequested(undefined);
    setConfirm(false);
    setExpanded(false);
    setLimit(160);
    setError('');
  }, [note.id]);

  const revision = rows.find(row => row.id === requested) ?? rows[0];
  const diff = useMemo(() => revision ? diffNoteBody(revision.note.body, note.body) : undefined, [revision, note.body]);
  const display = useMemo(() => diff ? expanded ? diff.lines : compactDiff(diff) : [], [diff, expanded]);
  const sameTitle = revision?.note.title === note.title;
  const linkCountChanged = revision && revision.note.links.length !== note.links.length;
  const linkContentsChanged = revision && JSON.stringify(revision.note.links) !== JSON.stringify(note.links);

  function openDialog(next: boolean) {
    setOpen(next);
    setError('');
    setConfirm(false);
    if (next) {
      noteHistory.observe(note);
      const revisions = noteHistory.revisions(note);
      setRows(revisions);
      setRequested(revisions[0]?.id);
      setExpanded(false);
      setLimit(160);
    }
  }

  function restore() {
    if (!revision || !confirm) return;
    try {
      noteHistory.checkpoint(note);
      onRestore(revision.note);
      setOpen(false);
      setConfirm(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  return <Dialog open={open} onOpenChange={openDialog}>
    <DialogTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Note revision history" title="Note revision history">
      <History size={16} aria-hidden="true" />
    </Button></DialogTrigger>
    <DialogContent className="note-history-dialog">
      <DialogHeader>
        <DialogTitle>Revision history</DialogTitle>
        <DialogDescription>Session snapshots capture the start of an editing burst. Restore a prior revision explicitly; the current text stays in session history.</DialogDescription>
      </DialogHeader>
      {!rows.length ? <div className="note-history-empty">
        <History size={26} aria-hidden="true" /><strong>No previous revisions yet</strong>
        <p>Edits automatically create a previous snapshot while this session is open.</p>
      </div> : <div className="note-history-layout">
        <nav className="note-history-revisions" aria-label="Recorded note revisions">
          <div className="note-history-revision-count">{rows.length} prior revision{rows.length !== 1 ? 's' : ''}</div>
          {rows.map(row => <button type="button" key={row.id} aria-pressed={revision?.id === row.id}
            onClick={() => { setRequested(row.id); setConfirm(false); setExpanded(false); setLimit(160); }}>
            <strong>{relativeRevisionAge(row.capturedAt)}</strong>
            <span>{row.note.title || 'Untitled note'}</span>
            <small>{row.note.body.length.toLocaleString()} chars · {row.note.links.length} refs</small>
          </button>)}
        </nav>
        {revision && diff && <section className="note-history-comparison" aria-label="Revision changes">
          <header><div><h3>{revision.note.title || 'Untitled note'}</h3><small>Current compared with selected revision</small></div>
            <div className="note-history-counts"><span className="note-history-added">+{diff.added} lines</span><span className="note-history-removed">−{diff.removed} lines</span></div>
          </header>
          {!sameTitle && <div className="note-history-title-change">
            <span>{revision.note.title || 'Untitled note'}</span><ArrowRight size={15} aria-hidden="true" /><span>{note.title || 'Untitled note'}</span>
          </div>}
          {(linkContentsChanged || revision.note.starred !== note.starred || revision.note.buildId !== note.buildId) && <div className="note-history-metadata">
            {linkContentsChanged && <p>{linkCountChanged ? revision.note.links.length + ' → ' + note.links.length + ' references' : 'Reference identities or aliases changed.'}</p>}
            {revision.note.starred !== note.starred && <p>Starred status changed.</p>}
            {revision.note.buildId !== note.buildId && <p>Associated build changed.</p>}
          </div>}
          {diff.bounded && <p className="note-history-caption">Large changed section displayed as removed and added blocks. Exact unchanged prefix and suffix are retained.</p>}
          <div className="note-history-diff-tools"><Button variant="ghost" size="sm" aria-pressed={expanded} onClick={() => { setExpanded(value => !value); setLimit(160); }}>
            {expanded ? 'Changed lines only' : 'Show all lines'}
          </Button></div>
          <div className="note-history-diff" role="region" aria-label="Line-by-line note comparison">
            {display.slice(0, limit).map((line, index) => line.kind === 'omitted'
              ? <div className="note-history-omitted" key={index}>{line.count} unchanged line{line.count !== 1 ? 's' : ''}</div>
              : <div className="note-history-diff-line" key={index} data-kind={line.kind}>
                <span aria-label={line.kind === 'added' ? 'Added' : line.kind === 'removed' ? 'Removed' : 'Unchanged'}>{line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}</span>
                <span>{line.text || ' '}</span>
              </div>)}
            {!display.length && <p>No text lines in this revision or the current note.</p>}
          </div>
          {display.length > limit && <Button variant="outline" size="sm" onClick={() => setLimit(value => value + 160)}>Show more lines ({display.length - limit})</Button>}
          <footer className="note-history-actions">
            {confirm ? <>
              <p>Restore this selected revision into the current note? The current state will be checkpointed first.</p>
              <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Cancel</Button>
              <Button size="sm" onClick={restore}><Undo2 size={14} aria-hidden="true" /> Confirm restore</Button>
            </> : <Button variant="outline" size="sm" onClick={() => setConfirm(true)}><Undo2 size={14} aria-hidden="true" /> Restore selected revision</Button>}
          </footer>
          {error && <p role="alert">{error}</p>}
        </section>}
      </div>}
    </DialogContent>
  </Dialog>;
}
