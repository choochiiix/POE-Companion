import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { ItemCatalogData } from './items-types';
import { evictItemJsonIfSame, fetchJson } from '@/adapters/api';
import { recover } from '../../../../crafting-engine/poe2/recover.ts';
import { createEngine, parseCatalog, type Item } from '../../../../crafting-engine/poe2/engine.ts';
import { craftedSnapshot, recoverPobRareDraft, structuredSnapshot, type ItemData, type StoredItemSnapshot } from './item-editor/item-bridge';
import type { VaultEntry } from './item-vault/model';
import { ItemVaultProvider, useItemVault } from './item-vault/provider';

type Mode = 'Library' | 'Rare Editor' | 'Item Vault';
type Start = { entry?: VaultEntry; snapshot?: StoredItemSnapshot; baseId?: string };
type Workspace = {
  data?: ItemData;
  catalog?: ItemCatalogData;
  error: string;
  catalogError: string;
  retry: () => void;
  demand: () => void;
  mode: Mode;
  show: (mode: Mode) => void;
  start: (draft: Start | null) => void;
  draft?: Start;
  revision: number;
  updated: (entry: VaultEntry) => void;
  onDirty: (value: boolean) => void;
};
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const strings = (value: unknown) => Array.isArray(value) && value.every(item => typeof item === 'string');
const lines = (value: unknown) => Array.isArray(value) && value.every(line => record(line) && typeof line.id === 'string' && typeof line.text === 'string' && Array.isArray(line.stats));
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
function validLibraryReport(catalog: ItemCatalogData): boolean {
  const report = catalog.report;
  if (!record(catalog.counts) || !record(report) || !record(report.artwork) || !record(report.uniqueDetails) || !record(report.exclusions)) return false;
  return (['matched', 'missing'] as const).every(key => finite(report.artwork[key])) &&
    (['matched', 'missing'] as const).every(key => finite(report.uniqueDetails[key])) &&
    (['bases', 'uniques'] as const).every(key => finite(report.exclusions[key])) && strings(report.limitations) &&
    Array.isArray(report.diagnostics) && report.diagnostics.every(row => record(row) && typeof row.recordId === 'string' && typeof row.message === 'string') &&
    ['bases', 'uniques', 'mods'].every(key => catalog.counts[key] === undefined || finite(catalog.counts[key]));
}
function validLibraryRows(value: unknown): boolean {
  return Array.isArray(value) && value.every(item => record(item) && typeof item.id === 'string' && typeof item.name === 'string' &&
    typeof item.baseType === 'string' && typeof item.itemClass === 'string' && typeof item.category === 'string' &&
    typeof item.rarity === 'string' && finite(item.level) && record(item.baseStats) && strings(item.properties) &&
    (item.search === undefined || typeof item.search === 'string') && (item.variant === undefined || typeof item.variant === 'string') &&
    (item.variantId === undefined || typeof item.variantId === 'string') && (item.baseId === undefined || typeof item.baseId === 'string') &&
    (item.modPoolLinks === undefined || (Array.isArray(item.modPoolLinks) && item.modPoolLinks.every(link => record(link) && typeof link.id === 'string' && typeof link.family === 'string' && typeof link.affixType === 'string'))) &&
    strings(item.allowedSlots) && strings(item.tags) && strings(item.modPool) && lines(item.implicit) &&
    lines(item.explicit) && lines(item.modifiers) && Array.isArray(item.variants) &&
    item.variants.every(variant => record(variant) && typeof variant.id === 'string' && typeof variant.label === 'string' &&
      lines(variant.implicit) && lines(variant.explicit)) && record(item.requirements) &&
    (['level', 'strength', 'dexterity', 'intelligence'] as const).every(key => finite((item.requirements as Record<string, unknown>)[key])) && record(item.source) &&
    typeof item.source.dataset === 'string' && typeof item.source.recordId === 'string');
}
function validAugments(value: unknown): value is { entries: ItemData['augments'] } {
  return record(value) && Array.isArray(value.entries) && value.entries.length > 0 && value.entries.every(item =>
    record(item) && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.type === 'string' &&
    Array.isArray(item.targets) && item.targets.every(target => record(target) && typeof target.category === 'string' &&
      strings(target.effects) && strings(target.bonded)));
}

const Context = createContext<Workspace | null>(null);
export const useItems = () => useContext(Context)!;

/** Request the shared catalog after a consumer actually needs it. */
export function useItemDataDemand(enabled = true) {
  const workspace = useItems();
  const demand = workspace?.demand;
  useEffect(() => { if (enabled) demand?.(); }, [enabled, demand]);
}

