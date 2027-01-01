import { useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ArrowRight } from '@/components/ui/icons';
import { SpringSelect } from '@/components/ui/spring-select';
import { PasteItem } from '../PasteItem';
import { equippedWarnings } from '../decisions/compare';
import { exactVaultItem } from '../decisions/exact';
import { CompareSlots, RequirementTable } from '../decisions/CompareSlots';
import { slotLabel, SwapContext, SwapItem } from '../decisions/SwapOverview';
import { EquipmentSummary } from '../EquipmentCard';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { activeSet, eligibleSlots, outfitCandidate } from '../item-vault/loadouts';
import { equipmentItems, getEquippedItem, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { useLab } from '../intelligence/lab';
import { ComparisonStatus, useCalculationData, fmt } from '../Comparison';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation';
import type { Build } from '../platform';
import { gearIcon } from './model';
import { modifierDiff } from './swap-model';

const attributes = ['strength', 'dexterity', 'intelligence'] as const;
type Props = { build: Build; onNavigate: () => void; slot: Poe2EquipmentSlot };

function ModifierLines({ lines }: { lines: ReturnType<typeof modifierDiff>['removed'] }) {
  return <ul>{lines.map(({ band, text }, index) => <li key={index}>
    <small>{band}</small>{' '}
    <span>{text.split(/([+-]?\d+(?:\.\d+)?%?)/).map((part, i) =>
      i % 2 ? <b key={i}>{part}</b> : part)}</span>
  </li>)}</ul>;
}

function ModifierChanges({ before, after, label }: {
  before: Poe2ItemRecord | null;
  after: Poe2ItemRecord;
  label: string;
}) {
  const id = useId();
  const { removed, added, unchanged } = modifierDiff(before, after);
  const changed = removed.length + added.length > 0;
  const counts = [
    removed.length && removed.length + ' removed',
    added.length && added.length + ' added',
    unchanged.length && unchanged.length + ' unchanged',
  ].filter(Boolean).join(' · ');
  return <div className="gear-swap-mods">
    <details>
      <summary aria-controls={id + (unchanged.length ? ' ' + id + '-shared' : '')}>
        Modifier changes <span>{counts || 'No recorded modifiers'}</span>
      </summary>
      <div className="gear-swap-lines" data-change="removed">
        <h4>
          {changed && before && <span>{removed.length ? 'Removed' : 'None removed'}</span>}
          {before ? 'Equipped · ' + label : label}
          <strong>{before ? String(before.name || before.baseType || 'Unnamed item') : 'Empty slot'}</strong>
        </h4>
        {removed.length > 0 && <ModifierLines lines={removed}/>}
      </div>
    </details>
    <div id={id} className="gear-swap-lines" data-change="added">
      <h4>
        {changed && <span>{added.length ? 'Added' : 'None added'}</span>}
        Vault candidate
        <strong>{String(after.name || after.baseType || 'Unnamed item')}</strong>
      </h4>
      {added.length > 0 && <ModifierLines lines={added}/>}
    </div>
    {unchanged.length > 0 && <div id={id + '-shared'} className="gear-swap-lines" data-change="shared">
      <h4>Unchanged</h4>
      <ModifierLines lines={unchanged}/>
    </div>}
  </div>;
}

export function GearSwap({ build, slot: initialSlot, onNavigate }: Props) {
  useItemDataDemand();
  const { data, catalog } = useItems();
  const vault = useItemVault();
  const lab = useLab();
  const [selection, select] = useState<{ id: string; updatedAt: number }>();
  const [notice, report] = useState<{ text: string; error?: boolean }>();
  const picker = useRef<HTMLSelectElement>(null);
  const set = activeSet(build);
  const [slot, changeTarget] = useState(initialSlot);
  const label = slotLabel(slot);
  const previewTitle = slot.startsWith('ring-') ? 'Preview ring swap' : 'Preview item swap';
  const beforeItem = getEquippedItem(build, slot, set);
  const equipment = useMemo(() => equipmentItems(catalog), [catalog]);
  const entry = vault.entries.find(item => item.id === selection?.id);
  const exact = useMemo(() => entry && catalog && data && exactVaultItem(entry.snapshot, data, catalog),
    [entry, data, catalog]);
  const afterItem = exact ?? entry?.snapshot.item;
  const unresolved = Array.isArray(afterItem?.unresolvedLines) ? afterItem.unresolvedLines : [];
  const incomplete = !exact && (afterItem?.clipboardText != null || afterItem?.pobReference != null || unresolved.length > 0);
  const candidates = useMemo(() => data ?
    vault.entries.filter(entry => eligibleSlots(entry, data, build).some(option => option.key === slot)) : [],
  [data, vault.entries, slot, build]);
  const latest = !selection && candidates.length ? candidates.reduce((a, b) =>
    a.createdAt >= b.createdAt ? a : b) : undefined;
  const validEncounter = Number.isFinite(lab.encounter.penalty) && lab.encounter.penalty >= -200 && lab.encounter.penalty <= 0 &&
    Number.isFinite(lab.encounter.enemy) && lab.encounter.enemy >= -100 && lab.encounter.enemy <= 100;
  const candidate = useMemo(() => {
    if (!selection || !data) return {};
    try {
      if (vault.status === 'conflict') throw Error('Reload to review changed Vault entries.');
      return { build: outfitCandidate(build, { [slot]: selection }, vault.entries, data) };
    } catch (error) { return { error: String(error) }; }
  }, [build, data, selection, slot, vault.entries, vault.status]);
  // Exact items use CompareSlots. Partial references have source evidence only.
  const baselineWarnings = !exact && candidate.build ? equippedWarnings(build, set) : [];
  const referenceBuild = !exact && !incomplete && !baselineWarnings.length ? candidate.build : undefined;
  const { data: calculations, error: calculationError } = useCalculationData(Boolean(referenceBuild));
  const pair = useMemo(() => {
    if (!referenceBuild || !calculations || !validEncounter) return;
    try {
      const evaluate = (value: Build) => evaluateBuild(value, calculations, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter);
      return { before: evaluate(build), after: evaluate(referenceBuild) };
    } catch { return; }
  }, [build, referenceBuild, calculations, lab.encounter, validEncounter]);
  const weapon = slot === 'main-hand' || slot === 'off-hand';
  const other = weapon ? getEquippedItem(build, slot === 'main-hand' ? 'off-hand' : 'main-hand', set) : null;
  const sourceId = weapon ? 'weapon-set-' + set + ':' + slot : 'equipment:' + slot;
  const requirement = pair?.after.result.requirements.find(row => row.sourceId === sourceId);
  const legality = pair?.after.legality.equipment;
  const gate = pair && candidate.build ? comparisonGate(build, candidate.build, pair.before, pair.after, validEncounter) : undefined;
  const stale = JSON.stringify(build) !== JSON.stringify(lab.build);
  const permitted = Boolean(!incomplete && candidate.build && requirement?.status === 'met' && legality === 'verified' && !stale);
  const name = entry?.label ?? '';
  const pending = !validEncounter ? 'Review the active encounter inputs before comparing.' :
    calculationError || (calculations ? 'Comparison evidence unavailable.' : 'Loading calculation evidence…');
  const deltas = attributes.map(stat => pair && gate?.canCompareMetric('attributes.' + stat)
    ? shift(pair.before.result.attributes[stat].value, pair.after.result.attributes[stat].value)?.delta : undefined);
  const blocked = deltas.filter(change => change === undefined).length;
  const status = !selection ? (candidates.length ? 'Choose a Vault item.' : 'No compatible Vault items.') :
    !pair ? pending : (permitted ? 'Ready to try.' : 'Review required.') +
      (blocked ? ` ${blocked} of ${attributes.length} attribute changes blocked.` : ' Attribute changes available.');

  function choose(id: string) {
    const selected = candidates.find(entry => entry.id === id);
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

  const changes = afterItem && <>
    <ModifierChanges before={beforeItem} after={afterItem} label={label}/>
    {unresolved.length > 0 && <details className="gear-swap-warnings">
      <summary>Unresolved lines · {unresolved.length}</summary>
      {unresolved.map((line, index) => <p key={index}>{line}</p>)}
    </details>}
    {entry?.snapshot.warnings.length ? <details className="gear-swap-warnings">
      <summary>Source {entry.snapshot.warnings.length === 1 ? 'warning' : 'warnings · ' + entry.snapshot.warnings.length}</summary>
      {entry.snapshot.warnings.map((warning, index) => <p key={index}>{warning}</p>)}
    </details> : null}
  </>;

  return <section className="gear-swap" aria-label="Compare with Vault equipment">
    <ComparisonStatus message={!data || exact || candidate.error || notice ? '' : [label, name, status].filter(Boolean).join('. ')}/>
    <header className="gear-swap-heading">
      {!selection && beforeItem && <div className="gear-swap-equipped">
        <SwapItem item={beforeItem} icon={gearIcon(beforeItem, slot, equipment)} note={'Equipped · ' + label}/>
      </div>}
      <div className="gear-swap-title">
        <DialogTitle>{selection ? previewTitle : 'Compare ' + label}</DialogTitle>
        <DialogDescription>{exact ? <SwapContext/> : 'Set ' + set + ' · Try swaps on a copy of this build.'}</DialogDescription>
      </div>
      {!data ? <ItemLoading/> : !selection && !candidates.length ?
        <p className="gear-swap-none">No items in your Vault fit {label}. Paste an item to compare it.</p> :
        <label>Item to try · {candidates.length} compatible
          <SpringSelect ref={picker} aria-label={'Compare Vault item for ' + label} title={entry?.label} value={selection?.id ?? ''}
            onChange={e => choose(e.target.value)}>
            <option value="">{candidates.length ? 'Choose a Vault item' : 'No compatible items in the Vault'}</option>
            {selection && !candidates.some(entry => entry.id === selection.id) && <option value={selection.id}>Unavailable Vault item</option>}
            {candidates.map(entry => <option key={entry.id} value={entry.id}>{entry.favorite ? '★ ' : ''}{entry.label}</option>)}
          </SpringSelect>
        </label>}
      <PasteItem build={build} initialSlot={slot} primary={!selection && !candidates.length} onNavigate={onNavigate}/>
      {latest && <button type="button" className="gear-swap-recent" onClick={() => {
        choose(latest.id);
        picker.current?.focus();
      }}>
        <span>Last saved</span> {latest.label} <ArrowRight size={15}/>
      </button>}
    </header>
    {selection && !exact && <span className="gear-swap-state" data-ready={permitted}>{permitted ? 'Ready to try' : 'Review required'}</span>}
    {selection && entry && exact && candidate.build && !stale && <>
      <CompareSlots key={entry.id} item={exact} entry={entry} destination={slot}
        overview={{
          item: exact, icon: gearIcon(exact, slot, equipment), note: 'Item Vault · ' + entry.snapshot.status,
          evidence: changes,
        }}
        onChoose={changeTarget} onNavigate={onNavigate}/>
    </>}
    {stale && <p role="alert">Active build changed. Review the swap again.</p>}
    {baselineWarnings.map(warning => <p key={warning} role="status">{warning}</p>)}
    {incomplete && <p role="alert">Paste the complete item with requirements and exact rolls to try a swap.</p>}
    {selection && !exact && entry && afterItem && <div className="gear-swap-pair">
      <div><small>Current</small>{beforeItem ? <EquipmentSummary item={beforeItem}/> : <p>Empty slot</p>}</div>
      <div><small>Vault candidate · {entry.snapshot.status}</small><EquipmentSummary item={afterItem} label={entry.label}/></div>
    </div>}
    {selection && candidate.error && <p role="alert">{candidate.error} {entry && vault.status !== 'conflict' &&
      <Button size="sm" variant="outline" onClick={() => choose(entry.id)}>Review current Vault copy</Button>}</p>}
    {(!exact || !candidate.build || stale) && <>
      {selection && !candidate.error && afterItem &&
        <RequirementTable before={beforeItem} after={afterItem} vaultSlot={label} candidateName={name}/>}
      {changes}
    </>}
    {referenceBuild && !pair && <p role="status">{!validEncounter ? 'Review the active encounter inputs before comparing.' : calculationError || (calculations ? 'Comparison evidence unavailable.' : 'Loading calculation evidence…')}</p>}
    {pair && <div className="gear-swap-table" tabIndex={0} role="region" aria-label={label + " attribute changes"}><table aria-label={ "Build attributes with " + name}>
      <thead><tr><th scope="col">Build attribute</th><th scope="col">Current</th><th scope="col">Swap</th><th scope="col">Change</th></tr></thead>
      <tbody>{attributes.map((stat, index) => {
        const metric = 'attributes.' + stat;
        const before = pair.before.result.attributes[stat].value;
        const after = pair.after.result.attributes[stat].value;
        const delta = deltas[index];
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
      <Button disabled={!permitted} onClick={tryOn}>Create separate variant</Button>
      <small>Only the new trial build is selected after creation.</small>
    </div>}
    {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {vault.warning && <p role="alert">{vault.warning}</p>}
  </section>;
}
