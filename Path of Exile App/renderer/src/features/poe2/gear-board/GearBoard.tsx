import { weaponProfile } from '../calculations-adapter';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  ArrowLeft, ArrowRight, CircleAlert, Droplet, Flame, Snowflake, Zap, Skull, Heart, Shield, Layers, Sparkles, Leaf,
} from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { useCharacterEvaluation } from '../Calculations';
import { fmt } from '../Comparison';
import { BlockerList, MetricEvidence } from '../MetricEvidence';
import type { Blocker } from '../metric-evidence';
import { campaignActs, campaignRewards } from '../campaign/campaign-planner';
import { offhandIssue } from '../decisions/compare';
import { EquipmentCard } from '../EquipmentCard';
import { CaptureItem } from '../ItemWorkspace';
import { isRecord, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { itemProperties, itemRequirements } from '../item-card-model';
import type { Build } from '../platform';
import { focusSection, openTool } from '../tools';
import { ImportedRollEditor } from './ImportedRollEditor';
import type { ItemCatalogData } from '../items-types';
import { GearSwap } from './GearSwap';
import { requirementMessages, requirementSummary } from './requirements';
import { resistanceMeters, type gearBoardRows } from './model';
import { gearSources, type GearStat, type GearSourceResult } from './sources';
import { ModifierTable } from './ModifierTable';
import { displayRoll, distinguishingRolls, inspectionLines, modifierLines } from './swap-model';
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
  onRoll: (slot: Poe2EquipmentSlot, item: Poe2ItemRecord) => void;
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
  return requirementSummary(check);
}

function unverifiedEffects(row: Row, sheet: Sheet) {
  if (!row.available || !row.item || sheet.loading) return [];
  const source = sheet.evaluated?.input.sources.find(source => source.id === row.sourceId);
  if (source?.kind !== 'equipment') return ['No verified equipment source.'];
  return [...(source.unsupported ?? []), ...(source.unsupportedIssues?.map(issue => issue.effect) ?? [])];
}

function verifiedRings(board: Board, sheet: Sheet) {
  if (sheet.loading || sheet.sourceIssues.length || !sheet.evaluated) return [];
  return board.rows.filter(r => r.key.startsWith('ring-') && r.available && r.item &&
    !warning(r, sheet) && !unverifiedEffects(r, sheet).length &&
    !(Array.isArray(r.item.unresolvedLines) && r.item.unresolvedLines.length));
}

// Keep the slot number visible even when the name or roll won't fit in the player's font.
function RingCaption({ slot, name, detail, stat }: {
  slot: string; name: string; detail?: string; stat?: GearStat;
}) {
  const caption = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const gap = caption.current!;
    const lines = gap.querySelectorAll<HTMLElement>('[data-caption]');
    const observer = new ResizeObserver(() => {
      const width = gap.getBoundingClientRect().width;
      for (const line of lines) line.dataset.fits = String(line.getBoundingClientRect().width <= width);
    });
    lines.forEach(line => observer.observe(line));
    observer.observe(gap);
    return () => observer.disconnect();
  }, []);
  return <span ref={caption} className="gear-slot-name" aria-hidden="true">
    <span className="gear-ring-label"><span data-caption="name">{name}</span>{slot}</span>
    <span data-caption="roll" data-stat={stat}>{detail}</span>
  </span>;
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

