import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { useLab } from '../intelligence/lab';
import { PasteItem } from '../PasteItem';
import { CompareSlots, GoalEditor } from './CompareSlots';
import { exactVaultItem } from './exact';

export function DoctorChoices({ life }: { life: number | null }) {
  const lab = useLab();
  useItemDataDemand();
  const { data, catalog } = useItems();
  const vault = useItemVault();
  const [selection, choose] = useState('');
  const entry = vault.entries.find(e => e.id === selection);
  const item = useMemo(() => entry && data && catalog && exactVaultItem(entry.snapshot, data, catalog),
    [entry, data, catalog]);
  return <section className="decision-match" aria-label="Compare gear against goals">
    <h4>Check a replacement</h4>
    <GoalEditor life={life}/>
    <div className="decision-actions">
      <PasteItem build={lab.build}/>
      <label>Vault copy<SpringSelect value={selection} onChange={e => choose(e.target.value)}>
        <option value="">Choose an item</option>
        {vault.entries.map(e => <option key={e.id} value={e.id}>{e.label} · {e.id.slice(0, 6)}</option>)}
      </SpringSelect></label>
    </div>
    {entry && (vault.status === 'conflict' ? <p>Reload the changed Vault before comparing.</p> :
      item ? <CompareSlots key={entry.id} item={item} entry={entry} open/> :
        <p>Paste full item text or finish the exact rolls in the Rare Editor to compare this reference.</p>)}
  </section>;
}
