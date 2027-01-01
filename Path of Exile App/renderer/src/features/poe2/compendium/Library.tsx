import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Archive, ArrowDown, ArrowUp, ArrowUpDown, BookOpen, BookOpenText, ChevronRight,
  CircleDot, CloseIcon, Compass, Flame, Gem, Layers, SearchIcon, Shield, SkillTreeIcon,
  Skull, Snowflake, Sparkles, Sword, Tags, WandSparkles, Zap, Droplet, FlaskConical,
  Heart, Target, Hourglass, BowArrow, Hammer, Leaf, Dices, Star, List } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { EquipmentSummary } from '../EquipmentCard';
import { filters, plain, type ReferenceEntry, type Filter } from './library-model';

const marks = {
  all: BookOpen, action: Sword, ailment: Flame, buff: ArrowUp, debuff: ArrowDown, status: CircleDot,
  keyword: BookOpenText, tag: Tags, skill: Gem, support: Layers, passive: SkillTreeIcon,
  unique: Star, base: Shield, archive: Archive,
};

type IllustratedEntry = Pick<ReferenceEntry, 'name' | 'category' | 'icon'> & { kind: string };

function glyph(entry: IllustratedEntry) {
  const name = entry.name.toLowerCase();
  if (entry.kind === 'passive' || entry.kind === 'tag') return marks[entry.kind];
  if (/burn|fire|ignit|flam|magma/.test(name)) return Flame;
  if (/cold|chill|freez|ice\b|frost/.test(name)) return Snowflake;
  if (/lightning|shock|electr/.test(name)) return Zap;
  if (/bleed|blood|drain/.test(name)) return Droplet;
  if (/poison|death|curse|chaos|hex|wither/.test(name)) return Skull;
  if (/mana|flask|charm/.test(name)) return FlaskConical;
  if (/life|recover|heal/.test(name)) return Heart;
  if (/duration|time|slow|recent/.test(name)) return Hourglass;
  if (/arrow|bow/.test(name)) return BowArrow;
  if (/armour|block|guard|defence/.test(name)) return Shield;
  if (/craft|forge|break/.test(name)) return Hammer;
  if (/nature|plant|vine|regen/.test(name)) return Leaf;
  if (/accuracy|target|projectile|critical/.test(name)) return Target;
  if (/chance|lucky|random/.test(name)) return Dices;
  if (/area|map|abyss|expedition|breach/.test(name)) return Compass;
  if (entry.category === 'Action') return Sword;
  if (/shrine/.test(name)) return Star;
  if (entry.category === 'Buff') return Sparkles;
  if (entry.category === 'Debuff') return Skull;
  return entry.kind === 'status' ? CircleDot : WandSparkles;
}

export function ReferenceArtwork({ entry }: { entry: IllustratedEntry }) {
  if (['skill', 'support', 'unique', 'base'].includes(entry.kind)) {
    return <Artwork name={entry.name} src={entry.icon} kind={entry.kind === 'support' || entry.kind === 'skill' ? entry.kind : 'item'} />;
  }
  const Icon = glyph(entry);
  return <span className="term-sigil" data-category={entry.category} aria-hidden="true">
    {entry.icon ? <img src={entry.icon} alt="" loading="lazy" decoding="async"/> : <Icon/>}
  </span>;
}

type LibraryProps = {
  filter: Filter;
  search: string;
  alphabet: boolean;
  initial: string;
  counts: Map<Filter, number>;
  results: ReferenceEntry[];
  selected?: ReferenceEntry;
  pending: boolean;
  loaded: boolean;
  failed: boolean;
  limit: number;
  inputRef: RefObject<HTMLInputElement | null>;
  onQuery: (query: string) => void;
  onFilter: (filter: Filter) => void;
  onSort: () => void;
  onLetter: (letter: string) => void;
  onOpen: (id: string, jump?: boolean) => void;
  onMore: () => void;
  onKey: (event: KeyboardEvent<HTMLInputElement>) => void;
};

