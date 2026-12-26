import { CompareSlots } from './decisions/CompareSlots';
import { replacementPatch, supportedSlots } from './decisions/compare';
import { exactVaultItem } from './decisions/exact';
import type { VaultEntry } from './item-vault/model';
import { EquipmentSummary } from './EquipmentCard';
import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { EQUIPMENT_SLOTS, getEquippedItem } from './character-model';
import { useLab } from './intelligence/lab';
import { ItemLoading, useItemDataDemand, useItems } from './ItemWorkspace';
import { ProposalPreview } from './ProposalPreview';
import { weaponSetsFor } from './weaponSets';
import type { StoredItemSnapshot } from './item-editor/item-bridge';
import { useCalculationData } from './Comparison';
import { evaluateBuild } from './evaluation';
import { legacyHandoffBlock } from './item-vault/legacy';

export function ItemDestination({ snapshot, entry }: { snapshot: StoredItemSnapshot; entry?: VaultEntry }) {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const { data: calculationData } = useCalculationData();
  const { build, entries, id, encounter } = useLab();
  const [slot, choose] = useState('');
  const [target, select] = useState<number>();
  const exact = useMemo(() => data && catalog && exactVaultItem(snapshot, data, catalog), [snapshot, data, catalog]);
  const item = exact ?? snapshot.item;
  const incomplete = !exact && (item.clipboardText != null || item.pobReference != null);
  const special = item.special as Record<string, unknown> | undefined;
  const corruption = item.corruption as { enchantments?: unknown[] } | undefined;
  const modifierRows = Array.isArray(item.modifiers) ? item.modifiers as Array<Record<string, unknown>> : [];
  const blocked = legacyHandoffBlock(snapshot) ?? (item.pending ? 'Resolve the pending Abyss choice before equipping this item.'
    : item.forgemark ? 'Resolve the marked modifier at the Reforging Bench before equipping this item.'
    : item.siphon ? 'Siphoned values are not included in this equipment calculation.'
    : item.sanctification ? 'Sanctification scaling is not included in this equipment calculation.'
      : item.socketTopology ? 'Converted Jewel socket topology is not supported by this equipment destination.'
        : item.perfectFlux ? 'Perfect Flux skill-level overrides are not included in this character calculation.'
    : item.instilledNotable !== undefined ? 'Instilled Notable state cannot be represented by this equipment handoff.'
      : item.skillGemLevel !== undefined ? 'Skill gems cannot be equipped as items in this slot.'
    : special?.destroyed ? 'Destroyed items cannot be equipped.'
      : special?.sanctified ? 'Sanctified state cannot be represented by this equipment handoff.'
        : special?.hinekoraLock ? "Hinekora's Lock state cannot be represented by this equipment handoff."
            : special?.putrefied ? 'Putrefied item state cannot be represented by this equipment handoff.'
                : special?.uniqueRecipe ? 'Runeforged unique effects are not modeled for this character handoff.'
              : corruption?.enchantments?.length ? 'Corruption enchantment effects are not represented in this equipment handoff.'
            : modifierRows.some(line => line.origin === 'emotion' || /emotion/i.test(String(line.sourceId ?? '')))
              ? 'Emotion modifier source cannot be represented by this equipment handoff.' : null);
  const unique = data?.uniques?.find(u => u.id === item.itemId && u.baseId === item.baseId);
  const base = data?.catalog.bases.find(b => b.id === item.baseId &&
    (item.rarity === 'Unique' ? unique?.itemClass === item.itemClass : b.itemClass === item.itemClass));
  const destinations = calculationData && supportedSlots(build, item, calculationData);
  const slots = EQUIPMENT_SLOTS.filter(s => destinations ? destinations.includes(s.key) : base?.allowedSlots.includes(s.key));
  const selected = slots.find(s => s.key === slot) ?? slots[0];
  const sets = weaponSetsFor(build);
  const active = sets.find(n => n === build.weaponSet) ?? 1;
  const set = selected?.weapon ? sets.find(n => n === target) ?? active : active;
  const requirement = useMemo(() => {
    if (!selected || incomplete) return {};
    if (!calculationData) return { reason: 'Loading local calculation inputs; item requirements are not verified yet.' };
    try {
      const { changes } = replacementPatch(build, selected.key, set, item);
      const candidate = { ...build, ...(selected.weapon ? { weaponSet: set } : {}), ...changes };
      const evaluation = evaluateBuild(candidate, calculationData, encounter.penalty, encounter.enemy, undefined, encounter);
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
  }, [build, calculationData, encounter, incomplete, item, selected?.key, selected?.weapon, set]);
  if (!data) return <ItemLoading/>;
  if (blocked) return <section className="item-destination" aria-label="Build destination"><p role="alert">{blocked}</p></section>;
  if (!selected) return <p>No verified equipment destination for this reference.</p>;
  if (incomplete) return <p role="status">Compare all slots · Need more information. Paste full item text or confirm the rolls in the Rare Editor.</p>;
  const proposal = replacementPatch(build, selected.key, set, item);
  const before = getEquippedItem(build, selected.key, set);
  const other = selected.weapon && getEquippedItem(build, selected.key === 'main-hand' ? 'off-hand' : 'main-hand', set);
  const main = selected.key === 'main-hand' ? base : other &&
    data?.catalog.bases.find(b=>b.id===other.baseId);
  const reviewHands = other && main && (main.tags.includes('two_hand_weapon') || main.tags.includes('twohand'));
  return <section className="item-destination" aria-label="Build destination">
    <h3>{entries.find(e => e.id === id)?.name} · Set {set}</h3>
    {exact ? <CompareSlots item={exact} entry={entry} destination={slot} onChoose={choose} canSave={false}/> :
      <p>Compare all slots · Need more information. Paste full item text or confirm exact rolls in the Rare Editor.</p>}
    <div className="item-fields">
    <label>Destination slot<SpringSelect aria-label="Destination slot" value={selected.key} onChange={e => choose(e.target.value)}>
      {slots.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
    </SpringSelect></label>
    {selected.weapon && <label>Weapon set<SpringSelect aria-label="Destination weapon set" value={set} onChange={e => select(Number(e.target.value))}>
      {sets.map(n => <option key={n} value={n}>{'Set ' + n}</option>)}
    </SpringSelect></label>}
    </div>
    <div><small>Currently equipped{before ? '' : ' · Empty'}</small>{before && <EquipmentSummary item={before}/>}</div>
    {proposal.removed ? <p role="note">This change also removes {proposal.removed} from the off hand.</p> : other && <p role="note">Review hand compatibility with {other.name}. Two-handed and off-hand exceptions are unverified.</p>}
    {requirement.reason && <p role="alert">{requirement.reason}</p>}
    <small>Partial model. Check attributes and unsupported effects before applying.</small>
    {!proposal.removed && reviewHands && <p role="alert">Two-handed combination requires manual review. The comparison does not verify this pairing.</p>}
    <ProposalPreview build={build} compareSet={set} label={item.name + ' · ' + selected.label + ' · set ' + set}
      changes={proposal.changes}/>
  </section>;
}
