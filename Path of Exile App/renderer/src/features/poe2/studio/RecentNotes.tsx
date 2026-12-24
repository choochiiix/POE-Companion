import { useMemo, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import {
  ArrowRight, BookMarked, CharacterIcon, CircleDot, CompendiumIcon, ItemLibraryIcon, ListChecks,
  NotebookPen, Plus, SkillTreeIcon, SkillsIcon, Star,
} from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { readLiveNotebook, subscribeNotebook } from '../notes/bridge';
import { openNote } from '../notes/open';
import type { NoteKind } from '../notes/types';
import { openTool } from '../tools';
import { recentForBuild } from './recent-notes-model';
import './recent-notes.css';

function sourceIcon(kind: NoteKind) {
  switch (kind) {
    case 'skill': case 'support': return SkillsIcon;
    case 'unique': case 'base': case 'currency': return ItemLibraryIcon;
    case 'passive': return SkillTreeIcon;
    case 'build': return CharacterIcon;
    case 'mechanic': case 'term': return CompendiumIcon;
    case 'note': return BookMarked;
    default: return CircleDot;
  }
}

function updatedLabel(time: number) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(time);
}

export function RecentNotes() {
  const lab = useLab();
  const notebook = useSyncExternalStore(subscribeNotebook, readLiveNotebook);
  const buildName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active build';
  const { relevant, entries } = useMemo(() => recentForBuild(notebook.notes, lab.id), [notebook.notes, lab.id]);

  return <section className="studio-recent-notes" aria-label="Recent build notes">
    <header className="studio-recent-notes-heading">
      <div><h2><BookMarked size={18} aria-hidden /> Build journal</h2><small>{relevant ? buildName + ' · ' + relevant + (relevant === 1 ? ' note' : ' notes') : 'Recent notes across your library'}</small></div>
      <div>
        <Button size="sm" variant="secondary" onClick={() => openTool('newNote')}><Plus size={15} aria-hidden /> New journal note</Button>
        <Button size="sm" variant="ghost" onClick={() => openTool('notes')}>All notes <ArrowRight size={14} aria-hidden /></Button>
      </div>
    </header>
    {entries.length ? <div className="studio-recent-note-cards">
      {entries.map(({ note, excerpt, links, tags, done, total }) => <button type="button" key={note.id} className="studio-recent-note-card"
        onClick={() => openNote(note.id)} aria-label={'Open note ' + note.title}>
        <div className="studio-recent-note-meta">
          <span><NotebookPen size={14} aria-hidden /> {note.buildId === lab.id ? 'This build' : relevant ? 'Linked build' : 'Note'}</span>
          <span>{note.starred && <Star size={12} aria-label="Starred" />}{updatedLabel(note.updated)}</span>
        </div>
        <h3>{note.title}</h3>
        <p>{excerpt || 'Open note to continue writing.'}</p>
        <div className="studio-recent-note-marks">
          {links.slice(0, 3).map(link => {
            const Icon = sourceIcon(link.kind);
            return <span key={link.alias} title={link.title}><Icon size={12} aria-hidden />{link.title}</span>;
          })}
          {tags.slice(0, Math.max(0, 3 - links.length)).map(tag => <span key={tag}>#{tag}</span>)}
          {links.length > 3 && <small>+{links.length - 3} links</small>}
        </div>
        <footer>
          {total ? <div className="studio-recent-note-progress" aria-label={done + ' of ' + total + ' tasks completed'}>
            <ListChecks size={14} aria-hidden /><small>{done}/{total} tasks</small><i><b style={{ width: done / total * 100 + '%' }}/></i>
          </div> : <small>{links.length ? links.length + ' source references' : 'Personal note'}</small>}
          <ArrowRight size={14} className="studio-recent-open-arrow" aria-hidden />
        </footer>
      </button>)}
    </div> : <div className="studio-recent-notes-empty"><NotebookPen size={32} aria-hidden /><div><strong>Start this build's journal</strong><p>Capture decisions, source references and tasks as you develop {buildName}.</p></div><Button size="sm" onClick={() => openTool('newNote')}>Write a note</Button></div>}
  </section>;
}
