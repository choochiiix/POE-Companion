import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  ArrowLeft, ArrowRight, CircleAlert, Droplet, Flame, Snowflake, Zap, Skull,
} from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { useCharacterEvaluation } from '../Calculations';
import { fmt } from '../Comparison';
import { offhandIssue } from '../decisions/compare';
import { EquipmentCard } from '../EquipmentCard';
import { CaptureItem } from '../ItemWorkspace';
import { isRecord, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { itemProperties, itemRequirements } from '../item-card-model';
import type { Build } from '../platform';
import { focusSection } from '../tools';
import { GearSwap } from './GearSwap';
import { requirementMessages } from './requirements';
import type { gearBoardRows } from './model';
import { gearSources, type GearStat, type GearSourceResult } from './sources';
import { modifierLines } from './swap-model';
import './gear-board.css';

type Board = ReturnType<typeof gearBoardRows>;
type Row = Board['rows'][number];
type Sheet = ReturnType<typeof useCharacterEvaluation>;
type Props = {
  active: boolean;
  build: Build;
  sheet: Sheet;
  board: Board;
  onPick: (slot: Poe2EquipmentSlot) => void;
  onRemove: (slot: Poe2EquipmentSlot) => void;
};
const elements = ['fire', 'cold', 'lightning', 'chaos'] as const;
const displayed = ['life', 'fire', 'cold', 'lightning'] as const;
const icons = { life: Droplet, fire: Flame, cold: Snowflake, lightning: Zap, chaos: Skull };
const labels = { life: 'Life', fire: 'Fire', cold: 'Cold', lightning: 'Lightning', chaos: 'Chaos' };
const statName = (key: GearStat) => key === 'life' ? 'Flat maximum Life' : labels[key] + ' resistance';
const nameOf = (item: Poe2ItemRecord) => String(item.name || item.baseType || 'Unnamed item');
const signed = (key: GearStat, value: number | null) => value === null ? '—' :
  (value > 0 ? '+' : '') + fmt(value) + (key === 'life' ? '' : '%');
const percent = (value?: number) => value == null ? '—' : fmt(value) + '%';

function warning(row: Row, sheet: Sheet) {
  if (!row.item) return;
  if (!row.available) return 'Inactive · Allocate Unfurled Finger to use Ring 3.';
  if (sheet.loading) return;
  const check = sheet.evaluated?.result.requirements.find(entry => entry.sourceId === row.sourceId);
  if (!check) return 'Item requirements could not be verified.';
  return requirementMessages(check).join(' ') || undefined;
}

// The adapter numbers simple line rolls after filtering local and structured effects.
// Only tint a band when every position maps unambiguously to a source modifier.
function rollTones(row: Row, sheet: Sheet, lines: ReturnType<typeof modifierLines>) {
  const mods = sheet.evaluated?.input.sources.find(source => source.id === row.sourceId)?.modifiers;
  const tones = new Map<number, GearStat>();
  if (!mods) return tones;
  for (const band of ['Implicit', 'Explicit']) {
    const indices = lines.flatMap((line, index) => line.band === band ? [index] : []);
    const prefix = row.sourceId + ':' + band.toLowerCase() + ':line:';
    const mapped = indices.map((_, i) => mods.filter(mod => mod.id === prefix + i || mod.id.startsWith(prefix + i + ':')));
    if (mapped.some(list => list.length !== 1)) continue;
    mapped.forEach(([mod], i) => {
      const key = (['life', ...elements] as const).find(key => mod.stat === (key === 'life' ? key : key + 'Resistance'));
      if (key) tones.set(indices[i], key);
    });
  }
  return tones;
}

function Inspection({ row, sheet, onTrace, bonus }: {
  row: Row; sheet: Sheet; onTrace: (key: GearStat) => void; bonus?: GearStat;
}) {
  const item = row.item!;
  const name = nameOf(item);
  const base = String(item.baseType || '');
  const requires = itemRequirements(item.requirements ?? {});
  const props = itemProperties(isRecord(item.baseStats) ? item.baseStats : {});
  const lines = modifierLines(item);
  const tones = rollTones(row, sheet, lines);
  const sockets = Array.isArray(item.sockets) ? item.sockets : [];
  const issues = Array.isArray(item.unresolvedLines) ? item.unresolvedLines : [];
  const problem = warning(row, sheet);
  const source = sheet.evaluated?.input.sources.find(source => source.id === row.sourceId);
  const unresolved = [...(source?.unsupported ?? []), ...(source?.unsupportedIssues?.map(issue => issue.effect) ?? [])];
  return <>
    <div className="gear-kicker"><span>{row.label}</span><span>{String(item.rarity || 'Unknown rarity')}</span></div>
    <div className="gear-title" data-item-rarity={String(item.rarity)}>
      <Artwork name={name} src={row.icon} kind="item"/>
      <div><h3>{name}</h3>{base && base !== name && <p>{base}</p>}</div>
    </div>
    <p className="gear-meta">{[
      typeof item.itemLevel === 'number' && 'Item level ' + item.itemLevel,
      typeof item.quality === 'number' && 'Quality ' + percent(item.quality),
      requires && 'Requires ' + requires,
    ].filter(Boolean).join(' · ')}</p>
    {problem && <p className="gear-warning">{problem}</p>}
    {issues.length > 0 && <p className="gear-warning">Unverified · {issues.map(String).join(' · ')}</p>}
    {!!unresolved.length && <details className="gear-warning">
      <summary>{unresolved.length} unverified {unresolved.length === 1 ? 'effect' : 'effects'}</summary>
      {unresolved.map((issue, i) => <p key={i}>{issue}</p>)}
    </details>}
    <div className="gear-rule" aria-hidden="true"><i/></div>
    {props.length > 0 && <p className="gear-meta">{props.map(p => p.label + ' ' + p.value).join(' · ')}</p>}
    <div className="gear-rolls">
      {lines.map(({ band, text }, i) => <div key={i} data-stat={tones.get(i)}>
        {lines[i - 1]?.band !== band && <small>{band}</small>}
        {text}
      </div>)}
      {sockets.length > 0 && <small>Sockets</small>}
      {sockets.map((socket, i) => <div key={i}>{isRecord(socket)
        ? [socket.name ?? 'Unknown socket', ...(Array.isArray(socket.effects) ? socket.effects : [])].map(String).join(' · ')
        : 'Empty socket'}</div>)}
      {!lines.length && !sockets.length && <p className="gear-meta">No recorded modifiers</p>}
    </div>
    {bonus && <button type="button" className="gear-link" data-stat={bonus}
      onClick={() => onTrace(bonus)}>Trace {statName(bonus)} <ArrowRight size={15}/></button>}
  </>;
}

function Trace({ stat, trace, board, inspect }: {
  stat: GearStat; trace: GearSourceResult; board: Board; inspect: (slot: Poe2EquipmentSlot) => void;
}) {
  return <>
    <div className="gear-kicker">Equipment sources</div>
    <div className="gear-source-total">{signed(stat, trace.total)}</div>
    <h3>{statName(stat)}</h3>
    <p className="gear-meta">{stat === 'life' ? 'Direct rolls only. Strength, level and Life multipliers affect your character total.' :
      'Direct rolls before passives, scaling, ' + (stat === 'chaos' ? '' : 'campaign penalties ') + 'and caps.'}</p>
    {trace.issues.length > 0 && <details className="gear-warning">
      <summary>{trace.total === null ? 'Amount unknown' : 'Confirmed subtotal only'} · Review evidence</summary>
      {trace.issues.map((issue, i) => <p key={i}>{issue}</p>)}
    </details>}
    {trace.total === 0 && !trace.sources.length && !trace.issues.length &&
      <p>No equipped item supplies this bonus.</p>}
    {trace.sources.map(({ slot, amount }) => {
      const row = board.rows.find(row => row.key === slot)!;
      const name = nameOf(row.item!);
      return <button key={slot} type="button" className="gear-source" onClick={() => inspect(slot)}>
        <Artwork name={name} src={row.icon} kind="item"/>
        <span>{name}<small>{row.label}</small></span>
        <strong>{signed(stat, amount)}</strong><ArrowRight size={14}/>
      </button>;
    })}
    {trace.notes.length > 0 && <details className="gear-notes">
      <summary>Other effects</summary>
      {trace.notes.map(note => <p key={note}>{note}</p>)}
    </details>}
  </>;
}

const pools = [
  ['life', 'Life'], ['mana', 'Mana'], ['spirit', 'Spirit'],
  ['energyShield', 'Energy Shield'], ['armour', 'Armour'], ['evasion', 'Evasion'],
] as const;

function Totals({ sheet, trace, selected }: {
  sheet: Sheet; trace: (key: GearStat) => void; selected?: GearStat;
}) {
  const result = sheet.evaluated?.result;
  function status(id: string) {
    if (sheet.loading) return;
    const validity = result?.validity[id];
    if (validity?.status !== 'verified' || sheet.sourceIssues.length)
      return <small>{validity?.status === 'verified' ? 'Partial' : validity?.status ?? 'Unavailable'}</small>;
  }
  return <aside className="gear-totals" aria-label="Character totals">
    <h3>Character totals</h3>
    <dl>{pools.map(([key, label]) => <div key={key}>
      <dt>{label}</dt><dd>{fmt(result?.resources[key].value)}{status('resources.' + key)}</dd>
    </div>)}</dl>
    <h4>Resistances</h4>
    <div className="gear-res-row"><span/><span>Effective</span><span>Uncapped</span><span>Cap</span></div>
    {elements.map(key => {
      const value = result?.resistances[key];
      const Icon = icons[key];
      return <button key={key} type="button" className="gear-res-row" data-stat={key}
        aria-label={'Trace ' + labels[key] + ' resistance from gear · effective ' + percent(value?.effective) +
          ', uncapped ' + percent(value?.uncapped) + ', cap ' + percent(value?.maximum)}
        onClick={() => trace(key)} aria-pressed={selected === key}>
        <span><Icon size={14}/>{labels[key]}</span>
        <strong>{percent(value?.effective)}</strong>
        <span>{percent(value?.uncapped)}</span><span>{percent(value?.maximum)}</span>
        {status('resistances.' + key)}
      </button>;
    })}
    <p className="gear-meta">Elemental campaign penalty {percent(sheet.evaluated?.input.resistancePenalty)}</p>
    <button type="button" className="gear-link" onClick={() => focusSection('.poe2-calculations')}>
      Full calculations <ArrowRight size={15}/>
    </button>
  </aside>;
}

export function GearBoard({ active, build, board, sheet, onPick, onRemove }: Props) {
  const [slot, select] = useState<Poe2EquipmentSlot>();
  const [stat, setStat] = useState<GearStat>();
  const [dialog, show] = useState<'compare' | 'card'>();
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    show(undefined);
    setStat(undefined);
  }, [active, build]);
  function openDialog(type: 'card' | 'compare') {
    trigger.current = document.activeElement as HTMLElement;
    show(type);
  }
  const inspector = useRef<HTMLElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const id = useId();
  const row = board.rows.find(r => r.key === slot && r.item) ??
    board.rows.find(r => r.key === 'ring-two' && r.item) ?? board.rows.find(r => r.available && r.item) ??
    board.rows.find(r => r.item);
  const item = row?.item;
  const name = item ? nameOf(item) : '';
  const evidence = useMemo(() => gearSources(board, sheet.evaluated, sheet.sourceIssues), [board, sheet.evaluated, sheet.sourceIssues]);
  const trace = stat ? evidence[stat] : undefined;
  const bonus = (['cold', 'life', 'fire', 'lightning', 'chaos'] as const).find(key =>
    evidence[key].sources.some(source => source.slot === row?.key));
  const canChoose = Boolean(sheet.data?.items);
  const focusSlot = (key?: Poe2EquipmentSlot) =>
    root.current?.querySelector<HTMLButtonElement>('[data-slot-id="' + key + '"]')?.focus({ preventScroll: true });

  const handProblem = offhandIssue(board.rows.find(r => r.key === 'main-hand')?.item ?? null,
    board.rows.find(r => r.key === 'off-hand')?.item ?? null);

  function reveal() {
    requestAnimationFrame(() => {
      const panel = inspector.current;
      if (!panel) return;
      panel.scrollTop = 0;
      const rect = panel.getBoundingClientRect();
      const stage = root.current?.querySelector('.gear-board-stage')?.getBoundingClientRect();
      if (stage && rect.top > stage.bottom && rect.top > window.innerHeight - 150)
        panel.scrollIntoView({ block: 'nearest' });
    });
  }
  function inspect(key: Poe2EquipmentSlot) {
    select(key);
    setStat(undefined);
    focusSlot(key);
    reveal();
  }
  function back() {
    setStat(undefined);
    const trigger = previous.current;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else focusSlot(row?.key);
    if (inspector.current) inspector.current.scrollTop = 0;
    if (trigger?.isConnected) trigger.scrollIntoView({ block: 'nearest' });
  }
  function toggle(key: GearStat) {
    if (stat === key) return back();
    if (!stat) previous.current = document.activeElement as HTMLElement;
    setStat(key);
    if (inspector.current?.contains(document.activeElement))
      root.current?.querySelector<HTMLButtonElement>('.gear-stat[data-stat="' + key + '"]')?.focus({ preventScroll: true });
    reveal();
  }

  return <section className="gear-board" ref={root} aria-label="Equipment inspection"
    onKeyDown={event => {
      if (event.key === 'Escape' && stat && !event.defaultPrevented &&
        root.current?.contains(event.target as Node)) {
        event.stopPropagation();
        back();
      }
    }}>
    <div className="gear-inventory" data-stat={stat}>
      <div className="gear-board-stage" role="group" aria-label={'Equipped items · active weapon set ' + board.set}>
        <svg className="gear-inlay" aria-hidden="true" viewBox="0 0 600 500" fill="none">
          <path d="M124 34h65l23-23m176 0 23 23h65M104 359v78l-38 38m430-116v78l38 38M221 460h50l29 29 29-29h50M291 459l9-9 9 9-9 9z"/>
          <path d="M174 308v18l28 24h16M426 308v18l-28 24h-16M219 124l-24 22h-44M381 124l24 22h44"/>
        </svg>
        {board.rows.map(r => {
          const occupant = r.item ? nameOf(r.item) : '';
          const amount = trace?.sources.find(entry => entry.slot === r.key)?.amount;
          const issue = r.key === 'off-hand' && handProblem || warning(r, sheet);
          const action = r.item ? 'Inspect ' + occupant + ' (' + r.label + ')' : 'Choose item for ' + r.label;
          return <button type="button" key={r.key} className="gear-board-slot" data-slot-id={r.key}
            aria-controls={id} aria-pressed={r.item ? !stat && row?.key === r.key : undefined}
            data-filled={!!r.item} data-active={r.available} data-source={amount !== undefined}
            disabled={!r.item && !canChoose}
            aria-label={action + (r.available ? '' : ' · inactive') + (stat && amount !== undefined ? ' · ' + signed(stat, amount) : '')}
            aria-description={issue || (r.item ? 'Equipped' : 'Empty slot')} title={issue || action}
            onClick={() => {
              if (r.item) inspect(r.key);
              else { select(r.key); onPick(r.key); }
            }}>
            {r.icon || r.item ? <Artwork src={r.icon} name={occupant || r.label} kind="item"/> : null}
            {r.item && r.available && r.key.startsWith('ring-') && <span className="gear-slot-name">{r.label}</span>}
            {!r.item && <span className="gear-placeholder">{r.label}</span>}
            {issue && <CircleAlert className="gear-problem" size={16}/>}
            {!r.available && <span className="gear-placeholder">Inactive</span>}
            {stat && amount !== undefined && <b>{signed(stat, amount)}</b>}
          </button>;
        })}
      </div>
      {handProblem && <p className="gear-warning">{handProblem}</p>}
      <div className="gear-tally">Bonuses from gear</div>
      <div className="gear-stats">
        {displayed.map(key => {
          const Icon = icons[key];
          const value = evidence[key];
          return <button key={key} type="button" className="gear-stat" data-stat={key}
            aria-controls={id} aria-pressed={stat === key} onClick={() => toggle(key)}>
            <span><Icon size={15}/>{labels[key]}</span>
            <strong>{signed(key, value.total)}</strong>
            {!!value.issues.length && !sheet.loading && <small>{value.total === null ? 'Unknown' : 'Partial'}</small>}
          </button>;
        })}
      </div>
    </div>
    <div className="gear-inspection" data-stat={stat}>
      <section ref={inspector} className="gear-board-inspector" id={id} tabIndex={0}
        aria-label={stat ? statName(stat) + ' sources' : 'Selected equipment'}>
        {stat && trace ? <Trace stat={stat} trace={trace} board={board} inspect={inspect}/> :
          item && row ? <Inspection row={row} sheet={sheet} bonus={bonus} onTrace={toggle}/> :
            <div className="gear-empty">
              <h3>Choose your first item</h3>
              <p>Select an empty slot to browse compatible gear. Use Paste item to compare a drop with your build.</p>
              <Button disabled={!canChoose} onClick={() => onPick('main-hand')}>Choose a weapon</Button>
            </div>}
      </section>
      <div className="sr-only" role="status">{stat && trace
        ? statName(stat) + ' from gear, ' + (trace.total === null ? 'unknown' : signed(stat, trace.total) +
          (trace.issues.length ? ' confirmed' : '')) + ', ' + trace.sources.length + ' sources.'
        : row ? row.label + ', ' + name : ''}</div>
      {stat ? <button type="button" className="gear-link gear-back" onClick={back}>
        <ArrowLeft size={15}/> Back to {name || 'equipment'}
      </button> : item && row ? <footer>
        {row.available && <Button disabled={!canChoose} onClick={() => onPick(row.key)}>Change item</Button>}
        {row.available && <Button variant="outline" onClick={() => openDialog('compare')}>Compare</Button>}
        <Button variant="ghost" onClick={() => openDialog('card')} title="Full item card, save to Vault or remove">Card &amp; actions</Button>
      </footer> : null}
    </div>
    <Totals sheet={sheet} trace={toggle} selected={stat}/>
    {item && row && <Dialog open={!!dialog && active} onOpenChange={open => { if (!open) show(undefined); }}>
      <DialogContent className={'gear-dialog gear-dialog-' + dialog} onCloseAutoFocus={event => {
        event.preventDefault();
        if (trigger.current?.isConnected) trigger.current.focus();
        else focusSlot(row.key);
      }}>
        <DialogTitle>{dialog === 'compare' ? 'Compare ' + row.label : name}</DialogTitle>
        <DialogDescription>{row.label} · Set {board.set} · {dialog === 'compare' ?
          'Compare a saved copy or paste a new item.' : 'Equipped item and actions'}</DialogDescription>
        {dialog === 'compare' ? <GearSwap key={row.key} build={build} slot={row.key} label={row.label} onNavigate={() => show(undefined)}/> :
          <><EquipmentCard item={item} source="Equipped"/>
            {canChoose && <CaptureItem source="equipped" item={item}/>}
            <Button variant="ghost" onClick={() => { show(undefined); onRemove(row.key); focusSlot(row.key); }}>
              Remove {row.label}
            </Button>
          </>}
      </DialogContent>
    </Dialog>}
  </section>;
}
