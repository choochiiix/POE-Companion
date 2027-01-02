import { placementReview } from './interop/placements';
import { levelPassiveAllowance } from './progression-evidence.ts';
import { fitWheel, focusBranch, layoutTree } from './tree-layout';
import { AscendancyBrowser } from './AscendancyBrowser';
import { TreeOverview, syncOverview } from './TreeOverview';
import { useBranchArt } from './useBranchArt';
import { useTreePointer } from './useTreePointer';
import { ChevronDown, ChevronRight, CloseIcon, Compass, Ellipsis, Flame, GitCompareArrows, Maximize, RouteIcon, SearchIcon, SettingsIcon, Undo2, ZoomIn, ZoomOut } from '@/components/ui/icons';
import { TreeNodeDetails, nodeText } from './TreeNodeDetails';
import { hasTravellersWisdom } from '../../../../calculation-engine/poe2/attribute-alternatives.ts';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { fetchJson } from '@/adapters/api';
import type { Props } from './platform';
import { poe2Patch } from './platform';
import { allocationPath, shortestPath, allowedForBuild, countPoints, indexTree, pruneDisconnected, reachable, rootsFor, validateTreeSnapshot } from './tree-model';
import type { IndexedTreeNode } from './tree-model';
import type { AttributeChoice, Poe2TreeBuildState, Poe2TreeData, TreeSnapshot, WeaponSetId } from './tree-types';
import { drawPoe2Tree, fitTree, zoomTree } from './tree-canvas';
import type { Camera } from './tree-canvas';
import { loadPoe2TreeAssets } from './tree-assets';
import type { Poe2SpriteLookup } from './tree-assets';
import './tree.css';
import { planRoute } from './tree-planner/route-plan';
import { shorterRouteOrder } from './tree-planner/route-order';
import { alternativeRoute, emptyConstraints } from './tree-planner/route-alternatives';
import type { RouteConstraints } from './tree-planner/route-alternatives';
import { RouteAlternatives } from './tree-planner/RouteAlternatives';
import { RoutePlanner } from './tree-planner/RoutePlanner';
import { TreeDiffPanel } from './tree-planner/TreeDiffPanel';
import { TargetGoalsPanel } from './tree-planner/TargetGoalsPanel';
import { NodeLauncher } from './tree-planner/NodeLauncher';
import type { LauncherMode } from './tree-planner/NodeLauncher';
import { favoriteLimit, useTreeBookmarks } from './tree-planner/node-bookmarks';
import { MapPinEditor, MapPinsPanel } from './tree-planner/MapPins';
import { useTreePins } from './tree-planner/use-tree-pins';
import { drawMapPins } from './tree-planner/draw-map-pins';
import { getTargetId } from './target/model';
import { focusSection, useTool } from './tools';
import { HeatRating, StatHeatmapPanel } from './tree-planner/StatHeatmapPanel';
import { matchTreeStats } from './tree-planner/stat-heatmap';
import { heatColor } from './tree-planner/heat-field';
import { comparePassiveTrees } from './tree-planner/tree-diff';
import { recommendTreePaths, compareTreeSnapshots } from './mechanics-model';
import { useCalculationData } from './Comparison';
import { comparisonGate, evaluateBuild } from './evaluation';
import { useLab } from './intelligence/lab';
import { ProposalPreview } from './ProposalPreview';

// Keep the retired panel available only to its dedicated historical QA builds.
type TreeTool = 'search' | 'route' | 'heatmap' | 'compare';
const showTreeIntelligence = import.meta.env.MODE === 'tree-intelligence-qa';

const blankSnapshot = (className: string, ascendancy: string, level: number): TreeSnapshot => ({
  className, ascendancy, allocatedNodeIds: [], nodeWeaponSets: {}, attributeSelections: {},
  variantSelections: {}, masterySelections: {}, passivePointBudget: (levelPassiveAllowance(level) ?? 0),
    ascendancyPointBudget: 0, weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
});

function validSnapshot(value: unknown, cls: string, asc: string, level: number): TreeSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return blankSnapshot(cls, asc, level);
  const v = value as Partial<TreeSnapshot>;
  const validIds = Array.isArray(v.allocatedNodeIds) ? v.allocatedNodeIds.filter(id => typeof id === 'string') : [];
  const finiteBudget = (number: unknown, fallback: number, maximum: number) =>
    typeof number === 'number' && Number.isFinite(number) ? Math.max(0, Math.min(maximum, Math.floor(number))) : fallback;
  const nodeWeaponSets: Record<string, WeaponSetId[]> = {};
  if (v.nodeWeaponSets && typeof v.nodeWeaponSets === 'object') {
    for (const [id, sets] of Object.entries(v.nodeWeaponSets)) {
      if (Array.isArray(sets)) nodeWeaponSets[id] = [...new Set(sets.filter(set => set === 1 || set === 2 || set === 3))] as WeaponSetId[];
    }
  }
  const attributeSelections: Record<string, AttributeChoice> = {};
  if (v.attributeSelections && typeof v.attributeSelections === 'object') {
    for (const [id, choice] of Object.entries(v.attributeSelections)) {
      if (choice === 'strength' || choice === 'dexterity' || choice === 'intelligence' || choice === 'damage' || choice === 'defences' || choice === 'costEfficiency') attributeSelections[id] = choice;
    }
  }
  const variantSelections: Record<string, number> = {};
  if (v.variantSelections && typeof v.variantSelections === 'object') {
    for (const [id, index] of Object.entries(v.variantSelections)) {
      if (typeof index === 'number' && Number.isInteger(index) && index >= 0) variantSelections[id] = index;
    }
  }
  const masterySelections: Record<string, string> = {};
  if (v.masterySelections && typeof v.masterySelections === 'object') {
    for (const [id, choice] of Object.entries(v.masterySelections)) if (typeof choice === 'string') masterySelections[id] = choice;
  }
  const weaponBudget = (set: '1' | '2' | '3') => {
    if (v.pointBudgetProvenance !== 'manual' && v.pointBudgetProvenance !== 'verified') return 0;
    const raw = v.weaponSetPointBudgets?.[set];
    return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(500, Math.floor(raw))) : 0;
  };
  return {
    className: cls, ascendancy: asc, allocatedNodeIds: [...new Set(validIds)].slice(0, 5593),
    nodeWeaponSets, attributeSelections, variantSelections, masterySelections,
    passivePointBudget: v.pointBudgetProvenance === 'manual' || v.pointBudgetProvenance === 'verified'
      ? finiteBudget(v.passivePointBudget, 0, 500) : (levelPassiveAllowance(level) ?? 0),
    ascendancyPointBudget: v.pointBudgetProvenance === 'manual' || v.pointBudgetProvenance === 'verified'
      ? finiteBudget(v.ascendancyPointBudget, 0, 8) : 0,
    ...(v.pointBudgetProvenance === 'unverified' || v.pointBudgetProvenance === 'manual' || v.pointBudgetProvenance === 'verified' ? { pointBudgetProvenance: v.pointBudgetProvenance } : {}),
    weaponSetPointBudgets: { '1': weaponBudget('1'), '2': weaponBudget('2'), '3': weaponBudget('3') },
  };
}

function normalizedState(value: unknown): Poe2TreeBuildState | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const state = value as Partial<Poe2TreeBuildState>;
  if (state.schemaVersion !== 1 || typeof state.className !== 'string') return undefined;
  return { ...state, ...validSnapshot(state, state.className, state.ascendancy ?? '', 1), schemaVersion: 1,
    allocationMode: state.allocationMode === 2 || state.allocationMode === 3 ? state.allocationMode : state.allocationMode === 1 ? 1 : 0,
    savedStates: state.savedStates && typeof state.savedStates === 'object' ? state.savedStates : {},
  };
}

