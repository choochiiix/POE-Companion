import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Check, ChevronDown, Gem, SearchIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { SkillRecord } from '../theory-data';
import './skill-chooser.css';

const pageSize = 36;
const noWeapon = '__none__';

function weaponRestrictions(skill: SkillRecord) {
  return [...new Set([...skill.weaponTypes, ...skill.skillDefinitions.flatMap(row => row.weaponRestrictions)])];
}

function SkillTile({ skill, selected, equipped, onClick }: { skill: SkillRecord; selected: boolean; equipped: boolean; onClick: () => void }) {
  const types = weaponRestrictions(skill);
  return <button className="theory-skill-tile" type="button" aria-pressed={selected} onClick={onClick} aria-label={`Choose ${skill.name}${equipped ? ', saved build skill' : ''}`}>
    <Artwork name={skill.name} src={skill.icon} kind="skill"/>
    <span className="theory-skill-tile-info"><strong>{skill.name}</strong>
      <small>{skill.gemType === 'spirit' ? 'Spirit' : skill.card?.type || 'Active skill'}{skill.craftingLevel ? ` · Tier ${skill.craftingLevel}` : ''}</small>
      {types.length > 0 && <span className="theory-skill-tile-weapon">{types.join(', ')}</span>}
      {!!skill.tagLabels.length && <span className="theory-skill-tile-tags">{skill.tagLabels.filter(tag => !/^(?:strength|dexterity|intelligence|grants active skill)$/i.test(tag)).slice(0,4).join(' · ')}</span>}
    </span>
    {selected && <span className="theory-skill-tile-current"><Check size={14}/> Current</span>}
  </button>;
}

