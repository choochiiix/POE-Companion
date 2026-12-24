import { ArrowRight, BookMarked, Check, CompendiumIcon, ItemLibraryIcon, ListChecks, CircleDot, SkillTreeIcon, SkillsIcon, CharacterIcon } from '@/components/ui/icons';
import type { NoteKind, NoteLink } from '../notes/types';
import type { NotebookHit } from './notebook-model';

function iconFor(kind: NoteKind) {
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

export function NotebookPreview({ hit, onTag, onSource, sourceAvailable }: {
  hit: NotebookHit;
  onTag: (tag: string) => void;
  onSource: (link: NoteLink) => void;
  sourceAvailable: (link: NoteLink) => boolean;
}) {
  const done = hit.tasks.filter(task => task.done).length;
  const pending = hit.tasks.filter(task => !task.done).slice(0, 3);
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(hit.note.updated);
  return <div className="discovery-notebook-preview">
    <div className="discovery-notebook-context">
      <span><BookMarked size={15} aria-hidden /><strong>{hit.note.title}</strong></span>
      <small>{hit.buildName ?? (hit.note.buildId ? 'Build reference unavailable' : 'Unlinked note')} · {date}</small>
    </div>
    {hit.task ? <article className="discovery-notebook-task-view" data-done={hit.task.done}>
      <header><ListChecks size={16} aria-hidden /><strong>{hit.task.done ? 'Completed task' : 'Open task'}</strong>{hit.task.done && <Check size={14} aria-hidden />}</header>
      {hit.task.heading && <small>{hit.task.heading}</small>}
      <p>{hit.snippet}</p>
    </article> : <p className="discovery-notebook-excerpt">{hit.snippet || 'This note has no text yet.'}</p>}
    {!!hit.tags.length && <div className="discovery-notebook-tags" aria-label="Note tags">
      {hit.tags.map(tag => <button type="button" key={tag} onClick={() => onTag(tag)}>#{tag}</button>)}
    </div>}
    {hit.tasks.length > 0 && <section className="discovery-notebook-progress" aria-label="Note checklist progress">
      <header><ListChecks size={15} aria-hidden /><strong>Checklist</strong><small>{done}/{hit.tasks.length} checked</small></header>
      <div className="discovery-notebook-track" role="progressbar" aria-label="Note completion" aria-valuenow={done} aria-valuemax={hit.tasks.length} aria-valuemin={0}><i style={{ width: done / hit.tasks.length * 100 + '%' }}/></div>
      {!hit.task && !!pending.length && <ul>{pending.map(task => <li key={task.marker}><span aria-hidden />{task.text}</li>)}</ul>}
    </section>}
    {!!hit.links.length && <section className="discovery-notebook-sources" aria-label="Saved source references">
      <h3>Referenced sources <small>{hit.links.length}</small></h3>
      {hit.links.slice(0, 12).map(link => {
        const Icon = iconFor(link.kind);
        const available = sourceAvailable(link);
        return <button type="button" key={link.alias} disabled={!available}
          onClick={() => onSource(link)} title={link.sourceId}>
          <span className="discovery-notebook-source-icon"><Icon size={16} aria-hidden /></span>
          <span><strong>{link.title}</strong><small>{link.kind}{link.alias !== link.title ? ' · ' + link.alias : ''}</small></span>
          {available && <ArrowRight size={14} aria-hidden />}
        </button>;
      })}
      {hit.links.length > 12 && <small>Open the note to view all {hit.links.length} references.</small>}
    </section>}
  </div>;
}