export default function Tree({ build, patch, active }: Props) {
  const [data, setData] = useState<Poe2TreeData>();
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const overviewView = useRef<SVGGElement>(null);
  const camera = useRef<Camera>({ scale: .02, x: 0, y: 0 });
  const paint = useRef<() => void>(() => {});
  const frame = useRef<number | null>(null);
  const redraw = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      paint.current();
    });
  }, []);
  const zoomMap = (factor: number) => {
    const element = canvas.current;
    if (!element) return;
    camera.current = zoomTree(camera.current, factor, element.clientWidth / 2, element.clientHeight / 2, .004);
    redraw();
  };
  function panOverview(x: number, y: number, relative: boolean) {
    const element = canvas.current;
    if (!element) return;
    searchReveal.current = '';
    const current = camera.current;
    const scale = current.scale;
    camera.current = {
      scale,
      x: relative ? current.x - x * element.clientWidth / 4 : element.clientWidth / 2 - x * scale,
      y: relative ? current.y - y * element.clientHeight / 4 : element.clientHeight / 2 - y * scale,
    };
    redraw();
  }
  const [query, setQuery] = useState('');
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [treeTool, setTreeTool] = useState<TreeTool | ''>('');
  const [launcherMode, setLauncherMode] = useState<LauncherMode>('search');
  const searchInput = useRef<HTMLInputElement>(null);
  const bookmarks = useTreeBookmarks();
  const [matchIndex, setMatchIndex] = useState(-1);
  const [resultPage, setResultPage] = useState(0);
  const resultsList = useRef<HTMLUListElement>(null);
  const focusPagedResult = useRef(false);
  const [treeView, setTreeView] = useState('passive');
  const [currentId, setCurrentId] = useState('');
  const searchReveal = useRef('');
  const [status, setStatus] = useState('');
  const [history, setHistory] = useState<TreeSnapshot[]>([]);
  const [routeGoals, setRouteGoals] = useState<string[]>([]);
  const [routeConstraints, setRouteConstraints] = useState<RouteConstraints>(emptyConstraints);
  const [showAlternate, setShowAlternate] = useState(false);
  const [heatFamily, setHeatFamily] = useState<string>();
  const [heatQuery, setHeatQuery] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [targetGoalsOpen, setTargetGoalsOpen] = useState(false);
  const [diffOverlay, setDiffOverlay] = useState(true);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsTrigger = useRef<HTMLButtonElement>(null);
  const moreActions = useRef<HTMLDetailsElement>(null);
  const [allocationMode, setAllocationMode] = useState<0 | WeaponSetId>(0);
  const [optimizerBudget,setOptimizerBudget]=useState(3);
  const [objective,chooseObjective]=useState('cost')
  const [gains,score]=useState<Record<string,number>>({})
  const [optimizerTarget,setOptimizerTarget]=useState('');
  const [compareId,setCompareId]=useState('working');
  const lab=useLab();
  const mapPins = useTreePins(lab.id);
  const comparisonEntries = useMemo(() => [...lab.entries.filter(entry => entry.id !== lab.id), ...lab.checkpointEntries], [lab.entries, lab.checkpointEntries, lab.id]);
  const referenceBuild = comparisonEntries.find(entry => entry.id === referenceId)?.build;
  const referenceSets = useMemo(() => (referenceBuild?.tree as Partial<TreeSnapshot> | undefined)?.nodeWeaponSets ?? {}, [referenceBuild]);
  const calculation=useCalculationData(showTreeIntelligence && active && (objective !== 'cost' || !!optimizerTarget));

  useEffect(() => {
    let live = true;
    fetchJson<Poe2TreeData>('/poe2/tree/tree.json').then(value => { if (live) setData(value); })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : 'Tree data could not be loaded.'); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!active || sprites) return;
    let live = true;
    loadPoe2TreeAssets().then(value => { if (live) setSprites(() => value); })
      .catch(e => { if (live) setStatus(e instanceof Error ? e.message : 'Tree artwork is unavailable.'); });
    return () => { live = false; };
  }, [active, sprites]);

  const cls = data?.classes.find(row => row.name === build.className) ?? data?.classes.find(row => row.name === 'Warrior') ?? data?.classes[0];
  const ascendancy = typeof build.ascendancy === 'string' ? build.ascendancy : '';
  const selectedAscendancy = cls?.ascendancies.find(row => row.name === ascendancy);
  const asc = selectedAscendancy?.name ?? '';
  const [portraits, setPortraits] = useState<Poe2SpriteLookup>();
  const sheet = data?.assetAtlases.find(name => name === 'background-' + cls?.name.toLowerCase());
  useEffect(() => {
    if (!active || !sheet) return;
    let live = true;
    loadPoe2TreeAssets([sheet]).then(lookup => { if (live) setPortraits(() => lookup); });
    return () => { live = false; };
  }, [active, sheet]);
  const portrait = treeView === 'passive' && sheet && portraits
    ? portraits(sheet, `class${cls?.name}:Class0`)
    : undefined;
  const level = typeof build.level === 'number' && Number.isFinite(build.level) ? Math.max(1, Math.floor(build.level)) : 1;
  const state = useMemo(()=>normalizedState(build.tree),[build.tree]);
  const ascId = selectedAscendancy?.id ?? '';
  const layout = useMemo(() => {
    if (!data || !cls) return { nodes: new Map<string, IndexedTreeNode>(), branches: [] };
    return layoutTree(indexTree(data, cls.name, undefined, asc), data.ascendancies, undefined, ascId);
  }, [data, cls, asc, ascId]);
  const nodes = layout.nodes;
  const roots = useMemo(() => data && cls ? rootsFor(data, cls.name, asc) : [], [data, cls?.name, asc]);
  const snapshot = useMemo(() => {
    const raw = validSnapshot(state?.className === cls?.name && state?.ascendancy === asc ? state : undefined,
      cls?.name ?? 'Warrior', asc, level);
    if (!data || !cls || !nodes.size) return raw;
    const errors = validateTreeSnapshot(raw, nodes, roots, cls.treeIndex,
      cls.ascendancies.find(a => a.name === asc)?.id ?? '');
    const blocking = errors.filter(error => !/exceeds its point budget/.test(error));
    return blocking.length ? blankSnapshot(cls.name, asc, level) : raw;
  }, [state, cls, asc, level, data, nodes, roots]);
  const visualDiff = useMemo(() => {
    if (!referenceBuild || !data || !cls) return undefined;
    const referenceClass = String(referenceBuild.className ?? 'Warrior');
    const referenceAsc = String(referenceBuild.ascendancy ?? '');
    const saved = referenceBuild.tree as Partial<TreeSnapshot> | undefined;
    const referenceLevel = typeof referenceBuild.level === 'number' && Number.isFinite(referenceBuild.level)
      ? Math.max(1, Math.floor(referenceBuild.level)) : 1;
    const raw = validSnapshot(saved, referenceClass, referenceAsc, referenceLevel);
    const result = comparePassiveTrees(nodes, roots, snapshot, raw);
    if (result.limitation) return result;
    if (saved && ((saved.className !== undefined && saved.className !== referenceClass) ||
      (saved.ascendancy !== undefined && saved.ascendancy !== referenceAsc))) {
      return { ...result, limitation: 'The reference tree does not match its saved build identity.' };
    }
    const structuralErrors = validateTreeSnapshot(raw, nodes, roots, cls.treeIndex, ascId)
      .filter(error => !error.includes('exceeds its point budget'));
    if (structuralErrors.length) return { ...result, limitation: 'Reference tree: ' + structuralErrors[0] };
    return result;
  }, [referenceBuild, data, cls, ascId, nodes, roots, snapshot]);
  const allocated = useMemo(() => new Set([...snapshot.allocatedNodeIds, ...roots]), [snapshot, roots]);
  const allocatedCount = allocated.size - new Set(roots).size;
  // The two Lich views share IDs. Preview the other version without replacing
  // the active build's graph or changing which nodes can be allocated.
  const viewLayout = useMemo(() => {
    if (!data || !cls || treeView === 'passive' || treeView === ascId) return layout;
    if (treeView !== 'Witch3' && treeView !== 'Witch3b') return layout;
    return layoutTree(indexTree(data, cls.name, undefined, data.ascendancies[treeView]?.name), data.ascendancies);
  }, [data, cls, treeView, ascId, layout]);
  const viewGraph = viewLayout.nodes;
  const branches = useMemo(() => viewLayout.branches.filter(b => treeView === 'passive' || b.id === treeView), [viewLayout, treeView]);
  const branchArt = useBranchArt(branches, active);
  const viewNodes = useMemo(() => {
    const visible = new Set(branches.map(b => b.id));
    return [...viewGraph.values()].filter(n => n.ascendancyId ? visible.has(n.ascendancyId) : treeView === 'passive');
  }, [viewGraph, branches, treeView]);
  const fitView = useCallback((element: HTMLCanvasElement) => {
    if (treeView !== 'passive' && branches[0]) return focusBranch(element, branches[0]);
    return branches.length ? fitWheel(element) : fitTree(element, viewNodes);
  }, [treeView, branches, viewNodes]);
  // Lessons in War has four shared positions. Each effect replaces the same
  // four Warband markers, so drawing every choice would stack unrelated skills.
  const warband = snapshot.variantSelections['635'];
  const displayNodes = useMemo(() => {
    if (!viewNodes.some(n => n.ascendancyId === 'Duelist1')) return viewNodes;
    return viewNodes.filter(n => {
      if (n.ascendancyId !== 'Duelist1' || !n.links.has('635')) return true;
      if (n.unlockConstraint?.nodes) return warband != null && n.unlockConstraint.nodes.some(id => Number(id) === warband);
      return !warband || n.group !== '1085';
    });
  }, [viewNodes, warband]);
  const pinView = useMemo(() => new Map(displayNodes.map(node => [node.id, node])), [displayNodes]);
  const heatmap = useMemo(() => matchTreeStats(displayNodes, heatFamily ?? '', heatQuery, snapshot.variantSelections),
    [displayNodes, heatFamily, heatQuery, snapshot.variantSelections]);
  const branchHeat = useMemo(() => {
    const peaks = new Map<string, number>();
    for (const hit of heatmap.hits.values()) {
      const branch = viewGraph.get(hit.id)?.ascendancyId;
      if (branch) peaks.set(branch, Math.max(peaks.get(branch) ?? 0, hit.heat));
    }
    return new Map([...peaks].map(([id, heat]) => [id, heatColor(heat)]));
  }, [heatmap, viewGraph]);
  const { hovered: hoveredId, branch: hoveredBranch, previewAbove } = useTreePointer(
    canvas, camera, displayNodes, searchReveal, setCurrentId, redraw, active, .004, branches,
  );
  const inspectedId = currentId || hoveredId;
  const inspectedHeat = heatmap.hits.get(inspectedId);
  const selected = viewGraph.get(inspectedId);
  const matches = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    const views = new Set(cls?.ascendancies.map(row => row.id) ?? []);
    const eligible = (node: IndexedTreeNode) => (!node.ascendancyId || views.has(node.ascendancyId)) &&
      terms.every(term => node.search.includes(term));
    if (launcherMode === 'pins') return [];
    if (launcherMode === 'search') {
      if (!q) return [];
      const rank = (node: IndexedTreeNode) => {
        if (node.id === q) return -1;
        const name = node.name.toLocaleLowerCase();
        const effects = [...node.stats, ...(node.variantEffects ?? []).flatMap(effect => effect.stats)]
          .join(' ').toLocaleLowerCase();
        if (name === q) return 0;
        if (name.startsWith(q)) return 1;
        if (name.includes(q)) return 2;
        if (terms.every(term => name.includes(term))) return 3;
        if (effects.includes(q) || terms.every(term => effects.includes(term))) return 4;
        return 5;
      };
      return [...nodes.values()].filter(eligible)
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    }
    if (launcherMode === 'favorite' || launcherMode === 'recent') {
      return (launcherMode === 'favorite' ? bookmarks.favorites : bookmarks.recent)
        .flatMap(id => { const node = nodes.get(id); return node && eligible(node) ? [node] : []; });
    }
    return [...nodes.values()].filter(node => eligible(node) && (
      launcherMode === 'keystone' ? node.isKeystone || node.type === 'keystone' :
      launcherMode === 'notable' ? (node.isNotable || node.type === 'notable') && !node.isKeystone :
      !!node.ascendancyId && (node.isNotable || node.isKeystone || node.type === 'variant' || node.type === 'choiceOption')))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [nodes, query, cls, launcherMode, bookmarks.favorites, bookmarks.recent]);
  useEffect(() => { if (currentId && nodes.has(currentId)) bookmarks.remember(currentId); }, [currentId, nodes, bookmarks.remember]);
    useEffect(() => { setResultPage(0); setMatchIndex(-1); }, [nodes]);
  useEffect(() => {
    if (!focusPagedResult.current) return;
    focusPagedResult.current = false;
    resultsList.current?.querySelector<HTMLButtonElement>('.poe2-launcher-select')?.focus();
  }, [resultPage]);
  const reach = useMemo(() => reachable(nodes, roots, allocated), [nodes, roots, allocated]);
  const availableWeaponSets = allocated.has('50042') ? [1, 2, 3] as const : [1, 2] as const;
  const counts = useMemo(() => countPoints(nodes, roots, snapshot, allocationMode === 0 ? 1 : allocationMode), [nodes, roots, snapshot, allocationMode]);
  const routePlan = useMemo(() => planRoute(nodes, roots, snapshot, cls?.treeIndex ?? -1, ascId, routeGoals), [nodes, roots, snapshot, cls, ascId, routeGoals]);
  const alternateRoute = useMemo(() => routeGoals.length && (routeConstraints.avoid.length || routeConstraints.required.length)
    ? alternativeRoute(nodes, roots, snapshot, cls?.treeIndex ?? -1, ascId, routeGoals, routePlan, routeConstraints) : undefined,
    [nodes, roots, snapshot, cls, ascId, routeGoals, routePlan, routeConstraints]);
  const alternateSelected = showAlternate && !!alternateRoute;
  const activeRoutePlan = alternateSelected ? alternateRoute?.plan : routePlan;
  const inspectedTravel = currentId && selected && viewGraph === nodes && !allocated.has(selected.id) &&
    !routeGoals.includes(selected.id) && selected.type !== 'masteryMarker' && cls &&
    allowedForBuild(selected, cls.treeIndex, ascId) ? selected.id : undefined;
  const markTravel = (id: string, type: keyof RouteConstraints) => {
    setRouteConstraints(previous => {
      const marked = previous[type].includes(id) ? previous[type].filter(value => value !== id) : [...previous[type], id];
      return type === 'avoid'
        ? { avoid: marked, required: previous.required.filter(value => value !== id) }
        : { avoid: previous.avoid.filter(value => value !== id), required: marked };
    });
  };
    const clearTravel = () => { setRouteConstraints(emptyConstraints); setShowAlternate(false); };
  const estimateTargetRoute = useCallback((goals: string[]) => planRoute(nodes, roots, snapshot, cls?.treeIndex ?? -1, ascId, goals), [nodes, roots, snapshot, cls, ascId]);
  const previewRoute = useMemo(() => {
    if (!selected || allocated.has(selected.id) || !data || !cls) return [];
    const ascId = cls.ascendancies.find(row => row.name === asc)?.id ?? '';
    const permitted = (node: IndexedTreeNode) => allowedForBuild(node, cls.treeIndex, ascId);
    const chosen = new Set([...snapshot.allocatedNodeIds, ...roots]);
    const activeSet = allocationMode as WeaponSetId;
    const inCurrentSet = (id: string) => {
      const sets = snapshot.nodeWeaponSets[id];
      return !sets?.length || (allocationMode > 0 && sets.includes(activeSet));
    };
    const starts = new Set([...chosen].filter(inCurrentSet));
    // Include the already connected origin in the line, never in the point cost.
    return shortestPath(nodes, starts.size ? [...starts] : roots, selected.id,
      node => permitted(node) && node.type !== 'masteryMarker' && inCurrentSet(node.id)) ?? [];
  }, [selected, allocated, data, cls, asc, snapshot, roots, allocationMode, nodes]);
  const previewPath = previewRoute.slice(1);
  const previewPassiveCost = previewPath.filter(id => {
    const node = nodes.get(id);
    return node && !node.isFree && !node.ascendancyId && node.type !== 'ascendancyStart';
  }).length;
  const previewAscendancyCost = previewPath.filter(id => {
    const node = nodes.get(id);
    return node && !node.isFree && !!node.ascendancyId;
  }).length;
  const pointCost = previewPassiveCost + previewAscendancyCost;
  const costLabel = [
    previewPassiveCost && `${previewPassiveCost} passive`,
    previewAscendancyCost && `${previewAscendancyCost} ascendancy`,
  ].filter(Boolean).join(' + ');
  const selectedSets = selected ? snapshot.nodeWeaponSets[selected.id] : undefined;
  const launcherDistance = !currentId || !selected ? undefined
    : allocated.has(selected.id) ? selectedSets?.length ? 'Allocated in weapon set ' + selectedSets.join(', ') : 'Already connected · shared allocation'
    : previewPath.length ? 'Graph distance · ' + (pointCost ? costLabel + (pointCost === 1 ? ' point' : ' points') : 'Free path') +
      (allocationMode > 0 ? ' · weapon-set assignment uses its own budget' : '')
    : selected.ascendancyName && selected.ascendancyName !== asc ? 'Requires ' + selected.ascendancyName : 'No connected path in the current allocation';
  const recommendations=useMemo(()=>showTreeIntelligence && data&&cls?recommendTreePaths(data,snapshot,optimizerBudget):undefined,[data,cls,snapshot,optimizerBudget]);
  const recommended=recommendations?.errors.length?undefined:recommendations?.paths.find(row=>row.targetId===optimizerTarget);
  const recommendationPath=useMemo(()=>recommended?.path??[],[recommended]);
  const proposedTree=useCallback((recommendationPath:string[])=>{
    if(!cls)return undefined;
    const next=validSnapshot(snapshot,cls.name,asc,level);
    next.allocatedNodeIds=[...new Set([...next.allocatedNodeIds,...recommendationPath])];
    for(const id of recommendationPath){const node=nodes.get(id);if(node?.isGenericAttribute)next.attributeSelections[id]??='strength';if(node?.type==='variant'&&node.variantEffects?.length)next.variantSelections[id]??=node.variantEffects[0].effectId;}
    return {...build,tree:{...next,schemaVersion:1,allocationMode,savedStates:state?.savedStates??{}}};
  },[snapshot,cls,asc,level,nodes,build,allocationMode,state]);
  const recommendationBuild=useMemo(()=>recommended?proposedTree(recommendationPath):undefined,[proposedTree,recommended,recommendationPath])
  useEffect(()=>{
    if (!showTreeIntelligence) return;
    score({})
    const local=calculation.data
    if(!active||!local||objective==='cost'||!recommendations?.paths.length||recommendations.errors.length)return
    const metricId=objective==='life'?'resources.life':objective==='cold'?'resistances.cold':'offence.averageHit'
    const evaluate=(b:Props['build'])=>evaluateBuild(b,local,lab.encounter.penalty,lab.encounter.enemy,undefined,lab.encounter)
    let baseline:ReturnType<typeof evaluateBuild>
    const metric=(b:Props['build'])=>{
      const evaluation=b===build?baseline:evaluate(b)
      if(!comparisonGate(build,b,baseline,evaluation).canCompareMetric(metricId))return null
      const r=evaluation.result
      if(objective==='life')return r.resources.life.value
      if(objective==='cold')return r.resistances.cold.effective
      return r.offence?.averageHit??null
    }
    const results:Record<string,number>={}
    let i=0,timer=0
    const paths=recommendations.paths
    try{
      baseline=evaluate(build)
      const before=metric(build)
      if(before===null)return
      const chunk=()=>{
        const end=Math.min(i+3,paths.length)
        while(i<end){
          const row=paths[i++],candidate=proposedTree(row.path)
          if(!candidate||row.qualitative)continue
          try{const value=metric(candidate);if(value!==null)results[row.targetId]=value-before}catch{/* leave unavailable */}
        }
        if(i<paths.length)timer=window.setTimeout(chunk,0)
        else score(results)
      }
      timer=window.setTimeout(chunk,0)
    }catch{/* unsupported input */}
    return ()=>clearTimeout(timer)
  },[active,calculation.data,build,objective,proposedTree,recommendations,lab.encounter])
  const ranked=[...(recommendations?.paths??[])].sort((a,b)=>{
    const perPoint=(row:typeof a)=>gains[row.targetId]===undefined||!row.cost?-Infinity:gains[row.targetId]/row.cost
    return perPoint(b)-perPoint(a)||a.cost-b.cost
  })
  const recommendationMetric=useMemo(()=>{
    if(!recommendationBuild||!calculation.data)return undefined;
    try {
      const before=evaluateBuild(build,calculation.data,lab.encounter.penalty,lab.encounter.enemy,undefined,lab.encounter)
      const after=evaluateBuild(recommendationBuild,calculation.data,lab.encounter.penalty,lab.encounter.enemy,undefined,lab.encounter)
      const gate=comparisonGate(build,recommendationBuild,before,after)
      return {
        before:{offence:gate.canCompareMetric('offence.averageHit')?before.result.offence:null,
          resources:{life:{value:gate.canCompareMetric('resources.life')?before.result.resources.life.value:null}}},
        after:{offence:gate.canCompareMetric('offence.averageHit')?after.result.offence:null,
          resources:{life:{value:gate.canCompareMetric('resources.life')?after.result.resources.life.value:null}},
          diagnostics:after.result.diagnostics},
      }
    } catch {return undefined;}
  },[recommendationBuild,calculation.data,build,lab.encounter]);
  const treeDiff = useMemo(() => {
    if (!showTreeIntelligence) return undefined;
    const other = lab.entries.find(row => row.id === compareId)?.build ?? lab.build;
    return compareTreeSnapshots(snapshot, validSnapshot(other.tree, String(other.className ?? 'Warrior'),
      String(other.ascendancy ?? ''), Number(other.level ?? 1)));
  }, [snapshot, lab.entries, lab.build, compareId]);
  const viewFor = (id?: string) => id && id !== ascId ? id : 'passive';
  const revealRecommendation=(id:string)=>{searchReveal.current='';setOptimizerTarget(id);setCurrentId(id);setTreeView(viewFor(nodes.get(id)?.ascendancyId));};

  const save = useCallback((next: TreeSnapshot, mode = allocationMode) => {
    const allRoots = data && cls ? rootsFor(data, cls.name, asc) : [];
    const sanitized = { ...next, allocatedNodeIds: [...new Set([...allRoots, ...next.allocatedNodeIds])] };
    const updated: Poe2TreeBuildState = { ...sanitized, schemaVersion: 1, allocationMode: mode,
      savedStates: { ...(state?.savedStates ?? {}), [`${sanitized.className}|${sanitized.ascendancy}`]: sanitized } };
    patch({ tree: updated });
  }, [allocationMode, data, cls, asc, patch, state]);
  const checkpoint = () => setHistory(previous => [...previous.slice(-49), snapshot]);
  const selectMatch = (index: number) => {
    const node = matches[index];
    if (!node) return;
    setMatchIndex(index); setResultPage(Math.floor(index / 20));
    searchReveal.current = node.id;
    if (canvas.current) {
      const c = canvas.current, scale = Math.min(.2, c.clientWidth / 2600);
      camera.current = { scale, x: c.clientWidth / 2 - node.x * scale, y: c.clientHeight / 2 - node.y * scale };
      redraw();
    }
    setTreeView(viewFor(node.ascendancyId)); setCurrentId(node.id);
  };
  const revealRouteGoal = (id: string) => {
    const node = nodes.get(id);
    if (!node) return;
    searchReveal.current = id;
    setCurrentId(id);
    setTreeView(viewFor(node.ascendancyId));
    if (canvas.current) {
      const c = canvas.current, scale = Math.min(.2, c.clientWidth / 2600);
      camera.current = { scale, x: c.clientWidth / 2 - node.x * scale, y: c.clientHeight / 2 - node.y * scale };
      redraw();
    }
  };
  const revealHeatMatch = (id: string) => {
    const node = viewGraph.get(id);
    if (!node || !canvas.current) return;
    searchReveal.current = '';
    setCurrentId(id);
    const c = canvas.current, scale = Math.max(.15, Math.min(.2, c.clientWidth / 2600));
    camera.current = { scale, x: c.clientWidth / 2 - node.x * scale,
      y: c.clientHeight * (c.clientWidth < 540 ? .32 : .5) - node.y * scale };
    c.scrollIntoView({ block: 'nearest' });
    redraw();
  };
  const fitHeatMatches = () => {
    const c = canvas.current;
    if (!c || !heatmap.hits.size) return;
    const matching = displayNodes.filter(node => heatmap.hits.has(node.id));
    const fit = fitTree(c, matching);
    // Keep even a single isolated result in the coloured overview range.
    camera.current = fit.scale > .05
      ? zoomTree(fit, .05 / fit.scale, c.clientWidth / 2, c.clientHeight / 2, .004) : fit;
    c.scrollIntoView({ block: 'nearest' });
    searchReveal.current = '';
    setCurrentId('');
    redraw();
  };
  const selectReference = (id: string) => { setReferenceId(id); setDiffOverlay(true); setTargetGoalsOpen(false); };
  useTool('targetTree', () => {
    const targetId = getTargetId(lab.id);
    setTreeTool('compare'); setLauncherOpen(false);
    if (targetId && comparisonEntries.some(entry => entry.id === targetId)) {
      setReferenceId(targetId); setDiffOverlay(true); setTargetGoalsOpen(true);
      focusSection('.poe2-tree-comparison');
    } else focusSection('.poe2-tree-comparison');
  }, active && !!data);
  const applyRoute = () => {
    if (!activeRoutePlan?.canApply || allocationMode !== 0 || !cls) return;
    const errors = validateTreeSnapshot(activeRoutePlan.next, nodes, roots, cls.treeIndex, ascId);
    if (errors.length) { setStatus(errors[0]); return; }
    checkpoint();
    save(activeRoutePlan.next);
    setStatus(alternateSelected ? 'Applied the validated alternate route. Use Undo to refund this plan.' : 'Applied the connected route. Use Undo to refund this plan.');
    clearTravel();
  };
    const goToMatch = () => { if (matches.length) selectMatch((matches.findIndex(node => node.id === currentId) + 1) % matches.length); };
  const changeLauncherMode = (mode: LauncherMode) => { setLauncherMode(mode); setResultPage(0); setMatchIndex(-1); };
  const openLauncher = (browse = false) => {
    // Only Browse nodes needs a starting collection. The slash shortcut keeps the current filter.
    if (browse && !query.trim() && launcherMode === 'search') changeLauncherMode('keystone');
    setLauncherOpen(true);
    setTreeTool('search');
  };
  const closeLauncher = () => { setLauncherOpen(false); setTreeTool(''); searchInput.current?.focus(); };
  const browsePins = () => { setQuery(''); changeLauncherMode('pins'); setLauncherOpen(true); setTreeTool('search'); };
  const canRevealPin = (id: string) => {
    const node = nodes.get(id);
    return !!node && (!node.ascendancyId || !!cls?.ascendancies.some(row => row.id === node.ascendancyId));
  };
  const toggleTreeTool = (tool: TreeTool) => { setLauncherOpen(false); setTreeTool(current => current === tool ? '' : tool); };

  const draw = useCallback(() => {
    const element = canvas.current;
    if (!element || !data) return;
    const highlight = new Set(query.trim() && launcherMode === 'search' ? matches.map(row => row.id) : []);
    if (!query.trim() && !alternateSelected && inspectedId && viewGraph === nodes) {
      const jewel = placementReview(build, data).find(row => row.kind === 'jewel' && row.slot === inspectedId);
      for (const id of jewel?.members ?? []) highlight.add(id);
    }
    if (alternateSelected) for (const id of alternateRoute?.added ?? []) highlight.add(id);
    const counts = new Map<string, number>();
    for (const id of highlight) {
      const branch = viewGraph.get(id)?.ascendancyId;
      if (branch) counts.set(branch, (counts.get(branch) ?? 0) + 1);
    }
    drawPoe2Tree(element, displayNodes, viewGraph, allocated, reach, camera.current, sprites, highlight, inspectedId, alternateSelected ? [] : recommendationPath.length ? recommendationPath : previewRoute, ascId ? undefined : portrait, hoveredId, viewGraph === nodes ? activeRoutePlan?.routes ?? [] : [], viewGraph === nodes ? alternateSelected ? [...new Set([...routeGoals, ...routeConstraints.required])] : routeGoals : [], diffOverlay && viewGraph === nodes && !visualDiff?.limitation ? visualDiff : undefined, heatmap, {
      branches, art: branchArt, active: ascId, hovered: hoveredBranch, selected: selected?.ascendancyId, counts, heat: branchHeat,
    });
    if (overviewView.current) syncOverview(overviewView.current, element, camera.current);
    if (viewGraph === nodes) drawMapPins(element, pinView, camera.current, mapPins.collection);
  }, [build, data, displayNodes, viewGraph, allocated, reach, sprites, portrait, matches, query, launcherMode, inspectedId, previewRoute, recommendationPath, hoveredId, activeRoutePlan, alternateSelected, alternateRoute, routeConstraints, routeGoals, nodes, diffOverlay, visualDiff, heatmap, branchHeat, pinView, mapPins.collection, branches, branchArt, ascId, hoveredBranch, selected]);
  useLayoutEffect(() => {
    paint.current = draw;
    redraw();
  }, [draw, redraw, overviewOpen]);
  useLayoutEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);
  useEffect(() => {
    window.addEventListener('appearance:change', redraw);
    window.addEventListener('storage', redraw);
    return () => {
      window.removeEventListener('appearance:change', redraw);
      window.removeEventListener('storage', redraw);
    };
  }, []);
  useEffect(() => { if (referenceId && !referenceBuild) setReferenceId(''); }, [referenceId, referenceBuild]);
  useEffect(() => { if (!routeGoals.length) clearTravel(); }, [routeGoals.length]);
  useEffect(() => { if (!routeConstraints.avoid.length && !routeConstraints.required.length) setShowAlternate(false); }, [routeConstraints]);
  useEffect(() => { searchReveal.current = ''; setOptimizerTarget('');setHistory([]); setRouteGoals([]); clearTravel(); setTreeView('passive'); setCurrentId(''); setAllocationMode(0); }, [cls?.name, asc, lab.id]);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let previousSize: { width: number; height: number } | undefined;
    const resize = new ResizeObserver(() => {
      if (!element.clientWidth || !element.clientHeight) { previousSize = undefined; return; }
      const node = nodes.get(searchReveal.current);
      if (node && viewFor(node.ascendancyId) === treeView) {
        const scale = Math.min(.2, element.clientWidth / 2600);
        camera.current = { scale, x: element.clientWidth / 2 - node.x * scale, y: element.clientHeight / 2 - node.y * scale };
      } else if (previousSize && !(treeView === 'passive' && camera.current.scale ===
        fitWheel({ clientWidth: previousSize.width, clientHeight: previousSize.height }).scale)) {
        camera.current = { ...camera.current,
          x: camera.current.x + (element.clientWidth - previousSize.width) / 2,
          y: camera.current.y + (element.clientHeight - previousSize.height) / 2 };
      } else camera.current = fitView(element);
      previousSize = { width: element.clientWidth, height: element.clientHeight };
      redraw();
    });
    resize.observe(element);
    return () => resize.disconnect();
  }, [fitView, nodes, treeView]);
  useEffect(() => {
    const node = nodes.get(searchReveal.current), element = canvas.current;
    if (!element || !node || node.id !== currentId || viewFor(node.ascendancyId) !== treeView) return;
    const scale = Math.min(.2, element.clientWidth / 2600);
    camera.current = { scale, x: element.clientWidth / 2 - node.x * scale, y: element.clientHeight / 2 - node.y * scale };
    redraw();
  }, [currentId, nodes, treeView]);
  useEffect(() => {
    if (!active || !data || !nodes.size) return;
    let target = '';
    try { target = sessionStorage.getItem('poe2.tree.pendingNodeId') ?? ''; sessionStorage.removeItem('poe2.tree.pendingNodeId'); } catch { return; }
    const node = nodes.get(target);
    if (!node) return;
    searchReveal.current = '';
    const ascView = node.ascendancyId;
    setTreeView(viewFor(ascView)); setCurrentId(node.id);
    requestAnimationFrame(() => {
      if (!canvas.current) return;
      const c = canvas.current, scale = Math.min(.2, c.clientWidth / 2600);
      camera.current = { scale, x: c.clientWidth / 2 - node.x * scale, y: c.clientHeight / 2 - node.y * scale };
      redraw();
    });
  }, [active, data, nodes]);
  useEffect(() => {
    const reveal = (event: Event) => {
      const detail = (event as CustomEvent<{kind?:string;id?:string}>).detail;
      if (detail?.kind !== 'Passive' || !detail.id) return;
      const node = nodes.get(detail.id);
      if (!node) return;
      searchReveal.current = ''; setTreeView(viewFor(node.ascendancyId)); setCurrentId(node.id);
      requestAnimationFrame(() => {
        if (!canvas.current) return;
        const c=canvas.current,scale=Math.min(.2,c.clientWidth/2600);
        camera.current={scale,x:c.clientWidth/2-node.x*scale,y:c.clientHeight/2-node.y*scale}; redraw();
      });
    };
    window.addEventListener('poe2:reveal',reveal);
    return ()=>window.removeEventListener('poe2:reveal',reveal);
  }, [nodes]);
  useEffect(() => {
    if (!state || !data || !cls) return;
    const candidate = validSnapshot(state, cls.name, asc, level);
    const errors = validateTreeSnapshot(candidate, nodes, roots, cls.treeIndex,
      cls.ascendancies.find(a => a.name === asc)?.id ?? '');
    if (errors.length) setStatus(`Ignored an invalid saved tree (${errors[0]}).`);
  }, [state, data, cls, asc, level, nodes, roots]);

  const setIdentity = (className: string, nextAsc: string) => {
    const savedStates = { ...(state?.savedStates ?? {}), [`${snapshot.className}|${snapshot.ascendancy}`]: snapshot };
    const restored = savedStates[`${className}|${nextAsc}`] ??
      (!nextAsc ? savedStates[`${className}|None`] : undefined) ?? blankSnapshot(className, nextAsc, level);
    patch({ className, ascendancy: nextAsc, tree: { ...restored, schemaVersion: 1, allocationMode: 0, savedStates } });
    searchReveal.current = ''; setHistory([]); setTreeView('passive'); setCurrentId('');
  };
  const toggleNode = () => {
    if (!selected || !data || !cls || viewGraph !== nodes || roots.includes(selected.id)) return;
    const permitted = (node: IndexedTreeNode) => allowedForBuild(node, cls.treeIndex, data.classes.find(c => c.name === cls.name)?.ascendancies.find(a => a.name === asc)?.id ?? '');
    const next = validSnapshot(snapshot, cls.name, asc, level);
    const chosen = new Set([...next.allocatedNodeIds, ...roots]);
    if (chosen.has(selected.id)) {
      if (allocationMode > 0 && !selected.ascendancyId) {
        const assignedSet = allocationMode as WeaponSetId;
        const weaponCount = counts[allocationMode === 2 ? 'weapon2' : allocationMode === 3 ? 'weapon3' : 'weapon1'];
        if (next.nodeWeaponSets[selected.id]?.includes(assignedSet)) {
          setStatus(`Already assigned to weapon set ${allocationMode}.`); return;
        }
        if (weaponCount >= counts.weaponSetBudget) { setStatus(`Weapon set ${allocationMode} point budget reached.`); return; }
        const before = next.nodeWeaponSets[selected.id] ?? [];
        next.nodeWeaponSets[selected.id] = [...before, assignedSet];
        const activeSetNodes = new Set([...chosen].filter(id => !next.nodeWeaponSets[id]?.length || next.nodeWeaponSets[id].includes(assignedSet)));
        if (!reachable(nodes, roots, activeSetNodes).has(selected.id)) {
          next.nodeWeaponSets[selected.id] = before;
          setStatus(`This node has no connected path in weapon set ${assignedSet}.`); return;
        }
        checkpoint();
        save(next); setStatus(`Assigned ${selected.name} to weapon set ${allocationMode}.`); return;
      }
      chosen.delete(selected.id);
      const keep = pruneDisconnected(nodes, roots, chosen, next.nodeWeaponSets);
      for (const id of [...chosen]) if (!keep.has(id)) chosen.delete(id);
      next.allocatedNodeIds = [...chosen].filter(id => !roots.includes(id));
      delete next.nodeWeaponSets[selected.id]; delete next.attributeSelections[selected.id]; delete next.variantSelections[selected.id];
      checkpoint(); save(next); setStatus('Refunded the node and any disconnected path.'); return;
    }
    if (selected.type === 'masteryMarker') { setStatus('This source marker has no selectable effect in the PoE2 export.'); return; }
    if (!permitted(selected)) { setStatus('This node belongs to a different class or ascendancy.'); return; }
    const activeSet = allocationMode as WeaponSetId;
    const inCurrentSet = (id: string) => {
      const sets = next.nodeWeaponSets[id];
      return !sets?.length || (allocationMode > 0 && sets.includes(activeSet));
    };
    const pathStarts = new Set([...chosen].filter(inCurrentSet));
    const path = allocationPath(nodes, roots, pathStarts, selected.id,
      node => permitted(node) && node.type !== 'masteryMarker' && inCurrentSet(node.id));
    if (!path) { setStatus('No legal connected path reaches this node.'); return; }
    if (selected.type === 'choiceOption' && selected.multipleChoiceParent &&
        [...chosen].some(id => nodes.get(id)?.multipleChoiceParent === selected.multipleChoiceParent && id !== selected.id)) {
      setStatus('Only one option from this ascendancy choice can be allocated. Refund the selected option first.'); return;
    }
    const cost = path.filter(id => !nodes.get(id)?.isFree && nodes.get(id)?.type !== 'ascendancyStart').length;
    const addsAsc = path.filter(id => !!nodes.get(id)?.ascendancyId && !nodes.get(id)?.isFree).length;
    const weaponAllocation = allocationMode > 0 && !selected.ascendancyId ? 1 : 0;
    if (counts.passive + cost - addsAsc - weaponAllocation > counts.passiveBudget || counts.ascendancy + addsAsc > counts.ascendancyBudget) {
      setStatus('The allocation would exceed the available passive or ascendancy points.'); return;
    }
    if (allocationMode > 0 && !selected.ascendancyId) {
      const weaponCount = counts[allocationMode === 2 ? 'weapon2' : allocationMode === 3 ? 'weapon3' : 'weapon1'];
      if (weaponCount >= counts.weaponSetBudget) { setStatus(`Weapon set ${allocationMode} point budget reached.`); return; }
    } else if (allocationMode > 0) {
      setStatus('Weapon-set points can only be assigned to passive tree nodes.'); return;
    }
    checkpoint();
    path.forEach(id => { chosen.add(id); const node = nodes.get(id); if (node?.isGenericAttribute) next.attributeSelections[id] ??= 'strength'; if (node?.type === 'variant' && node.variantEffects?.length) next.variantSelections[id] ??= node.variantEffects[0].effectId; });
    next.allocatedNodeIds = [...chosen].filter(id => !roots.includes(id));
    if (allocationMode > 0) {
      const assignedSet = allocationMode as WeaponSetId;
      next.nodeWeaponSets[selected.id] = [...new Set<WeaponSetId>([...(next.nodeWeaponSets[selected.id] ?? []), assignedSet])];
    }
    save(next); setStatus(`Allocated ${path.length} connected node${path.length === 1 ? '' : 's'}.`);
  };

  if (error) return <div className="poe2-tree-error" role="alert">PoE2 tree could not load: {error}</div>;
  if (!data || !cls) return <p role="status">Loading the offline PoE2 passive tree…</p>;
  return <main className="poe2-tree-page" onKeyDown={event => {
    if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable=true]')) return;
    event.preventDefault();
    searchInput.current?.focus();
    openLauncher();
  }}>
    <header className="poe2-tree-heading poe2-tree-toolbar">
      <h1>Passive tree</h1>
      <div className="poe2-tree-totals">
        <span>Passives <b>{counts.passive} / {counts.passiveBudget}</b></span>
        <span>Ascendancy <b>{counts.ascendancy} / {counts.ascendancyBudget}</b></span>
        {allocationMode !== 0 && <span>Weapon set {allocationMode} <b>
          {counts[allocationMode === 2 ? 'weapon2' : allocationMode === 3 ? 'weapon3' : 'weapon1']} / {counts.weaponSetBudget}
        </b></span>}
      </div>
      {treeView !== 'passive' && <Button size="sm" variant="outline" onClick={() => {
        searchReveal.current = ''; setTreeView('passive'); setCurrentId('');
      }}>Exit {data.ascendancies[treeView]?.name} preview</Button>}
      {ascId && treeView === 'passive' && <Button size="sm" variant="outline" onClick={() => {
        const c = canvas.current;
        if (!c) return;
        searchReveal.current = '';
        const branch = branches.find(row => row.id === ascId);
        if (branch) camera.current = focusBranch(c, branch);
        redraw();
      }}>Focus ascendancy</Button>}
      <nav className="poe2-tree-tool-switcher" aria-label="Tree workbench tools">
        <Button variant="outline" size="sm" aria-pressed={treeTool === 'route'} aria-controls="tree-route-tool" onClick={() => toggleTreeTool('route')}><RouteIcon size={16} aria-hidden="true"/> Route planner {routeGoals.length > 0 && <b>{routeGoals.length}</b>}</Button>
        <Button variant="outline" size="sm" aria-pressed={treeTool === 'heatmap'} aria-controls="tree-heatmap-tool" onClick={() => {
          if (heatFamily === undefined) setHeatFamily('resistances');
          toggleTreeTool('heatmap');
        }}><Flame size={16} aria-hidden="true"/> Stat heatmap {heatmap.hits.size > 0 && <b>{heatmap.hits.size}</b>}</Button>
        <Button variant="outline" size="sm" aria-pressed={treeTool === 'compare'} aria-controls="tree-compare-tool" onClick={() => toggleTreeTool('compare')}><GitCompareArrows size={16} aria-hidden="true"/> Tree comparison {referenceId && <span className="poe2-tree-tool-active-dot" aria-label="Reference selected"/>}</Button>
      </nav>
    </header>
    <section className="poe2-tree-controls" aria-label="Passive tree controls" onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (moreActions.current?.open) {
        event.preventDefault();
        moreActions.current.open = false;
        moreActions.current.querySelector('summary')?.focus();
      } else if (optionsOpen) {
        event.preventDefault();
        setOptionsOpen(false);
        optionsTrigger.current?.focus();
      }
    }}>
      <label>Class<Select value={cls.name} onChange={e => setIdentity(e.target.value, '')}>{data.classes.map(row => <option key={row.name}>{row.name}</option>)}</Select></label>
      <label>Ascendancy<Select value={asc} onChange={e => setIdentity(cls.name, e.target.value)}><option value="">Not selected</option>{cls.ascendancies.map(row => <option key={row.id} value={row.name}>{row.name}</option>)}</Select></label>
      <div className="poe2-tree-search">
        <label><span className="poe2-tree-search-label">Search nodes</span><span className="poe2-tree-query">
          <SearchIcon size={16} aria-hidden="true"/>
          <Input ref={searchInput} type="search" aria-label="Search nodes" placeholder="Name or stat" value={query}
          aria-keyshortcuts="/" title="Search node names and effects · press / to focus"
          aria-controls="tree-node-launcher" onChange={e => { setQuery(e.target.value); setLauncherOpen(true); setTreeTool('search'); setMatchIndex(-1); setResultPage(0); }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); setLauncherOpen(true); setTreeTool('search'); goToMatch(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); openLauncher(true); requestAnimationFrame(() => resultsList.current?.querySelector<HTMLButtonElement>('.poe2-launcher-select')?.focus()); }
            if (e.key === 'Escape' && launcherOpen) { e.preventDefault(); closeLauncher(); }
          }}/>
          <kbd aria-hidden="true">/</kbd>
        </span></label>
        {(query || matches.length > 0) && <div className="poe2-tree-search-step">
          <span className="poe2-tree-match-count" role="status">
            {matchIndex < 0 || !matches.length ? matches.length + (matches.length === 1 ? ' match' : ' matches')
              : (matchIndex + 1) + ' / ' + matches.length}
          </span>
          {matches.length > 1 && <Button size="icon-sm" variant="outline" aria-label="Next match"
            title="Next match · Enter" onClick={goToMatch}><ChevronRight size={16}/></Button>}
        </div>}
        <Button variant="outline" aria-expanded={launcherOpen} aria-controls="tree-node-launcher"
          onClick={() => launcherOpen ? closeLauncher() : openLauncher(true)}>Browse nodes</Button>
      </div>
      <Button ref={optionsTrigger} variant="outline" aria-expanded={optionsOpen} aria-controls="tree-options" aria-label="Tree options" title="Tree options"
        onClick={() => {
          if (moreActions.current) moreActions.current.open = false;
          setOptionsOpen(open => !open);
        }}>
        <SettingsIcon size={15}/><span>Tree options</span><ChevronDown size={14}/>
      </Button>
      <div id="tree-options" hidden={!optionsOpen}>
        <label>Tree view<Select value={treeView} onChange={e => { searchReveal.current = ''; setTreeView(e.target.value); setCurrentId(''); }}>{<option value="passive">Passive tree</option>}{cls.ascendancies.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
        <label>Allocation set<Select value={String(allocationMode)} onChange={e => setAllocationMode(Number(e.target.value) as 0 | WeaponSetId)}><option value="0">All sets</option>{availableWeaponSets.map(n => <option value={n} key={n}>Weapon set {n}</option>)}</Select></label>
        <label>Passive point budget<Input type="number" min="0" max="500" value={snapshot.passivePointBudget} onChange={e => { const next=validSnapshot(snapshot,cls.name,asc,level);next.passivePointBudget=Math.max(0,Math.min(500,Number(e.target.value)||0));next.pointBudgetProvenance='manual';save(next); }} /></label>
        <label>Ascendancy point budget<Input type="number" min="0" max="8" value={snapshot.ascendancyPointBudget} onChange={e => { const next=validSnapshot(snapshot,cls.name,asc,level);next.ascendancyPointBudget=Math.max(0,Math.min(8,Number(e.target.value)||0));next.pointBudgetProvenance='manual';save(next); }} /></label>
        {availableWeaponSets.map(set => { const key=String(set) as '1'|'2'|'3'; return <label key={set}>Weapon set {set} point budget<Input type="number" min="0" max="500" value={snapshot.weaponSetPointBudgets[key]} onChange={e => { const next=validSnapshot(snapshot,cls.name,asc,level);next.weaponSetPointBudgets[key]=Math.max(0,Math.min(500,Number(e.target.value)||0));next.pointBudgetProvenance='manual';save(next); }} /></label>; })}
        <p role="note">Level {level} guarantees {(levelPassiveAllowance(level) ?? 0)} ordinary passive point{(levelPassiveAllowance(level) ?? 0) === 1 ? '' : 's'} from leveling. Quest, weapon-set, and ascendancy points need separate evidence.</p>
      </div>
      <section className="poe2-tree-actions" aria-label="Tree actions">
        <Button size="sm" variant="outline" disabled={!history.length} onClick={() => {
          const previous = history.at(-1);
          if (!previous) return;
          setHistory(history.slice(0, -1));
          save(previous);
          setStatus('Last tree change undone.');
        }}><Undo2 size={15} aria-hidden="true"/> Undo</Button>
        <details ref={moreActions} className="poe2-tree-more-actions"
          onToggle={event => { if (event.currentTarget.open) setOptionsOpen(false); }}>
          <summary><Ellipsis size={15}/> More</summary>
          <div>
            <Button size="sm" variant="outline" onClick={() => {
              const text = JSON.stringify({ game: 'poe2', version: data.version, tree: snapshot }, null, 2);
              const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
              const a = document.createElement('a'); a.href = url; a.download = 'poe2-tree.json'; a.click();
              URL.revokeObjectURL(url);
            }}>Export tree</Button>
            <label className="poe2-tree-import">Import tree<input type="file" accept="application/json" onChange={async e => {
              const input = e.currentTarget;
              const file = input.files?.[0]; if (!file) return;
              try {
                const value = JSON.parse(await file.text());
                if (value.game !== 'poe2' || value.version !== data.version || !value.tree) {
                  throw new Error('This file is not a tree export for the current PoE2 snapshot.');
                }
                const imported = validSnapshot(value.tree, cls.name, asc, level);
                const errors = validateTreeSnapshot(imported, nodes, roots, cls.treeIndex,
                  cls.ascendancies.find(a => a.name === asc)?.id ?? '');
                if (errors.length) throw new Error(errors.slice(0, 2).join('; '));
                checkpoint(); save(imported); setStatus('Tree imported.');
              } catch (err) { setStatus(err instanceof Error ? err.message : 'Tree import failed.'); }
              input.value = '';
            }}/></label>
            <Button size="sm" variant="ghost" onClick={() => {
              checkpoint(); save(blankSnapshot(cls.name, asc, level)); setStatus('Allocations cleared.');
            }}>Clear allocations</Button>
          </div>
        </details>
      </section>
      {counts.passive > counts.passiveBudget && <p role="status">Passive spend exceeds the current level-earned allowance. Allocations remain visible. Check quest points or adjust the tree.</p>}
      {counts.ascendancy > counts.ascendancyBudget && <p role="status">Ascendancy spend exceeds the current planning budget. Allocations remain visible. Confirm earned ascendancy points or adjust the tree.</p>}
      {([1, 2, 3] as const).some(set => counts[`weapon${set}`] > snapshot.weaponSetPointBudgets[String(set) as '1' | '2' | '3']) &&
        <p role="status">A weapon-set allocation exceeds its current planning budget. Allocations remain visible. Confirm earned points or adjust the tree.</p>}
      {snapshot.pointBudgetProvenance === 'unverified' && <p role="note">Allocations are kept visible. Any spend above the level-earned allowance remains unresolved until the related rewards are confirmed.</p>}
      {snapshot.pointBudgetProvenance === 'manual' && <p role="note">Manual budgets are planning assumptions. They help check a proposed tree but do not prove earned campaign or ascendancy points.</p>}
    </section>
    {showTreeIntelligence && treeDiff && <section className="poe2-tree-intelligence" aria-label="Tree intelligence">
      <div className="poe2-tree-intelligence-heading"><div><h2>Legal path suggestions</h2><p>Bounded connected paths from this allocation. Partial model. Sort by cost or modeled gain per point. Missing metrics and keystones stay unranked.</p></div>
        <label>Objective<Select aria-label="Path objective" value={objective} onChange={e=>{score({});chooseObjective(e.target.value);}}><option value="cost">Fewest points</option><option value="life">Life</option><option value="cold">Cold resistance (pp)</option><option value="hit">Average hit</option></Select></label>
        <label>New points <Select aria-label="Optimizer point budget" value={String(optimizerBudget)} onChange={e=>{setOptimizerBudget(Number(e.target.value));setOptimizerTarget('');}}>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</Select></label>
      </div>
      {objective !== 'cost' && !calculation.data && <p role="status">{calculation.error ? `Calculation data unavailable: ${calculation.error}` : 'Loading modeled ranking data.'}</p>}
      {snapshot.pointBudgetProvenance === 'unverified' ? <p role="note">Recommendations require a known total budget. Enter a manual budget to check a proposed route.</p> : !recommendations?<p role="status">Loading tree recommendations…</p>:recommendations.errors.length?<p role="status">Recommendations unavailable: {recommendations.errors[0]}</p>:!recommendations.paths.length?<p>No legal connected path fits this point budget.</p>:<>
        <p className="poe2-tree-muted">Evaluated {recommendations.evaluated} candidates{recommendations.truncated?' · candidate list capped':''}. Shared paths only. Generic attributes default to Strength. Check path choices before applying.</p>
        <div className="poe2-tree-recommendations">{ranked.slice(0,20).map(row=>{const node=nodes.get(row.targetId);return <article key={row.targetId} className="poe2-tree-recommendation"><button type="button" className="poe2-tree-recommendation-select" aria-pressed={optimizerTarget===row.targetId} onClick={()=>revealRecommendation(row.targetId)}><strong>{node?.name??row.targetId}</strong>{objective!=='cost'&&<span>{!calculation.data&&!calculation.error?'Loading model':gains[row.targetId]===undefined?'Unranked':'Δ '+Number(gains[row.targetId].toFixed(2))+(row.cost?' · '+Number((gains[row.targetId]/row.cost).toFixed(2))+' per point':'')}</span>}<span>{row.category} · {row.cost} new point{row.cost===1?'':'s'} · path {row.path.join(' → ')}</span></button><Button variant="ghost" onClick={()=>revealRecommendation(row.targetId)}>Show path</Button></article>})}</div>
        {recommended&&<div className="poe2-tree-evaluation" aria-live="polite"><strong>Candidate: {nodes.get(recommended.targetId)?.name??recommended.targetId}</strong><p>{recommendationMetric?`Modeled average hit ${recommendationMetric.before.offence?.averageHit??'—'} → ${recommendationMetric.after.offence?.averageHit??'—'}; life ${recommendationMetric.before.resources.life.value??'—'} → ${recommendationMetric.after.resources.life.value??'—'}. Partial evaluator; unchanged scenario.`:calculation.error?`Calculation data unavailable: ${calculation.error}`:!calculation.data?'Loading path comparison data.':'No comparable modeled metrics available for this build and selected skill.'}</p>{recommendationMetric&&<p>{recommendationMetric.after.diagnostics.length} evaluator diagnostics remain. Check requirements and conditions.</p>}{recommendationBuild&&<ProposalPreview build={lab.build} changes={{tree:recommendationBuild.tree}} label={`Tree path · ${nodes.get(recommended.targetId)?.name??recommended.targetId}`}/>}</div>}
      </>}
      <details className="poe2-tree-diff"><summary>Compare this tree with a build snapshot</summary><label>Compare with <Select aria-label="Build snapshot to compare" value={compareId} onChange={e=>setCompareId(e.target.value)}>{lab.entries.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>{treeDiff.compatible?<p>Added: {treeDiff.added.join(', ')||'none'} · Removed: {treeDiff.removed.join(', ')||'none'} · Retained: {treeDiff.retained.length}</p>:<p>{treeDiff.limitation}</p>}</details>
    </section>}
    {status&&<p role="status" className="poe2-tree-status">{status}</p>}
    <div className="poe2-tree-stage" data-tool-open={!!treeTool}>
    <div className="poe2-tree-map-wrap">
      <canvas ref={canvas} className="poe2-tree-canvas" tabIndex={0} aria-label="Passive tree map. Select a class region to focus it. Drag to pan, scroll to zoom, and select a node to inspect. Use plus and minus to zoom." />
      <div className="poe2-tree-map-controls" role="group" aria-label="Map view controls">
        {treeView === 'passive' && !!branches.length && <AscendancyBrowser branches={branches} art={branchArt}
          currentClass={cls.name} activeId={ascId} nodes={viewNodes} onChoose={branch => {
            const element = canvas.current;
            if (!element) return;
            searchReveal.current = '';
            setCurrentId('');
            camera.current = focusBranch(element, branch);
            redraw();
            element.focus({ preventScroll: true });
          }}/>}
        <Button size="icon-sm" variant="outline" aria-label="Zoom out" title="Zoom out · keyboard -" onClick={() => zoomMap(1 / 1.2)}><ZoomOut size={16}/></Button>
        <Button size="icon-sm" variant="outline" aria-label="Zoom in" title="Zoom in · keyboard +" onClick={() => zoomMap(1.2)}><ZoomIn size={16}/></Button>
        <Button size="sm" variant="outline" aria-label="Fit tree" onClick={() => {
          searchReveal.current = '';
          if (canvas.current) { camera.current = fitView(canvas.current); redraw(); }
        }}><Maximize size={14}/> Fit</Button>
        {treeView === 'passive' && <Button size="icon-sm" variant="outline" aria-label="Tree minimap"
          title="Tree minimap" aria-pressed={overviewOpen} onClick={() => setOverviewOpen(open => !open)}>
          <Compass size={17} aria-hidden="true"/>
        </Button>}
      </div>
      {overviewOpen && treeView === 'passive' && <TreeOverview nodes={displayNodes} branches={branches}
        view={overviewView} allocated={allocated} selected={currentId} onPan={panOverview}/>}
      <aside className="poe2-tree-inspector" data-empty={!selected} data-pinned={!!currentId}
        data-preview-above={!currentId && !!selected && previewAbove}
        aria-live={currentId ? 'polite' : 'off'} key={inspectedId || 'empty'}>
        {currentId && <Button size="icon-xs" variant="ghost" className="poe2-tree-inspector-close"
          aria-label="Clear pinned node" title="Clear pinned node" onClick={() => {
            searchReveal.current = ''; setCurrentId(''); canvas.current?.focus();
          }}><CloseIcon size={15}/></Button>}
        {selected ? <>
          <TreeNodeDetails pinned={!!currentId} node={selected} sprites={sprites} variant={snapshot.variantSelections[selected.id]}
            allocated={allocated.has(selected.id)} connected={reach.has(selected.id)}/>
          {currentId && selected.type==='attribute'&&<label>Attribute<Select value={snapshot.attributeSelections[selected.id]??'strength'} onChange={e=>{const next=validSnapshot(snapshot,cls.name,asc,level);next.attributeSelections[selected.id]=e.target.value as AttributeChoice;save(next);}}><option value="strength">Strength</option><option value="dexterity">Dexterity</option><option value="intelligence">Intelligence</option>{hasTravellersWisdom(snapshot, allocationMode || 1) && <><option value="damage">Damage</option><option value="defences">Defences</option><option value="costEfficiency">Cost efficiency</option></>}</Select></label>}{selected.type==='variant'&&<label>Choose effect<Select value={String(snapshot.variantSelections[selected.id]??selected.variantEffects?.[0]?.effectId??'')} onChange={e=>{const next=validSnapshot(snapshot,cls.name,asc,level);next.variantSelections[selected.id]=Number(e.target.value);save(next);}}>{selected.variantEffects?.map(effect=><option key={effect.effectId} value={effect.effectId}>{effect.skillName??nodeText(effect.stats.join(' / '))}</option>)}</Select></label>}{selected.isGenericAttribute&&<p className="poe2-tree-muted">Selected: {snapshot.attributeSelections[selected.id]??'strength'}</p>}
          <div className="tree-node-footer">
            {inspectedHeat && <HeatRating hit={inspectedHeat}/>}
            {currentId ? <>
              <small>NODE {selected.id}</small>
              <button className="tree-unpin" type="button" aria-pressed={bookmarks.favorites.includes(selected.id)}
                disabled={!bookmarks.favorites.includes(selected.id) && bookmarks.favorites.length >= favoriteLimit}
                onClick={() => { setCurrentId(selected.id); bookmarks.toggleFavorite(selected.id); }}>
                {bookmarks.favorites.includes(selected.id) ? '★ Favorite' : '☆ Save favorite'}
              </button>
              <button className="tree-unpin" type="button" onClick={() => {
                searchReveal.current = '';
                setCurrentId('');
              }}>Unpin</button>
            </> : <small>Click to pin and inspect</small>}
            {!allocated.has(selected.id) && <span className="poe2-tree-path-cost" title={previewPath.length ? `Highlighted path · ${previewPath.length} node${previewPath.length === 1 ? '' : 's'}` : undefined}>
              {previewPath.length
                ? pointCost ? costLabel + (pointCost === 1 ? ' point' : ' points') : 'Free allocation'
                : selected.ascendancyName && selected.ascendancyName !== asc
                  ? `Requires ${selected.ascendancyName}` : 'No connected path'}
            </span>}
          </div>
          {currentId && viewGraph === nodes && canRevealPin(selected.id) && selected.type !== 'masteryMarker' &&
            <MapPinEditor node={selected} collection={mapPins.collection} onSave={mapPins.savePin} onRemove={mapPins.removePin} onBrowse={browsePins}/>}
          {currentId && <div className="poe2-tree-inspector-actions">{!roots.includes(selected.id) && selected.type !== 'masteryMarker' &&
            <Button onClick={toggleNode} disabled={viewGraph !== nodes || (!allocated.has(selected.id) && !previewPath.length)}>
              {allocated.has(selected.id) ? 'Refund node' : 'Allocate shortest path'}
            </Button>}
          {!roots.includes(selected.id) && selected.type !== 'masteryMarker' && viewGraph === nodes &&
            allowedForBuild(selected, cls.treeIndex, ascId) && <Button variant="outline"
              disabled={allocationMode !== 0} aria-pressed={routeGoals.includes(selected.id)}
              onClick={() => { setRouteGoals(goals => goals.includes(selected.id)
                ? goals.filter(id => id !== selected.id) : [...goals, selected.id]); setCurrentId(selected.id);
                if (!treeTool && !routeGoals.includes(selected.id)) setTreeTool('route'); }}>
              {routeGoals.includes(selected.id) ? 'Remove route goal' : 'Add route goal'}
            </Button>}
          </div>}
        </> : null}
      </aside>
    </div>
      <aside className="poe2-tree-tool-rail" aria-label="Tree tools" hidden={!treeTool}>
        {treeTool !== 'search' && treeTool !== 'heatmap' && <div className="poe2-tree-tool-rail-close"><Button size="sm" variant="ghost" onClick={() => setTreeTool('')}>Close tools</Button></div>}
        <div className="poe2-tree-tool-panel" id="tree-search-tool" hidden={treeTool !== 'search'}>
          {launcherOpen && <NodeLauncher mode={launcherMode} onMode={changeLauncherMode} query={query}
      matches={matches} page={resultPage} activeId={currentId} listRef={resultsList} onSelect={selectMatch}
      onPage={(page, focus) => { focusPagedResult.current = focus; setResultPage(page); }} onClose={closeLauncher}
      sprites={sprites} favorites={bookmarks.favorites} onFavorite={bookmarks.toggleFavorite} temporary={bookmarks.temporary}
      distance={launcherDistance} selectedName={currentId ? selected?.name : undefined}
      pinCount={mapPins.collection.pins.length} pinsPanel={<MapPinsPanel collection={mapPins.collection} query={query} nodes={nodes} goals={routeGoals}
        canReveal={canRevealPin} canQueue={id => { const node = nodes.get(id); return !!node && allocationMode === 0 && !allocated.has(id) && allowedForBuild(node, cls.treeIndex, ascId); }}
        onReveal={revealRouteGoal} onQueue={id => { setRouteGoals(goals => goals.includes(id) ? goals.filter(goal => goal !== id) : [...goals, id]); setShowAlternate(false); }}
        onSaveFolder={mapPins.saveFolder} onRemoveFolder={mapPins.removeFolder} temporary={mapPins.temporary} warning={mapPins.warning}/>}/>}
        </div>
        <div className="poe2-tree-tool-panel" id="tree-route-tool" hidden={treeTool !== 'route'}>
          <RoutePlanner goals={routeGoals} nodes={nodes} plan={routePlan} onReveal={revealRouteGoal}
      onChange={setRouteGoals} onApply={applyRoute} sharedMode={allocationMode === 0}
      onFindShorterOrder={() => shorterRouteOrder(nodes, roots, snapshot, cls.treeIndex, ascId, routeGoals, routePlan)}
      alternateSelected={alternateSelected} alternatePlan={alternateRoute?.plan}
      alternatives={<RouteAlternatives goals={routeGoals} nodes={nodes} original={routePlan} alternate={alternateRoute}
        constraints={routeConstraints} onConstraint={markTravel} onClear={clearTravel} displayed={alternateSelected} onDisplay={setShowAlternate}
        inspectedTravel={inspectedTravel} onReveal={revealRouteGoal}/>}
      budgetUnknown={snapshot.pointBudgetProvenance === 'unverified'}/>
        </div>
        <div className="poe2-tree-tool-panel" id="tree-heatmap-tool" hidden={treeTool !== 'heatmap'}>
          <StatHeatmapPanel family={heatFamily ?? ''} query={heatQuery} onFamily={setHeatFamily} onQuery={setHeatQuery}
      onFit={fitHeatMatches} onClose={() => setTreeTool('')}
      heatmap={heatmap} nodes={viewGraph} allocated={allocated} weaponSets={snapshot.nodeWeaponSets}
      goals={routeGoals} onGoal={id => setRouteGoals(goals => goals.includes(id) ? goals.filter(goal => goal !== id) : [...goals, id])}
      canQueue={id => { const node = nodes.get(id); return !!node && allocationMode === 0 && viewGraph === nodes && !allocated.has(id) && allowedForBuild(node, cls.treeIndex, ascId); }}
      onReveal={revealHeatMatch} selectedId={currentId}/>
        </div>
        <div className="poe2-tree-tool-panel" id="tree-compare-tool" hidden={treeTool !== 'compare'}>
          <TreeDiffPanel entries={comparisonEntries} referenceId={referenceId} onSelect={selectReference}
        diff={visualDiff} overlay={diffOverlay} onOverlay={setDiffOverlay} nodes={nodes}
        onReveal={revealRouteGoal} selectedId={currentId}
        targetGoals={visualDiff && !visualDiff.limitation && <TargetGoalsPanel key={referenceId}
          open={targetGoalsOpen && treeTool === 'compare'} onOpen={setTargetGoalsOpen} diff={visualDiff} nodes={nodes} referenceSets={referenceSets}
          routeGoals={routeGoals} existingPlan={routePlan} estimate={estimateTargetRoute}
          onQueue={ids => { setRouteGoals(previous => [...new Set([...previous, ...ids])]); setShowAlternate(false); setStatus(ids.length + ' target goals queued for route review.'); }}
          onReveal={revealRouteGoal} sharedMode={allocationMode === 0} budgetUnknown={snapshot.pointBudgetProvenance === 'unverified'}/>}/>
        </div>
      </aside>
    </div>
    <footer className="poe2-tree-footnote">
      {data.sourceCommit && <details>
        <summary>Tree data · {Object.keys(data.nodes).length.toLocaleString()} nodes</summary>
        {data.version} · source {data.sourceCommit.slice(0,8)} · {poe2Patch}
      </details>}
      <span role="status" className={allocatedCount ? undefined : 'sr-only'}>
        {allocatedCount} allocated {allocatedCount === 1 ? 'node' : 'nodes'}
      </span>
      <span>Drag to pan · Scroll to zoom · Select a class region to focus</span>
    </footer>
  </main>;
}