function Inspection({ row, rings, sheet, onTrace, inspect, bonuses }: {
  row: Row; rings: Row[]; sheet: Sheet; onTrace: (key: GearStat) => void;
  inspect: (slot: Poe2EquipmentSlot) => void; bonuses: GearStat[];
}) {
  const item = row.item!;
  const name = nameOf(item);
  const base = String(item.baseType || '');
  const input = sheet.evaluated?.input;
  const equipped = input?.equipment?.find(entry => entry.sourceId === row.sourceId);
  const requires = itemRequirements(equipped?.requiredAttributes
    ? { level: equipped.requiredLevel, ...equipped.requiredAttributes } : item.requirements ?? {});
  const stats: Record<string, unknown> = isRecord(item.baseStats) ? { ...item.baseStats } : {};
  const source = input?.sources.find(entry => entry.id === row.sourceId);
  for (const mod of source?.modifiers ?? []) {
    if (mod.id !== row.sourceId + ':resolved:' + mod.stat) continue;
    if (mod.stat === 'energyShield') stats.energy_shield = mod.value;
    else if (mod.stat === 'armour' || mod.stat === 'evasion') stats[mod.stat] = mod.value;
  }
  const weapon = equipped?.weapon && sheet.data && Array.isArray(item.rawExplicitRolls) &&
    item.qualityType === "Blacksmith's Whetstone" ? weaponProfile(item, sheet.data) : undefined;
  if (weapon?.damage?.physical) {
    stats.physical_damage_min = weapon.damage.physical.min;
    stats.physical_damage_max = weapon.damage.physical.max;
  }
  if (weapon?.baseCritChance !== undefined) stats.critical_strike_chance = weapon.baseCritChance * 100;
  if (weapon?.baseTime !== undefined) stats.attack_time = weapon.baseTime * 1000;
  const props = itemProperties(stats);
  if (weapon?.weaponBaseAccuracy) props.push({ label: 'Accuracy Rating', value: String(weapon.weaponBaseAccuracy) });
  const lines = inspectionLines(item);
  const reference = isRecord(item.pobReference) ? item.pobReference : undefined;
  const tones = reference ? new Map<number, GearStat>() : rollTones(row, sheet, lines);
  const sockets = Array.isArray(item.sockets) ? item.sockets : [];
  const issues = Array.isArray(item.unresolvedLines) ? item.unresolvedLines : [];
  const problem = warning(row, sheet);
  const check = sheet.evaluated?.result.requirements.find(entry => entry.sourceId === row.sourceId);
  const unresolved = unverifiedEffects(row, sheet);
  return <>
    <div className="gear-title" data-item-rarity={String(item.rarity)}>
      <div>
        <p className="gear-meta">
          <span className="gear-equipped">{row.available ? 'Equipped' : 'Inactive'} · {row.label}</span>
          {' · '}{String(item.rarity || 'Unknown rarity')}
        </p>
        <h3>{name}</h3>
        {base && base !== name && <p>{base}</p>}
        <p className="gear-meta">{[
          typeof item.itemLevel === 'number' && 'Item level ' + item.itemLevel,
          typeof item.quality === 'number' && 'Quality ' + percent(item.quality),
        ].filter(Boolean).join(' · ')}</p>
      </div>
      <Artwork name={name} src={row.icon} kind="item"/>
    </div>
    {requires && <p className="gear-meta">Requires {requires}</p>}
    {reference && base === 'Fists of Stone' && <p className="gear-meta">
      Transformed gloves. Equip the original gloves to compare their untransformed rolls.
      {source?.modifiers.some(mod => mod.id.includes(':socket:') && mod.skillKind === 'attack') &&
        ' The physical rune applies to attacks. Its bonded effect is inactive.'}
      {input?.sources.some(entry => entry.id === 'passive:39595:hand-wraps') &&
        ' Global Evasion and Energy Shield multipliers are active.'}
    </p>}
    {problem && <p className="gear-warning">{problem}</p>}
    {check && check.status !== 'met' && check.reasons.length > 0 && <details className="gear-warning">
      <summary>Requirement details</summary>
      {requirementMessages(check).map((message, i) => <p key={i}>{message}</p>)}
    </details>}
    {props.length > 0 && <p className="gear-meta">{props.map(p => p.label + ' ' + p.value).join(' · ')}</p>}
    {rings.length > 1 && rings.includes(row) && !reference ? <ModifierTable slots={rings} active={row.key} onSelect={inspect}/> :
      <div className="gear-rolls">
        {reference && <p className="gear-meta">Imported rolls · some effects may be unverified</p>}
        {lines.map((line, i) => {
          const { band, label, value } = displayRoll(line);
          return <div key={i} data-stat={tones.get(i)} title={line.text}>
            {lines[i - 1]?.band !== band && <small>{band} modifiers</small>}
            <span>{label}</span>
            {value !== 'Present' && <strong>{value}</strong>}
          </div>;
        })}
        {!lines.length && !sockets.length && <p className="gear-meta">No recorded modifiers</p>}
      </div>}
    {sockets.length > 0 && <div className="gear-rolls">
      <small>Sockets</small>
      {sockets.map((socket, i) => <div key={i}>{isRecord(socket)
        ? [socket.name ?? 'Unknown socket', ...(Array.isArray(socket.effects) ? socket.effects : [])].map(String).join(' · ')
        : 'Empty socket'}</div>)}
    </div>}
    {Array.isArray(reference?.families) && reference.families.length > 0 && <details>
      <summary>Affix tiers and ranges</summary>
      <p className="gear-meta">T1 is highest. Unpublished tiers use the full eligible family on this base.</p>
      {reference.families.filter(isRecord).map((roll, i) => <div key={i}>
        <strong>{[roll.side, roll.tier].filter(Boolean).map(String).join(' ')}</strong>
        <p>{String(roll.text)}</p>
        {typeof roll.range === 'string' && roll.range !== roll.text && <p className="gear-meta">{roll.range}</p>}
      </div>)}
    </details>}
    {(issues.length > 0 || unresolved.length > 0 || reference) && <details className="gear-warning">
      <summary>Import and effect details</summary>
      {issues.length > 0 && <p>Some imported lines could not be verified.</p>}
      {unresolved.map((issue, i) => <p key={'effect-' + i}>{issue}</p>)}
      {issues.map((issue, i) => <p key={'line-' + i}>{String(issue)}</p>)}
      {reference && <details><summary>Technical source</summary>
        <pre className="gear-technical">{typeof reference.raw === 'string' ? reference.raw : JSON.stringify(reference, null, 2)}</pre>
      </details>}
    </details>}
    {bonuses.length > 0 && <div className="gear-traces">
      <span>Trace bonuses</span>
      {bonuses.map(key => <button key={key} type="button" data-stat={key}
        aria-label={'Trace ' + statName(key)} onClick={() => onTrace(key)}>
        {labels[key]} <ArrowRight size={14}/>
      </button>)}
    </div>}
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
        <span>{name}<small>Equipped · {row.label}</small></span>
        <strong>{signed(stat, amount)}</strong><ArrowRight size={14}/>
      </button>;
    })}
    {trace.notes.length > 0 && <details className="gear-notes">
      <summary>Other effects</summary>
      {trace.notes.map(note => <p key={note}>{note}</p>)}
    </details>}
  </>;
}

