import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readBuildSnapshot,replaceBuild, useBuild, validateBuild, type Build } from '../platform';
import { setTargetId } from '../target/model';
import { readGoals, saveGoals } from '../decisions/goals';
import { poe2SnapshotVersion } from '../platform';
import { readEncounterPresets, validateEncounterPresets, writeEncounterPresets, type EncounterPreset, type EncounterPresetInput } from './encounter-presets.ts';
import { normalizeSupportCombatContext, supportContextConditions, type Phase33EvaluationContext } from '../support-combat-context.ts';

const storageKey = 'poe-companion.poe2.lab.v1';
const archiveFormat = 'poe-companion-poe2-lab';
const maxVariants = 30;
const maxCheckpoints = 20;
type Checkpoint = { id: string; name: string; createdAt: number; build: Build };
type Milestone = { id: string; name: string; level: number; build: Build; notes: string; done: string[] };
type Variant = { id: string; name: string; build: Build; updatedAt: number; checkpoints: Checkpoint[]; notes: string; milestones: Milestone[] };
type Store = { schemaVersion: 1; variants: Variant[] };
type Entry = { id: string; name: string; build: Build };
type Encounter = {penalty:number, enemy:number, accuracy?:number, evasion?:number, distanceMeters?:number} & Phase33EvaluationContext
type LabApi = {
  encounter: Encounter
  setEncounter: (next:Encounter)=>void
  encounterPresets: EncounterPreset[]
  saveEncounterPreset: (name:string,referenceInputs?:EncounterPresetInput[])=>void
  applyEncounterPreset: (presetId:string)=>void
  removeEncounterPreset: (presetId:string)=>void
  build: Build; id: string; entries: Entry[];
  create: (name: string, build: Build, copyGoals?: boolean) => boolean;
  addGuide: (name: string, build: Build) => boolean;
  reimport: (next: Build) => boolean;
  replace: (build: Build) => void;
  select: (id: string) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  checkpoints: Checkpoint[];
  checkpointEntries: Entry[];
  notes: string; setNotes: (notes: string) => void;
  milestones: Milestone[]; addMilestone: (name: string, level: number, notes: string, source?: Build) => string | false;
  updateMilestone: (id: string, changes: Partial<Pick<Milestone, 'name' | 'level' | 'notes' | 'done'>>) => void;
  moveMilestone: (id: string, direction: -1 | 1) => 'saved' | 'session' | false;
  checkpoint: (name: string) => void;
  restoreCheckpoint: (variantId: string, checkpointId: string) => void;
  archive: () => string;
  previewArchive: (raw: string) => { count: number; names: string[] };
  importArchive: (raw: string) => void;
  warning: string;
};
const empty: Store = { schemaVersion: 1, variants: [] };
const Context = createContext<LabApi | null>(null);

