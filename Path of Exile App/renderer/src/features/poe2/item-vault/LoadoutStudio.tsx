import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EQUIPMENT_SLOTS, getEquippedItem, type Poe2EquipmentSlot } from '../character-model';
import { EquipmentSummary } from '../EquipmentCard';
import { useLab } from '../intelligence/lab';
import { useCalculationData } from '../Comparison';
import { evaluateBuild } from '../evaluation';
import { ProposalPreview } from '../ProposalPreview';
import { useItemVault } from './provider';
import { activeSet, eligibleSlots, LoadoutStore, outfitCandidate, type Loadout, type Outfit, type StagedPiece } from './loadouts';
import { stageInventory } from './inventory-model';
import type { ItemData } from './model';
import './loadouts.css';

let sessionStore: LoadoutStore | undefined;
function getStore() {
  return sessionStore ??= new LoadoutStore();
}

export function LoadoutStudio({ data, request }: { data: ItemData; request?: { token: number; entries: StagedPiece[] } }) {
  const vault = useItemVault();
  const lab = useLab();
  const [store] = useState(getStore);
  const [expanded, expand] = useState(false);
  const [, refresh] = useState(0);
  const [pieces, stage] = useState<Outfit>({});
  const [name, rename] = useState('');
  const [message, report] = useState('');
  const [deleteRow, askDelete] = useState<Loadout>();
  const consumed = useRef<number | undefined>(undefined);
  const studio = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!request || consumed.current === request.token) return;
    consumed.current = request.token;
    expand(true);
    if (vault.status === 'conflict') report('Reload to review changed Vault entries.');
    else {
      const result = stageInventory(pieces, request.entries, vault.entries, data, lab.build);
      stage(result.pieces);
      report(result.staged + ' staged · ' + result.skipped + ' skipped (already staged, incompatible, or no free slot).');
    }
    requestAnimationFrame(() => studio.current?.scrollIntoView({ block: 'start' }));
  }, [request, data, pieces, vault.entries, vault.status, lab.build]);
  const count = Object.keys(pieces).length;
  const set = activeSet(lab.build);
  const { data: calcData, error: dataError } = useCalculationData(count > 0);
  const options = useMemo(() => Object.fromEntries(EQUIPMENT_SLOTS.map(s => [
    s.key, vault.entries.filter(e => eligibleSlots(e, data, lab.build).some(slot => slot.key === s.key)),
  ])), [vault.entries, data, lab.build]);
  const candidate = useMemo(() => {
    if (!count) return {};
    try {
      if (vault.status === 'conflict') throw Error('Reload the Vault before previewing changed entries.');
      return { build: outfitCandidate(lab.build, pieces, vault.entries, data) };
    } catch (error) {
      return { error: String(error) };
    }
  }, [count, vault.status, lab.build, pieces, vault.entries, data]);
  const evaluation = useMemo(() => {
    if (!candidate.build || !calcData) return;
    try {
      return evaluateBuild(candidate.build, calcData, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter);
    } catch { return; }
  }, [candidate.build, calcData, lab.encounter]);

  function pick(slot: Poe2EquipmentSlot, id: string) {
    const result = { ...pieces };
    const entry = vault.entries.find(e => e.id === id);
    if (entry) result[slot] = { id: entry.id, updatedAt: entry.updatedAt };
    else delete result[slot];
    stage(result);
  }
  function persist(action: () => void, success: string) {
    try {
      action();
      report(success);
    } catch (error) { report(String(error)); }
    refresh(n => n + 1);
  }

  return <section ref={studio} className="item-box loadout-studio" aria-label="Loadout studio">
    <header className="loadout-heading">
      <div><h3>Loadout studio</h3><small>{lab.entries.find(e => e.id === lab.id)?.name} · Weapon set {set}</small></div>
      <div className="loadout-progress" aria-label={count + ' of 10 slots staged'}>
        {EQUIPMENT_SLOTS.map(s => <span key={s.key} data-staged={!!pieces[s.key]} title={s.label}/>)}
        <strong>{count}/10</strong>
      </div>
      <Button variant="outline" size="sm" aria-expanded={expanded} aria-controls={expanded ? 'loadout-plan' : undefined} onClick={() => expand(open => !open)}>{expanded ? 'Collapse' : 'Open studio'}</Button>
    </header>
    {store.warning && <p role="alert">{store.warning}</p>}
    {expanded && <div className="loadout-plan" id="loadout-plan">
    <p>Plan multiple equipment swaps together. Empty staging slots keep the current equipment. Saved loadouts keep the Vault revisions you select.</p>
    <div className="loadout-slots">
      {EQUIPMENT_SLOTS.map(slot => {
        const current = getEquippedItem(lab.build, slot.key, set);
        const piece = pieces[slot.key];
        const entry = vault.entries.find(e => e.id === piece?.id);
        const valid = !!entry && entry.updatedAt === piece?.updatedAt;
        const chosenElsewhere = Object.entries(pieces).filter(([key]) => key !== slot.key).map(([, value]) => value?.id);
        const available = options[slot.key] ?? [];
        const source = slot.weapon ? 'weapon-set-' + set + ':' + slot.key : 'equipment:' + slot.key;
        const requirement = evaluation?.result.requirements.find(row => row.sourceId === source);
        return <article key={slot.key} className="loadout-slot" data-staged={!!piece}>
          <h4>{slot.label}</h4>
          <div className="loadout-current">
            <small>Current</small>
            {current ? <EquipmentSummary item={current}/> : <small>Empty</small>}
          </div>
          <label>Staged replacement
            <SpringSelect aria-label={'Stage ' + slot.label} value={piece?.id ?? ''} onChange={e => pick(slot.key, e.target.value)}>
              <option value="">Keep current</option>
              {piece && !available.some(e => e.id === piece.id) && <option value={piece.id}>Unavailable vault item</option>}
              {available.map(e => <option key={e.id} value={e.id} disabled={chosenElsewhere.includes(e.id)}>{e.label}</option>)}
            </SpringSelect>
          </label>
          {piece && (valid && entry ?
            <EquipmentSummary item={entry.snapshot.item} label={entry.label}/> :
            <p role="alert">Vault item changed or missing. Choose again.
              {entry && <Button size="sm" variant="outline" onClick={() => pick(slot.key, entry.id)}>Restage current copy</Button>}
            </p>)}
          {piece && valid && evaluation && <small className="loadout-requirement" data-status={requirement?.status ?? 'unknown'}>
            {requirement?.status === 'met' ? 'Requirements met' :
              requirement ? [...requirement.reasons, ...Object.entries(requirement.deficits).map(([stat, value]) => stat + ' short by ' + value)].join(' ') || 'Requirements ' + requirement.status :
              'Requirements unavailable'}
          </small>}
        </article>;
      })}
    </div>
    <div className="loadout-actions">
      <label>Loadout name<Input maxLength={120} placeholder="e.g. Cold resistance swap" value={name} onChange={e => rename(e.target.value)}/></label>
      <Button variant="outline" disabled={!candidate.build || !name.trim() || store.rows.length >= 30} onClick={() => persist(() => store.save(name, pieces), 'Saved loadout.')}>Save loadout</Button>
      <Button variant="ghost" disabled={!count} onClick={() => stage({})}>Clear staging</Button>
      {candidate.build && <ProposalPreview build={lab.build} changes={candidate.build} label={name.trim() || 'Staged outfit'} compareSet={set} triggerLabel="Compare entire outfit"/>}
    </div>
    {candidate.error && <p role="alert">{candidate.error}</p>}
    {count > 0 && candidate.build && (!evaluation ?
      <p role="status">{dataError || (calcData ? 'Requirements are unavailable.' : 'Loading requirements…')}</p> :
      evaluation.legality.equipment !== 'verified' &&
      <p role="alert">{evaluation.legality.equipment === 'illegal' ? 'The resulting equipment combination is illegal.' :
        'The resulting equipment combination remains unverified.'} Review diagnostics before equipping.</p>)}
    {message && <p role="status">{message}</p>}
    {store.rows.length > 0 && <div className="loadout-saved">
      <h4>Saved loadouts · {store.rows.length}/30</h4>
      {store.rows.map(row => <div key={row.id}>
        <span><strong>{row.name}</strong><small>{Object.keys(row.pieces).length} staged pieces</small></span>
        <Button size="sm" variant="outline" onClick={() => { stage(structuredClone(row.pieces)); rename(row.name); report('Loaded for review.'); }}>Load for review</Button>
        <Button size="sm" variant="ghost" onClick={() => askDelete(row)}>Delete</Button>
      </div>)}
    </div>}
    </div>}
    <Dialog open={!!deleteRow} onOpenChange={open => { if (!open) askDelete(undefined); }}>
      <DialogContent>
        <DialogTitle>Delete {deleteRow?.name}?</DialogTitle>
        <DialogDescription>Remove this saved loadout from the studio.</DialogDescription>
        <Button variant="outline" onClick={() => askDelete(undefined)}>Cancel</Button>
        <Button onClick={() => { if (deleteRow) persist(() => store.remove(deleteRow.id), 'Removed saved loadout.'); askDelete(undefined); }}>Confirm delete</Button>
      </DialogContent>
    </Dialog>
  </section>;
}
