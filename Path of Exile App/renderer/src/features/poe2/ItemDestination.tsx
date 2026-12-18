import { EquipmentSummary } from './EquipmentCard';
import { useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { EQUIPMENT_SLOTS, equipmentPatch, getEquippedItem, unmetItemRequirements } from './character-model';
import { useLab } from './intelligence/lab';
import { useItems } from './ItemWorkspace';
import { ProposalPreview } from './ProposalPreview';
import { weaponSetsFor } from './weaponSets';
import type { StoredItemSnapshot } from './item-editor/item-bridge';

export function ItemDestination({ snapshot }: { snapshot: StoredItemSnapshot }) {
  const { data } = useItems();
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
  if (!selected) return <p>No verified equipment destination for this reference.</p>;
  const sets = weaponSetsFor(build);
  const active = sets.find(n => n === build.weaponSet) ?? 1;
  const set = selected.weapon ? sets.find(n => n === target) ?? active : active;
  const before = getEquippedItem(build, selected.key, set);
  const other = selected.weapon && getEquippedItem(build, selected.key === 'main-hand' ? 'off-hand' : 'main-hand', set);
  const main = selected.key === 'main-hand' ? base : other &&
    data?.catalog.bases.find(b=>b.id===other.baseId);
  const reviewHands = other && main && (main.tags.includes('two_hand_weapon') || main.tags.includes('twohand'));
  const issues = unmetItemRequirements(item, build, Number(build.level ?? 1));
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
    {issues.length > 0 && <p role="alert">{issues.join(' · ')}</p>}
    <small>Partial model. Check attributes and unsupported effects before applying.</small>
    {reviewHands && <p role="alert">Two-handed combination requires manual review. The comparison does not verify this pairing.</p>}
    <ProposalPreview build={build} compareSet={set} label={item.name + ' · ' + selected.label + ' · set ' + set}
      changes={equipmentPatch(build, selected.key, set, structuredClone(item))}/>
  </section>;
}
