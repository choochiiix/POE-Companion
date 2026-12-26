import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useLab } from '../intelligence/lab';
import { useGoals } from '../decisions/goals';
import { useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { LootComparison } from '../paste-inbox/LootComparison';
import { referenceSnapshot, reviewEntry } from '../paste-inbox/model';
import { TradeMainWindowBridge, type LocalTradeComparison } from './trade-bridge';

/** The overlay sees only a label and a revision token. Keep the build and exact evaluation here. */
export function LocalTradeReview() {
  const lab = useLab();
  const { goals } = useGoals(lab.id);
  const name = (lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Working Character').slice(0, 120);
  const revision = useMemo(() => crypto.randomUUID().slice(0, 12),
    [lab.id, lab.build, lab.encounter, name, JSON.stringify(goals)]);
  const [request, receive] = useState<LocalTradeComparison>();
  const [notice, report] = useState('');
  useItemDataDemand(!!request);
  const { catalog, data, error } = useItems();
  const vault = useItemVault();
  const row = useMemo(() => request && catalog && reviewEntry({ id: 'overlay', raw: request.text }, catalog),
    [request, catalog]);
  const stale = request && (request.context.revision !== revision || request.context.characterName !== name);
  return <>
    <TradeMainWindowBridge getContext={() => ({ characterName: name, revision })}
      onCompareLocal={value => { receive(value); report(''); }}/>
    <Dialog open={!!request} onOpenChange={open => { if (!open) receive(undefined); }}>
      <DialogContent className="experiment-dialog item-paste-dialog clipboard-inbox-dialog">
        <DialogTitle>Compare locally · {name}</DialogTitle>
        <DialogDescription>Set {String(lab.build.weaponSet ?? 1)} · {request?.league}
          {request?.manualOffer && ' · Manual ask ' + request.manualOffer.amount + ' ' + request.manualOffer.currency}
          {' · No price request sent.'}</DialogDescription>
        {request && stale ? <>
          <p role="alert">The character or encounter changed after capture for {request.context.characterName}. Review against {name} to continue.</p>
          <Button onClick={() => receive({ ...request, context: { characterName: name, revision } })}>Refresh comparison</Button>
        </> : row?.parsed && data ? <>
          <Button variant="outline" onClick={() => {
            const result = vault.create(referenceSnapshot(row), 'clipboard', row.parsed!.instance.name.slice(0, 120));
            report(result.ok ? 'Saved to Vault.' : result.error);
          }}>Save to Vault</Button>
          <LootComparison row={row} onNavigate={() => receive(undefined)}/>
        </> : <p role="status">{error || row?.error || 'Loading local item data…'}</p>}
        {notice && <p role="status">{notice}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
