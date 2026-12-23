import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EquipmentSummary } from '../EquipmentCard';
import { ItemCard } from '../ItemCard';
import { modifierDiff } from '../gear-board/swap-model';
import { isRecord } from '../character-model';
import type { ItemData, VaultEntry } from './model';

export function BulkCompare({ entries, data, open, onClose }: {
  entries: VaultEntry[]; data: ItemData; open: boolean; onClose: () => void;
}) {
  const base = entries[0];
  function value(entry: VaultEntry, field: string) {
    const item = entry.snapshot.item;
    if (field === 'status') return entry.snapshot.status;
    if (field === 'source') return entry.source;
    if (field === 'sockets') return Array.isArray(item.sockets) ? item.sockets.length : '—';
    if (field === 'modifiers') return Array.isArray(item.modifiers) ? item.modifiers.length : '—';
    if (field.startsWith('req:')) {
      const requirements = item.requirements;
      const amount = isRecord(requirements) ? requirements[field.slice(4)] : undefined;
      return typeof amount === 'number' ? amount : '—';
    }
    return ['string', 'number'].includes(typeof item[field]) ? String(item[field]) : '—';
  }
  const fields = [
    ['baseType','Base'],['rarity','Rarity'],['itemLevel','Item level'],['quality','Quality'],
    ['qualityType','Quality type'],['sockets','Sockets'],['modifiers','Modifier lines'],['source','Source'],['status','Evidence'],
    ['req:level','Required level'],['req:strength','Required Strength'],['req:dexterity','Required Dexterity'],['req:intelligence','Required Intelligence'],
  ];
  return <Dialog open={open} onOpenChange={value => { if (!value) onClose(); }}>
    <DialogContent className="experiment-dialog vault-compare-dialog">
      <DialogTitle>Compare selected inventory</DialogTitle>
      <DialogDescription>Stored source profiles and rolls. Modifier changes are shown relative to the first selected copy.</DialogDescription>
      {entries.length < 2 || entries.length > 4 ? <p role="status">Choose two to four available Vault entries.</p> : <>
        <div className="vault-compare-scroll"><table><thead><tr><th>Property</th>{entries.map((entry, index) =>
          <th key={entry.id}>{entry.label}{index === 0 ? ' · Baseline' : ''}</th>)}</tr></thead><tbody>
          {fields.map(([field,label]) => <tr key={field}><th>{label}</th>{entries.map(entry =>
            <td key={entry.id}>{value(entry,field)}</td>)}</tr>)}
        </tbody></table></div>
        <div className="vault-compare-cards">{entries.map((entry,index) => {
          const diff = modifierDiff(base.snapshot.item,entry.snapshot.item);
          return <section key={entry.id}>
            <EquipmentSummary item={entry.snapshot.item} label={entry.label}/>
            <details><summary>Full item card</summary><ItemCard snapshot={entry.snapshot} data={data}/></details>
            {index > 0 && <div><strong>{diff.added.length} added · {diff.removed.length} removed · {diff.unchanged.length} retained</strong>
              {diff.added.map((line,i)=><p key={'add'+i}>Added · {line.band} · {line.text}</p>)}
              {diff.removed.map((line,i)=><p key={'remove'+i}>Removed · {line.band} · {line.text}</p>)}
            </div>}
          </section>;
        })}</div>
      </>}
      <Button variant="outline" onClick={onClose}>Close comparison</Button>
    </DialogContent>
  </Dialog>;
}