function cleanName(value: string): string {
  const name = value.trim();
  if (!name || name.length > 200) throw new TypeError('Names must contain 1–200 characters.');
  return name;
}
function parseStore(value: unknown): Store {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Invalid lab archive.');
  const row = value as Record<string, unknown>;
  if (row.schemaVersion !== 1 || !Array.isArray(row.variants) || row.variants.length > maxVariants) throw new TypeError('Unsupported or oversized lab data.');
  const ids = new Set<string>();
  const variants = row.variants.map((item): Variant => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new TypeError('Invalid variant.');
    const v = item as Record<string, unknown>;
    if (typeof v.id !== 'string' || !/^[\w-]{1,80}$/.test(v.id) || v.id==='working' || ids.has(v.id)) throw new TypeError('Invalid or duplicate variant ID.');
    ids.add(v.id);
    if (typeof v.name !== 'string' || !v.name.trim() || v.name.length > 200) throw new TypeError('Invalid variant name.');
    if (!Array.isArray(v.checkpoints) || v.checkpoints.length > maxCheckpoints) throw new TypeError('Invalid checkpoints.');
    const checkpoints = v.checkpoints.map((cp): Checkpoint => {
      if (!cp || typeof cp !== 'object' || Array.isArray(cp)) throw new TypeError('Invalid checkpoint.');
      const c = cp as Record<string, unknown>;
      if (typeof c.id !== 'string' || typeof c.name !== 'string' || c.name.length > 200 || typeof c.createdAt !== 'number') throw new TypeError('Invalid checkpoint metadata.');
      return { id: c.id, name: cleanName(c.name), createdAt: c.createdAt, build: validateBuild(c.build) };
    });
    if(v.milestones!==undefined&&(!Array.isArray(v.milestones)||v.milestones.length>30))throw Error('Invalid milestone list.')
    if(v.notes!==undefined&&(typeof v.notes!=='string'||v.notes.length>4000))throw Error('Invalid notes.')
    const milestones = Array.isArray(v.milestones) ? v.milestones.map((m): Milestone => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) throw new TypeError('Invalid milestone.');
      const row = m as Record<string, unknown>;
      if (typeof row.id !== 'string' || typeof row.name !== 'string' || row.name.length > 200 || typeof row.level !== 'number' || !Number.isInteger(row.level) || row.level < 1 || row.level > 100 || typeof row.notes !== 'string' || row.notes.length > 4000 || !Array.isArray(row.done) || row.done.length > 100 || row.done.some(x => typeof x !== 'string' || x.length > 300)) throw new TypeError('Invalid milestone fields.');
      return { id: row.id, name: cleanName(row.name), level: row.level, notes: row.notes, done: row.done as string[], build: validateBuild(row.build) };
    }) : [];
    const notes = typeof v.notes === 'string' ? v.notes.slice(0, 4000) : '';
    return { id: v.id, name: v.name.trim(), build: validateBuild(v.build), updatedAt: Number.isFinite(v.updatedAt) ? Number(v.updatedAt) : Date.now(), checkpoints, notes, milestones };
  });
  return { schemaVersion: 1, variants };
}
function readStore(): { store: Store; raw: string | null } {
  try { const raw = localStorage.getItem(storageKey); return { store: raw ? parseStore(JSON.parse(raw)) : empty, raw }; }
  catch { return { store: empty, raw: null }; }
}

