import {recover} from '../../../../crafting-engine/poe2/recover.ts'
import {getEquippedItem} from './character-model'
import {useLab} from './intelligence/lab'
import {equipmentPatch,type Poe2EquipmentSlot} from './character-model'
import {socketAugment} from '../../../../crafting-engine/poe2/engine.ts'
import {takeGoal,type Goal} from './intelligence/audit'
import {qualityNames} from '../../../../crafting-engine/poe2/quality.ts'
import {essenceNames} from '../../../../crafting-engine/poe2/essences.ts'
import {downloadText} from './ForeignTransfer'
import {matchesOmen,fracture} from '../../../../crafting-engine/poe2/workshop.ts'
import CurrencyPicker from './CurrencyPicker';
import { omenTargets, orbName } from '../../../../crafting-engine/poe2/workshop.ts';
import { qualityBaseMultiplier, scaleQualityValues } from '../../../../crafting-engine/poe2/quality.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Props } from './platform';
import CraftingSockets from './CraftingSockets';
import { ProposalPreview } from './ProposalPreview';
import { PasteItem } from './PasteItem';
import { weaponSetsFor } from './weaponSets';
import {
  CraftSession,
  CURRENCIES,
  SeededRng,
  affixCount,
  createEngine,
  createItem,
  definition,
  eligibleMods,
  openAffixCount,
  parseCatalog,
  type Augment,
  type BaseRecord,
  type Catalog,
  type Engine,
  type Item,
  type ModRecord,
  type Rarity,
} from '../../../../crafting-engine/poe2/index.ts';
import './crafting.css';

interface SessionState {
  readonly id: string;
  readonly label: string;
  readonly engine: Engine;
  readonly session: CraftSession;
  readonly reference?: Item;
  readonly seed: number;
}
export interface RecipeTarget { modId: string; statId: string; minimum: number; priority: 'Required' | 'Preferred' | 'Optional' }
const recipeCurrencies=new Set<string>([...CURRENCIES.map(c=>c.id),...qualityNames,...essenceNames,fracture])
export interface SavedRecipe { name?:string; anyTier?:boolean; anyTarget?:boolean; version: 1; game: 'poe2'; patch: string; baseId: string; itemLevel: number; seed: number; steps: Array<{ currency: string; omen?: string }>; targets: RecipeTarget[]; summarySpend: Record<string, number> }


const rarityLabel: Record<Rarity, string> = { normal: 'Normal', magic: 'Magic', rare: 'Rare' };
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const rangeStats = (line: { readonly id: string; readonly min: number | null; readonly max: number | null }) => ({
  id: line.id,
  min: line.min ?? 0,
  max: line.max ?? line.min ?? 0,
});

function displayModText(mod: Pick<ModRecord, 'id' | 'stats' | 'text' | 'name'>, values?: Readonly<Record<string, number>>): string {
  if (!mod.text) return mod.name || mod.id;
  if (!values) return mod.text;
  const rolls = mod.stats.filter(stat => stat.min !== stat.max).flatMap((stat) => {
    const value = values[stat.id];
    return value === undefined ? [] : [value];
  });
  let index = 0;
  return mod.text.replace(/\((-?\d+(?:\.\d+)?)[–-](-?\d+(?:\.\d+)?)\)/g, (match) => {
    const value = rolls[index++];
    return value === undefined ? match : String(value);
  });
}

function isEquipmentBase(base: BaseRecord): boolean {
  return base.allowedSlots.length > 0 && base.modPool.length > 0 &&
    !/heistequipment|flask|charm|waystone|currency|gem|soulcore|socketable/i.test(`${base.category} ${base.itemClass}`);
}

function defaultSlot(base: BaseRecord): string {
  const preferred = ['main-hand', 'helmet', 'body-armour', 'gloves', 'boots', 'belt', 'amulet', 'ring-one', 'off-hand', 'ring-two'];
  return preferred.find((slot) => base.allowedSlots.includes(slot)) || base.allowedSlots[0] || '';
}

function normalizedModifier(mod: ModRecord, values?: Readonly<Record<string, number>>) {
  const stats = mod.stats.map((stat) => {
    const value = values?.[stat.id];
    return value === undefined ? rangeStats(stat) : { id: stat.id, min: value, max: value };
  });
  return {
    id: mod.id,
    name: mod.name || mod.id,
    affixType: mod.affixType,
    tier: mod.tier,
    text: displayModText(mod, values),
    stats,
  };
}

function qualityStats(item: Item) {
  const factor = qualityBaseMultiplier(item);
  return Object.fromEntries(Object.entries(item.base.baseStats).map(([key, value]) =>
    [key, typeof value === 'number' && ['physical_damage_min', 'physical_damage_max', 'armour', 'evasion', 'energy_shield', 'ward'].includes(key)
      ? Math.floor(value * factor + 1e-8) : value]));
}

function implicitLines(item: Item) {
  return item.base.implicit.map((line, index) => {
    const values = scaleQualityValues(item, { tags: line.tags ?? [] }, item.implicitRolls?.[index]?.values ?? {});
    return {
      id: line.id,
      text: displayModText({ ...line, name: null }, values),
      stats: line.stats.map(stat => {
        const value = values[stat.id];
        return value == null ? rangeStats(stat) : { id: stat.id, min: value, max: value };
      }),
    };
  });
}

