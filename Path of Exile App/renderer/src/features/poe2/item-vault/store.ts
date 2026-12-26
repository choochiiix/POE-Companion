import { maxArchiveBytes, maxEntries, vaultKey, type ItemData, type StoredItemSnapshot, type VaultEntry } from './model.ts';
import { archiveEntries, readStructuredSnapshot } from './legacy.ts';
import { poe2SnapshotVersion, validateEquipmentItem } from '../platform.ts';

export type Status = 'durable' | 'session-only' | 'conflict' | 'loading';
export type Outcome = { ok: true; entry?: VaultEntry; entries?: VaultEntry[] } | { ok: false; error: string };
export type BatchOutcome = { ok: true; entries: VaultEntry[] } | { ok: false; error: string };
const header = { format: 'poe-companion-poe2-item-vault', schemaVersion: 1, game: 'poe2', snapshot: poe2SnapshotVersion };
const failure = (e: unknown): Outcome => ({ ok: false, error: e instanceof Error ? e.message : String(e) });
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const strings = (v: unknown, count: number, max: number) => Array.isArray(v) && v.length <= count && v.every(s => text(s,max));

function safe(value: unknown, depth = 0) {
  if (depth > 32) throw Error('Vault data is nested too deeply.');
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)) return;
  if (typeof value !== 'object') throw Error('Expected JSON values.');
  const array = Array.isArray(value);
  if (Object.getPrototypeOf(value) !== (array ? Array.prototype : Object.prototype)) throw Error('Invalid record prototype.');
  const keys = Reflect.ownKeys(value);
  if (array && (keys.length !== value.length + 1 || keys.some(k => k !== 'length' && !/^\d+$/.test(String(k))))) throw Error('Invalid array.');
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(value,key)!;
    if (typeof key !== 'string' || ['__proto__','prototype','constructor'].includes(key) ||
        !('value' in desc) || (!desc.enumerable && !(array && key === 'length'))) throw Error('Unsafe vault field.');
    safe(desc.value,depth+1);
  }
}