function Bonus({ stat, value, board, row, selected, loading, inspector, onTrace }: {
  stat: GearStat; value: GearSourceResult; board: Board; row?: Row; selected: boolean;
  loading: boolean; inspector: string; onTrace: (stat: GearStat) => void;
}) {
  const Icon = icons[stat];
  const current = value.sources.find(source => source.slot === row?.key);
  const count = value.sources.length;
  const visible = value.sources.slice(0, 4);
  if (current && !visible.includes(current)) visible[visible.length - 1] = current;
  const caption = current && row ? row.label + ' ' + signed(stat, current.amount) :
    count + (count === 1 ? ' item' : ' items');
  return <button type="button" className="gear-stat" data-stat={stat}
    aria-controls={inspector} aria-pressed={selected} onClick={() => onTrace(stat)}>
    <span className="gear-stat-name"><Icon size={16}/>{labels[stat]}</span>
    <strong>{signed(stat, value.total)}</strong>
    {!loading && (value.issues.length ?
      <small>{value.total === null ? 'Unknown' : 'Partial'}</small> :
      <small data-contributes={!!current}>{caption}</small>)}
    {count > 0 && <span className="gear-contributors" aria-hidden="true">
      {visible.map(source => {
        const slot = board.rows.find(r => r.key === source.slot)!;
        return <span key={slot.key} data-current={source === current}
          title={slot.label + ' · ' + nameOf(slot.item!) + ' · ' + signed(stat, source.amount)}>
          <Artwork src={slot.icon} name={nameOf(slot.item!)} kind="item"/>
        </span>;
      })}
      {count > visible.length && <span>+{count - visible.length}</span>}
    </span>}
  </button>;
}

