import { openTool, useTool } from './tools';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SpringSelect } from '@/components/ui/spring-select';
import { Archive, ArrowLeftRight, BookMarked, Ellipsis, GitFork, History, ListFilter, Plus, Redo2, RotateCcw, TheorycraftingIcon, Undo2 } from '@/components/ui/icons';
import {
  CraftSession, SeededRng, createEngine, eligibleMods, startWorkshop, withWorkshopTargets,
  type BaseRecord, type Catalog, type Engine, type Item, type ModRecord, type Rarity,
} from '../../../../crafting-engine/poe2/index.ts';
import { adorned } from '../../../../crafting-engine/poe2/cultivation.ts';
import { handoffReason } from '../../../../crafting-engine/poe2/manual-item.ts';
import { getWorkshopTargetKind } from '../../../../crafting-engine/poe2/targets.ts';
import { previewSocket } from '../../../../crafting-engine/poe2/engine.ts';
import { createUniqueInput } from '../../../../crafting-engine/poe2/runeforge.ts';
import { recover } from '../../../../crafting-engine/poe2/recover.ts';
import { effectiveModifierValues } from '../../../../crafting-engine/poe2/objective.ts';
import {
  MAX_RECIPE_BYTES, parseRecipe, prepareRecipe, recipeFromSession, validateRecipe,
  type SavedRecipe, type SimulationTarget,
} from '../../../../crafting-engine/poe2/recipe.ts';
import { orbName, type WorkshopSelection } from '../../../../crafting-engine/poe2/workshop.ts';
import { availableEquipmentSlots, equipmentPatch, getEquippedItem, EQUIPMENT_SLOTS, type Poe2EquipmentSlot } from './character-model';
import { useDecisionPlan } from './decisions/plan';
import { craftTargets } from './decisions/craft-targets';
import { buildItemInstance, resolveDraft } from './item-editor/item-bridge';
import { useItemVault } from './item-vault/provider';
import { CaptureItem, useItemDataDemand, useItems } from './ItemWorkspace';
import { downloadText } from './ForeignTransfer';
import { ProposalPreview } from './ProposalPreview';
import { PasteItem } from './PasteItem';
import { weaponSetsFor } from './weaponSets';
import type { Props } from './platform';
import CurrencyPicker, { CraftArt } from './CurrencyPicker';
import { WorkshopItem, CraftCard } from './WorkshopItem';
import { WorkshopHistory, Spending } from './WorkshopHistory';
import { WorkshopResults } from './WorkshopResults';
import { CharacterFit } from './craft-lab/CharacterFit';
import type { RecipeSimulation } from '../../../../crafting-engine/poe2/recipe-simulation.ts';
import { WorkshopPool } from './WorkshopPool';
import WorkshopInspector from './WorkshopInspector';
import { WellOfSouls } from './WellOfSouls';
import { initialChoice, makeLibrary, messageOf, rarityLabel, type Library, type SessionState } from './workshop-model';
import { CraftLab } from './craft-lab/CraftLab';
import { useScoutCraftPlan, consumeScoutCraftPlan } from './craft-lab/scout-plan';
import { resolveScoutExperiment, scoutReady, scoutMatches, type ScoutExperiment } from './craft-lab/scout-experiment';
import { RecipeDesigner } from './craft-lab/recipe-designer';
import type { DesignResult } from './craft-lab/recipe-model';
import { BranchBench } from './craft-lab/BranchBench';
import { SpendingDecision } from './craft-lab/SpendingDecision';
import { CompareSlots, describeRolls, usePenaltyInput } from './decisions/CompareSlots';
import { publishWorkshopEquipment, workshopTransferBlock } from './gear-board/workshop-equipment';
import { freezeCheckpoint, openCheckpointBranch, liveBranchCount, MAX_CHECKPOINTS, MAX_BENCH_BRANCHES, type BranchCheckpoint } from './craft-lab/branch-model';
import './crafting.css';
import './workshop-interface.css';

const recipeKey = 'poe-companion.poe2.recipe.v1';
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
function defaultSlot(base: BaseRecord): string {
  const preferred = ['main-hand', 'helmet', 'body-armour', 'gloves', 'boots', 'belt', 'amulet', 'ring-one', 'off-hand', 'ring-two'];
  return preferred.find((slot) => base.allowedSlots.includes(slot)) || base.allowedSlots[0] || '';
}

type Drawer = 'History' | 'Modifier pool' | 'Recipes' | 'Simulation lab' | 'Branch bench' | 'Compare' | 'Vault & equipment';
const rawhide = 'Metadata/Items/Belts/FourBelt1';
const kinds = [
  ['equipment', 'Equipment'], ['jewel','Jewels'], ['gem','Skill gems'], ['flask','Flasks'],
  ['charm','Charms'], ['waystone','Waystones'], ['tablet','Tablets'], ['relic','Relics'], ['logbook','Logbooks'],
] as const;
function targetKind(base: BaseRecord): string {
  if (base.itemClass === 'Jewel') return 'jewel';
  if (base.itemClass.startsWith('Heist') || (!base.modPool.length && base.allowedSlots.length)) return 'other';
  return getWorkshopTargetKind({ base });
}

