import { useMemo, useState, type ReactNode } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { EquipmentSummary, EquipmentCard } from '../EquipmentCard';
import { getEquippedItem, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { useItems } from '../ItemWorkspace';
import { useLab } from '../intelligence/lab';
import { useCalculationData } from '../Comparison';
import { weaponSetsFor } from '../weaponSets';
import { ProposalPreview } from '../ProposalPreview';
import { ModifierTable } from '../gear-board/ModifierTable';
import { modifierDiff } from '../gear-board/swap-model';
import { useProtection } from '../discovery/InteractionChecks';
import { CompareSlots, ComparisonLoadError, RequirementTable } from '../decisions/CompareSlots';
import { slotLabel, SwapItem } from '../decisions/SwapOverview';
import { resolveClipboard } from '../decisions/exact';
import { compareAllWithProtection, preferredDecision, previewDecision, previewWarnings, supportedSlots } from '../decisions/compare';
import { useGoals } from '../decisions/goals';
import { uniqueReferenceSlots, type ReviewedEntry } from './model';

export function LootComparison({ row, initialSlot, onNavigate, onCompare, action, sourceLines }: {
  row: ReviewedEntry; initialSlot?: Poe2EquipmentSlot; onNavigate?: () => void; onCompare?: () => void;
  action?: ReactNode; sourceLines?: ReactNode;
}) {
  const parsed = row.parsed!;
  const lab = useLab();
  const { data: itemData, catalog } = useItems();
  const { data, error, retry } = useCalculationData();
  const { goals, warning } = useGoals(lab.id);
  const [slot, choose] = useState(initialSlot);
  const goalSignature = JSON.stringify(goals);
  const set = weaponSetsFor(lab.build).find(set => set === lab.build.weaponSet) ?? 1;
  const exact = useMemo(() => itemData && resolveClipboard(row, itemData), [row, itemData]);
  // Catalog reconstruction can recover rolls the clipboard parser kept as source text.
  const item: Poe2ItemRecord = exact?.item ?? parsed.instance;
  // The item catalog is available before calculation data, including for partial pastes.
  const possibleSlots = !exact && item.rarity === 'Unique'
    ? uniqueReferenceSlots(lab.build, parsed, catalog)
    : supportedSlots(lab.build, exact ? item : { ...item, allowedSlots: parsed.slots }, data ?? { items: catalog });
  const { protectedNow } = useProtection(lab.id);
  const rows = useMemo(() => data && exact ? compareAllWithProtection(
    lab.build, item, data, lab.encounter, goals, protectedNow) : [],
    [lab.build, lab.encounter, data, exact, item, goalSignature, protectedNow]);
  const active = preferredDecision(rows, slot);
  const destination = active?.slot ?? possibleSlots.find(key => key === slot) ?? possibleSlots[0];
  const before = destination && getEquippedItem(lab.build, destination, set);
  const comparison = modifierDiff(before ?? null, item);
  function artwork(source: NonNullable<typeof before>) {
    const record = itemData?.uniques?.find(entry => entry.id === source.itemId) ??
      itemData?.catalog.bases.find(entry => entry.id === source.baseId);
    return { ...source, icon: source.icon ?? record?.icon };
  }
  const recognized = comparison.added.length + comparison.unchanged.length;
  const note = recognized + (recognized === 1 ? ' recognized line' : ' recognized lines') +
    (!exact && parsed.unknown.length ? ' · ' + parsed.unknown.length + ' unresolved' : '');
  const canCompare = exact && active;
  const restricted = active && !active.impact?.length ? previewDecision(active) : undefined;
  const cardItem = active?.requirements?.after ? { ...item, requirements: active.requirements.after } : item;
  const source = { item, icon: parsed.record.icon, note, action };
  const evidence = <>
    {!canCompare && destination && <details className="clipboard-requirement-diff"><summary>Requirements</summary>
      <RequirementTable before={before} after={item}/>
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
    <details className="clipboard-full-card"><summary>Full pasted item card</summary><EquipmentCard item={cardItem} source="Clipboard"/></details>
    {exact && parsed.unknown.length > 0 ? <details>
      <summary>Source evidence · Clipboard parser</summary>
      <p>The clipboard parser flagged these lines before the local catalog matched the full item.</p>
      {sourceLines}
    </details> : !parsed.unknown.length && sourceLines}
    {exact && active?.build && <ProposalPreview triggerLabel="Preview changes" build={lab.build} changes={active.build}
      comparisonFallback={restricted && <section className="swap-inputs" aria-label="Item changes">
        <div className="swap-warning" role="status">
          <p>Character totals are unavailable for this swap.</p>
          {previewWarnings(restricted).map((reason, index) => <p key={index}>{reason}</p>)}
        </div>
        <ModifierTable slots={[{ key: active.slot, label: slotLabel(active.slot), item: before ?? null }]}
          active={active.slot} candidate={item}/>
        <RequirementTable before={before ?? null} after={item} requirements={active.requirements}/>
      </section>}
      compareSet={set} label={item.name + ' · ' + slotLabel(active.slot) + ' · set ' + set}/>}
  </>;

  return <section className="clipboard-loot-comparison" aria-label="Equipped item comparison">
    {canCompare ? <CompareSlots overview={{ ...source, onCompare, evidence }} item={item} comparison={rows} destination={destination}
      onChoose={choose} onNavigate={onNavigate} canSave={false}/> : <>
      <div className="clipboard-partial">
        <section className="swap-candidate">
          <SwapItem {...source}/>
          {warning && <p role="status">{warning}</p>}
          {exact && error ? <ComparisonLoadError error={error} onRetry={retry}/> :
            exact ? <p role="status">{data ? 'No verified destination is available for this item.' :
              'Loading local character and item evidence…'}</p> :
            <div className="clipboard-blocker" role="status">
              <strong>{!parsed.instance.itemLevel ? 'Item level is missing.' :
                parsed.unknown.length ? 'Check the unresolved lines.' : 'Check the item rolls.'}</strong>
              <p>Exact comparison is unavailable.</p>
              <p>{!parsed.instance.itemLevel ? 'Copy the item again with its item level and all rolls.' :
                'Paste the full item text with requirements, implicit and explicit rolls.'}</p>
            </div>}
          {!exact && !!parsed.unknown.length && sourceLines}
          {action && <div className="swap-save">{action}</div>}
        </section>
        {destination && <section className="clipboard-reference" aria-label="Recognized rolls only">
          <header>
            <div>
              <small>Equipped · {slotLabel(destination)} · Set {set}</small>
              {before ? <EquipmentSummary item={artwork(before)}/> : <p>Nothing equipped in {slotLabel(destination)}.</p>}
            </div>
            {possibleSlots.length > 1 && <label className="clipboard-destination">
              <span>Compare in</span>
              <SpringSelect aria-label="Destination slot" value={destination} onChange={event => choose(event.target.value as Poe2EquipmentSlot)}>
                {possibleSlots.map(key => <option key={key} value={key}>{slotLabel(key)}</option>)}
              </SpringSelect>
            </label>}
          </header>
          <p>Recognized rolls only</p>
          <ModifierTable slots={[{ key: destination, label: slotLabel(destination), item: before ?? null }]}
            active={destination} candidate={item}/>
        </section>}
      </div>
      <div className="swap-drawers">{evidence}</div>
    </>}
  </section>;
}
