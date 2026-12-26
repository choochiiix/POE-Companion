import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { EquipmentSummary, EquipmentCard } from '../EquipmentCard';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, type Poe2EquipmentSlot } from '../character-model';
import { useItems } from '../ItemWorkspace';
import { useLab } from '../intelligence/lab';
import { useCalculationData } from '../Comparison';
import { evaluateBuild } from '../evaluation';
import { weaponSetsFor } from '../weaponSets';
import { validateBuild } from '../platform';
import { ProposalPreview } from '../ProposalPreview';
import { modifierDiff } from '../gear-board/swap-model';
import { CompareSlots } from '../decisions/CompareSlots';
import { resolveClipboard } from '../decisions/exact';
import { replacementPatch, supportedSlots } from '../decisions/compare';
import type { ReviewedEntry } from './model';

export function LootComparison({ row, onNavigate }: { row: ReviewedEntry; onNavigate?: () => void }) {
  const parsed = row.parsed!;
  const lab = useLab();
  const { data } = useItems();
  const { data: calculations, error } = useCalculationData();
  const [slot, choose] = useState<Poe2EquipmentSlot>();
  const set = weaponSetsFor(lab.build).find(set => set === lab.build.weaponSet) ?? 1;
  const unique = data?.uniques?.find(item => item.id === parsed.record.id && item.baseId === parsed.instance.baseId);
  const base = data?.catalog.bases.find(item => item.id === parsed.instance.baseId &&
    (parsed.instance.rarity === 'Unique' ? unique?.itemClass === parsed.record.itemClass : item.itemClass === parsed.record.itemClass));
  const exact = useMemo(() => data && resolveClipboard(row, data), [row, data]);
  const item = exact?.item ?? parsed.instance;
  const destinations = calculations && supportedSlots(lab.build, item, calculations);
  const slots = EQUIPMENT_SLOTS.filter(option => destinations ? destinations.includes(option.key)
    : parsed.slots.includes(option.key) && base?.allowedSlots.includes(option.key) &&
      (!unique || unique.allowedSlots.includes(option.key)));
  const destination = slots.find(option => option.key === slot) ?? slots[0];
  const before = destination && getEquippedItem(lab.build, destination.key, set);
  const candidate = useMemo(() => {
    if (!destination || !exact) return {};
    try {
      if (destination.weapon && isRecord(lab.build.equipment)) {
        const other = destination.key === 'main-hand' ? 'off-hand' : 'main-hand';
        const currentSet = isRecord(lab.build.weaponSets) ? lab.build.weaponSets[String(set)] : undefined;
        if (isRecord(lab.build.equipment[other]) && (!isRecord(currentSet) || !(other in currentSet)))
          throw Error('Resolve legacy hand equipment before comparing this weapon.');
      }
      const { changes } = replacementPatch(lab.build, destination.key, set, item);
      const build = validateBuild({ ...lab.build, ...changes });
      return { changes, build };
    } catch (error) { return { error: String(error) }; }
  }, [lab.build, destination, set, item, exact]);
  const assessment = useMemo(() => {
    if (!candidate.build || !destination || !calculations) return;
    try {
      const result = evaluateBuild(candidate.build, calculations, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter);
      const source = destination.weapon ? 'weapon-set-' + set + ':' + destination.key : 'equipment:' + destination.key;
      return { requirement: result.result.requirements.find(row => row.sourceId === source), legality: result.legality.equipment };
    } catch { return; }
  }, [candidate.build, destination, calculations, lab.encounter, set]);
  const comparison = modifierDiff(before ?? null, parsed.instance);
  const requirements = ['level','strength','dexterity','intelligence'];
  const amount = (item: typeof before | typeof parsed.instance, key: string) => {
    const requirements = item && isRecord(item.requirements) ? item.requirements as Record<string, unknown> : undefined;
    const value = requirements?.[key];
    return typeof value === 'number' ? value : '—';
  };
  function artwork(item: NonNullable<typeof before>) {
    const source = data?.uniques?.find(entry=>entry.id===item.itemId) ?? data?.catalog.bases.find(entry=>entry.id===item.baseId);
    return { ...item, icon: item.icon ?? source?.icon };
  }
  return <section className="clipboard-loot-comparison" aria-label="Equipped item comparison">
    {exact ? <CompareSlots open item={exact.item} destination={slot} onChoose={choose} canSave={false} onNavigate={onNavigate}/>
      : <p role="status">Compare all slots · Need more information. Paste full item text with item level, all implicit and explicit rolls and requirements. Ambiguous or unsupported rolls stay available as references.</p>}
    <div className="clipboard-review-heading"><h4>Equipped comparison</h4><small>Active set {set}</small></div>
    <label>Destination slot<SpringSelect aria-label="Destination slot" value={destination?.key ?? ''} onChange={e=>choose(e.target.value as Poe2EquipmentSlot)}>
      {!slots.length && <option value="">Awaiting verified slots</option>}
      {slots.map(slot=><option key={slot.key} value={slot.key}>{slot.label}</option>)}
    </SpringSelect></label>
    {destination && <div className="clipboard-comparison-pair">
      <div><small>Currently equipped</small>{before ? <EquipmentSummary item={artwork(before)}/> : <p>Empty slot</p>}</div>
      <div><small>Pasted reference</small><EquipmentSummary item={{...parsed.instance,icon:parsed.record.icon}}/></div>
    </div>}
    {destination && <div className="clipboard-comparison-table"><table><thead><tr><th>Requirement</th><th>Equipped</th><th>Pasted</th></tr></thead>
      <tbody>{requirements.map(key=><tr key={key}><th>{key}</th><td>{amount(before,key)}</td><td>{amount(parsed.instance,key)}</td></tr>)}</tbody>
    </table></div>}
    {destination && <div className="clipboard-source-diff">
      <p className="clipboard-diff-summary"><strong>{comparison.added.length} added</strong>
        <span>{comparison.removed.length} removed</span><span>{comparison.unchanged.length} retained</span>
      </p>
      <details><summary>Added modifiers · {comparison.added.length}</summary>
        {comparison.added.length ? <ul>{comparison.added.map((line,index)=><li key={index}>{line.band} · {line.text}</li>)}</ul> : <p>None added.</p>}</details>
      <details><summary>Removed modifiers · {comparison.removed.length}</summary>
        {comparison.removed.length ? <ul>{comparison.removed.map((line,index)=><li key={index}>{line.band} · {line.text}</li>)}</ul> : <p>None replaced.</p>}</details>
      <details><summary>Retained modifiers · {comparison.unchanged.length}</summary>
        <ul>{comparison.unchanged.map((line,index)=><li key={index}>{line.text}</li>)}</ul></details>
    </div>}
    {candidate.error && <p role="alert">{candidate.error}</p>}
    {exact && candidate.build && !assessment && <p role="status">{error || (calculations ? 'Requirements unavailable.' : 'Loading requirements…')}</p>}
    {exact && assessment && <>
      {assessment.requirement?.status === 'met' ? <p>Candidate requirements met.</p> :
        <p role="alert">{assessment.requirement ? [...assessment.requirement.reasons,
          ...Object.entries(assessment.requirement.deficits).map(([key,value])=>key+' short by '+value)].join(' ') ||
          'Requirement status: '+assessment.requirement.status : 'Candidate requirements unavailable.'}</p>}
      {assessment.legality!=='verified' && <p role="alert">{assessment.legality==='illegal'?'Resulting equipment combination is illegal.':'Resulting equipment combination remains unverified.'}</p>}
    </>}
    {exact && destination && candidate.changes && <ProposalPreview build={lab.build} changes={candidate.changes} compareSet={set}
      label={parsed.instance.name+' · '+destination.label+' · set '+set}/>}
    <details className="clipboard-full-card"><summary>Full pasted item card</summary><EquipmentCard item={parsed.instance} source="Clipboard"/></details>
  </section>;
}