const pools = [
  ['life', 'Life'], ['mana', 'Mana'], ['spirit', 'Spirit'],
  ['energyShield', 'Energy Shield'], ['armour', 'Armour'], ['evasion', 'Evasion'],
] as const;

const poolIcons = { life: Heart, mana: Droplet, spirit: Sparkles, energyShield: Layers, armour: Shield, evasion: Leaf };

function PoolLimits({ blockers }: { blockers: Blocker[] }) {
  const missing = new Set(blockers.filter(row => row.id === 'campaign.unknown').map(row => row.source));
  const rewards = campaignRewards.filter(row => row.kind === 'fixed'
    ? missing.has(row.id) : missing.has(row.attribute) || missing.has(row.resistance));
  if (!rewards.length) return <BlockerList blockers={blockers}/>;
  const remaining = blockers.filter(row => row.id !== 'campaign.unknown' || !rewards.some(reward =>
    reward.kind === 'fixed' ? reward.id === row.source : reward.attribute === row.source || reward.resistance === row.source));
  return <>
    <section className="gear-pool-rewards">
      <strong>Unconfirmed campaign rewards</strong>
      <ul>{rewards.map(reward => <li key={reward.title}>
        <span>{campaignActs.find(act => act.id === reward.act)?.title}</span>{reward.title}
      </li>)}</ul>
      <button type="button" onClick={() => openTool('campaign')}>Review campaign rewards <ArrowRight size={14} aria-hidden/></button>
    </section>
    <BlockerList blockers={remaining}/>
  </>;
}

