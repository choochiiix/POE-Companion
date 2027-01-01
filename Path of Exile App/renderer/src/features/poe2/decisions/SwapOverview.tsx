import { Tooltip } from 'radix-ui';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronDown } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { fmt } from '../Comparison';
import {
  EQUIPMENT_SLOTS, equipmentItems, getEquippedItem,
  type Poe2EquipmentSlot, type Poe2ItemRecord,
} from '../character-model';
import { ModifierTable } from '../gear-board/ModifierTable';
import { gearIcon } from '../gear-board/model';
import { distinguishingRolls } from '../gear-board/swap-model';
import { useLab } from '../intelligence/lab';
import { ImpactTable, shortfall, stat } from './ImpactTable';
import { impactRows } from './impact-rows';
import { IncomingItem } from './IncomingItem';
import { activeSet } from '../item-vault/loadouts';
import { previewWarnings, requiredRolls, type Decision } from './compare';
import { goalKeys, goalLabels, isResistance } from './goals';
import './swap-overview.css';

export const slotLabel = (slot: Poe2EquipmentSlot) => EQUIPMENT_SLOTS.find(row => row.key === slot)?.label ?? slot;
export { stat };

function outcome(row: Decision, heading = false) {
  if (row.blocker === 'interaction') return 'breaks a protected interaction';
  if (row.blocker === 'requirements') return 'needs a requirements check';
  if (!row.checks.length && row.impact?.length) return 'has no pinned goals';
  if (row.status === 'met') return 'meets your goals';
  const missed = row.checks.filter(check => check.status === 'miss');
  if (!missed.length) return 'needs more information';
  const first = missed[0];
  if (missed.length > 1) {
    if (heading) return 'misses ' + missed.length + ' goals';
    if (missed.length > 2) return missed.length + ' of ' + row.checks.length + ' goals missed';
    const names = missed.map(check => goalLabels[check.key]).join(' & ');
    return missed.every(check => isResistance(check.key) && shortfall(check) === shortfall(first))
      ? names + ' ' + shortfall(first) : names + ' below goal';
  }
  return (heading ? 'leaves ' : '') + goalLabels[first.key] + ' ' + shortfall(first);
}

export function decisionHeadline(row: Decision) {
  return slotLabel(row.slot) + ' ' + outcome(row, true);
}

export type SwapSource = {
  item: Poe2ItemRecord;
  icon?: string | null;
  note?: string;
  action?: ReactNode;
  evidence?: ReactNode;
  onCompare?: () => void;
};

export function SwapContext() {
  const lab = useLab();
  const name = lab.entries.find(row => row.id === lab.id)?.name ?? 'Current character';
  return <span className="swap-context">
    <strong>{name}</strong>
    <span>Set {activeSet(lab.build)}</span>
    <span>{fmt(lab.encounter.penalty)}% campaign penalty</span>
  </span>;
}

export function SwapItem({ item, icon, note, children }: SwapSource & { children?: ReactNode }) {
  const name = String(item.name || item.baseType || 'Unnamed item');
  const base = String(item.baseType || item.itemClass || '');
  return <header className="swap-item" data-item-rarity={String(item.rarity)}>
    <Artwork name={name} src={icon} kind="item"/>
    <h3>{name}</h3>
    <p>{String(item.rarity || 'Unknown rarity')}{base && base !== name && ' ' + base}
      {' · '}Item level {typeof item.itemLevel === 'number' ? item.itemLevel : 'unknown'}
    </p>
    {note && <small>{note}</small>}
    {children}
  </header>;
}

function SlotStatus({ row }: { row: Decision }) {
  if (row.blocker === 'interaction') return <span className="swap-status">Protected interaction</span>;
  if (row.blocker === 'requirements') return <span className="swap-status">Check requirements</span>;
  if (!row.checks.length) return null;
  if (row.status === 'unknown') return <span className="swap-status">Unverified</span>;
  const missed = row.checks.filter(check => check.status === 'miss').length;
  return <span className="swap-status">{missed ? missed + (missed === 1 ? ' goal missed' : ' goals missed') : 'Goals met'}</span>;
}

function MinimumRolls({ active, changes }: { active: Decision; changes: string[] }) {
  const rolls = requiredRolls(active);
  const keys = goalKeys.filter(key => rolls[key] && changes.includes(key));
  if (!keys.length || active.blocker) return null;
  return <div className="swap-minimum">
    <span>Minimum roll for {slotLabel(active.slot)}</span>
    <strong>
      <span className="sr-only">Replacement minimum · </span>
      {keys.map((key, i) => <span key={key} data-stat={key}>
        {i > 0 && <span className="sr-only"> · </span>}
        <b>+{stat(key, rolls[key]!)}</b> {goalLabels[key]}
      </span>)}
    </strong>
    <span>Estimated total needed on the new item</span>
  </div>;
}

