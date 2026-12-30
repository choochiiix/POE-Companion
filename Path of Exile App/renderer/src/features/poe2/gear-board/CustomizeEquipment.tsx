import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, CloseIcon, Plus } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import {
  affixCount, affixLimit, modifierLevel, type Affix, type ModRecord,
} from '../../../../../crafting-engine/poe2/engine.ts';
import { itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { tierLabel } from '../../../../../crafting-engine/poe2/pool-inspection.ts';
import { Artwork } from '../Artwork';
import type { Poe2ItemRecord } from '../character-model';
import { itemRequirements, percentRoll } from '../item-card-model';
import { presetRoll } from '../item-editor/draft-lab-model';
import { designPreview, resolveDraft, type ExactDraft, type ItemData } from '../item-editor/item-bridge';
import { readableMechanicText } from '../mechanics-model';
import { availableFamilies, rollPreset, rollTiers, updateValue } from './custom-equipment';
import { PickerSearch } from './PickerSearch';

const sides = ['prefix', 'suffix'] as const;
const names = { prefix: 'Prefixes', suffix: 'Suffixes' };
const presets = ['minimum', 'midpoint', 'maximum'] as const;
const rangeText = (line: ModRecord) => readableMechanicText(line.text || line.name || line.id);

function rangeSummary(mod: ModRecord) {
  const ranges = [...rangeText(mod).matchAll(/\((-?[\d.]+)[–-](-?[\d.]+)\)(%?)/g)];
  return ranges.length ? ranges.map(([, a, b, unit]) => a + '–' + b + unit).join(' / ') :
    mod.stats.map(s => s.min === s.max ? String(s.min) : s.min + '–' + s.max).join(' / ') || mod.name;
}

type Props = {
  data: ItemData;
  draft: ExactDraft;
  update: (draft: ExactDraft) => void;
  back: () => void;
  footer: (item: Poe2ItemRecord, reason?: string) => ReactNode;
};

export function CustomizeEquipment({ data, draft, update, back, footer }: Props) {
  const [side, selectSide] = useState<Affix>('prefix');
  const [query, search] = useState('');
  const [invalid, mark] = useState<Record<string, string>>({});
  const [error, report] = useState('');
  const [showList, toggleList] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLElement>(null);
  const { item, engine, instance } = useMemo(() => designPreview(data, draft), [data, draft]);
  const base = item.base;
  const implicits = itemImplicits(item);
  const allowed = useMemo(() => availableFamilies(engine, item, side, query), [engine, item, side, query]);
  const capacity = (type: Affix) => affixLimit(item, type);
  const count = (type: Affix) => affixCount(engine, item, type);
  const full = count(side) >= capacity(side);
  const otherSide = side === 'prefix' ? 'suffix' : 'prefix';
  const otherMatches = !allowed.length && query ? availableFamilies(engine, item, otherSide, query) : [];
  const required = itemRequirements(instance.requirements);
  const minLevel = Math.max(1, base.dropLevel ?? 1, ...draft.modifiers.map(roll =>
    modifierLevel(engine, engine.byId.get(roll.id)!)));
  const invalidInput = Object.keys(invalid).length > 0;
  const pendingFocus = useRef<string>('');

  useEffect(() => {
    if (showList || root.current?.querySelector<HTMLElement>('.ep-index')?.offsetWidth)
      root.current?.querySelector<HTMLInputElement>('.ep-search input')?.focus({ preventScroll: true });
    else preview.current?.focus({ preventScroll: true });
  }, [showList]);
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    pendingFocus.current = '';
    const row = [...(preview.current?.querySelectorAll<HTMLElement>('[data-mod]') ?? [])]
      .find(node => node.dataset.mod === id);
    row?.scrollIntoView({ block: 'nearest' });
    if (!list.current?.offsetWidth) row?.focus({ preventScroll: true });
  }, [draft]);

  function change(next: ExactDraft) {
    try {
      resolveDraft(data, next);
      report(''); update(next);
      return true;
    } catch (e) {
      report(e instanceof Error ? e.message : 'This selection is not valid for the base.');
      return false;
    }
  }

  function view(type: Affix, reveal = false) {
    selectSide(type); search(''); list.current?.scrollTo(0, 0);
    if (reveal && !list.current?.offsetWidth) toggleList(true);
    else root.current?.querySelector<HTMLInputElement>('.ep-search input')?.focus();
  }

  function add(mod: ModRecord) {
    if (!change({ ...draft, modifiers: [...draft.modifiers, presetRoll(mod, 'midpoint')] })) return;
    pendingFocus.current = mod.id;
    toggleList(false);
    search('');
    list.current?.scrollTo(0, 0);
  }

  function numberInput(key: string, label: string, min: number, max: number, value: number,
    commit: (value: number) => boolean, slider: boolean, percent = false) {
    const scale = percent ? 100 : 1;
    const set = (text: string) => {
      const next = { ...invalid };
      const scaled = Number(text) * scale;
      const raw = Math.round(scaled);
      if (!text || !Number.isSafeInteger(raw) || Math.abs(raw - scaled) > 1e-7 ||
        raw < min || raw > max || !commit(raw)) next[key] = text;
      else delete next[key];
      mark(next);
    };
    return <>
      {slider && <><span>{min / scale}{percent && '%'}</span>
        <input aria-label={label + ' slider'} type="range" min={min / scale} max={max / scale} step={1 / scale} value={value / scale}
          onChange={e => set(e.target.value)}/><span>{max / scale}{percent && '%'}</span></>}
      <Input aria-label={label} type="number" step={1 / scale} min={min / scale} max={max / scale}
        value={invalid[key] ?? value / scale}
        aria-invalid={key in invalid} onChange={e => set(e.target.value)}/>
    </>;
  }

  function rolls(field: 'modifiers' | 'implicitRolls', index: number, label: string) {
    const roll = draft[field]![index];
    const line = field === 'modifiers' ? engine.byId.get(roll.id)! : implicits[index];
    const variables = line.stats.filter(stat => stat.min !== stat.max);
    return variables.map((stat, i) => {
      const min = Math.min(stat.min!, stat.max!);
      const max = Math.max(stat.min!, stat.max!);
      const percent = !!percentRoll(line.text ?? '', line.stats, roll.values[stat.id]);
      const name = label + (variables.length > 1 ? ' · value ' + (i + 1) : '');
      return <div className="ep-range" key={stat.id}>
        {variables.length > 1 && <small>Value {i + 1}</small>}
        {numberInput(roll.id + ':' + stat.id, name, min, max, roll.values[stat.id],
          value => change(updateValue(draft, field, index, stat.id, value)), true, percent)}
      </div>;
    });
  }

  function modifier(index: number) {
    const roll = draft.modifiers[index];
    const line = engine.byId.get(roll.id)!;
    const tiers = rollTiers(engine, item, line);
    const text = readableMechanicText(instance.explicit[index].text);
    const description = rangeText(line);
    const tier = tierLabel(engine, line);
    return <div key={roll.id} data-mod={roll.id} className="ep-mod" tabIndex={-1}>
      <div className="ep-mod-title">
        <strong>{text}</strong>
        <div className="ep-tier" title="T1 is highest. Unpublished tiers are ranked by item level.">
          {tiers.length === 1 ? <small>{tier}</small> :
            <SpringSelect value={line.id} disabled={invalidInput} aria-label={'Tier for ' + description}
              onChange={event => {
                const next = tiers.find(mod => mod.id === event.target.value);
                if (next) change({ ...draft, modifiers: draft.modifiers.map((row, i) => i === index
                  ? presetRoll(next, 'midpoint') : row) });
              }}>
              {tiers.map(mod => <option key={mod.id} value={mod.id}
                data-description={tierLabel(engine, mod) + ' · ' + rangeSummary(mod)}
                data-meta={' · iLvl ' + modifierLevel(engine, mod)}>{tierLabel(engine, mod)}</option>)}
            </SpringSelect>}
        </div>
        <button type="button" aria-label={'Remove ' + description} title="Remove modifier"
          onClick={() => {
            if (change({ ...draft, modifiers: draft.modifiers.filter((_, i) => i !== index) }))
              mark(Object.fromEntries(Object.entries(invalid).filter(([key]) => !key.startsWith(roll.id + ':'))));
          }}><CloseIcon size={17}/></button>
      </div>
      {rolls('modifiers', index, description)}
    </div>;
  }

  return <div className="ep-split ep-design" ref={root} data-detail={!showList}>
    <section className="ep-index" aria-label="Available modifiers">
      <div className="ep-controls">
        <div className="ep-list-head">
          <button type="button" className="ep-bases" onClick={back}><ArrowLeft size={15}/> Base items</button>
          <button type="button" className="ep-return" onClick={() => toggleList(false)}>
            <ArrowLeft size={15}/> My item</button>
          <h3>Modifiers</h3>
        </div>
        <div className="ep-sources" role="group" aria-label="Affix type">
          {sides.map(type => <button type="button" key={type} aria-pressed={side === type}
            onClick={() => view(type)}>{names[type]} <span>{count(type)}/{capacity(type)}</span>
          </button>)}
        </div>
        <PickerSearch label="Search modifiers" placeholder="Life, fire resistance, armour…"
          text={query} update={value => { search(value); list.current?.scrollTo(0, 0); }}/>
      </div>
      <div className="ep-rows" ref={list}>
        {allowed.map(({ key, tiers }) => {
          const first = tiers[0];
          return <button type="button" key={key} className="ep-family" disabled={invalidInput}
            onClick={() => add(first)}>
            <span><strong>{rangeText(first)}</strong>
              <small>{tiers.length} {tiers.length === 1 ? 'tier' : 'tiers'} · {first.name || 'Item level ' + modifierLevel(engine, first)}</small>
            </span><Plus size={17}/>
          </button>;
        })}
        {!allowed.length && <div className="ep-empty">{full ? 'All ' + side + ' slots are filled.' :
          query ? 'No available modifiers match this search.' : 'No more modifiers at this item level.'}
          {otherMatches.length ? <Button variant="outline" onClick={() => selectSide(otherSide)}>
            See {otherMatches.length} matching {otherSide === 'prefix' ? 'prefixes' : 'suffixes'}</Button> :
            query && !full ? <Button variant="outline" onClick={() => search('')}>Clear search</Button> :
            <Button variant="outline" onClick={() => view(otherSide)}>
              Browse {side === 'prefix' ? 'suffixes' : 'prefixes'}</Button>}
        </div>}
      </div>
    </section>
    <section className="ep-inspect" aria-label="Custom item" ref={preview} tabIndex={-1}>
      <button type="button" className="ep-back" onClick={back}><ArrowLeft size={16}/> Base items</button>
      <div className="ep-scroll">
        <div className="ep-custom-head">
          <Artwork name={base.name} kind="item" src={base.icon}/>
          <div><span className="ep-kicker">Custom {draft.rarity}</span>
            <h3>{base.name}</h3>
            {required && <small>Requires {required}</small>}
          </div>
        </div>
        <div className="ep-settings">
          <label>Item name<Input aria-label="Item name" placeholder={instance.rarity + ' ' + base.name}
            maxLength={128} value={draft.displayName ?? ''} onChange={e => {
              const name = e.target.value;
              change({ ...draft, displayName: name.trim() ? name : undefined });
            }}/></label>
          <label>Rarity<SpringSelect value={draft.rarity} aria-label="Rarity" disabled={invalidInput}
            onChange={e => change({ ...draft, rarity: e.target.value === 'rare' ? 'rare' : 'magic' })}>
            <option value="rare">Rare</option>
            <option value="magic" disabled={sides.some(type => count(type) > affixLimit({ ...item, rarity: 'magic' }, type))}>
              Magic</option>
          </SpringSelect></label>
          <label title={'Minimum level for this base and these tiers is ' + minLevel}>Item level
            {numberInput('level', 'Item level', minLevel, 100, draft.itemLevel,
              itemLevel => change({ ...draft, itemLevel }), false)}
          </label>
        </div>
        <div className="ep-presets">
          <span>Set all rolls</span>
          {presets.map((mode, i) => <button type="button" key={mode} disabled={invalidInput}
            onClick={() => change(rollPreset(draft, engine, item, mode))}>
            {['Min', 'Mid', 'Max'][i]}</button>)}
        </div>
        {instance.implicit.length > 0 && <div className="ep-group">
          <h4>Implicit</h4>
          {instance.implicit.map((line, i) => <div key={line.id} className="ep-mod">
            <strong>{readableMechanicText(line.text)}</strong>
            {rolls('implicitRolls', i, 'Implicit ' + implicits[i].text)}
          </div>)}
        </div>}
        {sides.map(type => <div className="ep-group" key={type} data-side={type}>
          <h4>{names[type]} <span>{count(type)}/{capacity(type)}</span></h4>
          {draft.modifiers.map((roll, i) => engine.byId.get(roll.id)?.affixType === type && modifier(i))}
          {count(type) < capacity(type) && <button type="button" className="ep-add" disabled={invalidInput}
            onClick={() => view(type, true)}><Plus size={16}/> Add {type}<ChevronRight size={14}/></button>}
        </div>)}
      </div>
      {footer(instance, 'level' in invalid ? 'Choose an item level from ' + minLevel + ' to 100 for these tiers.'
        : invalidInput ? 'Enter a valid value within the shown roll range.' : error)}
    </section>
  </div>;
}