function checkEntry(entry: VaultEntry, data: ItemData) {
  if (!entry || !text(entry.id,100) || !/^[\w.-]+$/.test(entry.id) ||
    !text(entry.label,120) || !entry.label.trim() || !strings(entry.tags,12,40) ||
    !text(entry.notes,1000) || typeof entry.favorite !== 'boolean' ||
    !Number.isSafeInteger(entry.createdAt) || !Number.isSafeInteger(entry.updatedAt) ||
    entry.createdAt < 0 || entry.updatedAt < entry.createdAt ||
    !['manual','crafted','catalog','clipboard','equipped'].includes(entry.source))
    throw Error('Invalid entry ID, source or metadata. Check label, notes and tag limits.');
  const { item, raw, status, warnings } = entry.snapshot;
  validateEquipmentItem(item);
  if (item.pending) throw Error('Resolve the pending Abyss choice before saving an item to the vault.');
  if (item.forgemark) throw Error('Resolve the marked modifier before saving an item to the vault.');
  if (item.instilledNotable !== undefined) throw Error('Instilled Notable state cannot be saved in the current vault format.');
  if (item.skillGemLevel !== undefined) throw Error('Skill gems cannot be saved as equipment in the current vault format.');
  if (item.siphon !== undefined) throw Error('Siphoner records cannot be saved as ordinary equipment.');
  if (item.sanctification !== undefined) throw Error('Sanctification scaling is not represented by the current item vault format.');
  if (item.socketTopology !== undefined) throw Error('Converted Jewel socket topology is not supported by the current item vault format.');
  if (item.perfectFlux !== undefined) throw Error('Perfect Flux skill-level overrides are not represented by the current item vault format.');
  if (status === 'reference' && (item.corruption !== undefined || item.infusion !== undefined))
    throw Error('Corruption and Infuser states must have a validated structured snapshot.');
  if ((item.corruption as { enchantments?: unknown[] } | undefined)?.enchantments?.length)
    throw Error('Corruption enchantment effects are not represented by the current item card and handoff.');
  if (item.special !== undefined && (!item.special || typeof item.special !== 'object' || Array.isArray(item.special) ||
      Object.entries(item.special as Record<string, unknown>).some(([key,value]) =>
        !['corrupted','mirrored','sanctified','destroyed','hinekoraLock','putrefied','uniqueId'].includes(key) ||
        (key === 'uniqueId' ? typeof value !== 'string' || !value || value.length > 256 : typeof value !== 'boolean'))))
    throw Error('Invalid special item state.');
  if ((item.special as Record<string, unknown> | undefined)?.putrefied) throw Error('Putrefied items cannot be saved in the current vault format.');
  if ((item.modifiers as Array<Record<string, unknown>>).some(row => row.origin === 'emotion' || /emotion/i.test(String(row.sourceId ?? ''))))
    throw Error('Emotion modifier source cannot be saved in the current vault format.');
  if (item.supportSockets !== undefined && (!Number.isSafeInteger(item.supportSockets) ||
      Number(item.supportSockets) < 0 || Number(item.supportSockets) > 5)) throw Error('Invalid support socket count.');
  const base = data.catalog.bases.find(b => b.id === item.baseId);
  const unique = data.uniques?.find(u => u.id === item.itemId);
  if ((item.rarity === 'Unique' ? (!unique || (unique.baseId ?? unique.id) !== item.baseId ||
      unique.itemClass !== item.itemClass) : !base || base.itemClass !== item.itemClass) ||
      !['Normal','Magic','Rare','Unique'].includes(String(item.rarity)) ||
      !String(item.itemId).trim() || /[\u0000-\u001f]/.test(String(item.itemId)))
    throw Error('Invalid item identity or unavailable base.');
  if (item.allowedSlots !== undefined && base && Array.isArray(item.allowedSlots) &&
      item.allowedSlots.some(slot => !base.allowedSlots.includes(slot)))
    throw Error('Equipment slot does not match this base.');
  for (const key of ['implicit','explicit','modifiers']) {
    for (const line of item[key] as Record<string, unknown>[]) {
      if (!line.id || ['fractured','crafted'].some(k => k in line && typeof line[k] !== 'boolean') ||
          ['stat','kind','value'].some(k => k in line))
        throw Error('Invalid or ambiguous modifier record.');
    }
  }
  if (!strings(warnings,100,2000) || !['reference','structured'].includes(status) ||
      (item.clipboardText !== undefined && !text(item.clipboardText,16000)) ||
      (item.unresolvedLines !== undefined && !strings(item.unresolvedLines,100,1000)) ||
      (entry.source === 'clipboard' && !item.clipboardText) ||
      (item.icon != null && (typeof item.icon !== 'string' || !/^\/poe2\/items\/art\/[\w.-]+$/.test(item.icon))) ||
      (item.sockets !== undefined && (!Array.isArray(item.sockets) || item.sockets.length > 6 ||
        item.sockets.some(s => s !== null && (!text(s.id,256) || !s.id || !text(s.name,256) ||
          !strings(s.effects,100,2000) || (s.socketBound !== undefined && typeof s.socketBound !== 'boolean') ||
          (s.icon != null && (typeof s.icon !== 'string' || !/^\/poe2\/augments\/art\/[\w-]+\.webp$/.test(s.icon))))))) ||
      (item.quality !== undefined && (!Number.isInteger(item.quality) || Number(item.quality)<0 || Number(item.quality)>100)) ||
      (item.qualityType !== undefined && !text(item.qualityType,256))) throw Error('Invalid item details.');
  if (status === 'structured') {
    entry.snapshot = readStructuredSnapshot(data, entry.snapshot, ordered);
  } else if (raw !== undefined) throw Error('Reference items cannot assert exact rolls.');
}

function ordered(value: unknown) {
  return JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key,v[key]])) : v);
}

export { parse as parseVaultArchive };
function parse(raw: string, data: ItemData) {
  if (raw.length > maxArchiveBytes || new TextEncoder().encode(raw).length > maxArchiveBytes) throw Error('Vault exceeds 2 MiB.');
  const e = JSON.parse(raw);
  safe(e);
  if (!e || Object.entries(header).some(([key,v]) => e[key] !== v) || !Array.isArray(e.entries) ||
      e.entries.length > maxEntries || !Number.isSafeInteger(e.revision) || e.revision < 0)
    throw Error('Expected a PoE2 Hotfix 9 vault with up to 100 entries.');
  const ids = new Set<string>();
  for (const entry of e.entries) {
    checkEntry(entry, data);
    if (ids.has(entry.id)) throw Error('Duplicate entry ID.');
    ids.add(entry.id);
  }
  return e as { entries: VaultEntry[]; revision: number };
}

type StoragePort = Pick<Storage,'getItem'|'setItem'>;
export class VaultStore {
  entries: VaultEntry[] = [];
  status: Status = 'loading';
  warning = '';
  private revision = 0;
  private known: string | null = null;
  private storage?: StoragePort;
  private data?: ItemData;