function buildItemInstance(item: Item, engine: Engine, sessionId: string, revision: number) {
  const implicit = implicitLines(item);
  const explicit = item.modifiers.map(rolled => {
    const mod = definition(engine, rolled.id);
    return { ...normalizedModifier(mod, scaleQualityValues(item, mod, rolled.values)),
      fractured: rolled.id === item.fracturedId, crafted: rolled.id === item.craftedId };
  });
  return {
    itemId: `poe2-crafted-${sessionId}-${revision}`,
    baseId: item.base.id,
    name: `${rarityLabel[item.rarity]} ${item.base.name}`,
    baseType: item.base.baseType,
    itemClass: item.base.itemClass,
    rarity: rarityLabel[item.rarity],
    requirements: {
      level: item.base.requirements.level ?? 0,
      strength: item.base.requirements.strength ?? 0,
      dexterity: item.base.requirements.dexterity ?? 0,
      intelligence: item.base.requirements.intelligence ?? 0,
    },
    implicit,
    explicit,
    modifiers: [...implicit, ...explicit],
    tags: [...item.base.tags],
    level: item.itemLevel,
    baseStats: qualityStats(item),
    quality: item.quality ?? 0,
    qualityType: item.qualityType ?? '',
    icon: item.base.icon,
    sockets: item.sockets.map((socket) => socket ? { ...socket, effects: [...socket.effects] } : null),
    crafted: true,
  };
}

function parseRecipe(raw:string):SavedRecipe {
 if(raw.length>100000)throw Error('Recipe exceeds 100 KB.')
      const value = JSON.parse(raw) as Partial<SavedRecipe>;
      if (value.version === 1 && value.game === 'poe2' && typeof value.patch === 'string' &&
          typeof value.baseId === 'string' && Number.isInteger(value.itemLevel) && Number.isInteger(value.seed) &&
          (value.seed as number) >= 0 && (value.seed as number) <= 0xffffffff &&
          Array.isArray(value.targets) && value.targets.length<=30 && value.targets.every((target) => target && typeof target.modId === 'string' && typeof target.statId === 'string' && Number.isFinite(target.minimum) && ['Required','Preferred','Optional'].includes(target.priority)) &&
          !!value.summarySpend && typeof value.summarySpend === 'object' && Object.values(value.summarySpend).every((count) => Number.isInteger(count) && (count as number) >= 0) &&
          Array.isArray(value.steps) && value.steps.length <= 100 && value.steps.every((step) =>
            step && typeof step.currency === 'string' && recipeCurrencies.has(step.currency) &&
            (step.omen === undefined || (typeof step.omen === 'string' && omenTargets.has(step.omen))))) {
   if(!value.itemLevel||value.itemLevel<1||value.itemLevel>100) throw Error('Invalid recipe level.')
   const spend:Record<string,number>={}
   for(const step of value.steps){
     if(step.omen&&!matchesOmen(step.currency,step.omen))throw Error('Mismatched Omen.')
     for(const id of [step.currency,step.omen])if(id)spend[id]=(spend[id]??0)+1
   }
   return {name:typeof value.name==='string'?value.name.slice(0,80):undefined,anyTier:value.anyTier===true,anyTarget:value.anyTarget===true,version:1,game:'poe2',baseId:value.baseId,patch:value.patch,itemLevel:value.itemLevel,seed:value.seed!,summarySpend:spend,
      targets:value.targets.map(({modId,statId,minimum,priority})=>({modId,statId,minimum,priority})),
      steps:value.steps.map(({currency,omen})=>({currency,omen}))}
 }
 throw Error('Invalid recipe or unavailable rule.')
}
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The PoE2 crafting action failed.';
}

