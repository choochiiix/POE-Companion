import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { ItemCatalogData } from './items-types';
import { fetchJson } from '@/adapters/api';
import { recover } from '../../../../crafting-engine/poe2/recover.ts';
import { createEngine, parseCatalog, type Item } from '../../../../crafting-engine/poe2/engine.ts';
import { craftedSnapshot, recoverPobRareDraft, structuredSnapshot, type ItemData, type StoredItemSnapshot } from './item-editor/item-bridge';
import type { VaultEntry } from './item-vault/model';
import { ItemVaultProvider, useItemVault } from './item-vault/provider';

type Mode = 'Library' | 'Rare Editor' | 'Item Vault';
type Start = { entry?: VaultEntry; snapshot?: StoredItemSnapshot; baseId?: string };
type Workspace = {
  data?: ItemData;
  error: string;
  retry: () => void;
  mode: Mode;
  show: (mode: Mode) => void;
  start: (draft: Start | null) => void;
  draft?: Start;
  revision: number;
  updated: (entry: VaultEntry) => void;
  onDirty: (value: boolean) => void;
};
const Context = createContext<Workspace | null>(null);
export const useItems = () => useContext(Context)!;

export function ItemWorkspace({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const [data, setData] = useState<ItemData>();
  const [error, fail] = useState('');
  const [attempt, retry] = useState(0);
  const [mode, show] = useState<Mode>('Library');
  const [draft, setDraft] = useState<Start>();
  const [revision, bump] = useState(0);
  const [dirty, onDirty] = useState(false);
  const [pending, confirm] = useState<Start | null>();
  useEffect(() => {
    if (data || !enabled) return;
    let live = true;
    Promise.all([fetchJson<ItemCatalogData>('/poe2/items/items.json'),
      fetchJson<{ entries: ItemData['augments'] }>('/poe2/augments/index.json')])
      .then(([catalog, augments]) => {
        if (!live) return;
        if (!Array.isArray(augments.entries) || !augments.entries.length) throw Error('Missing augments');
        setData({ catalog: parseCatalog(catalog), uniques: catalog.uniques, augments: augments.entries });
      }).catch(e => { if (live) fail(String(e)); });
    return () => { live = false; };
  }, [attempt, data, enabled]);

  function replace(next: Start | null) {
    confirm(undefined);
    onDirty(false);
    setDraft(next ?? undefined);
    bump(n => n + 1);
    show(next ? 'Rare Editor' : 'Library');
    if (next) location.hash = 'items';
  }
  return <Context.Provider value={{ data, error, retry: () => { fail(''); retry(n => n + 1); },
    mode, show, draft, revision, onDirty, updated: entry => setDraft(prev => ({...prev,entry})), start: next => dirty ? confirm(next) : replace(next) }}>
    <ItemVaultProvider data={data}>{children}</ItemVaultProvider>
    <Dialog open={pending !== undefined} onOpenChange={open => { if (!open) confirm(undefined); }}>
      <DialogContent>
        <DialogTitle>Discard unsaved rare design?</DialogTitle>
        <DialogDescription>Saved copies and equipped items will stay unchanged.</DialogDescription>
        <Button onClick={() => confirm(undefined)}>Keep editing</Button>
        <Button variant="outline" onClick={() => replace(pending ?? null)}>Discard draft</Button>
      </DialogContent>
    </Dialog>
  </Context.Provider>;
}

export function ItemLoading() {
  const { error, retry } = useItems();
  return error ? <div role="alert">{error} <Button onClick={retry}>Retry item data</Button></div>
    : <span role="status">Loading item data…</span>;
}

type Capture = { source: 'crafted'; craft: Item } |
  { source: 'equipped' | 'catalog' | 'clipboard'; item: Record<string, unknown> };

export function CaptureItem(props: Capture) {
  const { data, start, show } = useItems();
  const vault = useItemVault();
  const [message, report] = useState('');
  const item = props.source === 'crafted' ? undefined : props.item;
  const recoveredPobDraft = useMemo(() => props.source === 'equipped' && data && item
    ? recoverPobRareDraft(data, item) : undefined, [props.source, data, item]);
  if (!data) return <ItemLoading/>;
  const baseId = props.source === 'crafted' ? props.craft.base.id : String(props.item.baseId);
  const base = data.catalog.bases.find(b => b.id === baseId);
  const matched = props.source === 'equipped' && vault.entries.find(e => e.snapshot.raw &&
    e.snapshot.item.itemId === item?.itemId && JSON.stringify(e.snapshot.item) === JSON.stringify(item));
  const editable = base?.modPool.length && base.allowedSlots.length && item?.rarity !== 'Unique'
    && !/heistequipment|flask|charm|waystone|currency|gem|soulcore|socketable/i.test(base.itemClass);
  function capture(edit: boolean) {
    if (!data) return;
    try {
      let snapshot: StoredItemSnapshot = matched ? structuredClone(matched.snapshot) : props.source === 'crafted'
        ? craftedSnapshot(data, props.craft)
        : { status: 'reference', item: structuredClone(props.item), warnings: [
          props.source === 'clipboard' ? 'Clipboard text retained. Rolls, quality and sockets are unverified.'
            : 'Reference copy. Exact raw rolls are unavailable.'] };
      if (edit && recoveredPobDraft) snapshot = structuredSnapshot(data, recoveredPobDraft);
      if (edit && props.source === 'equipped' && !matched && item?.crafted && base) {
        try {
          const recovered = craftedSnapshot(data, recover(createEngine(data.catalog, base), item));
          // Legacy recovery is usable only if the rebuilt lines agree with the saved display.
          if (recovered.raw && ['implicit','explicit','baseStats'].every(k =>
            JSON.stringify(item[k]) === JSON.stringify(recovered.item[k]))) {
            snapshot = recovered;
          }
        } catch { /* Retain the original reference when restricted legacy recovery fails. */ }
      }
      if (edit) {
        if ((props.source === 'crafted' || (props.source === 'equipped' && item?.crafted)) && !snapshot.raw) throw Error(snapshot.warnings.join(' '));
        start({ snapshot, baseId });
        return;
      }
      const result = vault.create(snapshot, props.source, String(snapshot.item.name).slice(0, 120));
      report(result.ok ? 'Saved ' + snapshot.item.name + ' to Item Vault.' : result.error);
    } catch (e) { report(String(e)); }
  }
  return <div className="item-capture">
    <Button size="sm" variant="outline" onClick={() => capture(false)}>Save to vault</Button>
    {!!editable && props.source !== 'clipboard' &&
      <Button size="sm" variant="outline" onClick={() => capture(true)}>
        {props.source === 'crafted' || matched || item?.crafted ? 'Edit a copy' : recoveredPobDraft ? 'Recover verified rare rolls' : 'Create rare from base only'}
      </Button>}
    {props.source !== 'clipboard' && <Button size="sm" variant="ghost"
      onClick={() => { show('Item Vault'); location.hash = 'items'; }}>Open vault</Button>}
    {message && <small role="status">{message} {vault.warning}</small>}
  </div>;
}