export function Library({ filter, search, alphabet, initial, counts, results, selected,
  pending, loaded, failed, limit, inputRef, onQuery, onFilter, onSort, onLetter, onOpen,
  onMore, onKey }: LibraryProps) {
  const list = useRef<HTMLDivElement>(null);
  const [summaries, showSummaries] = useState(false);
  const visibleSelection = useRef<HTMLButtonElement | null>(null);
  const heading = filters.find(([key]) => key === filter)?.[1];
  const letters = useMemo(() => alphabet ? new Set(results.map(entry => initialFor(entry.name))) : undefined, [alphabet, results]);
  const matches = initial ? results.filter(entry => initialFor(entry.name) === initial) : results;
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [results, initial]);
  const count = (key: Filter) => (counts.get(key) || 0).toLocaleString();
  const first = matches.slice(0, limit);

  function toggleSummaries() {
    const row = list.current?.querySelector<HTMLButtonElement>('[aria-current=true]');
    const bounds = list.current?.getBoundingClientRect();
    const rect = row?.getBoundingClientRect();
    // Respect a reader who scrolled away from the selection.
    visibleSelection.current = row && bounds && rect && rect.bottom > bounds.top && rect.top < bounds.bottom ? row : null;
    showSummaries(value => !value);
  }
  useLayoutEffect(() => {
    visibleSelection.current?.scrollIntoView({ block: 'nearest' });
    visibleSelection.current = null;
  }, [summaries]);

  function navigateRow(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1 :
      event.key === 'Home' ? 0 : event.key === 'End' ? first.length - 1 : undefined;
    if (target === undefined) return;
    event.preventDefault();
    if (!first[target]) return;
    list.current?.querySelectorAll<HTMLButtonElement>('.poe2-compendium-row')[target]?.focus();
    onOpen(first[target].id, false);
  }

  return <>
    <nav className="codex-index" aria-label="Compendium categories">
      {['Dictionary', 'Game records'].map((title, group) => <div key={title}>
        <h2>{title}</h2>
        {filters.slice(group ? 8 : 0, group ? undefined : 8).map(([key, name]) => {
          const Icon = marks[key];
          return <button type="button" key={key} aria-pressed={filter === key}
            onClick={() => onFilter(key)} data-section={key}>
            <Icon size={16} aria-hidden="true"/><span>{name}</span><small>{count(key)}</small>
          </button>;
        })}
      </div>)}
    </nav>
    <section className="poe2-compendium-list" aria-label="Search results" aria-busy={pending} data-summaries={summaries}>
      <div className="codex-search">
        <label className="poe2-guide-search-field">
          <SearchIcon size={17} aria-hidden/>
          <Input ref={inputRef} type="search" value={search} aria-label="Search the PoE2 reference"
            onChange={event => onQuery(event.target.value)} onKeyDown={onKey}
            aria-keyshortcuts="/ ArrowUp ArrowDown Enter Escape" placeholder="Search terms, effects or IDs"/>
          {!search && <kbd aria-hidden="true">/</kbd>}
        </label>
        {search && <button type="button" aria-label="Clear search" className="codex-clear"
          onClick={() => { onQuery(''); inputRef.current?.focus(); }}><CloseIcon size={15}/></button>}
        <span className="sr-only" role="status">{pending ? 'Finding references…' : matches.length.toLocaleString() + ' results'}</span>
      </div>
      <div className="codex-scope">
        <strong>{heading} <small>{matches.length.toLocaleString()}</small></strong>
        <div className="codex-filter">
          <SpringSelect value={filter} aria-label="Filter Compendium records" onChange={event => onFilter(event.target.value as Filter)}>
            {filters.map(([key, name]) => <option key={key} value={key}>{name} · {count(key)}</option>)}
          </SpringSelect>
        </div>
        <button type="button" aria-pressed={alphabet} className="codex-sort" onClick={onSort}
          title={alphabet ? 'Return to best matches' : 'Browse alphabetically'}><ArrowUpDown size={13} aria-hidden/> A–Z</button>
        <button type="button" className="codex-sort codex-summaries" aria-label="Show result summaries"
          aria-pressed={summaries} title={summaries ? 'Hide result summaries' : 'Show result summaries'}
          onClick={toggleSummaries}><List size={16} aria-hidden/></button>
      </div>
      {letters && <div className="codex-letters" role="group" aria-label="Choose first letter">
        {Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ#').map(letter => <button type="button" key={letter}
          disabled={!letters.has(letter)} aria-pressed={initial === letter}
          onClick={() => onLetter(initial === letter ? '' : letter)}>{letter}</button>)}
        <button type="button" aria-label="All letters" onClick={() => onLetter('')}><CloseIcon size={13}/></button>
      </div>}
      <div className="poe2-guide-results" ref={list}>
        {!loaded && <div className="poe2-guide-empty" role="status"><BookOpen size={28} aria-hidden/>
          <h3>{failed ? 'Local library unavailable' : 'Opening the Compendium…'}</h3>
        </div>}
        {first.map((entry, i) => <button id={'compendium-result-' + i} type="button" key={entry.id}
          className="poe2-compendium-row" aria-current={entry.id === selected?.id || selected?.variants?.includes(entry.id) || undefined}
          onClick={() => onOpen(entry.id, true)} onKeyDown={event => navigateRow(event, i)}>
          {entry.equipment ? <EquipmentSummary item={entry.equipment}/> : <>
            <ReferenceArtwork entry={entry}/>
            <span className="poe2-compendium-row-copy">
              <span className="codex-result-name">
                <strong>{entry.name}</strong>
                {(filter === 'all' || filter === 'status' || filter === 'debuff' || filter === 'buff') && entry.kind !== 'passive' && <small>{entry.category}</small>}
                {(entry.variants?.length || 0) > 1 && <small title="Versions of this effect">×{entry.variants?.length}</small>}
              </span>
              {summaries && <span className="poe2-guide-excerpt">{plain(entry.preview || entry.definition)}</span>}
            </span>
          </>}
          {entry.equipment && entry.id === selected?.id && <ChevronRight size={16} aria-hidden/>}
        </button>)}
        {loaded && !matches.length && <div className="poe2-guide-empty">
          <SearchIcon size={24}/><h3>No matches in {heading?.toLowerCase()}</h3>
          {filter !== 'all' && !!counts.get('all') ?
            <Button variant="outline" onClick={() => onFilter('all')}>Search all entries ({count('all')})</Button> :
            filter !== 'archive' && !!counts.get('archive') ?
              <Button variant="outline" onClick={() => onFilter('archive')}>Search source records ({count('archive')})</Button> :
              <Button variant="outline" onClick={() => { onQuery(''); onFilter('all'); }}>Reset search</Button>}
        </div>}
        {matches.length > limit && <Button variant="outline" className="poe2-compendium-more" onClick={onMore}>
          Show more ({(matches.length - limit).toLocaleString()} left)
        </Button>}
      </div>
    </section>
  </>;
}

export function initialFor(name: string) {
  const letter = name[0]?.toUpperCase();
  return /[A-Z]/.test(letter) ? letter : '#';
}