export default function Crafting({ build, patch, active }: Props) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [itemClass, setItemClass] = useState('');
  const [baseId, setBaseId] = useState('');
  const [itemLevel, setItemLevel] = useState('85');
  const [seed, setSeed] = useState('42');
  const [sessions, setSessions] = useState<SessionState[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [modifierSearch, setModifierSearch] = useState('');
  const [modifierType, setModifierType] = useState<'all' | 'prefix' | 'suffix'>('all');
  const [equipSlot, setEquipSlot] = useState('');
  const [sessionCounter, setSessionCounter] = useState(1);
  const [discoveryCurrency, setDiscoveryCurrency] = useState('');
  const [forkStep, setForkStep] = useState('');
  const [targetModId, setTargetModId] = useState('');
  const [targetStatId, setTargetStatId] = useState('');
  const [targetMinimum, setTargetMinimum] = useState('');
  const [targetPriority, setTargetPriority] = useState<'Required' | 'Preferred' | 'Optional'>('Required');
  const [targets, setTargets] = useState<Array<{ id: string; modId: string; statId: string; minimum: number; priority: string }>>([]);
  const [savedRecipe, setSavedRecipe] = useState<SavedRecipe>();
  const [batchStatus, setBatchStatus] = useState('');
  const [batchRunning, setBatchRunning] = useState(false);
  const [goal,setGoal]=useState<Goal>()
  useEffect(()=>{if(active){const g=takeGoal();if(g){setGoal(g);setTargetMinimum(String(g.minimum));setTargetModId('');setTargetStatId('')}}},[active])
  const lab=useLab()
  const [recipeName,nameRecipe]=useState('Ring experiment')
  const [anyTier,setAnyTier]=useState(true)
  const [anyTarget,setAnyTarget]=useState(false)
  const batch=useRef<Worker|undefined>(undefined)
  function stopBatch(){batch.current?.terminate();batch.current=undefined;setBatchRunning(false)}
  useEffect(() => { stopBatch();setBatchStatus('');return ()=>{batch.current?.terminate()} }, [activeSessionId, active, targets,build,savedRecipe]);

  useEffect(() => {
    const reveal = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'Currency' || !detail.id) return;
      setDiscoveryCurrency(detail.id);
      setStatus(`Currency reference selected: ${detail.id}.`);
    };
    window.addEventListener('poe2:reveal', reveal);
    return () => window.removeEventListener('poe2:reveal', reveal);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoadError('');
    fetchJson<unknown>('/poe2/items/items.json')
      .then((value) => {
        const data = parseCatalog(value);
        if (alive) {
          setCatalog(data);
          setItemClass((current) => current || data.bases.find(isEquipmentBase)?.itemClass || '');
        }
      })
      .catch((error: unknown) => { if (alive) setLoadError(messageOf(error)); });
    return () => { alive = false; };
  }, [retry]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('poe-companion.poe2.recipe.v1');
      if (!raw) return;
      setSavedRecipe(parseRecipe(raw))
    } catch { setStatus('Saved recipe unavailable. Check storage or import a valid recipe.') }
  }, []);
  const classes = useMemo(() => [...new Set((catalog?.bases ?? [])
    .filter(isEquipmentBase).map((base) => base.itemClass))].sort((a, b) => a.localeCompare(b)), [catalog]);
  const bases = useMemo(() => (catalog?.bases ?? []).filter((base) =>
    isEquipmentBase(base) && base.itemClass === itemClass,
  ).sort((a, b) => a.name.localeCompare(b.name)), [catalog, itemClass]);
  const selectedBase = bases.find((base) => base.id === baseId) ?? bases[0];
  const currentSession = sessions.find((entry) => entry.id === activeSessionId);
  const item = currentSession?.session.item;
  const engine = currentSession?.engine;
  const open = item && engine ? openAffixCount(engine, item) : 0;
  const candidates = useMemo(() => {
    if (!item || !engine) return [];
    const term = modifierSearch.trim().toLowerCase();
    return eligibleMods(engine, item)
      .map(({ mod }) => mod)
      .filter((mod) => modifierType === 'all' || mod.affixType === modifierType)
      .filter((mod) => !term || `${mod.name || ''} ${mod.text || ''} ${mod.family || ''} ${mod.id}`.toLowerCase().includes(term))
      .sort((left, right) => (left.name || left.id).localeCompare(right.name || right.id));
  }, [engine, item, modifierSearch, modifierType, revision]);

  function createSession() {
    try {
      if (!catalog || !selectedBase) throw new Error('Choose an equipment base from the local catalog.');
      const level = Number(itemLevel);
      const randomSeed = Number(seed);
      if (!Number.isSafeInteger(level) || level < 1 || level > 100)
        throw new Error('Item level must be an integer from 1 to 100.');
      if (!Number.isSafeInteger(randomSeed) || randomSeed < 0 || randomSeed > 0xffffffff)
        throw new Error('Seed must be an integer from 0 to 4294967295.');
      const baseDropLevel = selectedBase.dropLevel ?? selectedBase.level ?? 1;
      if (level < baseDropLevel) throw new Error(`Item level must be at least this base's drop level (${baseDropLevel}).`);
      const nextEngine = createEngine(catalog, selectedBase);
      const nextItem = createItem(selectedBase, level);
      const id = `s${sessionCounter}`;
      const nextSession: SessionState = {
        id,
        label: selectedBase.name,
        engine: nextEngine,
        session: new CraftSession(nextEngine, nextItem, new SeededRng(randomSeed)),
        seed: randomSeed,
      };
      setSessions((current) => [...current, nextSession]);
      setActiveSessionId(id);
      setEquipSlot(defaultSlot(selectedBase));
      setSessionCounter((current) => current + 1);
      setModifierSearch('');
      setStatus(`Created ${selectedBase.name} · item level ${level} · seed ${randomSeed}.`);
      setRevision((current) => current + 1);
    } catch (error) {
      setStatus(messageOf(error));
    }
  }

  function runCurrency(currency: string) {
    if (!currentSession) return;
    try {
      const result = currentSession.session.apply(currency);
      setStatus(result.ok ? `Applied ${orbName(currency)}.` : result.reason);
      setRevision((current) => current + 1);
    } catch (error) {
      setStatus(messageOf(error));
    }
  }

  function undo() {
    if (!currentSession) return;
    if (currentSession.session.undo()) {
      setStatus('Undid the last action and restored the crafting seed.');
      setRevision((current) => current + 1);
    }
  }

  function forkSession() {
    if (!currentSession) return;
    try {
      const step = forkStep === '' ? currentSession.session.step : Number(forkStep);
      const fork = currentSession.session.fork(step);
      const id = `s${sessionCounter}`;
      setSessions((entries) => [...entries, { id, label: `${currentSession.label} · branch ${step}`, engine: currentSession.engine, reference:currentSession.reference, session: fork, seed: currentSession.seed }]);
      setSessionCounter((value) => value + 1);
      setActiveSessionId(id);
      setStatus(`Created an independent branch from step ${step}.`);
      setRevision((value) => value + 1);
    } catch (error) { setStatus(messageOf(error)); }
  }

  function openReference(){
    if(!lab.ring||!catalog)return
    try{
      const raw=getEquippedItem(lab.ring.build,'ring-one',1)
      const base=catalog.bases.find(b=>b.id===raw?.baseId&&b.allowedSlots.includes('ring-one'))
      if(!base)throw Error('No matching reference ring base.')
      const engine=createEngine(catalog,base)
      const reference=recover(engine,raw)
      const id='s'+sessionCounter
      const nextSeed=Number(seed)
      if(!Number.isInteger(nextSeed)||nextSeed<0||nextSeed>0xffffffff)throw Error('Invalid seed.')
      setSessions(rows=>[...rows,{id,label:'Reference '+base.name,engine,reference,seed:nextSeed,session:new CraftSession(engine,reference,new SeededRng(nextSeed))}])
      setSessionCounter(n=>n+1);setActiveSessionId(id);setEquipSlot('ring-one')
      setStatus('Independent reference session. Existing fracture remains locked.')
    }catch(e){setStatus(messageOf(e)+' Only exact Companion rolls without sockets, variable implicits or quality can be resumed.')}
  }

  function saveRecipe() {
    if(currentSession?.reference){setStatus('Reference sessions cannot be replayed from a blank base.');return}
    if (!currentSession || !engine || !item) return;
    const steps = currentSession.session.history.flatMap((entry) => entry.kind === 'currency'
      ? [{ currency: entry.currency, ...(entry.omen ? { omen: entry.omen } : {}) }] : []);
    if(steps.length>100||targets.length>30||currentSession.session.history.length!==steps.length){setStatus('Recipes support up to 100 currency steps and 30 targets. Socket actions cannot be replayed.');return}
    const recipe: SavedRecipe = { name:recipeName.trim()||'Experiment',anyTier,anyTarget,version: 1, game: 'poe2', patch: engine.patch,
      baseId: engine.base.id, itemLevel: item.itemLevel, seed: currentSession.seed, steps,
      targets: targets.map(({ modId, statId, minimum, priority }) => ({ modId, statId, minimum, priority: priority as RecipeTarget['priority'] })),
      summarySpend: Object.fromEntries(Object.entries(currentSession.session.spent).map(([id, count]) => [id, count ?? 0])) };
    try {
      localStorage.setItem('poe-companion.poe2.recipe.v1', JSON.stringify(parseRecipe(JSON.stringify(recipe))));
      setSavedRecipe(recipe);
      setStatus(`Saved recipe with ${steps.length} currency steps. Augment steps are excluded.`);
    } catch { setStatus('Recipe could not be saved in this browser session.'); }
  }

  async function runBatch() {
    if (!catalog || !currentSession || !engine) return;
    const recipe = savedRecipe;
    if (!recipe || recipe.baseId !== engine.base.id || recipe.patch !== engine.patch) {
      setBatchStatus('Save a recipe for this base and snapshot first.'); return;
    }
    const base = catalog.bases.find((row) => row.id === recipe.baseId);
    if (!base) { setBatchStatus('Recipe base is unavailable in this catalog.'); return; }
    const localEngine = createEngine(catalog, base);
    const required = recipe.targets.filter((target) => target.priority === 'Required');
    if (required.length === 0) { setBatchStatus('Save a recipe with a Required target first.'); return; }
    if (recipe.targets.some((target) => !localEngine.mods.some(m=>m.id===target.modId) || !localEngine.byId.get(target.modId)?.stats.some((stat) => stat.id === target.statId))) {
      setBatchStatus('Recipe contains a target unavailable in the current item catalog.'); return;
    }
    batch.current?.terminate()
    const worker=new Worker(new URL('./Workshop.worker.ts',import.meta.url),{type:'module'})
    batch.current=worker
    setBatchRunning(true)
    worker.onmessage=({data})=>{
      if(batch.current!==worker)return
      if(data.message)setBatchStatus(data.message)
      if(data.done)stopBatch()
    }
    worker.onerror=()=>{stopBatch();setBatchStatus('Worker could not run this recipe.')}
    worker.postMessage({catalog,recipe})
  }

  function replayRecipe() {
    if (!catalog || !savedRecipe) return;
    try {
      if (savedRecipe.patch !== catalog.patch) throw new Error('Recipe snapshot does not match the loaded catalog.');
      const base = catalog.bases.find((row) => row.id === savedRecipe.baseId);
      if (!base) throw new Error('Recipe base is unavailable in the current catalog.');
      const nextEngine = createEngine(catalog, base);
      const session = new CraftSession(nextEngine, createItem(base, savedRecipe.itemLevel), new SeededRng(savedRecipe.seed));
      for (const step of savedRecipe.steps) {
        if (!recipeCurrencies.has(step.currency)) throw new Error(`Unavailable currency rule: ${step.currency}`);
        if (step.omen) session.toggleOmen(step.omen);
        const result = session.apply(step.currency);
        if (!result.ok) throw new Error(`${step.currency}: ${result.reason}`);
      }
      const id = `s${sessionCounter}`;
      setSessions((entries) => [...entries, { id, label: `${base.name} · recipe replay`, engine: nextEngine, session, seed: savedRecipe.seed }]);
      setActiveSessionId(id);
      setSessionCounter((value) => value + 1);
      nameRecipe(savedRecipe.name??'Legacy recipe')
      setAnyTier(!!savedRecipe.anyTier)
      setAnyTarget(!!savedRecipe.anyTarget)
      setTargets(savedRecipe.targets.map((target, index) => ({ id: `recipe-${index}`, ...target })));
      setEquipSlot(defaultSlot(base));
      setStatus('Replayed saved recipe in a new independent session.');
      setRevision((value) => value + 1);
    } catch (error) { setStatus(messageOf(error)); }
  }

  function addTarget() {
    const mod = engine?.byId.get(targetModId);
    const minimum = Number(targetMinimum);
    if (!mod || !targetMinimum.trim() || !mod.stats.some(s=>s.id===targetStatId) || !Number.isFinite(minimum)) { setStatus('Choose a modifier and stat, then enter a minimum value.'); return; }
    setTargets((rows) => [...rows, { id: `${Date.now()}-${rows.length}`, modId: mod.id, statId: targetStatId, minimum, priority: targetPriority }]);
    setStatus(`Added ${targetPriority.toLowerCase()} target: ${mod.name || mod.id}.`);
  }

  function insertAugment(augment: Augment, index: number) {
    if (!currentSession) return;
    try {
      currentSession.session.socket(augment, index);
      setStatus(`${augment.name} placed in socket ${index + 1}.`);
      setRevision((current) => current + 1);
    } catch (error) {
      setStatus(messageOf(error));
    }
  }

  function equip() {
    if (!currentSession || !item || !engine || !equipSlot) return;
    if (!active) {
      setStatus('Open the PoE2 Crafting route before equipping an item.');
      return;
    }
    if (!item.base.allowedSlots.includes(equipSlot)) {
      setStatus('That slot is not supported by this item base.');
      return;
    }
    const nextItem = buildItemInstance(item, engine, currentSession.id, revision + 1);
    if (equipSlot === 'main-hand' || equipSlot === 'off-hand') {
      const weaponSet = build.weaponSet === 2 || build.weaponSet === '2' ? '2'
        : build.weaponSet === 3 || build.weaponSet === '3' ? '3' : '1';
      if (!weaponSetsFor(build).includes(Number(weaponSet) as 1 | 2 | 3)) {
        setStatus('Weapon set 3 requires the Manifold Master passive for the Duelist Master at Arms.');
        return;
      }
      const weaponSets = asRecord(build.weaponSets);
      const activeSet = asRecord(weaponSets[weaponSet]);
      patch({
        weaponSets: { ...weaponSets, [weaponSet]: { ...activeSet, [equipSlot]: nextItem } },
        weaponSet: Number(weaponSet),
      });
    } else {
      const equipment = asRecord(build.equipment);
      patch({ equipment: { ...equipment, [equipSlot]: nextItem } });
    }
    setStatus(`Equipped ${nextItem.name} in ${equipSlot.replaceAll('-', ' ')}.`);
  }

  const activeBuildSlot = item?.base.allowedSlots.includes(equipSlot) ?? false;
  function previewCraft(candidate:Item,label:string){
    const set=weaponSetsFor(build).find(s=>s===(build.weaponSet??1))
    if(!set||!engine||!currentSession||!activeBuildSlot)return null
    if(lab.ring&&equipSlot==='ring-one'){
      const reference=getEquippedItem(lab.ring.build,'ring-one',1)
      const locked=Array.isArray(reference?.explicit)&&reference.explicit.some(row=>asRecord(row).fractured)
      if((locked||/fractured/i.test(String(reference?.clipboardText??'')))&&!currentSession.reference?.fracturedId)
        return <p>Resume the original fractured ring before testing this objective.</p>
      if(lab.ring.baselineId!==lab.id||JSON.stringify(lab.ring.build)!==JSON.stringify(lab.build)||
        lab.ring.encounter.enemy!==lab.encounter.enemy||lab.ring.encounter.penalty!==lab.encounter.penalty)
        return <p>The baseline or encounter changed. Return to the original or draft a new objective.</p>
    }
    const instance=buildItemInstance(candidate,engine,currentSession.id,revision+1)
    const changes=equipmentPatch(build,equipSlot as Poe2EquipmentSlot,set,instance)
    return <ProposalPreview build={build} changes={changes} label={label+' · '+equipSlot+' · set '+set}/>
  }
  const cap = item?.rarity === 'normal' ? 0 : item?.rarity === 'magic' ? 1 : item?.base.itemClass === 'Jewel' ? 2 : 3;

  return (
    <div id="poe2CraftingPanel" className="poe2-crafting">
      <header className="page-heading">
        <div>
          <span className="eyebrow">POE2 ITEM WORKSHOP · OFFLINE {catalog?.patch || 'DATA'}</span>
          <h1>Crafting</h1>
        </div>
      </header>

      <p className="poe2-crafting-status" role={loadError ? 'alert' : 'status'}>
        {loadError ? <>{loadError} <Button variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>Retry data load</Button></>
          : catalog ? `PoE2 ${catalog.patch} · ${catalog.bases.length.toLocaleString()} bases · ${catalog.mods.length.toLocaleString()} modifier records · ${sessions.length} local craft sessions`
          : 'Loading the local PoE2 item catalog…'}
      </p>
      <PasteItem build={build} />
      {item&&previewCraft(item,"Compare crafted item with build")}
      {discoveryCurrency && <p className="poe2-crafting-status" role="status">Currency reference: {discoveryCurrency}</p>}

      {lab.ring&&<section className="experiment">
        <h3>Ring 1 / {lab.entries.find(e=>e.id===lab.ring?.baselineId)?.name??'Captured baseline'}</h3>
        <p>Life +{lab.ring.life}, Cold Resistance +{lab.ring.cold}%, Chaos Resistance +{lab.ring.chaos}%. Select a ring base and start a session.</p>
        <Button disabled={!engine?.base.allowedSlots.includes('ring-one')} onClick={()=>{
          if(!engine||!lab.ring)return
          const {life,cold,chaos}=lab.ring
          const rows=([['base_maximum_life',life],['base_cold_damage_resistance_%',cold],['base_chaos_damage_resistance_%',chaos]] as const).flatMap(([statId,minimum])=>{
            const mod=engine.mods.find(m=>m.stats.some(s=>s.id===statId&&Math.max(s.max??0,s.min??0)>=minimum)&&(engine.requiredItemLevelById.get(m.id)??0)<=(item?.itemLevel??0))
            return mod?[{id:statId,modId:mod.id,statId,minimum,priority:'Required' as const}]:[]
          })
          if(rows.length!==3){setStatus('This base and item level cannot verify all three tiers.');return}
          setTargets(rows);setAnyTier(true);setAnyTarget(false);setEquipSlot('ring-one')
        }}>Use all three targets</Button>
        <Button variant="outline" onClick={openReference}>Resume exact reference ring</Button>
        <Button variant="outline" onClick={lab.clearRing}>Clear ring objective</Button>
      </section>}
      {goal&&<p role="status">Doctor target · {goal.stat} ≥ {goal.minimum}. Choose a base and matching tier. <Button variant="outline" onClick={()=>setGoal(undefined)}>Clear draft</Button></p>}
      <details className="experiment"><summary>Portable recipe · {savedRecipe?.name??savedRecipe?.baseId??'none loaded'}</summary>
          <label>Load JSON for review · session only<Input type="file" accept=".json" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value='';if(!file)return
            try{
              if(file.size>100000)throw Error('Recipe exceeds 100 KB.')
              const next=parseRecipe(await file.text())
              if(!catalog||next.patch!==catalog.patch)throw Error('Recipe snapshot unavailable.')
              const base=catalog.bases.find(b=>b.id===next.baseId)
              if(!base||next.targets.some(t=>!base.modPool.includes(t.modId)||!catalog.mods.find(m=>m.id===t.modId)?.stats.some(s=>s.id===t.statId)))throw Error('Unavailable base or target.')
              setSavedRecipe(next);setStatus('Review the loaded recipe before replay. Save explicitly to persist.')
            }catch(err){setStatus(messageOf(err))}
          }}/></label>
          {savedRecipe&&<><pre>{JSON.stringify(savedRecipe,null,2)}</pre>
          <Button variant="outline" onClick={()=>downloadText('PoE2-recipe.json',JSON.stringify(savedRecipe,null,2))}>Export recipe</Button>
          {!currentSession&&<Button onClick={replayRecipe}>Replay as new session</Button>}</>}
        </details>
      <Panel title="Start another item">
        <div className="poe2-craft-setup">
          <label>Item class
            <SpringSelect aria-label="Item class" value={classes.includes(itemClass) ? itemClass : classes[0] || ''}
              onChange={(event) => { setItemClass(event.target.value); setBaseId(''); }}>
              {classes.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </SpringSelect>
          </label>
          <label>Base item
            <SpringSelect aria-label="Base item" value={selectedBase?.id || ''} onChange={(event) => setBaseId(event.target.value)}>
              {bases.map((base) => <option key={base.id} value={base.id}>{base.name}{base.dropLevel ? ` · base level ${base.dropLevel}` : ''}</option>)}
            </SpringSelect>
          </label>
          <label>Item level
            <Input aria-label="Item level" type="number" min={selectedBase?.dropLevel ?? 1} max={100}
              value={itemLevel} onChange={(event) => setItemLevel(event.target.value)} />
          </label>
          <label>Seed
            <Input aria-label="Craft seed" type="number" min={0} max={4294967295} value={seed}
              onChange={(event) => setSeed(event.target.value)} />
          </label>
          <Button disabled={!catalog || !selectedBase} onClick={createSession}>Create session</Button>
        </div>
        <small className="poe2-craft-note">New sessions are independent and kept in memory until this app refreshes. Seeded outcomes are repeatable; no crafting history is written to a save.</small>
      </Panel>

      {sessions.length > 0 && <nav className="poe2-craft-tabs" aria-label="Crafting sessions">
        {sessions.map((entry) => <Button key={entry.id} variant={entry.id === activeSessionId ? 'secondary' : 'outline'}
          aria-pressed={entry.id === activeSessionId} onClick={() => {
            setActiveSessionId(entry.id); setEquipSlot(defaultSlot(entry.engine.base)); setModifierSearch('');
          }}>
          {entry.label} · {rarityLabel[entry.session.item.rarity]}
        </Button>)}
      </nav>}

      {currentSession && item && engine ? <>
        <Panel title="Targets and branches" description="Targets compare recorded modifier IDs and normalized stat values.">
          <div className="poe2-craft-setup">
            <label>Target modifier <SpringSelect aria-label="Target modifier" value={targetModId} onChange={(event) => { setTargetModId(event.target.value); setTargetStatId(''); }}>
              <option value="">Choose modifier</option>{engine.mods.filter(m=>!goal||m.stats.some(s=>s.id===goal.stat)).map((mod) => <option key={mod.id} value={mod.id}>{mod.name || mod.id} · {mod.id}</option>)}
            </SpringSelect></label>
            <label>Stat <SpringSelect aria-label="Target stat" value={targetStatId} onChange={(event) => setTargetStatId(event.target.value)}>
              <option value="">Choose stat</option>{(engine.byId.get(targetModId)?.stats ?? []).map((stat) => <option key={stat.id} value={stat.id}>{stat.id} ({stat.min ?? '?'}–{stat.max ?? '?'})</option>)}
            </SpringSelect></label>
            <label>Minimum <Input aria-label="Target minimum" type="number" value={targetMinimum} onChange={(event) => setTargetMinimum(event.target.value)} /></label>
            <label>Priority <SpringSelect aria-label="Target priority" value={targetPriority} onChange={(event) => setTargetPriority(event.target.value as typeof targetPriority)}>
              <option>Required</option><option>Preferred</option><option>Optional</option>
            </SpringSelect></label>
            <Button onClick={addTarget}>Add target</Button>
            <label>Fork from step <Input aria-label="Fork from step" type="number" min="0" max={currentSession.session.step} value={forkStep} placeholder={String(currentSession.session.step)} onChange={(event) => setForkStep(event.target.value)} /></label>
            <Button variant="outline" onClick={forkSession}>Fork session</Button>
            <Button variant="outline" onClick={saveRecipe}>Save recipe</Button>
            <Button variant="outline" disabled={!savedRecipe} onClick={replayRecipe}>Replay as new session</Button>
            <label>Recipe name<Input maxLength={80} value={recipeName} onChange={e=>nameRecipe(e.target.value)}/></label>
            <label><input type="checkbox" checked={anyTier} onChange={e=>setAnyTier(e.target.checked)}/>Accept matching stats across tiers</label>
            <label><input type="checkbox" checked={anyTarget} onChange={e=>setAnyTarget(e.target.checked)}/>Any required target (OR). Unchecked requires all.</label>
            <Button disabled={batchRunning || !savedRecipe} onClick={() => void runBatch()}>Run 500 trials</Button>
            {batchRunning && <Button variant="outline" onClick={() => { stopBatch();setBatchStatus('Cancelled · worker stopped') }}>Cancel batch</Button>}
          </div>
          <p className="poe2-craft-note" role="status">{batchStatus || (savedRecipe ? `Saved ${savedRecipe.steps.length} currency steps for ${savedRecipe.patch}; prior spend ${Object.entries(savedRecipe.summarySpend).map(([key, count]) => `${orbName(key)} ×${count}`).join(', ') || 'none'}.` : 'Recipes persist only after you choose Save recipe.')}</p>
          {targets.length > 0 && <ul>{targets.map((target) => {
            const current = item.modifiers.find(row=>anyTier?(row.values[target.statId]??-Infinity)>=target.minimum:row.id===target.modId)?.values[target.statId];
            const mod = engine.byId.get(target.modId);
            const stat=mod?.stats.find(s=>s.id===target.statId)
            const excluded=!engine.mods.some(m=>m.id===target.modId)
            const tooLow=(engine.requiredItemLevelById.get(target.modId)??0)>item.itemLevel
            const blocked=stat&&stat.min!==null&&stat.max!==null&&Math.max(stat.min,stat.max)<target.minimum
            const reachable = eligibleMods(engine, item).some((row) => row.mod.id === target.modId);
            const state = !mod||!stat||excluded?'unavailable on this base':tooLow?'blocked · insufficient item level':blocked?'blocked · above roll range':current !== undefined ? (current >= target.minimum ? `met (${current})` : `below minimum (${current}/${target.minimum})`) : reachable ? 'potentially reachable; current rolls do not meet it' : 'blocked or unknown in the current item state';
            return <li key={target.id}><strong>{target.priority}</strong> · {mod?.name || target.modId} · {target.statId} ≥ {target.minimum}: {state} <Button size="sm" variant="ghost" onClick={() => setTargets((rows) => rows.filter((row) => row.id !== target.id))}>Remove</Button></li>;
          })}</ul>}
        </Panel>
        <div className="poe2-craft-layout">
          <Panel title="Current item" description={`${engine.patch} · Item level ${item.itemLevel} · ${item.base.itemClass}`}>
            <div className="poe2-craft-item" data-rarity={item.rarity}>
              <div className="poe2-craft-item-title">
                {item.base.icon ? <img src={item.base.icon} alt="" width="56" height="56" loading="lazy" /> : <span className="poe2-craft-no-art">POE2</span>}
                <div><span className="eyebrow">{item.base.itemClass}</span><h2>{rarityLabel[item.rarity]} {item.base.name}</h2>
                  <p>{item.itemLevel} item level · {affixCount(engine, item, 'prefix')}/ {cap} prefixes · {affixCount(engine, item, 'suffix')}/{cap} suffixes</p>
                  {!!item.quality && <p>Quality +{item.quality}% · {item.qualityType}</p>}
                  {!!item.quality && qualityBaseMultiplier(item) > 1 && <p>{Object.entries(qualityStats(item))
                    .filter(([key]) => ['armour', 'energy_shield', 'evasion', 'ward', 'physical_damage_min', 'physical_damage_max'].includes(key))
                    .map(([key, value]) => key.replaceAll('_', ' ') + ' ' + String(value)).join(' · ')}</p>}</div>
              </div>
              {item.base.implicit.length > 0 && <div className="poe2-craft-implicits">
                {implicitLines(item).map((line) => <p key={line.id}>{line.text || line.id}</p>)}
              </div>}
              {item.modifiers.length === 0 ? <p className="muted">No explicit modifiers.</p>
                : item.modifiers.map((rolled) => {
                  const mod = definition(engine, rolled.id);
                  return <article key={mod.id} className="poe2-craft-mod">
                    <div><strong>{rolled.id === item.fracturedId ? 'Fractured · ' : rolled.id === item.craftedId ? 'Crafted · ' : ''}{mod.name || mod.id}</strong><small>{mod.affixType} · Tier {mod.tier || 'unknown'} · {mod.levelRange?.min === null ? 'level unknown' : `mod level ${mod.levelRange?.min ?? mod.requiredLevel ?? 0}`}</small></div>
                    <p>{displayModText(mod, scaleQualityValues(item, mod, rolled.values))}</p>

                  </article>;
                })}
              {item.base.itemClass !== 'Jewel' && <div className="poe2-craft-equip">
                <label>Equip destination
                  <SpringSelect aria-label="Equip destination" value={equipSlot}
                    onChange={(event) => setEquipSlot(event.target.value)}>
                    {item.base.allowedSlots.map((slot) => <option key={slot} value={slot}>{slot.replaceAll('-', ' ')}</option>)}
                  </SpringSelect>
                </label>
                <Button variant="outline" disabled={!activeBuildSlot || !active} onClick={equip}>Equip in PoE2 build</Button>
              </div>}
            </div>

            <CurrencyPicker key={currentSession.id} engine={engine} item={item}
              omen={currentSession.session.activeOmen} onApply={runCurrency}
              onOmen={name => {
                currentSession.session.toggleOmen(name);
                setRevision(value => value + 1);
                setStatus(currentSession.session.activeOmen ? name + ' armed.' : 'Omen disarmed.');
              }} />
            <div className="poe2-craft-actions">
              <Button variant="outline" disabled={!currentSession.session.history.length} onClick={undo}>Undo last action</Button>
              <span role="status" aria-live="polite">{status}</span>
            </div>
            {item.base.itemClass !== 'Jewel' && <CraftingSockets item={item} onSocket={insertAugment} preview={(aug,i)=>previewCraft(socketAugment(item,aug,i),'Test '+aug.name)} />}
          </Panel>

          <Panel title="Eligible modifiers" description={`${candidates.length} candidates · ${open} open affix slots`}>
            <label className="poe2-craft-filter">Filter candidates
              <Input type="search" value={modifierSearch} placeholder="Search mod text, family, or ID"
                onChange={(event) => setModifierSearch(event.target.value)} />
            </label>
            <div className="poe2-craft-affix-filters" role="group" aria-label="Modifier type">
              {(['all', 'prefix', 'suffix'] as const).map((type) => <Button key={type} size="sm"
                variant={modifierType === type ? 'secondary' : 'outline'} aria-pressed={modifierType === type}
                onClick={() => setModifierType(type)}>{type === 'all' ? 'All affixes' : `${type[0].toUpperCase()}${type.slice(1)}s`}</Button>)}
            </div>
            <div className="poe2-craft-candidate-list">
              {candidates.length ? candidates.map((mod) => <article key={mod.id}>
                <div><strong>{mod.name || mod.id}</strong><small>{mod.affixType} · Tier {mod.tier || 'unknown'} · mod level {mod.levelRange?.min ?? mod.requiredLevel ?? 0}</small></div>
                <p>{mod.text || 'No modifier text in the source record.'}</p>
                <details><summary>Inspect modifier</summary><dl><div><dt>Record ID</dt><dd>{mod.id}</dd></div>
                  <div><dt>Family</dt><dd>{mod.family || '—'}</dd></div>
                  <div><dt>Required level</dt><dd>{mod.requiredLevel ?? '—'}</dd></div>
                  <div><dt>Item level range</dt><dd>{mod.levelRange?.min ?? '—'}–{mod.levelRange?.max ?? '—'}</dd></div>
                  {!!mod.tags.length && <div><dt>Tags</dt><dd>{mod.tags.join(', ')}</dd></div>}</dl></details>
              </article>) : <p className="muted">No eligible modifiers match this item state and filter.</p>}
            </div>
          </Panel>
        </div>

        <div className="poe2-craft-lower">
          <Panel title="Session history" description="In-memory only · undo restores the seeded random state">
            <p>{Object.entries(currentSession.session.spent).map(([currency, count]) =>
              `${orbName(currency)}: ${count}`,
            ).join(' · ') || 'No currency used.'}</p>
            {currentSession.session.history.length > 0 ? <ol>
              {currentSession.session.history.map((entry, index) => <li key={`${entry.kind}-${index}`}>
                {entry.kind === 'currency' ? [entry.omen, orbName(entry.currency)].filter(Boolean).join(' + ') : `Socketed ${entry.augment.name} in slot ${entry.index + 1}`}
              </li>)}
            </ol> : <p className="muted">Use a currency or an Augment socket to start this session's history.</p>}
          </Panel>
          <Panel title="Model notes" description="Seeded craft previews do not present game odds">
            <ul>
              <li>Base links, tags, affix groups, and modifier levels come from the pinned local item export.</li>
              <li>The export records which tags allow a modifier, but not its real spawn odds. For a seeded roll this preview selects uniformly from currently eligible modifier IDs.</li>
              <li>Numeric values are sampled independently from the exported minimum and maximum ranges; linked values and hidden spawn odds are unavailable.</li>
              <li>Quality gain is estimated at 1% per use. Catalyst scaling covers tagged rolls. Caster skill quality is excluded.</li>
              <li>Only one Omen can be armed at a time. Homogenising matches shared modifier tags. Reference entries have no simulated outcome.</li>
            </ul>
          </Panel>
        </div>
      </> : catalog ? <Panel title="Crafting sessions"><p>Create a session to start a PoE2 item. Each tab retains its own item, seed, history, and undo state while the workspace remains open.</p></Panel> : null}
    </div>
  );
}
