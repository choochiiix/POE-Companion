import { EquipmentSummary } from './EquipmentCard';
import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { EQUIPMENT_SLOTS, equipmentPatch, getEquippedItem } from './character-model';
import { useLab } from './intelligence/lab';
import { ItemLoading, useItemDataDemand, useItems } from './ItemWorkspace';
import { ProposalPreview } from './ProposalPreview';
import { weaponSetsFor } from './weaponSets';
import type { StoredItemSnapshot } from './item-editor/item-bridge';
import { useCalculationData } from './Comparison';
import { evaluateBuild } from './evaluation';

export function ItemDestination({ snapshot }: { snapshot: StoredItemSnapshot }) {
  useItemDataDemand();
  const { data } = useItems();
  const { data: calculationData } = useCalculationData();
  const { build, entries, id } = useLab();
  const [slot, choose] = useState('');
  const [target, select] = useState<number>();
  const item = snapshot.item;
  const unique = data?.uniques?.find(u => u.id === item.itemId && u.baseId === item.baseId);
  const base = data?.catalog.bases.find(b => b.id === item.baseId &&
    (item.rarity === 'Unique' ? unique?.itemClass === item.itemClass : b.itemClass === item.itemClass));
  const slots = EQUIPMENT_SLOTS.filter(s => base?.allowedSlots.includes(s.key) &&
    (!unique || unique.allowedSlots.includes(s.key)) && (!Array.isArray(item.allowedSlots) || item.allowedSlots.includes(s.key)));
  const selected = slots.find(s => s.key === slot) ?? slots[0];
  const sets = weaponSetsFor(build);
  const active = sets.find(n => n === build.weaponSet) ?? 1;
  const set = selected?.weapon ? sets.find(n => n === target) ?? active : active;
  const requirement = useMemo(() => {
    if (!selected) return {};
    if (!calculationData) return { reason: 'Loading local calculation inputs; item requirements are not verified yet.' };
    try {
      const changes = equipmentPatch(build, selected.key, set as 1 | 2 | 3, item);
      const candidate = { ...build, ...(selected.weapon ? { weaponSet: set } : {}), ...changes };
      const evaluation = evaluateBuild(candidate, calculationData);
      const sourceId = selected.weapon ? `weapon-set-${set}:${selected.key}` : `equipment:${selected.key}`;
      const row = evaluation.result.requirements.find(entry => entry.sourceId === sourceId);
      if (!row) return { reason: 'Item requirements are unavailable from the pinned local data.' };
      const deficits = Object.entries(row.deficits).map(([stat, value]) => `${stat} short by ${value}`).join(', ');
      if (row.status === 'met') {
        const legality = evaluation.legality.equipment;
        return legality === 'verified' ? {} : {
          reason: legality === 'illegal' ? 'The resulting equipment combination is illegal.'
            : 'Item requirements are met. The resulting equipment combination remains unverified.',
        };
      }
      return {
        reason: [...row.reasons, ...(deficits ? [deficits] : [])].join(' ') || `Requirement status: ${row.status}.`,
      };
    } catch {
      return { reason: 'Item requirements could not be resolved from the local calculation inputs.' };
    }
  }, [build, calculationData, item, selected?.key, selected?.weapon, set]);
  if (!data) return <ItemLoading/>;
  if (!selected) return <p>No verified equipment destination for this reference.</p>;
  const before = getEquippedItem(build, selected.key, set);
  const other = selected.weapon && getEquippedItem(build, selected.key === 'main-hand' ? 'off-hand' : 'main-hand', set);
  const main = selected.key === 'main-hand' ? base : other &&
    data?.catalog.bases.find(b=>b.id===other.baseId);
  const reviewHands = other && main && (main.tags.includes('two_hand_weapon') || main.tags.includes('twohand'));
  return <section className="item-destination" aria-label="Build destination">
    <h3>{entries.find(e => e.id === id)?.name} · Set {set}</h3>
    <div className="item-fields">
    <label>Destination slot<SpringSelect aria-label="Destination slot" value={selected.key} onChange={e => choose(e.target.value)}>
      {slots.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
    </SpringSelect></label>
    {selected.weapon && <label>Weapon set<SpringSelect aria-label="Destination weapon set" value={set} onChange={e => select(Number(e.target.value))}>
      {sets.map(n => <option key={n} value={n}>{'Set ' + n}</option>)}
    </SpringSelect></label>}
    </div>
    <div><small>Currently equipped{before ? '' : ' · Empty'}</small>{before && <EquipmentSummary item={before}/>}</div>
    {other && <p role="note">Review hand compatibility with {other.name}. Two-handed and off-hand exceptions are unverified.</p>}
    {requirement.reason && <p role="alert">{requirement.reason}</p>}
    <small>Partial model. Check attributes and unsupported effects before applying.</small>
    {reviewHands && <p role="alert">Two-handed combination requires manual review. The comparison does not verify this pairing.</p>}
    <ProposalPreview build={build} compareSet={set} label={item.name + ' · ' + selected.label + ' · set ' + set}
      changes={equipmentPatch(build, selected.key, set, structuredClone(item))}/>
  </section>;
}
