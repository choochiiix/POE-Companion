import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCalculationData } from '../Comparison';
import { EQUIPMENT_SLOTS } from '../character-model';
import { useLab } from '../intelligence/lab';
import { useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { goalKeys, goalLabels } from './goals';
import { CompareSlots, describeRolls } from './CompareSlots';
import { exactVaultItem } from './exact';
import { supportedSlots } from './compare';
import { useDecisionPlan } from './plan';
import { openTool } from '../tools';

export function MatchingItems() {
  const plan = useDecisionPlan();
  const vault = useItemVault();
  const lab = useLab();
  const { data, catalog } = useItems();
  const { data: calculations } = useCalculationData(!!plan);
  const [notice, report] = useState('');
  const matches = useMemo(() => {
    if (!plan || !data || !catalog || !calculations || vault.status === 'conflict') return [];
    return vault.entries.flatMap(entry => {
      const item = exactVaultItem(entry.snapshot, data, catalog);
      return item && supportedSlots(lab.build, item, calculations).includes(plan.slot) ? [{ entry, item }] : [];
    });
  }, [data, catalog, calculations, plan?.slot, vault, lab.build]);
  if (!plan) return null;
  const slot = EQUIPMENT_SLOTS.find(row => row.key === plan.slot)?.label;
  const criteria = [slot + ' · ' + plan.item.baseType, describeRolls(plan.rolls), 'Character minimums',
    ...goalKeys.filter(key => plan.goals[key] !== undefined).map(key => goalLabels[key] + ' ≥ ' + plan.goals[key])].filter(Boolean).join('\n');
  const source = vault.entries.find(entry => entry.id === plan.vaultId);
  return <section className="decision-match" tabIndex={-1} aria-label="Saved replacement plan">
    <strong>{plan.name} · {slot} · {String(plan.item.baseType ?? plan.item.name)}</strong>
    <p>Search for {describeRolls(plan.rolls) || 'an exact replacement'}. Check the character minimums before spending.</p>
    {plan.temporary && <p role="status">This plan will be lost on reload.</p>}
    {plan.stale && <p role="status">The saved comparison needs a fresh check. Review the selected item and save its plan again.</p>}
    <div className="decision-actions">
      <Button size="sm" variant="outline" onClick={async () => {
        try { await navigator.clipboard.writeText(criteria); report('Criteria copied.'); }
        catch { report(criteria); }
      }}>Copy criteria</Button>
      <Button size="sm" disabled={plan.stale} onClick={() => openTool('craftGoal')}>Draft a craft</Button>
    </div>
    {notice && <p role="status">{notice}</p>}
    <details><summary>Owned alternatives · {matches.length} exact copies for {slot}</summary>
      {matches.map(({ entry, item }) => <div key={entry.id}>
        <strong>{entry.label} · {entry.id.slice(0, 6)}</strong>
        <CompareSlots item={item} entry={entry}/>
      </div>)}
      {!matches.length && <p>Paste a full offer or save an exact item from the Rare Editor.</p>}
    </details>
    {plan.vaultId && (!source || source.updatedAt !== plan.vaultRevision) ?
      <p>The Vault copy changed. Select the current version again.</p> :
      <CompareSlots item={plan.item} entry={source} canSave={false}/>}
  </section>;
}