export function ItemWorkspace({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const [catalogBundle, setCatalogBundle] = useState<{ catalog: ItemCatalogData; parsed: ReturnType<typeof parseCatalog> }>();
  const [augments, setAugments] = useState<ItemData['augments']>();
  const data = useMemo<ItemData | undefined>(() => catalogBundle && augments
    ? { catalog: catalogBundle.parsed, sourceCatalog: catalogBundle.catalog, uniques: catalogBundle.catalog.uniques, augments } : undefined, [catalogBundle, augments]);
  const [catalogError, failCatalog] = useState('');
  const [augmentError, failAugments] = useState('');
  const [attempt, retry] = useState(0);
  const [requested, setRequested] = useState(false);
  const demand = useCallback(() => setRequested(true), []);
  const [mode, show] = useState<Mode>('Library');
  const [draft, setDraft] = useState<Start>();
  const [revision, bump] = useState(0);
  const [dirty, onDirty] = useState(false);
  const [pending, confirm] = useState<Start | null>();
  useEffect(() => {
    if (catalogBundle || !enabled || !requested) return;
    let live = true;
    const request = fetchJson<ItemCatalogData>('/poe2/items/items.json');
    request.then(catalog => {
      try {
        const parsed = parseCatalog(catalog);
        if (!validLibraryRows(catalog.bases) || !validLibraryRows(catalog.uniques) || !validLibraryReport(catalog)) throw Error('Invalid item library records or coverage report');
        if (live) setCatalogBundle({ catalog, parsed });
      } catch (error) {
        evictItemJsonIfSame('/poe2/items/items.json', request);
        throw error;
      }
    }).catch(error => { if (live) failCatalog(String(error)); });
    return () => { live = false; };
  }, [attempt, catalogBundle, enabled, requested]);
  useEffect(() => {
    if (augments || !enabled || !requested) return;
    let live = true;
    const request = fetchJson<{ entries: ItemData['augments'] }>('/poe2/augments/index.json');
    request.then(value => {
      if (!validAugments(value)) {
        evictItemJsonIfSame('/poe2/augments/index.json', request);
        throw Error('Missing or invalid augments');
      }
      if (live) setAugments(value.entries);
    }).catch(error => { if (live) failAugments(String(error)); });
    return () => { live = false; };
  }, [attempt, augments, enabled, requested]);

  function replace(next: Start | null) {
    confirm(undefined);
    onDirty(false);
    setDraft(next ?? undefined);
    bump(n => n + 1);
    show(next ? 'Rare Editor' : 'Library');
    if (next) location.hash = 'items';
  }
  return <Context.Provider value={{ data, catalog: catalogBundle?.catalog, catalogError, error: catalogError || augmentError, demand, retry: () => { failCatalog(''); failAugments(''); setRequested(true); retry(n => n + 1); },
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
  useItemDataDemand();
  const { error, retry } = useItems();
  return error ? <div role="alert">{error} <Button onClick={retry}>Retry item data</Button></div>
    : <span role="status">Loading item data…</span>;
}

type Capture = { source: 'crafted'; craft: Item; children?: ReactNode } |
  { source: 'equipped' | 'catalog' | 'clipboard'; item: Record<string, unknown> };

export function CaptureItem(props: Capture) {
  useItemDataDemand();
  const { data, start, show } = useItems();
  const vault = useItemVault();
  const [message, report] = useState('');
  const [more, setMore] = useState(false);
  const item = props.source === 'crafted' ? undefined : props.item;
  const recoveredPobDraft = useMemo(() => props.source === 'equipped' && data && item
    ? recoverPobRareDraft(data, item) : undefined, [props.source, data, item]);
  if (!data) return <ItemLoading/>;
  const baseId = props.source === 'crafted' ? props.craft.base.id : String(props.item.baseId);
  const base = data.catalog.bases.find(b => b.id === baseId);
  const matched = props.source === 'equipped' && vault.entries.find(e => e.snapshot.raw &&
    e.snapshot.item.itemId === item?.itemId && JSON.stringify(e.snapshot.item) === JSON.stringify(item));
  const editItem = props.source === 'crafted' ? props.craft : item;
  const editSpecial = editItem?.special as { corrupted?: boolean; mirrored?: boolean; sanctified?: boolean; hinekoraLock?: boolean; destroyed?: boolean; putrefied?: boolean; uniqueRecipe?: string } | undefined;
  const editMetadata = editItem as (typeof editItem & { instilledNotable?: unknown; skillGemLevel?: unknown; corruption?: unknown; infusion?: unknown; sanctification?: unknown; socketTopology?: unknown; perfectFlux?: unknown }) | undefined;
  const editModifiers = (editItem as (typeof editItem & { modifiers?: Array<{ origin?: string; sourceId?: string }> }) | undefined)?.modifiers ?? [];
  const protectedState = !!editItem && (editItem.pending || editItem.forgemark ||
    editMetadata?.instilledNotable !== undefined || editMetadata?.skillGemLevel !== undefined ||
    editMetadata?.corruption !== undefined || editMetadata?.infusion !== undefined ||
    editMetadata?.sanctification !== undefined || editMetadata?.socketTopology !== undefined ||
    editMetadata?.perfectFlux !== undefined ||
    editSpecial?.corrupted || editSpecial?.mirrored || editSpecial?.sanctified ||
    editSpecial?.hinekoraLock || editSpecial?.destroyed || editSpecial?.putrefied || editSpecial?.uniqueRecipe ||
    editModifiers.some(row => row.origin === 'emotion' || /emotion/i.test(row.sourceId ?? '')));
  const editable = !protectedState && base?.modPool.length && base.allowedSlots.length && item?.rarity !== 'Unique'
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
  const actions = <>
    {!!editable && props.source !== 'clipboard' &&
      <Button size="sm" variant="outline" onClick={() => capture(true)}>
        {props.source === 'crafted' || matched || item?.crafted ? 'Edit a copy' : recoveredPobDraft ? 'Recover verified rare rolls' : 'Create rare from base only'}
      </Button>}
    {props.source !== 'clipboard' && <Button size="sm" variant="ghost"
      onClick={() => { show('Item Vault'); location.hash = 'items'; }}>Open vault</Button>}
  </>;
  return <div className="item-capture">
    <Button size="sm" variant="outline" onClick={() => capture(false)}>Save to vault</Button>
    {props.source === 'crafted' ? <>
      <Button size="sm" variant="outline" aria-expanded={more} onClick={() => setMore(!more)}>
        More actions <ChevronDown size={14}/>
      </Button>
      <div className="ws-transfer-actions" hidden={!more}>
        {actions}
        {props.children}
      </div>
    </> : actions}
    {message && <small role="status">{message} {vault.warning}</small>}
  </div>;
}