function Totals({ sheet, trace, selected }: {
  sheet: Sheet; trace: (key: GearStat) => void; selected?: GearStat;
}) {
  const [inspected, setInspected] = useState<typeof pools[number][0]>();
  const opener = useRef<HTMLButtonElement | null>(null);
  const detailId = useId();
  const pool = pools.find(([key]) => key === inspected);
  function closePool() {
    setInspected(undefined);
    opener.current?.focus();
  }
  const result = sheet.evaluated?.result;
  const meters = resistanceMeters(elements.map(key =>
    !sheet.loading && !sheet.sourceIssues.length &&
    result?.validity['resistances.' + key]?.status === 'verified'
      ? result.resistances[key] : undefined));
  const margins = meters.map(meter => meter && (meter.margin === 0 ? 'At cap' :
    fmt(Math.abs(meter.margin)) + (Math.abs(meter.margin) === 1 ? ' point ' : ' points ') +
    (meter.margin > 0 ? 'above cap' : 'below cap')));
  const selectedMargin = margins[elements.findIndex(key => key === selected)];
  function statusLabel(id: string) {
    if (sheet.loading) return;
    const validity = result?.validity[id];
    if (validity?.status !== 'verified' || sheet.sourceIssues.length)
      return validity?.status === 'verified' ? 'Partial' : validity?.status ?? 'Unavailable';
  }
  function status(id: string) {
    const label = statusLabel(id);
    return label && <small>{label}</small>;
  }
  return <aside className="gear-totals" aria-label="Character totals" onKeyDown={event => {
    if (event.key === 'Escape' && inspected && !event.defaultPrevented) {
      event.stopPropagation();
      closePool();
    }
  }}>
    <h3>Character totals</h3>
    <dl className="gear-pools">{pools.map(([key, label]) => {
      const Icon = poolIcons[key];
      const open = inspected === key;
      const metricId = 'resources.' + key;
      const amount = fmt(result?.resources[key].value);
      const warning = statusLabel(metricId);
      return <div key={key} data-pool={key}>
        <dt><button type="button" disabled={!result} aria-expanded={open}
          aria-label={'Inspect ' + label + ', ' + amount + (warning ? ', ' + warning : '')}
          aria-controls={open ? detailId : undefined}
          onClick={event => {
            opener.current = event.currentTarget;
            setInspected(open ? undefined : key);
          }}>
          <Icon size={14} aria-hidden />{label}
        </button></dt>
        <dd>{amount}{warning && <small>{warning}</small>}</dd>
      </div>;
    })}</dl>
    {pool && sheet.evaluated ? <section className="gear-pool-detail" id={detailId} key={pool[0]} aria-label={pool[1] + ' breakdown'}>
      <h4>{pool[1]} breakdown
        <button type="button" onClick={closePool}><ArrowLeft size={13} aria-hidden/> Resistances</button>
      </h4>
      <div className="gear-pool-evidence">
        {sheet.sourceIssues.map(issue => <p className="gear-source-warning" key={issue}>{issue}</p>)}
        <MetricEvidence Limits={PoolLimits} evaluation={sheet.evaluated} metricId={'resources.' + pool[0]}/>
      </div>
    </section> : <>
      <h4>Resistances
        {selectedMargin && <small className="gear-margin" data-stat={selected}>{selectedMargin}</small>}
      </h4>
      <div className="gear-resistances">
        <div className="gear-res-row"><span/><span>Effective</span><span>Uncapped</span><span>Cap</span></div>
        {elements.map((key, index) => {
          const value = result?.resistances[key];
          const meter = meters[index];
          const margin = margins[index];
          const Icon = icons[key];
          return <button key={key} type="button" className="gear-res-row" data-stat={key}
            aria-label={'Trace ' + labels[key] + ' resistance from gear · effective ' + percent(value?.effective) +
              ', uncapped ' + percent(value?.uncapped) + ', cap ' + percent(value?.maximum)}
            title={margin} aria-description={margin ?? statusLabel('resistances.' + key)}
            onClick={() => trace(key)} aria-pressed={selected === key}>
            <span><Icon size={14}/>{labels[key]}</span>
            <strong>{percent(value?.effective)}</strong>
            <span>{percent(value?.uncapped)}</span><span>{percent(value?.maximum)}</span>
            {meter && <span className="gear-meter" aria-hidden="true">
              <span className="gear-meter-total" style={meter.total}/>
              <span className="gear-meter-effective" style={meter.effective}/>
              {meter.zero !== '0%' && <i className="gear-meter-zero" style={{ left: meter.zero }}/>}
              <i className="gear-meter-cap" style={{ left: meter.cap }}/>
            </span>}
            {status('resistances.' + key)}
          </button>;
        })}
      </div>
      <p className="gear-meta">Elemental campaign penalty {percent(sheet.evaluated?.input.resistancePenalty)}</p>
    </>}
    <button type="button" className="gear-link" onClick={() => focusSection('.poe2-calculations')}>
      Full calculations <ArrowRight size={15}/>
    </button>
  </aside>;
}