// Keep the slot buttons aligned. Reveal a clipped item name on both hover and keyboard focus.
function SlotButton({ slot, name, description, selected, onChoose, children }: {
  slot: Poe2EquipmentSlot;
  name: string;
  description?: string;
  selected: boolean;
  onChoose: (slot: Poe2EquipmentSlot) => void;
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [tooltip, showTooltip] = useState('');
  return <Tooltip.Root open={!!tooltip} onOpenChange={next => {
    const label = button.current?.querySelector<HTMLElement>('.swap-equipped-name');
    showTooltip(next && label && label.scrollWidth > label.clientWidth ? label.innerText : '');
  }}>
    <Tooltip.Trigger asChild>
      <button ref={button} type="button" className="swap-target" data-slot={slot}
        aria-pressed={selected} aria-label={name} aria-describedby={description}
        onClick={() => onChoose(slot)}>{children}</button>
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content className="swap-name-tooltip" sideOffset={7} collisionPadding={12}>
        {tooltip}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>;
}

type OverviewProps = {
  source: SwapSource;
  rows: Decision[];
  active: Decision;
  items: unknown;
  onChoose: (slot: Poe2EquipmentSlot) => void;
  onEditGoals: () => void;
  suspended: ReactNode;
  editor: ReactNode;
  controls: ReactNode;
  summary: string;
  children: ReactNode;
};

export function SwapOverview({ source, rows, active, items, onChoose, onEditGoals,
  suspended, editor, controls, summary, children }: OverviewProps) {
  const lab = useLab();
  const set = activeSet(lab.build);
  const [mode, setMode] = useState<'preview' | 'modifiers' | 'all'>('preview');
  const [showGoals, setShowGoals] = useState(false);
  const catalog = useMemo(() => equipmentItems(items), [items]);
  const slots = rows.map(({ slot }) => ({
    key: slot, label: slotLabel(slot), item: getEquippedItem(lab.build, slot, set),
  }));
  const hints = distinguishingRolls(slots.map(slot => slot.item));
  const warnings = active.build ? previewWarnings(active) : [];
  const id = useId();
  const comparing = mode === 'all' && rows.length > 1;
  const { changes, unchanged, unverified } = impactRows(rows);
  const modifiers = mode === 'modifiers';
  const fallback = !comparing && !changes.length && !modifiers;
  const collapsed = fallback ? [...unverified, ...unchanged] : unchanged;
  const lines = [...changes, ...(!fallback ? unverified : []), ...(showGoals ? collapsed : [])];
  const below = unchanged.filter(line => line.cells.some(cell => cell.check?.status === 'miss')).length;
  const ring = active.slot.startsWith('ring-');
  const incoming = String(source.item.name || source.item.baseType || 'New item');
  const longName = incoming.length > 22;
  const slot = slotLabel(active.slot);
  const remaining = slots.filter(other => other.key !== active.slot && other.item);
  const kept = ring && remaining.length
    ? remaining.map(other => other.label).join(' and ') + (remaining.length === 1 ? ' stays equipped' : ' stay equipped')
    : null;
  const selectedItem = slots.find(other => other.key === active.slot)?.item;
  const view = (next: typeof mode) => {
    if (editor) onEditGoals();
    if (next !== 'preview') source.onCompare?.();
    setMode(next);
  };
  function destination(row: Decision, index: number) {
    const { item, label } = slots[index];
    const equipped = String(item?.name || item?.baseType || 'Empty slot');
    const selected = row.slot === active.slot;
    const hint = hints[index];
    const action = item ? 'Replace ' : 'Fill ';
    const identities = hint.map(roll => roll.value + ' ' + roll.label);
    const name = [action + label, equipped, ...identities, 'with ' + incoming, outcome(row)].join(' · ');
    const content = <>
      {item && !comparing && <Artwork name={equipped} src={gearIcon(item, row.slot, catalog)} kind="item"/>}
      <span className="swap-item-label">
        {comparing ? <>
          <strong>In {label}</strong>
          <small className="swap-equipped-name">{item ? 'Replaces ' + equipped : 'Fills empty slot'}</small>
        </> : <>
          <small>{label}</small>
          <strong className="swap-equipped-name">{equipped}</strong>
        </>}
        {hint.length > 0 && <span className="swap-signature">
          {hint.map(({ label, value }, i) =>
            <span key={i} data-modifier={label} title={value + ' ' + label}>
              {value} {label.replace(/ Resistance$/, '')}
            </span>)}
        </span>}
        {comparing && <SlotStatus row={row}/>}
      </span>
      {rows.length > 1 && <span className="swap-choice" aria-hidden="true"/>}
    </>;
    return rows.length > 1 ?
      <SlotButton key={row.slot} slot={row.slot} selected={selected} name={name}
        description={comparing ? id + row.slot : undefined} onChoose={onChoose}>{content}</SlotButton> :
      <div className="swap-target">{content}</div>;
  }
  const replaceRing = ring && slots.every(other => other.item);
  const prompt = longName ? (replaceRing ? 'Choose a ring to replace' : 'Choose a destination slot') :
    replaceRing ? <>Which ring should <span>{incoming}</span> replace?</> :
      <>Where should <span>{incoming}</span> go?</>;
  return <section className="swap-overview" data-expanded={comparing} data-long-name={longName} aria-label="Goal comparison">
    <IncomingItem source={source} ring={ring} requirements={active.requirements?.after}/>
    <div className="swap-impact">
      <header>
        {!suspended && <div className="swap-views" role="group" aria-label="Comparison view">
          <button type="button" aria-pressed={!comparing && !modifiers} onClick={() => view('preview')}>Swap preview</button>
          <button type="button" aria-pressed={modifiers} onClick={() => view('modifiers')}>Item modifiers</button>
          {rows.length > 1 && <button type="button" aria-pressed={comparing} onClick={() => view('all')}>Compare all slots</button>}
        </div>}
        {comparing ? controls : <Button size="sm" variant="ghost" disabled={!!suspended} aria-expanded={!!editor} onClick={onEditGoals}>
          {editor ? 'Done editing' : 'Edit goals & penalty'}
        </Button>}
      </header>
      {editor}
      {suspended || <>
      <Tooltip.Provider delayDuration={250}>
      <div className="swap-slots" role={comparing ? 'region' : 'group'}
        aria-describedby={comparing ? id : undefined} aria-label={comparing ? 'Slot results' : 'Destination slot'}>
        {comparing ? <>
          <h4>{longName ? 'Character stats after the swap' : <>Character stats with <span>{incoming}</span></>}</h4>
          <p id={id} className="sr-only">{summary}</p>
        </> : <>
          <h4>{rows.length > 1 ? prompt : (selectedItem ? 'Currently equipped' : 'Destination')}</h4>
          <div className="swap-choices">{rows.map(destination)}</div>
        </>}
        {!comparing && <div className="swap-after">
          <strong>{modifiers || fallback ? 'Item modifiers' : 'After the swap in ' + slot}</strong>
          {kept && <span>{kept}</span>}
        </div>}
        {(modifiers || fallback) &&
          <ModifierTable slots={slots} active={active.slot} candidate={source.item}/>}
        {fallback && <p className="swap-no-impact">{active.impact?.length
          ? 'No change to verified character totals.' : 'Character totals are unavailable for this swap.'}</p>}
        {!modifiers && (comparing || lines.length > 0) && <ImpactTable lines={lines}
          rows={rows} active={active} slot={slot}
          headings={comparing && rows.map((row, index) => <th scope="col" key={row.slot}>
            {destination(row, index)}
            <div id={id + row.slot} className="decision-reasons sr-only">
              {row.reasons.map((reason, i) => <p key={i}>{reason}</p>)}
            </div>
          </th>)}/>}
        {!modifiers && collapsed.length > 0 && <button type="button" className="swap-other-goals"
          aria-expanded={showGoals} onClick={() => setShowGoals(!showGoals)}>
          <ChevronDown size={15} aria-hidden="true"/>
          {collapsed.length} {fallback ? 'pinned' : 'unchanged'} {collapsed.length === 1 ? 'goal' : 'goals'}
          {below > 0 && <span> · {below} already below target</span>}
          {fallback && unverified.length > 0 && <span> · {unverified.length} unverified</span>}
        </button>}
      </div>
      </Tooltip.Provider>
      <div className="swap-verdict">
        <h4 className="sr-only">{decisionHeadline(active)}</h4>
        {!active.damage && active.status === "met" && <p>Hit DPS unavailable. {active.damageReason}</p>}
        {active.removed && <p className="swap-warning">Also removes {active.removed} from the off hand.</p>}
        {warnings.length > 0 && <div className="swap-warning" role="status">
          {warnings.map((reason, index) => <p key={index}>{reason}</p>)}
        </div>}
        {!modifiers && <MinimumRolls active={active} changes={lines.map(line => line.key)}/>}
        {children}
      </div>
      </>}
    </div>
  </section>;
}
