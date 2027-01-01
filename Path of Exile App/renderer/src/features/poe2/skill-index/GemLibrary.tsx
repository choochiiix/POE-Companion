import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Gem, Layers3, SearchIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { GemIcon } from '../GemCardView';
import type { Build } from '../platform';
import type { SkillGem, SkillsSnapshot } from '../skills-types';
import { equippedSkillIds, type GemPage } from './gem-library';
import { emptyCriteria } from './finder-model';
import { SkillFinder, useSkillFinder } from './SkillFinder';
import './gem-library.css';

const categories = [
  ['Quarterstaff', 'QuarterstaffDefaultSkill'],
  ['Dagger & Trap', 'OneHandDaggerDefaultSkill'],
  ['Elemental', 'ElementalConfluxSkill'],
  ['Occult', 'WitchHexBlast'],
  ['Primal', 'DruidWildBeast'],
  ['Flail', 'FlailDefaultSkill'],
  ['Mace', 'OneHandMaceDefaultSkill'],
  ['Axe', 'OneHandAxeDefaultSkill'],
  ['Crossbow', 'MercEmergencyReload'],
  ['Sword', 'OneHandSwordDefaultSkill'],
  ['Spear', 'SpearDefaultSkill'],
  ['Bow', 'BowDefaultSkill'],
  ['Equipped gems', Gem],
  ['All gems', Layers3],
] as const;

type Category = typeof categories[number][0];
const pageSize = 180;

function GemTraits({ gem, byClass }: { gem: SkillGem; byClass: boolean }) {
  const tags = gem.tagLabels.filter(tag => !/^(dexterity|strength|intelligence|grants active skill)$/i.test(tag));
  const kind = gem.card?.type || tags[0] || (gem.gemType === 'spirit' ? 'Spirit gem' : 'Active skill');
  const other = tags.filter(tag => tag !== kind);
  const trait = other.find(tag => ['Fire', 'Cold', 'Lightning', 'Chaos', 'Physical'].includes(tag)) ?? other[0];
  return <small className="skill-gallery-role">
    {byClass && !!gem.craftingLevel && <span className="skill-tier">T{gem.craftingLevel}</span>}
    {kind}{trait && <> · <span data-trait={trait}>{trait}</span></>}
    {!gem.selectable && ' · granted/internal'}
  </small>;
}

interface Props {
  pages: Record<GemPage, SkillGem[]>;
  catalog: SkillsSnapshot;
  build: Build;
  active: boolean;
  groups: Record<string, unknown>[];
  weaponSet: number;
  selectedGem?: SkillGem;
  onInspect: (id: string) => void;
}

function CategoryList({ value, choose }: { value: Category; choose: (category: Category) => void }) {
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const index = categories.findIndex(([name]) => name === value);
    const last = categories.length - 1;
    let next: number;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      case 'ArrowLeft': next = index - 1; break;
      case 'ArrowRight': next = index + 1; break;
      case 'ArrowUp':
      case 'ArrowDown': {
        const columns = getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').length;
        next = index + (event.key === 'ArrowUp' ? -columns : columns);
        break;
      }
      default: return;
    }
    event.preventDefault();
    next = Math.min(last, Math.max(0, next));
    choose(categories[next][0]);
    event.currentTarget.querySelectorAll('button')[next]?.focus();
  }

  return <div className="skill-classes" role="group" aria-label="Skill class" onKeyDown={navigate}>
    {categories.map(([name, Icon]) =>
      <button type="button" key={name} tabIndex={value === name ? 0 : -1}
        aria-pressed={value === name} onClick={() => choose(name)}>
        {typeof Icon === 'string'
          ? <img src={'/poe2/skills/assets/Art/2DArt/SkillIcons/4k/' + Icon + '.webp'} alt="" draggable={false}
              onError={event => { event.currentTarget.style.visibility = 'hidden'; }}/>
          : <Icon aria-hidden="true"/>}
        <span>{name}</span>
      </button>)}
  </div>;
}

