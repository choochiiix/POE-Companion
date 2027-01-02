import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { CraftingIcon, SearchIcon, LayoutGrid, ChevronDown, History, Check, LockKeyhole, CloseIcon, SlidersHorizontal } from '@/components/ui/icons';
import { mutationBlock, previewSocket } from '../../../../crafting-engine/poe2/engine.ts';
import { coreProblem, destabiliser, soulCores } from '../../../../crafting-engine/poe2/cores.ts';
import { availableRecipes } from '../../../../crafting-engine/poe2/runeforge.ts';
import { omenReason, previewWorkshop, instill, recombine } from '../../../../crafting-engine/poe2/workshop.ts';
import { forgemarkNames } from '../../../../crafting-engine/poe2/benches.ts';
import { groupIcons, groups, searchLibrary, type Group, type Library, type LibraryEntry, type SessionState } from './workshop-model';
import './currency-picker-orbs.css';

const familyName = (name: string) => name.replace(/^(?:Lesser|Greater|Perfect) /, '');
const tierNumber = (row: LibraryEntry) => {
  const order = row.group === 'Orbs' ? ['Basic', 'Greater', 'Perfect'] : ['Lesser', 'Basic', 'Greater', 'Perfect'];
  return order.indexOf(row.tier) + 1;
};
const familyKey = (row: LibraryEntry) => row.group + ':' + familyName(row.name);
const numerals = ['', 'I', 'II', 'III', 'IV'];

export function CraftArt({ entry, size = 32 }: { entry?: Pick<LibraryEntry, 'icon' | 'name' | 'category'>; size?: number }) {
  const [failed, fail] = useState<string>();
  if (!entry) return null;
  if (entry.category === 'Bench') return <CraftingIcon aria-label={entry.name} size={size}/>;
  const src = entry.icon;
  return src && failed !== src
    ? <img className="ws-art" src={src} decoding="async" width={size} height={size}
        alt={entry.name} onError={() => fail(src)} />
    : <span className="ws-no-art" role="img" aria-label={entry.name + ' · art unavailable'}>No art</span>;
}

function blocked(row: LibraryEntry, current: SessionState, socket: number, others: readonly SessionState[]) {
  const { engine, session } = current;
  const { item, activeOmens } = session;
  if (row.augment) {
    const check = previewSocket(engine, item, row.id, socket);
    return check.ok ? null : check.reason;
  }
  if (row.id === destabiliser && soulCores.some(r => !coreProblem(item, r.id))) return null;
  if (row.category === 'Runeforging' && availableRecipes(item, row.id).some(r =>
    !previewWorkshop(engine, item, row.id, activeOmens, r.id).reason)) return null;
  if (row.category === 'Omens')
    return activeOmens.includes(row.name) ? null : omenReason(row.name, activeOmens, item);
  if (row.id === recombine) {
    const second = others.some(s => s !== current && s.engine.base.id === item.base.id &&
      s.session.item.itemLevel === item.itemLevel && s.session.item.modifiers.length);
    return mutationBlock(item) ?? (second && item.modifiers.length ? null : 'Requires a second eligible copy.');
  }
  if (row.id === instill)
    return mutationBlock(item) ?? (item.base.itemClass === 'Amulet' ? null : 'Choose an amulet.');
  if (forgemarkNames.includes(row.name) && item.modifiers.some(m =>
    !previewWorkshop(engine, item, row.id, activeOmens, m.id).reason)) return null;
  return previewWorkshop(engine, item, row.id, activeOmens).reason;
}

