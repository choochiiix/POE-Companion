import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { PasteItem } from '../PasteItem';
import { exactVaultItem } from '../decisions/exact';
import { CompareSlots } from '../decisions/CompareSlots';
import { EquipmentSummary } from '../EquipmentCard';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { activeSet, eligibleSlots, outfitCandidate } from '../item-vault/loadouts';
import { getEquippedItem, isRecord, type Poe2EquipmentSlot } from '../character-model';
import { useLab } from '../intelligence/lab';
import { ComparisonStatus, useCalculationData, fmt } from '../Comparison';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation';
import type { Build } from '../platform';
import { modifierDiff } from './swap-model';

const attributes = ['strength', 'dexterity', 'intelligence'] as const;
type Props = { build: Build; onNavigate: () => void; slot: Poe2EquipmentSlot; label: string };

export function GearSwap({ build, slot, label, onNavigate }: Props) {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const vault = useItemVault();
  const lab = useLab();
  const [selection, select] = useState<{ id: string; updatedAt: number }>();
  const [notice, report] = useState<{ text: string; error?: boolean }>();
  const set = activeSet(build);
  const beforeItem = getEquippedItem(build, slot, set);
  const entry = vault.entries.find(item => item.id === selection?.id);
  const exact = useMemo(() => entry && catalog && data && exactVaultItem(entry.snapshot, data, catalog),
    [entry, data, catalog]);
  const afterItem = exact ?? entry?.snapshot.item;
  const [target, changeTarget] = useState(slot);
  const incomplete = !exact && (afterItem?.clipboardText != null || afterItem?.pobReference != null);
  const candidates = useMemo(() => data ?
    vault.entries.filter(entry => eligibleSlots(entry, data, build).some(option => option.key === slot)) : [],
  [data, vault.entries, slot, build]);
  const { data: calculations, error: calculationError } = useCalculationData(Boolean(selection));
  const validEncounter = Number.isFinite(lab.encounter.penalty) && lab.encounter.penalty >= -200 && lab.encounter.penalty <= 0 &&
    Number.isFinite(lab.encounter.enemy) && lab.encounter.enemy >= -100 && lab.encounter.enemy <= 100;
  const candidate = useMemo(() => {
    if (!selection || !data) return {};
    try {
      if (vault.status === 'conflict') throw Error('Reload to review changed Vault entries.');
      return { build: outfitCandidate(build, { [slot]: selection }, vault.entries, data) };
    } catch (error) { return { error: String(error) }; }
  }, [build, data, selection, slot, vault.entries, vault.status]);
  const pair = useMemo(() => {
    if (exact || !candidate.build || !calculations || !validEncounter) return;
    try {
      const evaluate = (value: Build) => evaluateBuild(value, calculations, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter);
      return { before: evaluate(build), after: evaluate(candidate.build) };
    } catch { return; }
  }, [build, candidate.build, exact, calculations, lab.encounter, validEncounter]);
  const weapon = slot === 'main-hand' || slot === 'off-hand';
  const other = weapon ? getEquippedItem(build, slot === 'main-hand' ? 'off-hand' : 'main-hand', set) : null;
  const sourceId = weapon ? 'weapon-set-' + set + ':' + slot : 'equipment:' + slot;
  const requirement = pair?.after.result.requirements.find(row => row.sourceId === sourceId);
  const legality = pair?.after.legality.equipment;
  const gate = pair && candidate.build ? comparisonGate(build, candidate.build, pair.before, pair.after, validEncounter) : undefined;
  const differences = afterItem ? modifierDiff(beforeItem, afterItem) : undefined;
  const stale = JSON.stringify(build) !== JSON.stringify(lab.build);
  const permitted = Boolean(!incomplete && candidate.build && requirement?.status === 'met' && legality === 'verified' && !stale);
  const name = entry?.label ?? '';
  const pending = !validEncounter ? 'Review the active encounter inputs before comparing.' :
    calculationError || (calculations ? 'Comparison evidence unavailable.' : 'Loading calculation evidence…');
  const changes = attributes.map(stat => pair && gate?.canCompareMetric('attributes.' + stat)
    ? shift(pair.before.result.attributes[stat].value, pair.after.result.attributes[stat].value)?.delta : undefined);
  const blocked = changes.filter(change => change === undefined).length;
  const status = !selection ? (candidates.length ? 'Choose a Vault item.' : 'No compatible Vault items.') :
    !pair ? pending : (permitted ? 'Ready to try.' : 'Review required.') +
      (blocked ? ` ${blocked} of ${attributes.length} attribute changes blocked.` : ' Attribute changes available.');

  function choose(id: string) {
    const selected = candidates.find(entry => entry.id === id);
    changeTarget(slot);
    select(selected ? { id: selected.id, updatedAt: selected.updatedAt } : undefined);
    report(undefined);
  }

  function tryOn() {
    if (!permitted || !candidate.build || !selection || !data) return;
    try {
      if (JSON.stringify(lab.build) !== JSON.stringify(build) || vault.status === 'conflict')
        throw Error('Build or Vault changed. Review the swap again.');
      const next = outfitCandidate(lab.build, { [slot]: selection }, vault.entries, data);
      if (JSON.stringify(next) !== JSON.stringify(candidate.build)) throw Error('Swap inputs changed. Review again.');
      if (!lab.create((label + ' · ' + name).slice(0, 120), next))
        throw Error('New variant could not be saved. Review Lab storage status.');
      report({ text: 'Created and selected separate build variant.' });
      select(undefined);
    } catch (error) { report({ text: String(error), error: true }); }
  }

  return <section className="gear-swap" aria-label="Compare with Vault equipment">
    <ComparisonStatus message={!data || exact || candidate.error || notice ? '' : [label, name, status].filter(Boolean).join('. ')}/>
    <header className="gear-swap-heading">
      <div><h3>Try a Vault swap</h3><small>Review a separate build variant</small></div>
      <PasteItem build={build} onNavigate={onNavigate}/>
      {selection && !exact && <span className="gear-swap-state" data-ready={permitted}>{permitted ? 'Ready to try' : 'Review required'}</span>}
    </header>
    {!data ? <ItemLoading/> : <>
      <label>Vault item · {candidates.length} compatible
        <SpringSelect aria-label={'Compare Vault item for ' + label} value={selection?.id ?? ''} onChange={e => choose(e.target.value)}>
          <option value="">Choose a Vault item</option>
          {selection && !candidates.some(entry => entry.id === selection.id) && <option value={selection.id}>Unavailable Vault item</option>}
          {candidates.map(entry => <option key={entry.id} value={entry.id}>{entry.favorite ? '★ ' : ''}{entry.label}</option>)}
        </SpringSelect>
      </label>
      {!candidates.length && <small>Save a compatible equipment reference or design to the Item Vault.</small>}
    </>}
    {selection && entry && exact && candidate.build && !stale &&
      <CompareSlots key={entry.id} open item={exact} entry={entry} destination={target}
        onChoose={changeTarget} onNavigate={onNavigate}/>}
    {incomplete && <p>Paste the complete item with requirements and exact rolls to try a swap.</p>}
    {selection && target === slot && entry && afterItem && <div className="gear-swap-pair">
      <div><small>Current</small>{beforeItem ? <EquipmentSummary item={beforeItem}/> : <p>Empty slot</p>}</div>
      <div><small>Vault candidate · {entry.snapshot.status}</small><EquipmentSummary item={afterItem} label={entry.label}/></div>
    </div>}
    {selection && candidate.error && <p role="alert">{candidate.error} {entry && <Button size="sm" variant="outline" onClick={() => choose(entry.id)}>Review current Vault copy</Button>}</p>}
    {selection && target === slot && !candidate.error && afterItem && <div className="gear-swap-table" tabIndex={0} role="region" aria-label={label + ' item requirements'}>
      <table aria-label={'Requirements for ' + name + ' versus current item'}>
      <thead><tr><th scope="col">Item requirement</th><th scope="col">Current</th><th scope="col">Vault</th></tr></thead>
      <tbody>{(['level', ...attributes] as const).map(stat => {
        const value = (item: typeof beforeItem | typeof afterItem) => {
          const requirements = item?.requirements;
          const amount = isRecord(requirements) ? requirements[stat] : undefined;
          return typeof amount === 'number' ? amount : '—';
        };
        return <tr key={stat}><th scope="row">{stat}</th><td>{value(beforeItem)}</td><td>{value(afterItem)}</td></tr>;
      })}</tbody>
    </table></div>}
    {target === slot && differences && <div className="gear-swap-mods">
      {(['removed', 'added', 'unchanged'] as const).map(kind =>
        <details key={kind}>
          <summary>{kind[0].toUpperCase() + kind.slice(1)} source lines · {differences[kind].length}</summary>
          <ul>{differences[kind].map((line, index) => <li key={index}><small>{line.band}</small>{' ' + line.text}</li>)}</ul>
        </details>)}
      {entry?.snapshot.warnings.length ? <details><summary>Source evidence · {entry.snapshot.warnings.length} notes</summary>
        {entry.snapshot.warnings.map((warning, index) => <p key={index}>{warning}</p>)}</details> : null}
    </div>}
    {!exact && candidate.build && !pair && <p>{pending}</p>}
    {pair && <div className="gear-swap-table" tabIndex={0} role="region" aria-label={label + ' attribute changes'}>
      <table aria-label={'Build attributes with ' + name}>
      <thead><tr><th scope="col">Build attribute</th><th scope="col">Current</th><th scope="col">Swap</th><th scope="col">Change</th></tr></thead>
      <tbody>{attributes.map((stat, index) => {
        const metric = 'attributes.' + stat;
        const before = pair.before.result.attributes[stat].value;
        const after = pair.after.result.attributes[stat].value;
        const delta = changes[index];
        const value = (n: number | null, evaluation: typeof pair.before) => n === null ? '—' :
          fmt(n) + (evaluateBuildMetricEligibility(evaluation, metric).status === 'eligible' ? '' : ' · provisional');
        return <tr key={stat}><th scope="row">{stat}</th><td>{value(before, pair.before)}</td><td>{value(after, pair.after)}</td>
          <td>{delta === undefined ? <details><summary aria-label={'Blocked change for ' + stat + '. Show reason'}>Blocked</summary>
            {gate?.blockedReason(metric)}</details> : (delta > 0 ? '+' : '') + fmt(delta)}</td></tr>;
      })}</tbody>
    </table></div>}
    {pair && <div className="gear-swap-evidence">
      {other && <p>Other hand · {String(other.name ?? other.baseType)} · active set {set}</p>}
      {requirement?.status === 'met' ? <p>Candidate requirements met.</p> :
        <p>{requirement ? [...requirement.reasons, ...Object.entries(requirement.deficits).map(([key, value]) => key + ' short by ' + value)].join(' ') ||
          'Requirement status: ' + requirement.status : 'Candidate requirements are unavailable.'}</p>}
      {legality !== 'verified' && <p>{legality === 'illegal' ?
        'Resulting equipment combination is illegal. Review hand and item requirements.' :
        'Resulting equipment combination remains unverified. Trial creation is blocked.'}</p>}
      {stale && <p role="alert">Active build changed. Review the swap again.</p>}
      <Button disabled={!permitted} onClick={tryOn}>Create separate variant</Button>
      <small>Only the new trial build is selected after creation.</small>
    </div>}
    {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {vault.warning && <p role="alert">{vault.warning}</p>}
  </section>;
}