export function GemLibrary({ pages, catalog, build, active, groups, weaponSet, selectedGem, onInspect }: Props) {
  const [category, setCategory] = useState<Category>('All gems');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<GemPage>('active');
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const searchable = useMemo(() => [...pages.active, ...pages.spirit], [pages]);
  const finder = useSkillFinder(searchable, build, active);
  const equipped = category === 'Equipped gems';
  const byClass = !equipped && category !== 'All gems';

  useEffect(() => {
    if (selectedGem?.kind === 'active') setKind(pages.spirit.includes(selectedGem) ? 'spirit' : 'active');
  }, [selectedGem, pages]);

  const ids = useMemo(() => equipped ? equippedSkillIds(groups, weaponSet) : undefined,
    [equipped, groups, weaponSet]);
  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    function filter(gems: SkillGem[]) {
      const matches = gems.filter(gem => {
        if (ids && !ids.has(gem.id)) return false;
        if (byClass && !gem.craftingTypes?.includes(category)) return false;
        if (!finder.matches.has(gem.id)) return false;
        if (!term) return true;
        const grants = gem.skillDefinitions.map(def => def.displayName + ' ' + def.description);
        return [gem.name, gem.id, ...gem.tags, ...gem.tagLabels, ...grants].join(' ').toLocaleLowerCase().includes(term);
      });
      if (byClass) matches.sort((a, b) => (a.craftingLevel ?? 99) - (b.craftingLevel ?? 99));
      return matches;
    }
    return { active: filter(pages.active), spirit: filter(pages.spirit) };
  }, [pages, ids, category, byClass, query, finder.matches]);

  const matching = results[kind];
  const other = kind === 'active' ? 'spirit' : 'active';
  const comingSoon = byClass && !pages.active.some(gem => gem.craftingTypes?.includes(category)) &&
    catalog.gems.some(gem => gem.name === 'Coming Soon' && gem.craftingTypes?.includes(category));
  const noEquipped = ids?.size === 0;
  useEffect(() => { setVisibleLimit(pageSize); }, [query, kind, category, finder.criteria]);

  function resetFilters() {
    setQuery('');
    finder.setCriteria(emptyCriteria);
  }

  return <section className="poe2-skill-browser" tabIndex={-1} aria-label="PoE2 gem catalog">
    <div className="gem-library-types" role="group" aria-label="Gem type">
      {(['active', 'spirit'] as const).map(type => {
        const label = type === 'active' ? 'Skill gems' : 'Spirit gems';
        return <button key={type} type="button" aria-label={label} aria-pressed={kind === type}
          data-gem-role={type} onClick={() => setKind(type)}>
          {label}<span>{results[type].length}</span>
        </button>;
      })}
    </div>
    <CategoryList value={category} choose={setCategory}/>
    <label className="gem-library-search">
      <SearchIcon size={15} aria-hidden="true"/>
      <Input type="search" aria-label="Search gems" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Search gems" title="Search by name, ID, tag or effect"/>
    </label>
    <SkillFinder state={finder}/>
    <span role="status" className="sr-only">
      {category} · {matching.length} {kind === 'active' ? 'skill' : 'spirit'} {matching.length === 1 ? 'gem' : 'gems'}
    </span>
    <div key={JSON.stringify([category, kind, query, finder.criteria, equipped && weaponSet])}
      className="poe2-skill-results" role="list" aria-label={category + ' results'}>
      {matching.slice(0, visibleLimit).map(gem =>
        <div role="listitem" key={gem.id}>
          <button type="button" className={'poe2-skill-result' + (selectedGem?.id === gem.id ? ' is-selected' : '')}
            data-gem-role={kind} aria-current={selectedGem?.id === gem.id || undefined}
            title={gem.name} onClick={() => onInspect(gem.id)}>
            <GemIcon gem={gem}/>
            <span className="skill-gallery-info">
              <strong>{gem.name}</strong>
              <GemTraits gem={gem} byClass={byClass}/>
            </span>
          </button>
        </div>)}
      {!matching.length && <div className="skill-empty" role="listitem">
        {comingSoon ? <span>{category} skills are coming soon.</span>
          : noEquipped ? <span>No gems equipped in Set {weaponSet}.</span>
          : <span>No gems match these filters.</span>}
        {results[other].length > 0 ? <Button variant="outline" size="sm" onClick={() => setKind(other)}>
          Show {other === 'active' ? 'skill' : 'spirit'} gems
        </Button> : noEquipped || comingSoon ? <Button variant="outline" size="sm"
          onClick={() => { setCategory('All gems'); resetFilters(); }}>Browse all gems</Button>
          : <Button variant="outline" size="sm" onClick={resetFilters}>Reset filters</Button>}
      </div>}
      {matching.length > visibleLimit && <Button variant="ghost"
        onClick={() => setVisibleLimit(value => value + pageSize)}>
        Load more gems ({matching.length - visibleLimit} remaining)
      </Button>}
    </div>
  </section>;
}