export function LabProvider({ children }: { children: ReactNode }) {
  const initial = useRef<{ store: Store; raw: string | null } | null>(null);
  if (!initial.current) initial.current = readStore();
  const [store, setStore] = useState<Store>(initial.current.store);
  const savedRaw = useRef(initial.current.raw);
  const currentStore=useRef(store)
  const sessionOnly=useRef(false)
  const workingState = useBuild();
  const [id, setId] = useState(() => {
    try {
      const last = sessionStorage.getItem('poe-companion.active-variant.v1.poe2');
      if (last && store.variants.some(entry => entry.id === last)) return last;
    } catch { /* The working character is always available. */ }
    return 'working';
  });
  useEffect(() => {
    try { sessionStorage.setItem('poe-companion.active-variant.v1.poe2', id); } catch {}
  }, [id]);
  const [encounter, changeEncounter] = useState<Encounter>({penalty:0,enemy:0})
  const [encounterPresets, changeEncounterPresets] = useState<EncounterPreset[]>(readEncounterPresets)
  const [warning, setWarning] = useState('');
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === storageKey || event.key===null) { if(sessionOnly.current){setWarning('Another tab changed the lab. Export this session before reloading.');return} try { const next = event.newValue ? parseStore(JSON.parse(event.newValue)) : empty; currentStore.current=next;setStore(next); setId(prev=>next.variants.some(v=>v.id===prev)?prev:'working'); savedRaw.current = event.newValue; } catch { setWarning('Another tab saved invalid lab data; current session retained.'); } } };
    window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync);
  }, []);
  const working = workingState.build;
  const active = store.variants.find(v => v.id === id);
  const build = active?.build ?? working;
  const commitStore = useCallback((next: Store): boolean => {
    if(store!==currentStore.current){setWarning('Lab changed. Review and retry.');return false}
    const checked = parseStore(next);
    let current: string | null = null;
    try { current = localStorage.getItem(storageKey); } catch { /* session fallback */ }
    if (current !== savedRaw.current) { setWarning('Lab changed in another tab. Reload this workspace before saving more changes.'); return false; }
    const encoded = JSON.stringify(checked);
    if(new Blob([encoded]).size>4900000){setWarning('Lab limit reached. Export or reduce snapshots first.');return false}
    try { localStorage.setItem(storageKey, encoded); sessionOnly.current=false; savedRaw.current = encoded; setWarning(''); }
    catch { sessionOnly.current=true;setWarning('Lab storage is unavailable or full. Changes last for this session.'); }
    currentStore.current=checked;setStore(checked);
    return true;
  }, [store]);
  const replace = useCallback((next: Build) => {
    const checked = validateBuild(next);
    if (id === 'working') {
      if(readBuildSnapshot()!==working){setWarning('Working Character changed. Review and retry.');return}
      const issue=replaceBuild(checked,'poe2')
      if(issue)setWarning(issue)
    }
    else commitStore({ ...store, variants: store.variants.map(v => v.id === id ? { ...v, build: checked, updatedAt: Date.now() } : v) });
  }, [id, store, commitStore,working]);
  const create = useCallback((name: string, next: Build, copyGoals = false) => {
    if (store.variants.length >= maxVariants) throw new TypeError('Lab limit reached (30 variants).');
    const variant = { id: crypto.randomUUID(), name: cleanName(name), build: validateBuild(next), updatedAt: Date.now(), checkpoints: [], notes: '', milestones: [] };
    if (!commitStore({ ...store, variants: [...store.variants, variant] })) return false;
    if (copyGoals) saveGoals(variant.id, readGoals(id));
    setId(variant.id);
    return true;
  }, [store, commitStore, id]);
  const api = useMemo<LabApi>(() => ({
    encounter, encounterPresets,
    saveEncounterPreset: (name, referenceInputs) => {
      const clean = name.trim();
      if (!clean || clean.length > 100) throw new TypeError('Preset names must contain 1–100 characters.');
      if (encounterPresets.length >= 20) throw new TypeError('Encounter preset limit reached (20).');
      if (encounterPresets.some(preset => preset.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new TypeError('A preset with this name already exists.');
      const next = validateEncounterPresets([...encounterPresets, { id: crypto.randomUUID(), name: clean, penalty: encounter.penalty, enemy: encounter.enemy,
        targetInCullingRange: encounter.targetInCullingRange, noOtherTargets: encounter.noOtherTargets,
        ...(encounter.supportCombat ? { supportCombat: structuredClone(encounter.supportCombat) } : {}),
        ...(referenceInputs?.length ? { referenceInputs: structuredClone(referenceInputs) } : {}) }]);
      const persisted = writeEncounterPresets(next);
      changeEncounterPresets(next);
      setWarning(persisted ? '' : 'Encounter preset is available for this session; browser storage denied or full.');
    },
    applyEncounterPreset: presetId => { const preset = encounterPresets.find(row => row.id === presetId); if (preset) changeEncounter({ ...encounter, penalty: preset.penalty, enemy: preset.enemy, supportCombat: preset.supportCombat, targetInCullingRange: preset.targetInCullingRange, noOtherTargets: preset.noOtherTargets }); },
    removeEncounterPreset: presetId => { const next = encounterPresets.filter(row => row.id !== presetId); const persisted = writeEncounterPresets(next); changeEncounterPresets(next); setWarning(persisted ? '' : 'Preset removal applies for this session; browser storage denied.'); },
    setEncounter: next => {
      const ratings = [next.accuracy, next.evasion];
      const ratingsValid = ratings.every(value => value === undefined || (Number.isFinite(value) && value >= 0 && value <= 1e9));
      const distanceValid = next.distanceMeters === undefined || (Number.isFinite(next.distanceMeters) && next.distanceMeters >= 0 && next.distanceMeters <= 1000);
      const scenarioValid = [next.targetInCullingRange,next.noOtherTargets].every(value=>value===undefined||typeof value==='boolean');
      const support = normalizeSupportCombatContext(next.supportCombat);
      const supportValid = next.supportCombat===undefined || (!!next.supportCombat &&
        typeof next.supportCombat==='object' && !Array.isArray(next.supportCombat) &&
        supportContextConditions.every(([key])=>next.supportCombat?.[key]===support[key]) &&
        Object.entries(next.supportCombat).every(([key, value]) =>
          value === (support as Record<string, unknown>)[key])
      );
      if(next.penalty>=-200 && next.penalty<=0 && next.enemy>=-100 && next.enemy<=100 && ratingsValid && distanceValid && scenarioValid && supportValid) changeEncounter(next)
    },
    build, id, entries: [{ id: 'working', name: 'Working Character', build: working }, ...store.variants.map(({ id: variantId, name, build: variantBuild }) => ({ id: variantId, name, build: variantBuild }))],
    addGuide: (name, next) => {
      if (store.variants.length >= maxVariants) throw Error('Lab limit reached (30 variants).');
      const guide = { id: crypto.randomUUID(), name: cleanName(name), build: validateBuild(next),
        updatedAt: Date.now(), checkpoints: [], notes: '', milestones: [] };
      if (!commitStore({ ...store, variants: [...store.variants, guide] })) return false;
      setTargetId(id, guide.id);
      return true;
    },
    reimport: next => {
      if (store.variants.length >= maxVariants) throw Error('Lab limit reached. Export the earlier build first.');
      if (id === 'working' && readBuildSnapshot() !== working) throw Error('The working character changed. Review the import again.');
      const checked = validateBuild(next);
      const backup = { id: crypto.randomUUID(), name: (active?.name ?? 'Working Character').slice(0, 175) + ' · before re-import',
        build: validateBuild(build), updatedAt: Date.now(), checkpoints: [], notes: '', milestones: [] };
      const variants = store.variants.map(v => v.id === id ? { ...v, build: checked, updatedAt: Date.now() } : v);
      if (!commitStore({ ...store, variants: [...variants, backup] })) return false;
      saveGoals(backup.id, readGoals(id));
      if (id === 'working') {
        const issue = replaceBuild(checked, 'poe2');
        if (issue) setWarning(issue);
      }
      return true;
    },
    create, replace, select: next => setId(store.variants.some(v => v.id === next) ? next : 'working'),
    rename: (variantId, name) => commitStore({ ...store, variants: store.variants.map(v => v.id === variantId ? { ...v, name: cleanName(name), updatedAt: Date.now() } : v) }),
    remove: variantId => { const ok=commitStore({ ...store, variants: store.variants.filter(v => v.id !== variantId) }); if (ok&&id === variantId) setId('working'); },
    checkpoints: active?.checkpoints ?? [],
    checkpointEntries: store.variants.flatMap(v => v.checkpoints.map(cp => ({ id: `checkpoint:${v.id}:${cp.id}`, name: `${v.name} · ${cp.name}`, build: cp.build }))),
    notes: active?.notes ?? '',
    setNotes: notes => { if (notes.length > 4000) throw new TypeError('Notes are limited to 4,000 characters.'); if (active) commitStore({ ...store, variants: store.variants.map(v => v.id === id ? { ...v, notes } : v) }); },
    milestones: active?.milestones ?? [],
    addMilestone: (name, level, notes, source = build) => { if (!active) throw new TypeError('Select a variant to add a milestone.'); if (active.milestones.length >= 30) throw new TypeError('Milestone limit reached.'); if (!Number.isInteger(level) || level < 1 || level > 100) throw new TypeError('Milestone level must be 1–100.'); const milestone: Milestone = { id: crypto.randomUUID(), name: cleanName(name), level, notes: notes.slice(0, 4000), done: [], build: validateBuild(source) }; return commitStore({ ...store, variants: store.variants.map(v => v.id === id ? { ...v, milestones: [...v.milestones, milestone] } : v) }) ? milestone.id : false; },
    updateMilestone: (milestoneId, changes) => { if (!active) return; commitStore({ ...store, variants: store.variants.map(v => v.id === id ? { ...v, milestones: v.milestones.map(m => m.id === milestoneId ? { ...m, ...changes, name: changes.name === undefined ? m.name : cleanName(changes.name), notes: (changes.notes ?? m.notes).slice(0, 4000), level: Math.max(1, Math.min(100, Math.round(changes.level ?? m.level))) } : m) } : v) }); },
    moveMilestone: (milestoneId, direction) => {
      if (!active || !milestoneId || active.milestones.filter(m => m.id === milestoneId).length !== 1) return false;
      const index = active.milestones.findIndex(m => m.id === milestoneId);
      const target = index + direction;
      if (target < 0 || target >= active.milestones.length) return false;
      const milestones = [...active.milestones];
      [milestones[index], milestones[target]] = [milestones[target]!, milestones[index]!];
      if (!commitStore({ ...store, variants: store.variants.map(v => v.id === id ? { ...v, milestones } : v) })) return false;
      return sessionOnly.current ? 'session' : 'saved';
    },
    checkpoint: name => { if (!active) throw new TypeError('Select a variant to checkpoint.'); if (active.checkpoints.length >= maxCheckpoints) throw new TypeError('Checkpoint limit reached (20).'); commitStore({ ...store, variants: store.variants.map(v => v.id === id ? { ...v, checkpoints: [...v.checkpoints, { id: crypto.randomUUID(), name: cleanName(name), createdAt: Date.now(), build: validateBuild(build) }] } : v) }); },
    restoreCheckpoint: (variantId, checkpointId) => { const v = store.variants.find(row => row.id === variantId); const cp = v?.checkpoints.find(row => row.id === checkpointId); if (!v || !cp) throw new TypeError('Checkpoint no longer exists.'); create(`${v.name} checkpoint`, cp.build); },
    archive: () => JSON.stringify({ format: archiveFormat, version: 1, game: 'poe2', snapshotVersion: poe2SnapshotVersion, variants: store.variants }),
    previewArchive: raw => { if (raw.length > 5_000_000) throw new TypeError('Archive exceeds 5 MiB.'); const data = JSON.parse(raw) as Record<string, unknown>; if (data.format !== archiveFormat || data.version !== 1 || data.game !== 'poe2' || data.snapshotVersion !== poe2SnapshotVersion) throw new TypeError('Unsupported lab archive or data snapshot.'); const incoming = parseStore({ schemaVersion: 1, variants: data.variants }); if (incoming.variants.length + store.variants.length > maxVariants) throw new TypeError('Import exceeds the 30 variant limit.'); return { count: incoming.variants.length, names: incoming.variants.map(v => v.name) }; },
    importArchive: raw => { if (raw.length > 5_000_000) throw new TypeError('Archive exceeds 5 MiB.'); const data = JSON.parse(raw) as Record<string, unknown>; if (data.format !== archiveFormat || data.version !== 1 || data.game !== 'poe2' || data.snapshotVersion !== poe2SnapshotVersion) throw new TypeError('Unsupported lab archive or data snapshot.'); const incoming = parseStore({ schemaVersion: 1, variants: data.variants }); if (incoming.variants.length + store.variants.length > maxVariants) throw new TypeError('Import exceeds the 30 variant limit.'); if (commitStore({ schemaVersion: 1, variants: [...store.variants, ...incoming.variants.map(v => ({ ...v, id: crypto.randomUUID() }))] })) setId('working'); },
    warning,
  }), [build, id, working, store, create, replace, commitStore, active, warning, encounter, encounterPresets]);
  return <Context.Provider value={api}>{children}</Context.Provider>;
}
export function useLab(): LabApi { const value = useContext(Context); if (!value) throw new Error('useLab must be used inside LabProvider.'); return value; }
