import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { EquipmentSummary, EquipmentCard } from '../EquipmentCard';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { useItems } from '../ItemWorkspace';
import { useLab } from '../intelligence/lab';
import { ComparisonStatus, fmt, useCalculationData } from '../Comparison';
import { weaponSetsFor } from '../weaponSets';
import { ProposalPreview } from '../ProposalPreview';
import { modifierDiff } from '../gear-board/swap-model';
import { useProtection } from '../discovery/InteractionChecks';
import { CompareSlots, decisionHeadline, describeRolls, usePenaltyInput } from '../decisions/CompareSlots';
import { resolveClipboard } from '../decisions/exact';
import { compareAllWithProtection, preferredDecision, requiredRolls, supportedSlots } from '../decisions/compare';
import { goalLabels, isResistance, useGoals } from '../decisions/goals';
import type { ReviewedEntry } from './model';

const slotLabel = (key: Poe2EquipmentSlot) => EQUIPMENT_SLOTS.find(slot => slot.key === key)?.label ?? key;
const valueLabel = (value: number | null, key: keyof typeof goalLabels) =>
  value === null ? 'Unknown' : fmt(value) + (isResistance(key) ? '%' : '');

export function LootComparison({ row, onNavigate }: { row: ReviewedEntry; onNavigate?: () => void }) {
  const parsed = row.parsed!;
  const lab = useLab();
  const penalty = usePenaltyInput();
  const { data: itemData } = useItems();
  const { data, error } = useCalculationData();
  const { goals, warning } = useGoals(lab.id);
  const [slot, choose] = useState<Poe2EquipmentSlot>();
  const goalSignature = JSON.stringify(goals);
  const set = weaponSetsFor(lab.build).find(set => set === lab.build.weaponSet) ?? 1;
  const unique = itemData?.uniques?.find(item => item.id === parsed.record.id && item.baseId === parsed.instance.baseId);
  const base = itemData?.catalog.bases.find(item => item.id === parsed.instance.baseId &&
    (parsed.instance.rarity === 'Unique' ? unique?.itemClass === item.itemClass : item.itemClass === parsed.record.itemClass));
  const exact = useMemo(() => itemData && resolveClipboard(row, itemData), [row, itemData]);
  const item = exact?.item ?? parsed.instance;
  const possibleSlots: Poe2EquipmentSlot[] = data && exact ? supportedSlots(lab.build, item, data) :
    EQUIPMENT_SLOTS.filter(option => parsed.slots.includes(option.key) && base?.allowedSlots.includes(option.key) &&
      (!unique || unique.allowedSlots.includes(option.key))).map(option => option.key);
  const { protectedNow } = useProtection(lab.id);
  const rows = useMemo(() => data && exact ? compareAllWithProtection(
    lab.build, item, data, lab.encounter, goals, protectedNow) : [],
    [lab.build, lab.encounter, data, exact, item, goalSignature, protectedNow]);
  const active = preferredDecision(rows, slot);
  const minimum = active && !active.blocker ? describeRolls(requiredRolls(active)) : '';
  const destination = active?.slot ?? possibleSlots.find(key => key === slot) ?? possibleSlots[0];
  const before = destination && getEquippedItem(lab.build, destination, set);
  const comparison = modifierDiff(before ?? null, parsed.instance);
  const requirements = ['level', 'strength', 'dexterity', 'intelligence'];
  const amount = (source: typeof before | typeof parsed.instance, key: string) => {
    const values = source && isRecord(source.requirements) ? source.requirements as Record<string, unknown> : undefined;
    const value = values?.[key];
    return typeof value === 'number' ? value : '—';
  };
  function artwork(source: NonNullable<typeof before>) {
    const record = itemData?.uniques?.find(entry => entry.id === source.itemId) ??
      itemData?.catalog.bases.find(entry => entry.id === source.baseId);
    return { ...source, icon: source.icon ?? record?.icon };
  }
  const setLabel = 'Set ' + set;

  return <section className="clipboard-loot-comparison" aria-label="Equipped item comparison">
    <ComparisonStatus message={!active || penalty.incomplete ? '' :
      [parsed.instance.name, decisionHeadline(active), active.status === 'met' && !active.damage && 'Hit DPS unavailable'].filter(Boolean).join('. ')}/>
    <header className="clipboard-decision-heading">
      <div>
        <small>{lab.entries.find(entry => entry.id === lab.id)?.name} · {setLabel} · {penalty.incomplete ? 'Campaign penalty incomplete' : lab.encounter.penalty + '% campaign penalty'}</small>
        <h4>{penalty.incomplete ? 'Check campaign penalty in Compare all slots' : active ? decisionHeadline(active) : exact ? 'Choose an available destination' : 'Item needs a full review'}</h4>
        {!penalty.incomplete && active?.status === 'met' && !active.damage && <small>Hit DPS unavailable. {active.damageReason}</small>}
      </div>
      {destination && possibleSlots.length > 1 && <label className="clipboard-destination">
        <span>Compare in</span>
        <SpringSelect aria-label="Destination slot" value={destination} onChange={event => choose(event.target.value as Poe2EquipmentSlot)}>
          {possibleSlots.map(key => <option key={key} value={key}>{slotLabel(key)}</option>)}
        </SpringSelect>
      </label>}
    </header>
    {warning && <p role="status">{warning}</p>}
    {!exact && <div className="clipboard-decision-block" role="status">
      <strong>Exact comparison is unavailable.</strong>
      <p>{parsed.unknown.length
        ? 'Resolve the listed source lines and paste all item level, requirements, implicit and explicit rolls.'
        : 'Paste complete item text with item level, requirements, implicit and explicit rolls.'}</p>
    </div>}
    {exact && !active && <p role="status">{error || (data ? 'No verified destination is available for this item.' : 'Loading local character and item evidence…')}</p>}
    {destination && <div className="clipboard-comparison-pair" aria-label={slotLabel(destination) + ' side-by-side items'}>
      <article className="clipboard-item-side" data-side="equipped">
        <small>Equipped · {slotLabel(destination)}</small>
        {before ? <EquipmentSummary item={artwork(before)}/> : <p className="clipboard-empty-slot">Nothing equipped in {slotLabel(destination)}.</p>}
      </article>
      <article className="clipboard-item-side" data-side="candidate">
        <small>Candidate · {slotLabel(destination)}</small>
        <EquipmentSummary item={{ ...parsed.instance, icon: parsed.record.icon }}/>
      </article>
    </div>}
    {active && !penalty.incomplete && <section className="clipboard-goal-results" aria-label="Goal comparison">
      <div className="clipboard-goal-head"><strong>What changes</strong><small>Same build, set and encounter</small></div>
      {active.blocker && <p className="clipboard-decision-warning">{active.reasons[0]}</p>}
      {active.checks.length ? <div className="clipboard-goal-list">
        {active.checks.map(check => {
          const delta = check.before !== null && check.value !== null ? check.value - check.before : null;
          return <div className="clipboard-goal-row" key={check.key} data-result={check.status} data-unchanged={delta === 0 && check.status === 'met'}>
            <strong>{goalLabels[check.key]} <small>≥ {valueLabel(check.goal, check.key)}</small></strong>
            <span><span className="sr-only">Current </span>{valueLabel(check.before, check.key)} <i aria-hidden="true">→</i> <span className="sr-only">Candidate </span><b>{valueLabel(check.value, check.key)}</b></span>
            <small>{check.status === 'met' ? 'Goal met' : check.status === 'miss' ? 'Below goal' : 'Unavailable'}</small>
            <em>{delta === null ? (check.reason ?? 'Comparison is unavailable.') : (delta > 0 ? '+' : '') + fmt(delta) + (isResistance(check.key) ? ' pp' : '')}</em>
          </div>;
        })}
      </div> : <p>Pin a goal to compare the values that matter to this build.</p>}
      {active.removed && <p className="clipboard-decision-warning">This hand change also removes {active.removed} from the off hand.</p>}
      {active.status !== 'met' && active.reasons.length > 0 && <details className="clipboard-decision-reasons" open={!active.blocker && (active.status === 'unknown' || active.reasons.length > active.checks.filter(check => check.status === 'miss').length)}>
        <summary>Why this result needs attention · {active.reasons.length}</summary>
        {active.reasons.map((reason, index) => <p key={index}>{reason}</p>)}
      </details>}
      {minimum && <p className="clipboard-roll-target">
        {active.status === 'met' ? 'Meets the estimated minimum' : 'Estimated replacement minimum'} ·{' '}
        <strong>{minimum}</strong>. Recheck all goals with the actual rolls.
      </p>}
    </section>}
    {exact && active && <div className="clipboard-decision-actions">
      <CompareSlots penaltyInput={penalty} item={exact.item} comparison={rows} destination={destination} onChoose={choose}
        onNavigate={onNavigate} canSave={false}/>
    </div>}
    {exact && active?.build && !penalty.incomplete && <ProposalPreview build={lab.build} changes={active.build}
      compareSet={set} label={parsed.instance.name + ' · ' + slotLabel(active.slot) + ' · set ' + set}/>}
    {destination && <details className="clipboard-requirement-diff"><summary>Requirements · equipped and candidate</summary>
      <div className="clipboard-comparison-table" role="region" tabIndex={0} aria-label={slotLabel(destination) + ' pasted item requirements'}>
        <table aria-label="Equipped and pasted item requirements"><thead><tr><th scope="col">Requirement</th><th scope="col">Equipped</th><th scope="col">Candidate</th></tr></thead>
        <tbody>{requirements.map(key => <tr key={key}><th scope="row">{key}</th><td>{amount(before, key)}</td><td>{amount(parsed.instance, key)}</td></tr>)}</tbody>
      </table></div>
    </details>}
    <details className="clipboard-modifier-diff"><summary>Modifier changes · +{comparison.added.length} / −{comparison.removed.length} / ={comparison.unchanged.length}</summary>
      <div className="clipboard-source-diff">
        <section><h5>Candidate adds</h5>{comparison.added.length ? <ul>{comparison.added.map((line, index) =>
          <li key={index}><small>{line.band}</small>{line.text}</li>)}</ul> : <p>No new modifier lines.</p>}</section>
        <section><h5>Equipped lines removed</h5>{comparison.removed.length ? <ul>{comparison.removed.map((line, index) =>
          <li key={index}><small>{line.band}</small>{line.text}</li>)}</ul> : <p>No lines removed.</p>}</section>
        {comparison.unchanged.length > 0 && <details><summary>Retained lines · {comparison.unchanged.length}</summary>
          <ul>{comparison.unchanged.map((line, index) => <li key={index}>{line.text}</li>)}</ul></details>}
      </div>
    </details>
    <details className="clipboard-full-card"><summary>Full pasted item card</summary><EquipmentCard item={parsed.instance} source="Clipboard"/></details>
  </section>;
}
