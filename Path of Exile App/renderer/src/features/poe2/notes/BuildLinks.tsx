import { useMemo, useState } from 'react';
import { Check, CircleAlert, ArrowUpRight, Waypoints } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Artwork } from '../Artwork';
import { useLab } from '../intelligence/lab';
import type { Sources } from '../canvas/types';
import type { Note, NoteLink } from './types';
import { buildMentions, type BuildMention } from './build-links-model';
import './build-links.css';

const stateLabel = { present: 'In build', inactive: 'Saved · inactive', missing: 'Missing', unresolved: 'Unresolved' } as const;

function MentionIcon({ link, data }: { link: NoteLink; data: Sources }) {
  if (link.kind === 'skill' || link.kind === 'support') {
    const gem = data.skills?.gems?.find(row => row.id === link.sourceId);
    return <Artwork name={gem?.name ?? link.title} src={gem?.icon} kind={link.kind}/>;
  }
  if (link.kind === 'unique' || link.kind === 'base') {
    const item = (link.kind === 'unique' ? data.catalog?.uniques : data.catalog?.bases)?.find(row => row.id === link.sourceId);
    return <Artwork name={item?.name ?? link.title} src={item?.icon} kind="item"/>;
  }
  return <span className="note-build-node-icon"><Waypoints size={19} aria-hidden="true"/></span>;
}

function MentionRow({ row, data, onSelect }: { row: BuildMention; data: Sources; onSelect: (link: NoteLink) => void }) {
  const target = row.link.kind === 'base' || row.link.kind === 'unique' ? 'item' : row.link.kind === 'passive' ? 'passive' : 'gem';
  return <button type="button" className="note-build-mention" data-state={row.state} onClick={() => onSelect(row.link)} aria-label={`${row.link.title}, ${stateLabel[row.state]}, inspect ${target} target`}>
    <MentionIcon link={row.link} data={data}/>
    <span className="note-build-mention-info"><strong>{row.link.title}</strong><span className="note-build-mention-state">
      {row.state === 'present' || row.state === 'inactive' ? <Check size={12}/> : row.state === 'unresolved' ? <CircleAlert size={12}/> : <i aria-hidden="true"/>}
      {stateLabel[row.state]}</span><small>{row.detail}</small></span>
    <ArrowUpRight size={14} className="note-build-mention-arrow" aria-hidden="true"/>
  </button>;
}

export function BuildLinks({ note, data, onSelect }: { note: Note; data: Sources; onSelect: (link: NoteLink) => void }) {
  const lab = useLab();
  const [filter, setFilter] = useState<'all' | 'missing'>('all');
  const [limit, setLimit] = useState(15);
  const rows = useMemo(() => buildMentions(note, data, lab.build), [note, data, lab.build]);
  const present = rows.filter(row => row.state === 'present' || row.state === 'inactive').length;
  const active = rows.filter(row => row.state === 'present').length;
  const unresolved = rows.filter(row => row.state === 'unresolved').length;
  const missing = rows.filter(row => row.state === 'missing').length;
  const visible = rows.filter(row => filter === 'all' || row.state === 'missing' || row.state === 'unresolved');
  const buildName = lab.entries.find(row => row.id === lab.id)?.name ?? 'Current build';
  return <section className="notes-build-links" aria-label="Note references in active build">
    <header><h3>In this build</h3><small>{buildName}</small></header>
    {!rows.length ? <p className="notes-build-links-empty">Link equipment, gems or passives in the note to check their saved build status.</p> : <>
      <div className="note-build-progress"><strong>{present}<span> / {rows.length}</span></strong><div className="note-build-progress-track" role="meter" aria-label="Mentioned references present in build" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={present}><span style={{width:`${100 * active / rows.length}%`}}/><span style={{width:`${100 * (present - active) / rows.length}%`}}/></div></div>
      <div className="note-build-counts"><span>{active} active</span><span>{present - active} inactive</span><span>{missing} missing</span>{unresolved > 0 && <span>{unresolved} unresolved</span>}</div>
      <div className="note-build-filters" role="group" aria-label="Build reference filter"><Button size="sm" variant={filter === 'all' ? 'secondary' : 'ghost'} aria-pressed={filter === 'all'} onClick={() => {setFilter('all');setLimit(15);}}>All tracked</Button><Button size="sm" variant={filter === 'missing' ? 'secondary' : 'ghost'} aria-pressed={filter === 'missing'} onClick={() => {setFilter('missing');setLimit(15);}}>Missing & unresolved</Button></div>
      <div className="note-build-mentions">{visible.slice(0,limit).map(row => <MentionRow row={row} data={data} onSelect={onSelect} key={`${row.link.kind}:${row.link.sourceId}`}/>)}</div>
      {!visible.length && <p className="notes-build-links-empty">All tracked references are saved in this build.</p>}
      {visible.length > limit && <Button variant="ghost" size="sm" onClick={() => setLimit(value => value + 15)}>Show {Math.min(15, visible.length - limit)} more</Button>}
      <p className="notes-build-links-note">Checks saved identities, active sets and enabled links. Select a mention to inspect its source target.</p>
    </>}
  </section>;
}