  constructor(data?: ItemData, storage?: StoragePort) {
    this.data = data;
    if (!data) return;
    try {
      this.storage = storage ?? window.localStorage;
      this.known = this.storage.getItem(vaultKey);
    } catch { this.session(); return; }
    try {
      if (this.known !== null) {
        const saved = parse(this.known,data);
        this.entries = saved.entries;
        this.revision = saved.revision;
      }
      this.status = 'durable';
    } catch (e) { this.status = 'conflict'; this.warning = 'Stored data preserved. ' + String(e); }
  }

  private session() {
    this.storage = undefined;
    this.status = 'session-only';
    this.warning = 'Storage unavailable. Export session-only changes before reloading.';
  }
  check() {
    if (!this.storage || this.status === 'conflict') return;
    try {
      if (this.storage.getItem(vaultKey) !== this.known) {
        this.status = 'conflict';
        this.warning = 'Vault changed elsewhere. Export this copy and reload to review the latest data.';
      }
    } catch { this.session(); }
  }
  private commit(entries: VaultEntry[]): Outcome {
    this.check();
    if (!this.data || this.status === 'conflict') return failure(this.warning || 'Item data unavailable.');
    try {
      if (entries.length > maxEntries) throw Error('Vault limit is 100 entries.');
      safe(entries);
      const next = JSON.stringify({...header,revision:this.revision+1,entries:archiveEntries(entries)});
      const checked = parse(next,this.data);
      if (this.storage) {
        try { this.storage.setItem(vaultKey,next); this.known = next; }
        catch { this.session(); }
      }
      this.entries = checked.entries;
      this.revision = checked.revision;
      return {ok:true};
    } catch (e) { return failure(e); }
  }
  create(snapshot:StoredItemSnapshot,source:VaultEntry['source'],label:string) {
    const now=Date.now();
    return this.commit([...this.entries,{id:crypto.randomUUID(),label,tags:[],notes:'',favorite:false,
      source,createdAt:now,updatedAt:now,snapshot}]);
  }
  createMany(rows:Array<{snapshot:StoredItemSnapshot;source:VaultEntry['source'];label:string}>):BatchOutcome {
    if (!Array.isArray(rows) || !rows.length || rows.length > maxEntries) return {ok:false,error:'Choose between 1 and 100 items.'};
    const now=Date.now();
    const entries=rows.map(({snapshot,source,label})=>({id:crypto.randomUUID(),label:label.slice(0,120),tags:[],notes:'',favorite:false,
      source,createdAt:now,updatedAt:now,snapshot:structuredClone(snapshot)} satisfies VaultEntry));
    const result=this.commit([...this.entries,...entries]);
    if (!result.ok) return {ok:false,error:result.error};
    return {ok:true,entries:entries.map(entry=>this.entries.find(row=>row.id===entry.id)!).filter(Boolean)};
  }
  update(id:string,updatedAt:number,patch:Partial<Pick<VaultEntry,'snapshot'|'label'|'tags'|'favorite'|'notes'>>) {
    const old=this.entries.find(x=>x.id===id);
    if(!old||old.updatedAt!==updatedAt)return failure('Entry changed. Reopen it before updating.');
    try { safe(patch); } catch(e) { return failure(e); }
    if(Object.keys(patch).some(k=>!['snapshot','label','tags','favorite','notes'].includes(k)))return failure('Unknown metadata.');
    const result = this.commit(this.entries.map(x=>x===old?{...old,...patch,updatedAt:Math.max(Date.now(),updatedAt+1)}:x));
    if (result.ok) result.entry = this.entries.find(e => e.id === id);
    return result;
  }
  duplicate(id:string) {
    const old=this.entries.find(x=>x.id===id);
    const now=Date.now();
    return old?this.commit([...this.entries,{...old,id:crypto.randomUUID(),label:old.label.slice(0,115)+' copy',
      createdAt:now,updatedAt:now}]):failure('Entry unavailable.');
  }
  remove(id:string) { return this.commit(this.entries.filter(x=>x.id!==id)); }
  export() { return JSON.stringify({...header,revision:this.revision,entries:archiveEntries(this.entries)}); }
  previewImport(raw:string) {
    if(!this.data)throw Error('Item data unavailable.');
    const {entries}=parse(raw,this.data);
    if(entries.length+this.entries.length>maxEntries)throw Error('Append exceeds 100 entries.');
    return {entries,collisions:entries.filter(x=>this.entries.some(y=>y.id===x.id)).length};
  }
  import(raw:string) {
    try {
      const {entries}=this.previewImport(raw);
      const ids=new Set(this.entries.map(x=>x.id));
      return this.commit([...this.entries,...entries.map(x=>ids.has(x.id)?{...x,id:crypto.randomUUID()}:x)]);
    } catch(e) {return failure(e);}
  }
}