export default function CurrencyPicker({ current, sessions, library, selected, onSelect, socket, discovery }: {
  current: SessionState; sessions: readonly SessionState[]; library: Library; selected: LibraryEntry;
  onSelect: (row: LibraryEntry, inspect?: boolean) => void; socket: number; discovery?: string;
}) {
  const { item, activeOmens, history } = current.session;
  const [group, setGroup] = useState<Group>(selected.group);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('All');
  const [tier, setTier] = useState('All');
  const [onlyUsable, filter] = useState(false);
  const [filtersOpen, showFilters] = useState(false);
  const [recent, showRecent] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const term = useDeferredValue(query.trim().toLowerCase());
  const availability = useMemo(() => {
    const rows = new Map<string, string | null>();
    for (const row of library.rows) rows.set(row.id, blocked(row, current, socket, sessions));
    return rows;
  }, [library, current, item, activeOmens, socket, sessions]);
  const count = (rows: readonly LibraryEntry[]) => rows.filter(r => !availability.get(r.id)).length;
  const byGroup = useMemo(() => new Map(groups.map(g =>
    [g, library.rows.filter(row => row.group === g)])), [library]);
  const recentIds = new Set([...history].reverse().flatMap(entry => [
    entry.kind === 'currency' ? entry.id : entry.augment.id, ...entry.costs,
  ]));
  const pool = recent ? [...recentIds].flatMap(id => library.byId.get(id) ?? []) :
    term ? searchLibrary(library, term) :
      byGroup.get(group)!;
  const kinds = [...new Set(pool.map(r => r.category))];
  const tiers = [...new Set(pool.map(r => r.tier))];
  const filtered = pool.filter(row => (tier === 'All' || tier === row.tier) &&
    (kind === 'All' || kind === row.category));
  const shown = filtered.filter(row => !onlyUsable || !availability.get(row.id));
  // Keep the row under the pointer when selecting another tier or a different material.
  if (!term && !recent) shown.sort((a, b) =>
    Number(!!availability.get(a.id)) - Number(!!availability.get(b.id)));
  // Discover siblings before filtering so a lone visible tier keeps its original badge.
  const tieredFamilies = useMemo(() => {
    const seen = new Set<string>();
    const families = new Set<string>();
    for (const row of library.rows) {
      if (!['Orbs', 'Augments', 'Essences'].includes(row.group) || !tierNumber(row)) continue;
      const key = familyKey(row);
      if (seen.has(key)) families.add(key);
      seen.add(key);
    }
    return families;
  }, [library]);
  const choices = new Map<string, LibraryEntry[]>();
  for (const row of shown) {
    const family = familyKey(row);
    const key = !recent && tieredFamilies.has(family) ? 'family:' + family : row.id;
    const variants = choices.get(key);
    if (variants) variants.push(row);
    else choices.set(key, [row]);
  }
  function resetTierAndFamily() { setTier('All'); setKind('All'); }
  function reset() { resetTierAndFamily(); showRecent(false); setQuery(''); }
  function inspect(row: LibraryEntry) {
    setGroup(row.group);
    onSelect(row, true);
  }
  function openGroup(g: Group) {
    reset(); setGroup(g);
    const rows = byGroup.get(g)!;
    const best = rows.find(r => !availability.get(r.id) && r.id === selected.id) ??
      rows.find(r => !availability.get(r.id));
    if (best || rows[0]) onSelect(best ?? rows[0]);
  }
  const activeGroup = !term && !recent ? group : undefined;
  useEffect(() => {
    const panel = list.current;
    if (!panel) return;
    panel.scrollTop = 0;
    // Clearing search returns to the selected material, even deep inside a long family.
    if (activeGroup) {
      const chosen = panel.querySelector('[aria-pressed=true]')?.closest('.poe2-currency-choice');
      if (chosen) panel.scrollTop = Math.max(0, chosen.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom);
    }
  }, [activeGroup, tier, kind, term, recent, onlyUsable]);
  useEffect(() => {
    if (!discovery) return;
    const row = library.get(discovery);
    if (row) { reset(); setGroup(row.group); onSelect(row); }
  }, [discovery, library]);

  const filtering = onlyUsable || tier !== 'All' || kind !== 'All';
  const categories = groups.map(name => {
    const entries = byGroup.get(name)!;
    const usable = count(entries);
    return {
      name, usable, total: entries.length,
      art: library.get(groupIcons[name]) ?? entries.find(row => row.icon),
      counts: usable + ' usable of ' + entries.length,
    };
  });
  const shownFamilies = [...choices];
  const lockedStart = term || recent ? -1 :
    shownFamilies.findIndex(([, rows]) => rows.every(row => availability.get(row.id)));

  return <section className="ws-library ws-panel" aria-label="Crafting currencies">
    <div className="ws-panel-title">
      <Popover.Root>
        <h2><Popover.Trigger type="button" className="ws-category-trigger" aria-label="Browse material categories">
          <LayoutGrid size={16} aria-hidden="true"/>Materials<ChevronDown size={14} aria-hidden="true"/>
        </Popover.Trigger></h2>
        <Popover.Portal>
          <Popover.Content className="ws-category-browser" aria-label="Material categories" align="start" sideOffset={6}
            collisionPadding={10} onOpenAutoFocus={event => {
              const current = (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>('[aria-pressed=true]');
              if (current) { event.preventDefault(); current.focus(); }
            }}>
            <h3>Material categories</h3>
            <p>Availability for {item.base.name}</p>
            <div className="ws-category-grid">
              {categories.map(({ name, art, usable, total, counts }) =>
                <Popover.Close key={name} type="button" aria-label={name + ', ' + counts}
                  aria-pressed={name === activeGroup} onClick={() => openGroup(name)}>
                  <CraftArt entry={art} size={36}/>
                  <span><strong>{name}</strong>
                    <small data-available={usable > 0}>{usable ? usable + ' of ' + total + ' usable' :
                      <><LockKeyhole size={11} aria-hidden="true"/>Unavailable</>}</small></span>
                </Popover.Close>)}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Button variant="ghost" size="sm" aria-pressed={recent} onClick={() => {
        reset(); showRecent(!recent);
      }}><History/>Recent</Button>
    </div>
    <div className="ws-search"><SearchIcon aria-hidden="true" size={16}/>
      <Input ref={search} type="search" aria-label="Search crafting items and effects" placeholder="Material or effect"
        value={query} onChange={e => { setQuery(e.target.value); showRecent(false); resetTierAndFamily(); }}/>
      {query && <Button variant="ghost" size="icon-xs" aria-label="Clear craft search"
        onClick={() => { reset(); search.current?.focus(); }}><CloseIcon/></Button>}
    </div>
    <div className="ws-catalogue">
      <nav className="ws-groups" aria-label="Craft categories">
        {categories.map(({ name, art, counts }) =>
          <button type="button" key={name} onClick={() => openGroup(name)}
            aria-label={name} aria-description={counts} aria-pressed={name === activeGroup}>
            <CraftArt entry={art} size={32}/><span>{name} &middot; {counts}</span>
          </button>)}
      </nav>
      <div className="ws-materials">
        <div className="ws-library-filters">
          <strong>{recent ? 'Recent' : term ? 'Matches' : group}</strong>
          <span className="ws-library-count">{count(filtered)} usable</span>
          <Button size="icon-xs" variant="ghost" aria-label="Filter materials" title="Filter materials"
            data-filtered={filtering} aria-controls="ws-material-filters" aria-expanded={filtersOpen}
            onClick={() => showFilters(!filtersOpen)}><SlidersHorizontal/></Button>
        </div>
        <div className="ws-filters" id="ws-material-filters" hidden={!filtersOpen}>
          <label><input type="checkbox" checked={onlyUsable} onChange={e => filter(e.target.checked)}/> Usable only</label>
          {kinds.length > 1 && <SpringSelect aria-label="Craft family" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="All">All families</option>
            {kinds.map(k => <option key={k}>{k}</option>)}
          </SpringSelect>}
          {tiers.length > 1 && <SpringSelect aria-label="Craft tier" value={tier} onChange={e => setTier(e.target.value)}>
            <option value="All">All tiers</option>
            {tiers.map(t => <option key={t}>{t}</option>)}
          </SpringSelect>}
        </div>
        <div ref={list} className="ws-craft-list" tabIndex={0} role="region" aria-label="Craft options">
          {shownFamilies.map(([key, family], index) => {
            const row = family[0];
            const boundary = index === lockedStart && <div className="ws-locked-heading">
              <LockKeyhole size={12} aria-hidden="true"/>Unavailable
            </div>;
            if (key.startsWith('family:')) return <div key={key} className="poe2-currency-choice">
              {boundary}
              <div className="poe2-orb-family">
                <div className="poe2-orb-variants" role="group" aria-label={familyName(row.name)}>
                  {family.sort((a, b) => tierNumber(a) - tierNumber(b)).map(variant => {
                    const reason = availability.get(variant.id);
                    return <button type="button" className="ws-choice poe2-orb-choice" data-id={variant.id}
                      data-usable={!reason} aria-pressed={variant.id === selected.id}
                      onClick={() => inspect(variant)}
                      aria-label={variant.name + (reason ? ' · unavailable: ' + reason : ' · usable')}
                      title={variant.name + ' · ' + (reason ?? variant.description)} key={variant.id}>
                      <span className="sr-only">{variant.name}</span><span className="poe2-orb-art"><CraftArt entry={variant} size={35}/>
                        <small aria-hidden="true">{numerals[tierNumber(variant)]}</small></span>
                      {reason ? <LockKeyhole className="poe2-orb-status" size={11} aria-hidden="true"/>
                        : <Check className="poe2-orb-status" size={11} aria-hidden="true"/>}
                    </button>;
                  })}
                </div>
                <span className="poe2-orb-family-name">{familyName(row.name)}</span>
              </div>
            </div>;
            const reason = availability.get(row.id);
            const armed = activeOmens.includes(row.name);
            return <div key={row.id} className="poe2-currency-choice">
              {boundary}
              <button type="button" className="ws-choice" data-id={row.id} data-usable={!reason}
                aria-pressed={row.id === selected.id} onClick={() => inspect(row)}
                aria-label={row.name + (armed ? ' · armed' : '') +
                  (reason ? ' · unavailable: ' + reason : ' · usable')}
                title={reason ?? row.description}>
                <CraftArt entry={row} size={35}/>
                <span><strong>{row.name}</strong>
                  {armed && <small>Armed</small>}
                </span>
                {reason && lockedStart < 0 && <LockKeyhole size={13} aria-hidden="true"/>}
              </button>
            </div>;
          })}
          {!shown.length && <div className="ws-empty">
            <p>{recent && !pool.length ? 'Applied crafts appear here.' : 'No matches with these filters.'}</p>
            <Button variant="outline" size="sm" onClick={() => {
              if (recent && pool.length) resetTierAndFamily();
              else reset();
              filter(false);
              list.current?.focus();
            }}>{recent && pool.length ? 'Clear filters' : 'Show all ' + group}</Button>
          </div>}
        </div>
      </div>
    </div>
  </section>;
}