export default function Crafting({ build, patch, active }: Props) {
  const penaltyInput = usePenaltyInput();
  useItemDataDemand(active);
  const { data, error: sharedError, retry: retryData } = useItems();
  const vault = useItemVault();
  const [catalog, setCatalog] = useState<Catalog>();
  const [library, setLibrary] = useState<Library>();
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [kind, setKind] = useState('equipment');
  const [itemClass, setItemClass] = useState('Belt');
  const [baseId, setBaseId] = useState(rawhide);
  const [baseQuery, searchBases] = useState('');
  const [itemLevel, setItemLevel] = useState('85');
  const [seed, setSeed] = useState('42');
  const [rarity, setRarity] = useState<Rarity>('rare');
  const [uniqueId, setUnique] = useState('');
  const [drawer, setDrawer] = useState<Drawer>();
  const drawerTrigger = useRef<HTMLElement | null>(null);
  const [pin, setPin] = useState<{ item: Item; engine: Engine }>();
  const [well, setWell] = useState(false);
  const [toolsOpen, showTools] = useState(false);
  const [setupOpen, showSetup] = useState(false);
  const [pane, setPane] = useState<'Item' | 'Library' | 'Action'>('Item');
  const navigation = useRef<HTMLElement>(null);
  const actionTab = useRef<HTMLButtonElement>(null);
  function changePane(next: 'Item' | 'Library' | 'Action') {
    setPane(next);
    if (navigation.current?.offsetWidth) requestAnimationFrame(() => {
      navigation.current?.scrollIntoView({ block: 'nearest' });
    });
  }
  const [socketIndex, setSocketIndex] = useState(0);
  const [selectedId, setSelected] = useState('');
  const [storedSessions, setSessions] = useState<SessionState[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const pendingScoutPlan = useScoutCraftPlan();
  const [scoutExperiments, setScoutExperiments] = useState<Record<string, ScoutExperiment>>({});
  const [checkpoints, setCheckpoints] = useState<BranchCheckpoint[]>([]);
  const [checkpointId, setCheckpointId] = useState('');
  const [clearOpen, setClearOpen] = useState(false);
  const wellButton = useRef<HTMLButtonElement>(null);
  const sessionBar = useRef<HTMLElement>(null);
  const focusCreatedSession = useRef(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [equipSlot, setEquipSlot] = useState('');
  const [sessionCounter, setSessionCounter] = useState(1);
  const [discoveryCurrency, setDiscoveryCurrency] = useState('');
  const [forkStep, setForkStep] = useState('');
  const [targetModId, setTargetModId] = useState('');
  const [targetStatId, setTargetStatId] = useState('');
  const [targetMinimum, setTargetMinimum] = useState('');
  const [targetPriority, setTargetPriority] = useState<'Required' | 'Preferred' | 'Optional'>('Required');
  const [targets, setTargets] = useState<Array<SimulationTarget & { id: string }>>([]);
  const [targetDrafts, setTargetDrafts] = useState<Record<string, Array<SimulationTarget & { id: string }>>>({});
  const [optionDrafts, setOptionDrafts] = useState<Record<string, { modId: string; statId: string; minimum: string; priority: 'Required' | 'Preferred' | 'Optional'; recipeName: string; anyTier: boolean; anyTarget: boolean }>>({});
  const [savedRecipe, setSavedRecipe] = useState<SavedRecipe>();
  const [batchStatus, setBatchStatus] = useState('');
  const [batchResult, setBatchResult] = useState<RecipeSimulation>();
  const [batchRunning, setBatchRunning] = useState(false);
  const decisionPlan = useDecisionPlan();
  const [planSlots, setPlanSlots] = useState<Record<string, string>>({});
  const [recipeName,nameRecipe]=useState('Workshop experiment')
  const [anyTier,setAnyTier]=useState(true)
  const [anyTarget,setAnyTarget]=useState(false)
  const batch=useRef<Worker|undefined>(undefined)
  function stopBatch(){batch.current?.terminate();batch.current=undefined;setBatchRunning(false)}
  useEffect(() => { stopBatch();setBatchStatus('');setBatchResult(undefined);return ()=>{batch.current?.terminate()} }, [activeSessionId, active, targets, build, savedRecipe, revision]);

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
    if (!active) { setWell(false); setDrawer(undefined); }
  }, [active]);
  useEffect(() => {
    if (!data || !active || (catalog && library)) return;
    let alive = true;
    setLoadError('');
    Promise.all([fetchJson<unknown>('/poe2/crafting/targets.json'),
      fetchJson<unknown>('/poe2/currency/catalog.json')]).then(([targets, currencies]) => {
      if (!alive) return;
      const combined = withWorkshopTargets(data.catalog, targets);
      const choices = makeLibrary(currencies, data.augments);
      const base = combined.bases.find(b => b.id === rawhide);
      if (!base) throw Error('Missing pinned Rawhide Belt.');
      const engine = createEngine(combined, base);
      const first: SessionState = { id: 's0', label: base.name, engine,
        session: startWorkshop(engine, 85, 42, 'rare'), seed: 42, initialRarity: 'rare' };
      setLibrary(choices);
      setCatalog(combined);
      setSessions([first]); setActiveSessionId(first.id);
      setEquipSlot(defaultSlot(base));
      setSelected(initialChoice(first));
    }).catch(e => { if (alive) setLoadError(messageOf(e)); });
    return () => { alive = false; };
  }, [active, data, catalog, library, retry]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(recipeKey);
      if (!raw) return;
      setSavedRecipe(parseRecipe(raw))
    } catch { setStatus('Saved recipe unavailable. Check storage or import a valid recipe.') }
  }, []);

  const matching = useMemo(() => (catalog?.bases ?? []).filter(b => targetKind(b) === kind &&
    (!baseQuery.trim() || (b.name + ' ' + b.itemClass + ' ' + b.id).toLowerCase().includes(baseQuery.trim().toLowerCase()))),
    [catalog, kind, baseQuery]);
  const classes = [...new Set(matching.map(b => b.itemClass))].sort();
  const effectiveClass = classes.includes(itemClass) ? itemClass : classes[0] ?? '';
  const bases = matching.filter(b => b.itemClass === effectiveClass).sort((a,b) => a.name.localeCompare(b.name));
  const selectedBase = bases.find(b => b.id === baseId) ?? bases[0];
  const uniques = catalog?.uniques?.filter(u => selectedBase && u.baseId === selectedBase.id) ?? [];
  const startUnique = rarity === 'unique' ? uniques.find(u => u.id === uniqueId) : undefined;
  const sessions = useMemo(() => storedSessions.map(row =>
    row.engine === row.session.engine ? row : { ...row, engine: row.session.engine }), [storedSessions, revision]);
  useLayoutEffect(() => publishWorkshopEquipment(sessions, revision), [sessions, revision]);
  useLayoutEffect(() => () => publishWorkshopEquipment([], 0), []);
  const unsavedBranches = liveBranchCount(checkpoints, sessions);
  useEffect(() => {
    if (!unsavedBranches) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsavedBranches]);
  const currentSession = sessions.find(entry => entry.id === activeSessionId);
  useTool('recipes', () => setDrawer('Recipes'), active && !!currentSession);
  useTool('simulate', () => setDrawer('Simulation lab'), active && !!currentSession);
  useTool('bench', () => setDrawer('Branch bench'), active && !!currentSession);
  useTool('craftGoal', () => {
    if (!catalog || !decisionPlan || decisionPlan.stale) {
      setStatus('Recheck the item on the selected character before drafting a craft.');
      return;
    }
    const plan = decisionPlan;
    try {
      const base = catalog.bases.find(row => row.id === plan.baseId);
      if (!base || !availableEquipmentSlots(build).includes(plan.slot) ||
          !base.allowedSlots.includes(plan.slot === 'ring-three' ? 'ring-two' : plan.slot))
        throw Error('The selected base or destination is unavailable.');
      const engine = createEngine(catalog, base);
      const { targets: next, unsupported } = craftTargets(engine, plan.itemLevel, plan.rolls);
      const id = 's' + sessionCounter;
      const label = EQUIPMENT_SLOTS.find(slot => slot.key === plan.slot)!.label + ' · ' + base.name;
      append({ id, label, engine, session: startWorkshop(engine, plan.itemLevel, 42, 'normal'),
        seed: 42, initialRarity: 'normal' });
      setPlanSlots(rows => ({ ...rows, [id]: plan.slot }));
      setEquipSlot(plan.slot);
      setTargets(next);
      setTargetDrafts(rows => ({ ...rows, [id]: next }));
      const options = { modId: next[0]?.modId ?? '', statId: next[0]?.statId ?? '',
        minimum: String(next[0]?.minimum ?? ''), priority: 'Required' as const, recipeName: label,
        anyTier: true, anyTarget: false };
      setOptionDrafts(rows => ({ ...rows, [id]: options }));
      setTargetModId(options.modId);
      setTargetStatId(options.statId);
      setTargetMinimum(options.minimum);
      nameRecipe(label);
      setDrawer('Simulation lab');
      notify(unsupported.length ? 'No supported tier on this base at this level for ' + unsupported.join(', ') + '.'
        : label + ' · Separate draft at item level ' + plan.itemLevel + '.');
    } catch (error) { setStatus(messageOf(error)); }
  }, active && !!catalog && !!currentSession);
  const item = currentSession?.session.item;
  const pendingScout = useMemo(() => catalog && pendingScoutPlan ? resolveScoutExperiment(catalog, pendingScoutPlan) : undefined,
    [catalog, pendingScoutPlan]);
  const acceptedScout = currentSession ? scoutExperiments[currentSession.id] : undefined;
  const engine = currentSession?.engine;
  const selected = library?.get(selectedId) ?? library?.rows[0];
  const socket = Math.min(socketIndex, Math.max(0, (item?.sockets.length ?? 1) - 1));

  // Keep the active session visible without scrolling the page away from the user's craft.
  useLayoutEffect(() => {
    const bar = sessionBar.current;
    if (!bar || !active) return;
    const showActive = () => {
      const tab = bar.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
      if (!tab || !bar.clientWidth) return;
      const bounds = bar.getBoundingClientRect();
      const current = tab.getBoundingClientRect();
      if (current.left < bounds.left) bar.scrollLeft += current.left - bounds.left - 2;
      else if (current.right > bounds.right) bar.scrollLeft += current.right - bounds.right + 2;
    };
    showActive();
    if (focusCreatedSession.current) {
      focusCreatedSession.current = false;
      bar.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus();
    }
    const observer = new ResizeObserver(showActive);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [active, activeSessionId, item?.rarity, item?.pending, item?.base.id]);

  function notify(text: string) {
    setStatus(text); setRevision(v => v + 1);
  }
  function activate(row: SessionState) {
    setTargets(targetDrafts[row.id] ?? []);
    const options = optionDrafts[row.id];
    setTargetModId(options?.modId ?? ''); setTargetStatId(options?.statId ?? '');
    setTargetMinimum(options?.minimum ?? ''); setTargetPriority(options?.priority ?? 'Required');
    nameRecipe(options?.recipeName ?? 'Workshop experiment'); setAnyTier(options?.anyTier ?? true); setAnyTarget(options?.anyTarget ?? false);
    setActiveSessionId(row.id); setEquipSlot(planSlots[row.id] ?? defaultSlot(row.engine.base)); setDiscoveryCurrency('');
    setSelected(initialChoice(row)); setForkStep(''); setSocketIndex(0); setWell(false);
    showSetup(false); setPane('Item');
  }
  function append(row: SessionState) {
    setSessions(entries => [...entries, { ...row, engine: row.session.engine }]);
    setSessionCounter(value => value + 1);
    activate(row); setDrawer(undefined);
  }
  function clearItem() {
    if (!currentSession || !item || !catalog) return;
    const { id, seed } = currentSession;
    const remaining = sessions.filter(row => row.id !== id);
    const next = remaining.at(-1);
    if (next) {
      setSessions(remaining);
      activate(next);
    } else {
      const engine = createEngine(catalog, item.base);
      const session = startWorkshop(engine, item.itemLevel, seed);
      const fresh: SessionState = { id: 's' + sessionCounter, label: item.base.name,
        engine, session, seed, initialRarity: 'normal' };
      setSessions([fresh]);
      setSessionCounter(value => value + 1);
      activate(fresh);
    }
    setCheckpoints(rows => rows.map(row => ({ ...row, branchIds: row.branchIds.filter(branchId => branchId !== id) })));
    setScoutExperiments(({ [id]: removed, ...rest }) => rest);
    setTargetDrafts(({ [id]: removed, ...rest }) => rest);
    setOptionDrafts(({ [id]: removed, ...rest }) => rest);
    setClearOpen(false);
    notify(next ? 'Cleared ' + currentSession.label + '.' : 'Started fresh with a normal ' + item.base.name + '.');
  }
  function createSession() {
    try {
      if (!catalog || !selectedBase) throw Error('Choose a base from the local catalog.');
      if (!seed.trim() || !itemLevel.trim()) throw Error('Enter an item level and seed.');
      const level = Number(itemLevel), randomSeed = Number(seed);
      const engine = createEngine(catalog, selectedBase);
      const initialRarity = rarity === 'unique' && !startUnique ? 'normal' : rarity;
      const reference = startUnique ? createUniqueInput(engine, startUnique.id, level, new SeededRng(randomSeed)) : undefined;
      const session = reference ? new CraftSession(engine, reference, new SeededRng(randomSeed)) :
        startWorkshop(engine, level, randomSeed, initialRarity);
      focusCreatedSession.current = setupOpen;
      append({ id: 's' + sessionCounter, label: startUnique?.name ?? selectedBase.name, engine, session, seed: randomSeed,
        initialRarity, ...(reference && { reference }) });
      setTargets([]); setTargetDrafts(rows => ({ ...rows, ['s' + sessionCounter]: [] }));
      setOptionDrafts(rows => ({ ...rows, ['s' + sessionCounter]: { modId: '', statId: '', minimum: '', priority: 'Required', recipeName: 'Workshop experiment', anyTier: true, anyTarget: false } }));
      notify('Created ' + (startUnique?.name ?? selectedBase.name) + ' · item level ' + level + ' · seed ' + randomSeed + '.');
    } catch (e) { setStatus(messageOf(e)); }
  }
  function runCurrency(key: string, selection?: WorkshopSelection) {
    if (!currentSession) return false;
    try {
      const result = currentSession.session.apply(key, selection);
      if (!result.ok) { setStatus(result.reason); return false; }
      if (result.item.pending) {
        changePane('Action');
        if (!item?.pending) requestAnimationFrame(() =>
          wellButton.current?.focus({ preventScroll: true }));
      } else if (key === 'well:choose' || result.item.forgemark || result.item.siphon) changePane('Item');
      notify(result.outcome === 'failure' ? 'The separate Soul Core was destroyed. The session item is unchanged.' :
        result.outcome === 'success' && result.secondaryAugments ? 'Returned ' + result.secondaryAugments.map(r => r.name).join(' + ') + '. Check History.' :
        result.item.special?.destroyed ? 'Item destroyed. Review outputs in history.' :
        result.secondary?.length ? 'Created a separate output. Open it in History.' :
        key === 'well:choose' && item?.pending ? 'Added a Desecrated ' + item.pending.lockedSide + '.' :
        key === 'well:reveal' ? 'Revealed the Well of Souls choices.' :
        key === 'well:reroll' ? 'Rerolled the Well of Souls choices.' :
        'Applied ' + orbName(key) + '.');
      return true;
    } catch (e) { setStatus(messageOf(e)); return false; }
  }
  function toggleOmen(name: string) {
    if (!currentSession) return;
    try {
      currentSession.session.toggleOmen(name);
      notify(name + (currentSession.session.activeOmens.includes(name) ? ' armed.' : ' disarmed.'));
    } catch (e) { setStatus(messageOf(e)); }
  }
  function forkSession(step?: number) {
    if (!currentSession) return;
    try {
      const n = step ?? (forkStep === '' ? currentSession.session.step : Number(forkStep));
      append({ ...currentSession, id: 's' + sessionCounter, label: currentSession.engine.base.name + ' · branch ' + n,
        session: currentSession.session.fork(n) });
      setTargets([...targets]);
      setTargetDrafts(rows => ({ ...rows, ['s' + sessionCounter]: [...targets] }));
      setOptionDrafts(rows => ({ ...rows, ['s' + sessionCounter]: { modId: targetModId, statId: targetStatId, minimum: targetMinimum, priority: targetPriority, recipeName, anyTier, anyTarget } }));
      setTargetModId(targetModId); setTargetStatId(targetStatId); setTargetMinimum(targetMinimum); setTargetPriority(targetPriority);
      nameRecipe(recipeName); setAnyTier(anyTier); setAnyTarget(anyTarget);
      notify('Created an independent branch from step ' + n + '.');
    } catch (e) { setStatus(messageOf(e)); }
  }
  function freezeBench(name: string, step: number) {
    if (!currentSession) return;
    try {
      if (checkpoints.length >= MAX_CHECKPOINTS) throw Error('Frozen checkpoint limit reached.');
      const id = 'checkpoint-' + (checkpoints.length + 1);
      const checkpoint = freezeCheckpoint(currentSession, id, name, step);
      setCheckpoints(rows => [...rows, checkpoint]); setCheckpointId(id);
      setTargetDrafts(rows => ({ ...rows, [id]: [...targets] }));
      setOptionDrafts(rows => ({ ...rows, [id]: {
        modId: targetModId, statId: targetStatId, minimum: targetMinimum, priority: targetPriority,
        recipeName, anyTier, anyTarget,
      } }));
      setStatus('Frozen ' + name + ' at step ' + step + '.');
    } catch (e) { setStatus(messageOf(e)); }
  }
  function createBenchBranch(id: string, name: string) {
    const checkpoint = checkpoints.find(row => row.id === id);
    if (!checkpoint) return;
    try {
      if (liveBranchCount(checkpoints, sessions) >= MAX_BENCH_BRANCHES) throw Error('Branch bench limit reached.');
      const branch = openCheckpointBranch(checkpoint, 's' + sessionCounter, name);
      const frozenTargets = targetDrafts[id] ?? [];
      const frozenOptions = optionDrafts[id];
      append(branch);
      setCheckpoints(rows => rows.map(row => row.id === id ? { ...row, branchIds: [...row.branchIds, branch.id] } : row));
      setTargets([...frozenTargets]);
      setTargetDrafts(rows => ({ ...rows, [branch.id]: [...frozenTargets] }));
      if (frozenOptions) {
        setOptionDrafts(rows => ({ ...rows, [branch.id]: { ...frozenOptions } }));
        setTargetModId(frozenOptions.modId); setTargetStatId(frozenOptions.statId);
        setTargetMinimum(frozenOptions.minimum); setTargetPriority(frozenOptions.priority);
        nameRecipe(frozenOptions.recipeName); setAnyTier(frozenOptions.anyTier); setAnyTarget(frozenOptions.anyTarget);
      }
      notify('Opened ' + name + ' from frozen ' + checkpoint.label + '.');
    } catch (e) { setStatus(messageOf(e)); }
  }
  function adoptScout(create: boolean) {
    if (!catalog || !currentSession || !pendingScout || !scoutReady(pendingScout)) return;
    try {
      let row = currentSession;
      if (create) {
        const base = catalog.bases.find(base => base.id === pendingScout.plan.baseId);
        if (!base) throw Error('The requested Scout base is unavailable.');
        const engine = createEngine(catalog, base);
        const session = startWorkshop(engine, pendingScout.plan.itemLevel, currentSession.seed, 'normal');
        row = { id: 's' + sessionCounter, label: 'Scout plan · ' + base.name, engine, session,
          initialRarity: 'normal', seed: currentSession.seed };
      } else if (!scoutMatches(pendingScout, currentSession.session.item)) {
        throw Error('The Workshop item must match the exact Scout base and item level.');
      }
      if (!consumeScoutCraftPlan(pendingScout.plan)) throw Error('The pending Scout request changed. Review the latest request.');
      if (create) append(row);
      setScoutExperiments(rows => ({ ...rows, [row.id]: pendingScout }));
      setDrawer('Simulation lab');
      notify(create ? 'Opened a separate clean Scout experiment. Existing sessions are preserved.'
        : 'Attached exact Scout tiers to this session. Its item, history and random stream are unchanged.');
    } catch (error) { setStatus(messageOf(error)); }
  }
  function copyItem(reference: Item, label?: string) {
    if (!catalog) return;
    const engine = createEngine(catalog, reference.base);
    const sourceSeed = currentSession?.seed ?? 42;
    const session = new CraftSession(engine, reference, new SeededRng(sourceSeed));
    append({ engine, session, label: label ?? 'Copy · ' + reference.base.name, id: 's' + sessionCounter, reference,
      initialRarity: reference.rarity, seed: sourceSeed });
    notify('Independent copy. The original item and its locks are preserved.');
  }
  function startForge(baseId: string, uniqueId: string) {
    try {
      const base = catalog?.bases.find(b => b.id === baseId);
      if (!catalog || !base || !item) return;
      const e = createEngine(catalog, base);
      const jewel = uniqueId === adorned.uniqueId;
      const level = jewel ? 85 : item.itemLevel, randomSeed = Number(seed);
      const reference = uniqueId ? createUniqueInput(e, uniqueId, level,
        new SeededRng(jewel ? (randomSeed ^ 0xba7d) >>> 0 : randomSeed)) : undefined;
      const session = reference ? new CraftSession(e, reference, new SeededRng(randomSeed)) :
        startWorkshop(e, level, randomSeed);
      append({ engine: e, session, label: e.uniques?.find(u => u.id === uniqueId)?.name ?? base.name,
        id: 's' + sessionCounter, initialRarity: reference ? 'unique' : 'normal', seed: randomSeed,
        ...(reference && { reference }) });
      setSelected(selectedId);
      changePane('Action');
      notify(jewel ? 'New sample · The Adorned, level 85, corrupted. Review the possible replacements.'
        : 'New Runeforge sample. Review the output and materials before applying.');
    } catch (error) { setStatus(messageOf(error)); }
  }
  function copyEquipped(raw: unknown) {
    try {
      const base = catalog?.bases.find(b => b.id === asRecord(raw).baseId);
      if (!base || !catalog) throw Error('No exact base for this equipped item.');
      copyItem(recover(createEngine(catalog, base), raw));
    } catch (e) { setStatus(messageOf(e)); }
  }
  function saveRecipe() {
    if (!currentSession || !catalog) return;
    try {
      const recipe = recipeFromSession(currentSession, {
        name: recipeName, anyTier, anyTarget,
        targets: targets.map(({ modId, statId, minimum, priority }) => ({ modId, statId, minimum, priority })),
      });
      validateRecipe(catalog, recipe);
      setSavedRecipe(recipe);
      try {
        localStorage.setItem(recipeKey, JSON.stringify(recipe));
        setStatus('Saved recipe with ' + recipe.steps.length + ' steps.');
      } catch {
        setStatus('Storage unavailable. This recipe is in memory until refresh. Export a copy to keep it.');
      }
    } catch (e) { setStatus(messageOf(e)); }
  }

  function runBatch() {
    if (!catalog || !currentSession || !engine || batchRunning) return;
    setBatchResult(undefined);
    const recipe = savedRecipe;
    if (!recipe || recipe.patch !== engine.patch) {
      setBatchStatus('Save or load a compatible recipe first.'); return;
    }
    try {
      validateRecipe(catalog, recipe);
      if (!recipe.steps.length && !recipe.targets.some(t => t.priority === 'Required'))
        throw Error('Save at least one operation or a Required target first.');
      const worker = batch.current ?? new Worker(new URL('./Workshop.worker.ts', import.meta.url), { type: 'module' });
      batch.current = worker;
      setBatchRunning(true);
      setBatchStatus('Preparing 500 trials from the pinned catalog…');
      worker.onmessage = ({ data }) => {
        if (batch.current !== worker) return;
        if (data.message) setBatchStatus(data.message);
        if (data.result) setBatchResult(data.result);
        if (data.done) setBatchRunning(false);
      };
      worker.onerror = () => {
        if (batch.current !== worker) return;
        stopBatch(); setBatchStatus('Worker could not run this recipe.');
      };
      worker.postMessage(JSON.stringify(recipe));
    } catch (e) { stopBatch(); setBatchStatus(messageOf(e)); }
  }

  function replayRecipe() {
    if (!catalog || !savedRecipe) return;
    try {
      const run = prepareRecipe(catalog, savedRecipe)();
      const { session, engine, stop, reference } = run;
      const message = stop ? 'Step ' + (stop.step + 1) + ' · ' + stop.reason : '';
      if (stop?.kind === 'rejected') throw Error(message);
      append({ id: 's' + sessionCounter, label: engine.base.name + ' · recipe replay', engine,
        session, initialRarity: savedRecipe.initialRarity ?? 'normal', seed: savedRecipe.seed,
        ...(reference && { reference }) });
      nameRecipe(savedRecipe.name ?? 'Legacy recipe');
      setAnyTier(!!savedRecipe.anyTier);
      setAnyTarget(!!savedRecipe.anyTarget);
      const replayTargets = savedRecipe.targets.map((target, i) => ({ id: 'recipe-' + i, ...target }));
      setTargets(replayTargets); setTargetDrafts(rows => ({ ...rows, ['s' + sessionCounter]: replayTargets }));
      setOptionDrafts(rows => ({ ...rows, ['s' + sessionCounter]: { modId: '', statId: '', minimum: '', priority: 'Required', recipeName: savedRecipe.name ?? 'Legacy recipe', anyTier: !!savedRecipe.anyTier, anyTarget: !!savedRecipe.anyTarget } }));
      notify(message || 'Replayed saved recipe in a new independent session.');
    } catch (e) { setStatus(messageOf(e)); }
  }

  function resumeDesign(result: DesignResult, recipe: SavedRecipe) {
    const { run, stoppedForTarget } = result;
    if (run.session.item.special?.destroyed) return;
    try {
      const id = 's' + sessionCounter;
      append({ id, label: recipe.name ?? 'Crafting design', engine: run.session.engine,
        session: run.session.fork(), initialRarity: recipe.initialRarity ?? 'normal', seed: recipe.seed,
        ...(run.reference && { reference: run.reference }) });
      if (acceptedScout && result.requiredModIds && scoutMatches(acceptedScout, run.session.item) &&
          result.requiredModIds.length === acceptedScout.targets.length &&
          acceptedScout.targets.every(target => result.requiredModIds!.includes(target.id))) {
        const scout = acceptedScout;
        setScoutExperiments(rows => ({ ...rows, [id]: scout }));
      }
      const replayTargets = recipe.targets.map((target, index) => ({ id: 'design-' + index, ...target }));
      setTargets(replayTargets); setTargetDrafts(rows => ({ ...rows, [id]: replayTargets }));
      setOptionDrafts(rows => ({ ...rows, [id]: {
        modId: '', statId: '', minimum: '', priority: 'Required', recipeName: recipe.name ?? 'Crafting design',
        anyTier: !!recipe.anyTier, anyTarget: !!recipe.anyTarget,
      } }));
      nameRecipe(recipe.name ?? 'Crafting design'); setAnyTier(!!recipe.anyTier); setAnyTarget(!!recipe.anyTarget);
      notify(stoppedForTarget ? 'Opened the result at the first matching target.' : run.stop
        ? 'Opened the result at its last valid checkpoint. ' + run.stop.reason
        : 'Opened the exact dry-run result as an independent session.');
    } catch (error) { setStatus(messageOf(error)); }
  }
  function addTarget() {
    const mod = engine?.byId.get(targetModId);
    const minimum = Number(targetMinimum);
    if (!mod || !targetMinimum.trim() || !mod.stats.some(s=>s.id===targetStatId) || !Number.isFinite(minimum)) { setStatus('Choose a modifier and stat, then enter a minimum value.'); return; }
    const next = [...targets, { id: `${Date.now()}-${targets.length}`, modId: mod.id, statId: targetStatId, minimum, priority: targetPriority }];
    setTargets(next);
    if (currentSession) setTargetDrafts(drafts => ({ ...drafts, [currentSession.id]: next }));
    if (currentSession) setOptionDrafts(rows => ({ ...rows, [currentSession.id]: { modId: targetModId, statId: targetStatId, minimum: targetMinimum, priority: targetPriority, recipeName, anyTier, anyTarget } }));
    setStatus(`Added ${targetPriority.toLowerCase()} target: ${mod.name || mod.id}.`);
  }

  function equip() {
    if (!currentSession || !item || !engine || !equipSlot) return;
    const problem = handoffReason(item);
    if (problem) { setStatus(problem); return; }
    if (!active) {
      setStatus('Open the PoE2 Crafting route before equipping an item.');
      return;
    }
    if (!activeBuildSlot) {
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

  const equipSlots = availableEquipmentSlots(build).filter(slot =>
    item?.base.allowedSlots.includes(slot === 'ring-three' ? 'ring-two' : slot));
  const activeBuildSlot = equipSlots.some(slot => slot === equipSlot);
  function previewCraft(candidate:Item,label:string,triggerLabel?:string){
    const set=weaponSetsFor(build).find(s=>s===(build.weaponSet??1))
    if(penaltyInput.incomplete||!set||!engine||!currentSession||!activeBuildSlot)return null
    const instance=buildItemInstance(candidate,engine,currentSession.id,revision+1)
    const changes=equipmentPatch(build,equipSlot as Poe2EquipmentSlot,set,instance)
    return <ProposalPreview build={build} changes={changes} triggerLabel={triggerLabel} label={label+' · '+equipSlot+' · set '+set}/>
  }

  function pickTarget(mod: ModRecord) {
    setTargetModId(mod.id); setTargetStatId(mod.stats[0]?.id ?? '');
    setTargetMinimum(String(mod.stats[0]?.min ?? 0));
    if (currentSession) setOptionDrafts(rows => ({ ...rows, [currentSession.id]: {
      modId: mod.id, statId: mod.stats[0]?.id ?? '', minimum: String(mod.stats[0]?.min ?? 0),
      priority: targetPriority, recipeName, anyTier, anyTarget,
    } }));
    setDrawer('Recipes');
  }
  function insert(id: string) {
    try {
      const after = currentSession?.session.socket(id, socket);
      notify(after?.special?.destroyed ? 'Item consumed. Review the returned Rune in History.' :
        after?.socketTopology ? 'Augment sockets converted to a Jewel socket.' :
        (library?.get(id)?.name ?? id) + ' used in socket ' + (socket + 1) + '.');
    } catch (e) { setStatus(messageOf(e)); }
  }

  if (sharedError || loadError) return <section id="poe2CraftingPanel" className="poe2-crafting">
    <p role="alert">{sharedError || loadError}</p>
    <Button onClick={() => { retryData(); setRetry(r => r + 1); }}>Retry data load</Button>
  </section>;
  if (!currentSession || !catalog || !engine || !library || !selected || !item)
    return <section id="poe2CraftingPanel" className="poe2-crafting"><p role="status">Loading local Workshop data…</p></section>;
  const { session } = currentSession;
  const transferBlock = workshopTransferBlock(item);
  const equipped = EQUIPMENT_SLOTS.map(slot => ({
    slot, raw: getEquippedItem(build, slot.key, Number(build.weaponSet ?? 1) as 1 | 2 | 3),
  })).filter(row => !!row.raw);
  const drawerButtons = [
    ['History', History], ['Compare', ArrowLeftRight],
  ] as const;
  const experimentButtons = [
    ['Simulation lab', TheorycraftingIcon, 'Measure the selected craft'],
    ['Recipes', BookMarked, 'Design and replay a sequence'],
    ['Branch bench', GitFork, 'Try and compare alternate routes'],
  ] as const;
  function restoreStep(direction: 'undo' | 'redo') {
    const undone = direction === 'undo' ? session.history.at(-1) : undefined;
    if (!session[direction]()) return;
    const entry = undone ?? session.history.at(-1);
    const action = entry?.kind === 'currency' ? orbName(entry.id) : entry?.augment.name;
    if (session.item.pending) changePane('Action');
    else if (session.item.siphon?.stage === 'incubating' || session.item.forgemark) changePane('Item');
    notify(direction === 'undo'
      ? 'Undid ' + (action ?? 'last action') + ' · crafting seed restored.'
      : 'Restored step ' + session.step + (action ? ' · ' + action : '') + '.');
  }
  function openDrawer(label: Drawer, trigger: HTMLElement) {
    drawerTrigger.current = trigger;
    setDrawer(label);
  }
  return <div id="poe2CraftingPanel" className="poe2-crafting">
    <header className="ws-head">
      <h1>Crafting Workshop</h1>
      <Button className="ws-setup-toggle" variant="outline" aria-expanded={setupOpen}
        aria-controls="ws-new-session" onClick={() => { showSetup(!setupOpen); showTools(false); }}>{!setupOpen && <Plus/>}
        {setupOpen ? 'Hide settings' : 'New item'}</Button>
      <Button className="ws-tools-toggle" variant="ghost" aria-label="Workshop tools"
        aria-expanded={toolsOpen} aria-controls="ws-workshop-tools" onClick={() => showTools(!toolsOpen)}><Ellipsis/></Button>
      <div id="ws-workshop-tools" className="ws-actions" data-open={toolsOpen}>
        <PasteItem build={build}/>
        <Button variant="ghost" aria-label="Vault & equipment" onClick={e => openDrawer('Vault & equipment', e.currentTarget)}>
          <Archive/>Vault
        </Button>
        <ActionMenu label="Experiments" actions={experimentButtons.map(([label, Icon, description]) => ({
          label, icon: <Icon size={18}/>, description, onSelect: trigger => openDrawer(label, trigger),
        }))}/>
        <ActionMenu label="Item tools" actions={[
          { label: 'Modifier pool', icon: <ListFilter size={16}/>, onSelect: trigger => openDrawer('Modifier pool', trigger) },
          { label: 'Clear item', icon: <RotateCcw size={16}/>, onSelect: () => setClearOpen(true) },
        ]}/>
      </div>
    </header>
    <div id="ws-new-session" className="ws-setup ws-panel" data-visible={setupOpen}>
      <label>Target
        <SpringSelect aria-label="Target type" value={kind} onChange={e => {
          setKind(e.target.value); searchBases(''); setItemClass(''); setBaseId(''); setRarity('normal');
        }}>{kinds.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</SpringSelect>
      </label>
      <label>Search bases
        <Input type="search" aria-label="Search workshop bases" placeholder="Name or class" value={baseQuery}
          onChange={e => searchBases(e.target.value)}/></label>
      <label>Class
        <SpringSelect aria-label="Item class" value={effectiveClass} onChange={e => {
          setItemClass(e.target.value); setBaseId('');
        }}>{classes.map(c => <option key={c}>{c}</option>)}</SpringSelect>
      </label>
      <label>Base
        <SpringSelect aria-label="Base item" value={selectedBase?.id ?? ''} onChange={e => setBaseId(e.target.value)}>
          {bases.map(b => <option key={b.id} value={b.id}>{b.name + ' · ' + (b.dropLevel ?? 1)}</option>)}
          {!bases.length && <option value="">No matches</option>}
        </SpringSelect>
      </label>
      <label>Level<Input aria-label="Item level" type="number" min={selectedBase?.dropLevel ?? 1}
        max={100} value={itemLevel} onChange={e => setItemLevel(e.target.value)}/></label>
      <label>Rarity
        <SpringSelect aria-label="Starting rarity" value={startUnique?.id ?? (rarity === 'unique' ? 'normal' : rarity)}
          onChange={e => {
            const id = e.target.value;
            setUnique(id.startsWith('unique:') ? id : '');
            setRarity(id.startsWith('unique:') ? 'unique' : id as Rarity);
          }}>
          <option value="normal">Normal</option>
          {!['gem', 'logbook'].includes(kind) && <option value="magic">Magic</option>}
          {['jewel', 'equipment', 'waystone'].includes(kind) && <option value="rare">Rare</option>}
          {uniques.map(u => <option key={u.id} value={u.id}>{'Unique · ' + u.name}</option>)}
        </SpringSelect>
      </label>
      <label>Seed<Input aria-label="Craft seed" type="number" min={0} max={4294967295} value={seed}
        onChange={e => setSeed(e.target.value)}/></label>
      <Button disabled={!selectedBase} onClick={createSession} title="Keep the current item and start a new tab"><Plus/>Create item</Button>
    </div>
    <div className="ws-session">
      <div className="ws-tabs">
        <nav ref={sessionBar} className="poe2-craft-tabs" aria-label="Crafting sessions">
          {sessions.map((entry, index) => <Button key={entry.id} size="sm"
            variant="ghost"
            aria-label={`Session ${index + 1}: ${entry.label}, ${rarityLabel[entry.session.item.rarity]}, item level ${entry.session.item.itemLevel}, seed ${entry.seed}, step ${entry.session.step}`}
            aria-pressed={entry.id === activeSessionId} onClick={() => { activate(entry); setStatus(''); }}>
            <span title={`Session ${index + 1} · ${entry.label} · iLvl ${entry.session.item.itemLevel} · seed ${entry.seed} · step ${entry.session.step}`}>#{index + 1} {entry.label} · {rarityLabel[entry.session.item.rarity]}{entry.session.item.pending ? ' · Pending' : ''}</span>
          </Button>)}
        </nav>
        <div className="ws-actions">
          <Button size="sm" variant="ghost" aria-label="Fork session"
            title="Fork this craft session; the character build stays unchanged" onClick={() => forkSession(session.step)}>
            <GitFork/><span>Fork craft</span></Button>
          <Button size="sm" variant="ghost" aria-label="Undo last action" title="Undo last action" disabled={!session.step}
            onClick={() => restoreStep('undo')}>
            <Undo2/><span>Undo</span></Button>
          <Button size="sm" variant="ghost" aria-label="Redo last action" title="Redo last action" disabled={!session.canRedo}
            onClick={() => restoreStep('redo')}>
            <Redo2/><span>Redo</span></Button>
        </div>
      </div>
      <div className="ws-tools">
        <span className="poe2-crafting-status" role="status">{!drawer && status}</span>
        <div className="ws-actions ws-utility-tools">{drawerButtons.map(([label, Icon]) => <Button variant="ghost" size="sm"
          key={label} aria-label={label === 'History' ? 'History · ' + session.step : label} title={label === 'History' ? 'Craft history · ' + session.step : label}
          onClick={e => openDrawer(label, e.currentTarget)}><Icon/><span>{label}</span>{label === 'History' && <b>{session.step}</b>}</Button>)}</div>
      </div>
    </div>
    {discoveryCurrency && <p role="status">Currency reference · {discoveryCurrency}</p>}
      {decisionPlan && <section className="decision-match" aria-label="Replacement goal">
        <strong>{decisionPlan.name} · {EQUIPMENT_SLOTS.find(s => s.key === decisionPlan.slot)?.label}
          {' · '}{describeRolls(decisionPlan.rolls) || 'Check pinned goals'}</strong>
        <p>{decisionPlan.stale ? 'The character, encounter, goals or Vault copy changed. Review this item again.' :
          'Set ' + decisionPlan.set + ' · ' + decisionPlan.encounter.penalty + '% campaign penalty · Check every goal before equipping.'}</p>
        <Button size="sm" variant="outline" onClick={() => openTool('scout')}>Review saved plan</Button>
        {!decisionPlan.stale && <Button size="sm" onClick={() => setDrawer('Simulation lab')}>Compare spending choices</Button>}
      </section>}

    <nav ref={navigation} className="ws-compact-nav" aria-label="Workshop views">
      {(['Item', 'Library', 'Action'] as const).map(name => <Button key={name} ref={name === 'Action' ? actionTab : undefined} size="sm"
        variant={pane === name ? 'secondary' : 'ghost'} aria-pressed={pane === name}
        onClick={() => changePane(name)}>{name}</Button>)}
      {pane !== 'Item' && <small className="ws-compact-summary" aria-label="Current item and selected operation">
        <span>{rarityLabel[item.rarity]} {item.base.name} · iLvl {item.itemLevel} · seed {currentSession.seed}</span>
        <span className="ws-compact-operation">{item.pending ? 'Well of Souls · ' + item.pending.lockedSide : selected.name}</span>
      </small>}
    </nav>
    <div className="ws-board" data-view={pane}>
      <CurrencyPicker key={currentSession.id} library={library} current={currentSession} sessions={sessions}
        selected={selected} onSelect={(row, inspect) => {
          setSelected(row.id);
          if (inspect) {
            changePane('Action');
            if (navigation.current?.offsetWidth) actionTab.current?.focus({ preventScroll: true });
          }
        }} socket={socket} discovery={discoveryCurrency}/>
      <WorkshopItem key={'item-' + currentSession.id} current={currentSession} library={library} socket={socket} selectSocket={setSocketIndex}
        act={runCurrency} viewPending={() => changePane('Action')}
        pin={() => { setPin({ engine, item }); notify('Pinned a snapshot of ' + item.base.name + '.'); }}>
        {transferBlock ? <small>{transferBlock}</small> : <>
          <CaptureItem key={currentSession.id} source="crafted" craft={item}>
            {item.base.itemClass !== 'Jewel' && <CompareSlots penaltyInput={penaltyInput} canSave={false}
              preview={previewCraft(item, 'Compare crafted item with build', 'Preview')}
              item={buildItemInstance(item, engine, currentSession.id, revision + 1)}/>}
          </CaptureItem>
          {item.base.itemClass !== 'Jewel' && <>
            <div className="poe2-craft-equip">
              <label><span className="sr-only">Equip destination</span>
                <SpringSelect key={item.base.id} aria-label="Equip destination" value={equipSlot} onChange={e => setEquipSlot(e.target.value)}>
                  {equipSlots.map(slot =>
                    <option key={slot} value={slot}>{slot.replaceAll('-', ' ')}</option>)}
                </SpringSelect>
              </label>
              <Button variant="outline" aria-label="Equip in PoE2 build" disabled={!activeBuildSlot || !active} onClick={equip}>Equip</Button>
            </div>
          </>}
        </>}
      </WorkshopItem>
      <WorkshopInspector key={currentSession.id + selected.id + item.base.id + !!item.pending} current={currentSession} sessions={sessions}
        wellButton={wellButton} openWell={() => setWell(true)}
        catalog={catalog} startForge={startForge}
        library={library} selected={selected} socket={socket} selectSocket={setSocketIndex} act={runCurrency}
        toggle={toggleOmen} insert={insert} compare={id => {
          const result = previewSocket(engine, item, id, socket);
          return result.ok && !transferBlock && !handoffReason(result.item) &&
            previewCraft(result.item, 'Test ' + selected.name);
        }} notify={notify}>
        <Spending current={currentSession} library={library}/>
      </WorkshopInspector>
    </div>
    <WellOfSouls current={currentSession} library={library} open={well && !!active} setOpen={setWell} act={runCurrency}/>
    <Dialog open={clearOpen && !!active} onOpenChange={setClearOpen}>
      <DialogContent className="ws-dialog ws-clear">
        <DialogTitle>Clear current item?</DialogTitle>
        <DialogDescription>
          {sessions.length > 1
            ? `This will close the ${currentSession.label} tab and discard its crafting history.`
            : `This will replace your item with a normal ${item.base.name} at level ${item.itemLevel} and discard its crafting history.`}
          {' '}Saved and equipped items will stay unchanged.
        </DialogDescription>
        <div className="ws-actions">
          <Button variant="outline" onClick={() => setClearOpen(false)}>Cancel</Button>
          <Button variant="destructive" onClick={clearItem}>Clear item</Button>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={!!drawer && !!active} onOpenChange={open => { if (!open) setDrawer(undefined); }}>
      <DialogContent className="ws-dialog ws-drawer" onCloseAutoFocus={event => {
        event.preventDefault();
        if (active) drawerTrigger.current?.focus({ preventScroll: true });
      }}>
        <DialogTitle>{drawer}</DialogTitle>
        <DialogDescription>{currentSession.label} · item level {item.itemLevel} · seed {currentSession.seed} · step {session.step}</DialogDescription>
        {drawer === 'Simulation lab' && item.base.itemClass !== 'Jewel' && <SpendingDecision
          catalog={catalog} recipe={savedRecipe} crafted={buildItemInstance(item, engine, currentSession.id, revision + 1)}/>}
        {drawer === 'Simulation lab' && <CraftLab key={currentSession.id + selected.id + session.step + (acceptedScout?.targets.map(target => target.id).join('|') ?? '')} current={currentSession} selected={selected} library={library}
          pendingScout={pendingScout} acceptedScout={acceptedScout} onAcceptScout={() => adoptScout(false)} onCreateScout={() => adoptScout(true)}
          onDismissScout={() => { if (pendingScout) consumeScoutCraftPlan(pendingScout.plan); }}
          onClearScout={() => setScoutExperiments(({ [currentSession.id]: removed, ...rest }) => rest)}
          onScoutRecipe={() => setDrawer('Recipes')} onCopy={(reference, example) => {
          try {
            copyItem(reference, 'Hypothetical · ' + reference.base.name + ' · T' + example.trial);
            if (acceptedScout && scoutMatches(acceptedScout, reference))
              setScoutExperiments(rows => ({ ...rows, ['s' + sessionCounter]: acceptedScout }));
            setDrawer(undefined);
          } catch (err) { setStatus(messageOf(err)); }
        }}/>}
        {drawer === 'Branch bench' && <BranchBench current={currentSession} sessions={sessions} library={library}
          checkpoints={checkpoints} checkpointId={checkpointId} onSelectCheckpoint={setCheckpointId}
          onFreeze={freezeBench} onBranch={createBenchBranch} onResume={entry => {
            activate(entry); setDrawer(undefined); setStatus('Resumed ' + entry.label + '.');
          }}/>}
        {drawer === 'Modifier pool' && <WorkshopPool current={currentSession} selected={selected.id} target={pickTarget}/>}
        {drawer === 'History' && <WorkshopHistory current={currentSession} library={library} fork={forkSession} copy={copyItem}/>}
        {drawer === 'Compare' && <div className="ws-compare">
          <div><h3>Current item</h3><CraftCard engine={engine} item={item}/></div>
          <div>{pin ? <><h3>Pinned snapshot</h3><CraftCard item={pin.item} engine={pin.engine}/>
            <Button variant="outline" size="sm" onClick={() => setPin(undefined)}>Unpin</Button></> :
            <><p>Pin an item, then compare it with a future result or another session.</p>
              <Button onClick={() => setPin({ item, engine })}>Pin current item</Button></>}</div>
        </div>}
        {drawer === 'Vault & equipment' && <div className="ws-copy">
          <h3>Item Vault</h3>
          <p>Open a copy with exact rolls. Reference-only items retain their original text in the Vault.</p>
          {vault.entries.map(e => <div className="ws-inline" key={e.id}><strong>{e.label}</strong>
            {e.snapshot.raw ? <Button size="sm" variant="outline" onClick={() => {
              try { if (data && e.snapshot.raw) copyItem(resolveDraft(data, e.snapshot.raw).item); }
              catch (err) { setStatus(messageOf(err)); }
            }}>Craft a copy</Button> : <small>Reference only · no exact rolls</small>}</div>)}
          {!vault.entries.length && <p>No saved items in this Vault.</p>}
          <h3>Equipped items</h3>
          {equipped.map(({ slot, raw }) => <div className="ws-inline" key={slot.key}>
            <span>{slot.label} · {String(raw?.name)}</span>
            <Button size="sm" variant="outline" onClick={() => copyEquipped(raw)}>Recover a copy</Button>
          </div>)}
          {!equipped.length && <p>No equipped items on this weapon set.</p>}
        </div>}
        {drawer === 'Recipes' && <>
        <RecipeDesigner catalog={catalog} current={currentSession} selectedId={selected.id} library={library} scout={acceptedScout} onResume={resumeDesign}/>
      <details className="experiment"><summary>Portable recipe · {savedRecipe?.name??savedRecipe?.baseId??'none loaded'}</summary>
          <label>Load JSON for review · session only<Input type="file" accept=".json" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value='';if(!file)return
            try{
              if(file.size>MAX_RECIPE_BYTES)throw Error('Recipe exceeds 100 KB.')
              const next=parseRecipe(await file.text())
              validateRecipe(catalog, next)
              setSavedRecipe(next);setStatus('Review the loaded recipe before replay. Save explicitly to persist.')
            }catch(err){setStatus(messageOf(err))}
          }}/></label>
          {savedRecipe && <><pre>{JSON.stringify(savedRecipe,null,2)}</pre>
          <Button variant="outline" onClick={()=>downloadText('PoE2-recipe.json', JSON.stringify(savedRecipe))}>Export recipe</Button>
          </>}
        </details>

        {savedRecipe && <section className="ws-recipe" aria-label="Loaded recipe">
          <div className="ws-panel-title">
            <h3>{savedRecipe.name ?? 'Saved recipe'} · {savedRecipe.steps.length} steps</h3>
            <Button size="sm" onClick={replayRecipe}>Replay as new session</Button>
          </div>
          <p>{catalog.bases.find(b => b.id === savedRecipe.baseId)?.name ?? savedRecipe.baseId} ·
            {' '}{rarityLabel[savedRecipe.initialRarity ?? 'normal']} · iLvl {savedRecipe.itemLevel} · seed {savedRecipe.seed}
            {savedRecipe.reference ? ' · exact copied item' : ''}</p>
          <div className="ws-spending">{Object.entries(savedRecipe.summarySpend).map(([id, n]) =>
            <span key={id}><CraftArt entry={library.get(id)} size={24}/>{library.get(id)?.name ?? orbName(id)} <b>×{n}</b></span>)}</div>
          {savedRecipe.steps.some(step => step.currency === 'well:choose') &&
            <p>Well priority follows the recorded modifier IDs in order. If none are offered, the trial pauses for a choice.</p>}
          {savedRecipe.sampling?.map(note => <small key={note}>{note}</small>)}
          <details><summary>Review the steps and armed Omens</summary>
            <ol>{savedRecipe.steps.map((step, index) => <li key={index}>
              <CraftArt entry={library.get(step.currency)} size={24}/>{library.get(step.currency)?.name ?? orbName(step.currency)}
              {step.choice && ' · ' + step.choice.modIds.join(' → ')}
              {step.socketIndex !== undefined && ' · socket ' + (step.socketIndex + 1)}
              {(step.armed ?? (step.omen ? [step.omen] : [])).map(o => <span key={o}>
                <CraftArt entry={library.get(o)} size={20}/>{orbName(o)}</span>)}
            </li>)}</ol></details>
        </section>}
        <Panel title="Targets and branches" description="Targets compare recorded modifier IDs and normalized stat values.">
          <div className="poe2-craft-setup">
            <label>Target modifier <SpringSelect aria-label="Target modifier" value={targetModId} onChange={(event) => { const modId = event.target.value; setTargetModId(modId); setTargetStatId(''); if (currentSession) setOptionDrafts(rows => ({ ...rows, [currentSession.id]: { modId, statId: '', minimum: targetMinimum, priority: targetPriority, recipeName, anyTier, anyTarget } })); }}>
              <option value="">Choose modifier</option>{[...engine.byId.values()].map((mod) => <option key={mod.id} value={mod.id}>{(mod.name || mod.id) + ' · ' + mod.id}</option>)}
            </SpringSelect></label>
            <label>Stat <SpringSelect aria-label="Target stat" value={targetStatId} onChange={(event) => { const statId = event.target.value; setTargetStatId(statId); if (currentSession) setOptionDrafts(rows => ({ ...rows, [currentSession.id]: { modId: targetModId, statId, minimum: targetMinimum, priority: targetPriority, recipeName, anyTier, anyTarget } })); }}>
              <option value="">Choose stat</option>{(engine.byId.get(targetModId)?.stats ?? []).map((stat) => <option key={stat.id} value={stat.id}>{stat.id + ' (' + (stat.min ?? '?') + '–' + (stat.max ?? '?') + ')'}</option>)}
            </SpringSelect></label>
            <label>Minimum <Input aria-label="Target minimum" type="number" value={targetMinimum} onChange={(event) => { const minimum = event.target.value; setTargetMinimum(minimum); if (currentSession) setOptionDrafts(rows => ({ ...rows, [currentSession.id]: { modId: targetModId, statId: targetStatId, minimum, priority: targetPriority, recipeName, anyTier, anyTarget } })); }} /></label>
            <label>Priority <SpringSelect aria-label="Target priority" value={targetPriority} onChange={(event) => { const priority = event.target.value as typeof targetPriority; setTargetPriority(priority); if (currentSession) setOptionDrafts(rows => ({ ...rows, [currentSession.id]: { modId: targetModId, statId: targetStatId, minimum: targetMinimum, priority, recipeName, anyTier, anyTarget } })); }}>
              <option>Required</option><option>Preferred</option><option>Optional</option>
            </SpringSelect></label>
            <Button onClick={addTarget}>Add target</Button>
            <label>Fork from step <Input aria-label="Fork from step" type="number" min="0" max={currentSession.session.step} value={forkStep} placeholder={String(currentSession.session.step)} onChange={(event) => setForkStep(event.target.value)} /></label>
            <Button variant="outline" onClick={() => forkSession()}>Fork session</Button>
            <Button variant="outline" onClick={saveRecipe}>Save recipe</Button>
            {!savedRecipe && <Button variant="outline" disabled>Replay as new session</Button>}
            <label>Recipe name<Input maxLength={80} value={recipeName} onChange={e=>{const recipeName=e.target.value;nameRecipe(recipeName);if(currentSession)setOptionDrafts(rows=>({...rows,[currentSession.id]:{modId:targetModId,statId:targetStatId,minimum:targetMinimum,priority:targetPriority,recipeName,anyTier,anyTarget}}))}}/></label>
            <label><input type="checkbox" checked={anyTier} onChange={e=>{const anyTier=e.target.checked;setAnyTier(anyTier);if(currentSession)setOptionDrafts(rows=>({...rows,[currentSession.id]:{modId:targetModId,statId:targetStatId,minimum:targetMinimum,priority:targetPriority,recipeName,anyTier,anyTarget}}))}}/>Accept matching stats across tiers</label>
            <label><input type="checkbox" checked={anyTarget} onChange={e=>{const anyTarget=e.target.checked;setAnyTarget(anyTarget);if(currentSession)setOptionDrafts(rows=>({...rows,[currentSession.id]:{modId:targetModId,statId:targetStatId,minimum:targetMinimum,priority:targetPriority,recipeName,anyTier,anyTarget}}))}}/>Any required target (OR). Unchecked requires all.</label>
            <Button disabled={batchRunning || !savedRecipe} onClick={() => void runBatch()}>Run 500 trials</Button>
            {batchRunning && <Button variant="outline" onClick={() => { stopBatch();setBatchStatus('Cancelled · worker stopped') }}>Cancel batch</Button>}
          </div>
          <p className="poe2-craft-note" role="status">{batchStatus || (savedRecipe ? 'Trials sample the loaded recipe with all its saved targets.' :
            'Recipes persist only after you choose Save recipe.')}</p>
          {batchResult && savedRecipe && <WorkshopResults
            result={batchResult} recipe={savedRecipe} library={library}/>}
          {batchResult && savedRecipe && <CharacterFit result={batchResult} catalog={catalog} recipe={savedRecipe} build={build}/>}
          {targets.length > 0 && <ul>{targets.map((target) => {
            const values = item.modifiers.map((row, index) => ({ row, effective: effectiveModifierValues(engine, item, index) }));
            const eligibleValues = values.filter(({ row }) => anyTier || row.id === target.modId);
            const found = eligibleValues.find(({ effective }) => (effective[target.statId] ?? -Infinity) >= target.minimum)
              ?? eligibleValues.sort((a, b) => (b.effective[target.statId] ?? -Infinity) - (a.effective[target.statId] ?? -Infinity))[0];
            const current = found?.effective[target.statId];
            const mod = engine.byId.get(target.modId);
            const stat=mod?.stats.find(s=>s.id===target.statId)
            const excluded=!engine.byId.has(target.modId)
            const tooLow=(engine.requiredItemLevelById.get(target.modId)??0)>item.itemLevel
            const ceiling = stat && stat.min !== null && stat.max !== null
              ? Math.max(stat.min, stat.max) : undefined;
            const blocked = ceiling !== undefined && (item.siphon
              ? Math.floor(ceiling * 110 / 100) : ceiling) < target.minimum;
            const reachable = eligibleMods(engine, item).some((row) => row.mod.id === target.modId);
            const state = item.pending || item.forgemark || item.siphon?.stage === 'incubating' || item.special?.destroyed ? 'unresolved item' : !mod||!stat||excluded?'unavailable on this base':tooLow?'blocked · insufficient item level':current !== undefined && current >= target.minimum ? `met (${current})`:blocked?'blocked · above roll range':current !== undefined ? `below minimum (${current}/${target.minimum})` : reachable ? 'potentially reachable; current rolls do not meet it' : 'blocked or unknown in the current item state';
            return <li key={target.id}><strong>{target.priority}</strong> · {mod?.name || target.modId} · {target.statId} ≥ {target.minimum}: {state} <Button size="sm" variant="ghost" onClick={() => { const next = targets.filter((row) => row.id !== target.id); setTargets(next); setTargetDrafts(drafts => ({ ...drafts, [currentSession.id]: next })); }}>Remove</Button></li>;
          })}</ul>}
        </Panel>

        </>}
        {status && <p role="status">{status}</p>}
      </DialogContent>
    </Dialog>
  </div>;
}