export function GearBoard({ active, build, board, sheet, onPick, onRemove, onRoll }: Props) {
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
  const rings = verifiedRings(board, sheet);
  const occupiedRings = board.rows.filter(r => r.key.startsWith('ring-') && r.available && r.item);
  const hints = distinguishingRolls(occupiedRings.map(r => r.item));
  const evidence = useMemo(() => gearSources(board, sheet.evaluated, sheet.sourceIssues), [board, sheet.evaluated, sheet.sourceIssues]);
  const trace = stat ? evidence[stat] : undefined;
  const bonuses = (['life', ...elements] as const).filter(key =>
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
      const focused = panel.querySelector('button:focus-visible');
      if (focused) focused.scrollIntoView({ block: 'nearest' });
      const rect = panel.getBoundingClientRect();
      const stage = root.current?.querySelector('.gear-board-stage')?.getBoundingClientRect();
      if (stage && rect.top > stage.bottom && rect.top > window.innerHeight - 150)
        panel.scrollIntoView({ block: 'nearest' });
    });
  }
  function inspect(key: Poe2EquipmentSlot, fromTable = false) {
    select(key);
    setStat(undefined);
    if (!fromTable) focusSlot(key);
    reveal();
  }
  function back() {
    setStat(undefined);
    const trigger = previous.current;
    if (inspector.current) inspector.current.scrollTop = 0;
    // The trace links unmount with the item. Restore the matching link when it returns.
    requestAnimationFrame(() => {
      const target = trigger?.isConnected ? trigger :
        inspector.current?.querySelector<HTMLButtonElement>(
          '.gear-traces button[data-stat="' + trigger?.dataset.stat + '"]');
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest' });
      } else focusSlot(row?.key);
    });
  }
  function toggle(key: GearStat) {
    if (stat === key) return back();
    if (!stat) previous.current = document.activeElement as HTMLElement;
    setStat(key);
    if (inspector.current?.contains(document.activeElement))
      inspector.current.focus({ preventScroll: true });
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
    <div className="gear-loadout">
      <div className="gear-inventory" data-stat={stat}>
        <div className="gear-board-stage" role="group" aria-label={'Equipped items · active weapon set ' + board.set}>
          <svg className="gear-inlay" aria-hidden="true" viewBox="0 0 600 500" fill="none">
            <path d="M124 34h65l23-23m176 0 23 23h65M104 359v78l-38 38m430-116v78l38 38M221 460h50l29 29 29-29h50M291 459l9-9 9 9-9 9z"/>
            <path d="M174 308v18l28 24h16M426 308v18l-28 24h-16M219 124l-24 22h-44M381 124l24 22h44"/>
          </svg>
          {board.rows.map(r => {
            const occupant = r.item ? nameOf(r.item) : '';
            const amount = trace?.sources.find(entry => entry.slot === r.key)?.amount;
            const issue = r.key === 'off-hand' && handProblem || warning(r, sheet) ||
              (Array.isArray(r.item?.unresolvedLines) && r.item.unresolvedLines.length ? 'Unverified modifiers' :
                unverifiedEffects(r, sheet)[0]);
            const hint = rings.includes(r) ? hints[occupiedRings.indexOf(r)]?.[0] : undefined;
            const detail = hint && hint.value + ' ' + hint.label.replace(/ Resistance$/, '');
            const tone = hint?.label === 'maximum Life' ? 'life' :
              hint && elements.find(key => hint.label === labels[key] + ' Resistance');
            const action = r.item ? 'Inspect ' + occupant + ' (' + r.label + ')' : 'Choose item for ' + r.label;
            const description = [r.item ? (r.available ? 'Equipped' : 'Inactive') : 'Empty slot', detail, issue]
              .filter(Boolean).join(' · ');
            const title = action + ' · ' + description;
            const ring = r.key.startsWith('ring-');
            const button = <button type="button" key={r.key} className="gear-board-slot" data-slot-id={r.key}
              aria-controls={id} aria-pressed={r.item ? !stat && row?.key === r.key : undefined}
              data-filled={!!r.item} data-active={r.available} data-source={amount !== undefined}
              disabled={!r.item && !canChoose}
              aria-label={action + (r.available ? '' : ' · inactive') + (stat && amount !== undefined ? ' · ' + signed(stat, amount) : '')}
              aria-description={description} title={title}
              onClick={() => {
                if (r.item) inspect(r.key);
                else { select(r.key); onPick(r.key); }
              }}>
              {r.icon || r.item ? <Artwork src={r.icon} name={occupant || r.label} kind="item"/> : null}
              {!r.item && !ring && <span className="gear-placeholder">{r.label}</span>}
              {issue && <CircleAlert className="gear-problem" size={16}/>}
              {!r.available && <span className="gear-placeholder">Inactive</span>}
              {stat && amount !== undefined && <b>{signed(stat, amount)}</b>}
            </button>;
            if (!ring) return button;
            // The third socket only has room for the number above its artwork.
            const third = r.key === 'ring-three';
            return <label key={r.key} className="gear-board-ring" data-ring={r.key} title={title}>
              {button}
              <RingCaption name={third ? '' : occupant} slot={r.label} stat={tone}
                detail={stat || !r.available ? undefined : detail || (third ? occupant : undefined)}/>
            </label>;
          })}
        </div>
        {handProblem && <p className="gear-warning">{handProblem}</p>}
      </div>
      <div className="gear-inspection" data-stat={stat}>
        <section ref={inspector} className="gear-board-inspector" id={id} tabIndex={0}
          aria-label={stat ? statName(stat) + ' sources' : 'Selected equipment'}>
          {stat && trace ? <Trace stat={stat} trace={trace} board={board} inspect={inspect}/> :
            item && row ? <Inspection row={row} rings={rings} sheet={sheet} bonuses={bonuses}
              inspect={key => inspect(key, true)} onTrace={toggle}/> :
              <div className="gear-empty">
                <h3>Choose your first item</h3>
                <p>Select an empty slot to browse compatible gear. Use Paste item to compare a drop with your build.</p>
                <Button disabled={!canChoose} onClick={() => onPick('main-hand')}>Choose a weapon</Button>
              </div>}
          {!stat && item?.pobReference != null && row && sheet.data?.items != null &&
            <ImportedRollEditor key={row.key + ':' + String(item.pobItemId)} item={item}
              catalog={sheet.data.items as ItemCatalogData} apply={next => onRoll(row.key, next)}/>}
        </section>
        <div className="sr-only" role="status">{stat && trace
          ? statName(stat) + ' from gear, ' + (trace.total === null ? 'unknown' : signed(stat, trace.total) +
            (trace.issues.length ? ' confirmed' : '')) + ', ' + trace.sources.length + ' sources.'
          : row ? row.label + ', ' + name : ''}</div>
        {stat ? <button type="button" className="gear-link gear-back" onClick={back}>
          <ArrowLeft size={15}/> Back to {name || 'equipment'}{row?.key.startsWith('ring-') && ' · ' + row.label}
        </button> : item && row ? <footer>
          {row.available && <Button variant="outline" disabled={!canChoose} onClick={() => onPick(row.key)}>Change item</Button>}
          {row.available && <Button onClick={() => openDialog('compare')}>Compare</Button>}
          <Button variant="ghost" onClick={() => openDialog('card')} title="Full item card, save to Vault or remove">Card &amp; actions</Button>
        </footer> : null}
      </div>
    </div>
    <Totals sheet={sheet} trace={toggle} selected={stat}/>
    <section className="gear-bonuses" aria-label="Bonuses from gear">
      <h3>Bonuses from gear</h3>
      <div className="gear-stats">
        {displayed.map(key => <Bonus key={key} stat={key} value={evidence[key]} loading={sheet.loading}
          board={board} row={row} selected={stat === key} inspector={id} onTrace={toggle}/>)}
      </div>
    </section>
    {item && row && <Dialog open={!!dialog && active} onOpenChange={open => { if (!open) show(undefined); }}>
      <DialogContent className={'gear-dialog gear-dialog-' + dialog} onCloseAutoFocus={event => {
        event.preventDefault();
        if (trigger.current?.isConnected) trigger.current.focus();
        else focusSlot(row.key);
      }}>
        {dialog === 'compare' ? <GearSwap key={row.key} build={build} slot={row.key} onNavigate={() => show(undefined)}/> :
          <><DialogTitle>{name}</DialogTitle>
            <DialogDescription>{row.label} · Set {board.set} · Equipped item and actions</DialogDescription>
            <EquipmentCard item={item} source="Equipped"/>
            {canChoose && !!item.pobReference && !!sheet.data?.items &&
              <ImportedRollEditor item={item} catalog={sheet.data.items as ItemCatalogData}
                apply={next => onRoll(row.key, next)}/>}
            {canChoose && <CaptureItem source="equipped" item={item}/>}
            <Button variant="ghost" onClick={() => { show(undefined); onRemove(row.key); focusSlot(row.key); }}>
              Remove {row.label}
            </Button>
          </>}
      </DialogContent>
    </Dialog>}
  </section>;
}