export function SkillChooser({ skills, selected, equipped, onSelect }: {
  skills: SkillRecord[]; selected?: SkillRecord; equipped: string[]; onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [weapon, setWeapon] = useState('');
  const [kind, setKind] = useState<'all' | 'active' | 'spirit'>('all');
  const [limit, setLimit] = useState(pageSize);
  const [pinLimit, setPinLimit] = useState(24);
  const searchRef = useRef<HTMLInputElement>(null);
  const active = useMemo(() => skills.filter(skill => skill.kind === 'active' && skill.selectable && skill.name !== 'Coming Soon')
    .sort((a, b) => a.name.localeCompare(b.name)), [skills]);
  const equippedIds = useMemo(() => new Set(equipped), [equipped]);
  const pinned = useMemo(() => active.filter(skill => equippedIds.has(skill.id)), [active, equippedIds]);
  const tags = useMemo(() => [...new Set(active.flatMap(skill => skill.tagLabels).filter(tag => !/^(?:strength|dexterity|intelligence|grants active skill)$/i.test(tag)))].sort((a,b) => a.localeCompare(b)), [active]);
  const weapons = useMemo(() => [...new Set(active.flatMap(weaponRestrictions))].sort((a,b) => a.localeCompare(b)), [active]);
  const term = query.trim().toLowerCase();
  const filtered = useMemo(() => active.filter(skill => {
    if (kind !== 'all' && skill.gemType !== kind) return false;
    if (tag && !skill.tagLabels.includes(tag)) return false;
    const restricted = weaponRestrictions(skill);
    if (weapon && (weapon === noWeapon ? restricted.length > 0 : !restricted.includes(weapon))) return false;
    return !term || [skill.name, skill.description, ...skill.tagLabels, ...restricted, ...skill.skillDefinitions.map(row => row.displayName)].join(' ').toLowerCase().includes(term);
  }), [active, term, tag, weapon, kind]);
  const gallery = filtered.filter(skill => !equippedIds.has(skill.id));
  const filteredPinned = filtered.filter(skill => equippedIds.has(skill.id));
  const changed = !!query || !!tag || !!weapon || kind !== 'all';
  const pinnedVisible = changed ? filteredPinned : pinned;
  const choose = (id: string) => { onSelect(id); setOpen(false); };
  function reset() { setQuery(''); setTag(''); setWeapon(''); setKind('all'); setLimit(pageSize); setPinLimit(24); }

  return <Dialog open={open} onOpenChange={value => { setOpen(value); if (value) reset(); }}>
    <DialogTrigger asChild><Button variant="outline" className="theory-skill-chooser-trigger" aria-label={selected ? `Change skill, current ${selected.name}` : 'Choose a skill'}><Gem size={15}/> {selected ? 'Change skill' : 'Choose skill'} <ChevronDown size={13}/></Button></DialogTrigger>
    <DialogContent className="experiment-dialog theory-skill-chooser" onOpenAutoFocus={event => { if (searchRef.current) { event.preventDefault(); searchRef.current.focus(); } }}>
      <header className="theory-skill-chooser-heading"><div><DialogTitle>Choose a skill</DialogTitle><DialogDescription>Select a source gem for this theorycrafting experiment.</DialogDescription></div>
        {selected && <div className="theory-skill-chooser-current"><Artwork name={selected.name} src={selected.icon} kind="skill"/><span><small>Current skill</small><strong>{selected.name}</strong></span></div>}
      </header>
      <div className="theory-skill-chooser-search"><SearchIcon size={17}/><Input ref={searchRef} type="search" value={query} aria-label="Search theorycrafting skills" placeholder="Search gems, tags, weapons or descriptions" onChange={event => { setQuery(event.target.value); setLimit(pageSize); }}/></div>
      <div className="theory-skill-chooser-tools">
        <div className="theory-skill-types" role="group" aria-label="Skill gem type">{(['all','active','spirit'] as const).map(value => <button key={value} type="button" aria-pressed={kind === value} onClick={() => { setKind(value); setLimit(pageSize); }}>{value === 'all' ? 'All gems' : value === 'active' ? 'Active' : 'Spirit'}</button>)}</div>
        <label>Tag<Select aria-label="Filter skill tag" value={tag} onChange={event => { setTag(event.target.value); setLimit(pageSize); }}><option value="">All tags</option>{tags.map(value => <option key={value} value={value}>{value}</option>)}</Select></label>
        <label>Weapon<Select aria-label="Filter skill weapon" value={weapon} onChange={event => { setWeapon(event.target.value); setLimit(pageSize); }}><option value="">All weapons</option><option value={noWeapon}>No listed restriction</option>{weapons.map(value => <option key={value} value={value}>{value}</option>)}</Select></label>
        <Button variant="ghost" disabled={!changed} onClick={reset}>Reset</Button>
      </div>
      <div className="theory-skill-chooser-list" aria-label="Skill choices">
        {!!pinnedVisible.length && <section className="theory-skill-chooser-pinned"><header><h3>Saved build skills</h3><span>{pinnedVisible.length} choices</span></header><div className="theory-skill-gallery">
          {pinnedVisible.slice(0, pinLimit).map(skill => <SkillTile key={skill.id} skill={skill} selected={skill.id === selected?.id} equipped={true} onClick={() => choose(skill.id)}/>)}
        </div>{pinnedVisible.length > pinLimit && <Button variant="outline" className="theory-skill-chooser-more" onClick={() => setPinLimit(previous => previous + 24)}>Show more saved skills</Button>}</section>}
        <section><header className="theory-skill-chooser-gallery-heading"><h3>Gem catalog</h3><span role="status">{gallery.length} {gallery.length === 1 ? 'match' : 'matches'}</span></header>
          <div className="theory-skill-gallery">{gallery.slice(0, limit).map(skill => <SkillTile key={skill.id} skill={skill} selected={skill.id === selected?.id} equipped={false} onClick={() => choose(skill.id)}/>)}</div>
          {!filtered.length && <div className="theory-skill-chooser-empty"><strong>No gems match these filters.</strong><Button variant="outline" onClick={reset}>Reset filters</Button></div>}
          {gallery.length > limit && <Button className="theory-skill-chooser-more" variant="outline" onClick={() => setLimit(previous => previous + pageSize)}>Show more gems · {gallery.length - limit} remaining</Button>}
        </section>
      </div>
    </DialogContent>
  </Dialog>;
}
