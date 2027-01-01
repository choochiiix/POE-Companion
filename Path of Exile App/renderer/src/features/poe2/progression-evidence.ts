import type { Build } from './platform.ts';
import { countPoints, indexTree, rootsFor } from './tree-model.ts';
import type { Poe2TreeData, TreeSnapshot } from './tree-types.ts';
import { poe2CampaignRewardIds } from '../../../../calculation-engine/poe2/model.ts';

export type Poe2ProgressionBudgetId = 'passive' | 'weaponSet1' | 'weaponSet2' | 'weaponSet3' | 'ascendancy';
export type Poe2ProgressionBudgetStatus = 'proven' | 'unknown' | 'invalid';

export interface Poe2ProgressionBudgetEvidence {
  readonly id: Poe2ProgressionBudgetId;
  readonly status: Poe2ProgressionBudgetStatus;
  readonly allocated: number | null;
  /** A guaranteed earned amount. It is not the exact total when quest rewards are unknown. */
  readonly earnedLowerBound?: number;
  /** Present only for a verified exact allowance. Manual planning values never populate this. */
  readonly exactEarned?: number;
  readonly planningAssumption?: number;
  readonly source: 'character-level' | 'no-spend' | 'unverified-tree' | 'manual-planning' | 'saved-budget' | 'invalid-input';
  readonly reasonId?: string;
}

export interface Poe2ProgressionEvidence {
  readonly level: number | null;
  readonly identity: {
    readonly className: string | null;
    readonly ascendancy: string | null;
  };
  readonly campaignRewards: Readonly<Record<string, 'present' | 'absent' | 'unknown'>>;
  readonly budgets: Readonly<Record<Poe2ProgressionBudgetId, Poe2ProgressionBudgetEvidence>>;
}

export interface Poe2TreePointAllocations {
  readonly passive: number;
  readonly weaponSet1: number;
  readonly weaponSet2: number;
  readonly weaponSet3: number;
  readonly ascendancy: number;
}

type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : undefined;

/** Count allocations from the same pinned graph and class/ascendancy identity used by legality. */
export function readPoe2TreePointAllocations(build: Build, rawTree: unknown): Poe2TreePointAllocations | null {
  const data = rawTree as Poe2TreeData | undefined;
  const raw = record(build.tree);
  const className = typeof build.className === 'string' ? build.className : '';
  const ascendancy = typeof raw?.ascendancy === 'string' && raw.ascendancy ? raw.ascendancy : 'None';
  const classRow = data?.classes?.find(row => row.name === className);
  if (!raw || !data?.nodes || !classRow || !Array.isArray(raw.allocatedNodeIds) ||
      raw.allocatedNodeIds.some(id => typeof id !== 'string') ||
      new Set(raw.allocatedNodeIds).size !== raw.allocatedNodeIds.length) return null;
  const allocatedNodeIds = raw.allocatedNodeIds as string[];
  const nodeWeaponSets = record(raw.nodeWeaponSets);
  const attributeSelections = record(raw.attributeSelections);
  const variantSelections = record(raw.variantSelections);
  const masterySelections = record(raw.masterySelections);
  if (raw.nodeWeaponSets !== undefined && !nodeWeaponSets ||
      raw.attributeSelections !== undefined && !attributeSelections ||
      raw.variantSelections !== undefined && !variantSelections ||
      raw.masterySelections !== undefined && !masterySelections) return null;
  const assignments = nodeWeaponSets ?? {};
  if (Object.values(assignments).some(sets => !Array.isArray(sets) ||
      new Set(sets).size !== sets.length || sets.some(set => set !== 1 && set !== 2 && set !== 3))) return null;
  const snapshot: TreeSnapshot = {
    className,
    ascendancy,
    allocatedNodeIds,
    nodeWeaponSets: assignments as TreeSnapshot['nodeWeaponSets'],
    attributeSelections: (attributeSelections ?? {}) as TreeSnapshot['attributeSelections'],
    variantSelections: (variantSelections ?? {}) as TreeSnapshot['variantSelections'],
    masterySelections: (masterySelections ?? {}) as TreeSnapshot['masterySelections'],
    passivePointBudget: 0,
    ascendancyPointBudget: 0,
    weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
  };
  const roots = rootsFor(data, className, ascendancy);
  const ids = new Set([...roots, ...allocatedNodeIds, ...Object.keys(assignments)]);
  const totals = countPoints(indexTree(data, className, ids, ascendancy), roots, snapshot, 1);
  const passiveGranted = Math.max(0, totals.passiveBudget - snapshot.passivePointBudget);
  return {
    passive: Math.max(0, totals.passive - passiveGranted),
    weaponSet1: totals.weapon1,
    weaponSet2: totals.weapon2,
    weaponSet3: totals.weapon3,
    ascendancy: totals.ascendancy,
  };
}

function pointEvidence(
  id: Poe2ProgressionBudgetId,
  allocated: number | null,
  lowerBound: number | undefined,
  manual: unknown,
): Poe2ProgressionBudgetEvidence {
  if (allocated === null || !Number.isInteger(allocated) || allocated < 0) {
    return { id, status: 'invalid', allocated, source: 'invalid-input', reasonId: 'progression.invalid-allocation-count' };
  }
  if (id === 'passive' && lowerBound === undefined) {
    return { id, status: 'unknown', allocated, source: 'invalid-input', reasonId: 'progression.level-unresolved' };
  }
  if (allocated === 0) return { id, status: 'proven', allocated, earnedLowerBound: lowerBound, source: 'no-spend' };
  if (lowerBound !== undefined && allocated <= lowerBound) {
    return { id, status: 'proven', allocated, earnedLowerBound: lowerBound,
      source: id === 'passive' ? 'character-level' : 'no-spend' };
  }
  if (typeof manual === 'number' && Number.isInteger(manual) && manual >= 0 && allocated <= manual) {
    return { id, status: 'unknown', allocated, ...(lowerBound === undefined ? {} : { earnedLowerBound: lowerBound }),
      planningAssumption: manual, source: 'manual-planning', reasonId: 'progression.manual-budget-not-earned-proof' };
  }
  if (lowerBound !== undefined) {
    return { id, status: 'unknown', allocated, earnedLowerBound: lowerBound, source: 'saved-budget',
      reasonId: 'progression.quest-points-unresolved' };
  }
  return { id, status: 'unknown', allocated, source: 'unverified-tree',
    reasonId: 'progression.budget-unverified' };
}

// Pinned Build.lua (3d6df1a6), lines 977-987, separates the level-derived
// portion from quest, shared weapon and extra points. Also exercised by the
// independent phase33-progression-inputs reference fixtures.
export function levelPassiveAllowance(level: unknown): number | undefined {
  return typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= 100
    ? level - 1 : undefined;
}

/**
 * Resolve point-budget evidence from validated character level and the actual saved tree.
 * Level 1 grants no passive points; each subsequent level guarantees one additional
 * ordinary passive point. Campaign quest points and weapon-set/ascendancy allowances
 * remain unknown because the save contract does not record their earned history.
 */
export function resolvePoe2ProgressionEvidence(build: Build, allocations: {
  passive: number | null;
  weaponSet1: number | null;
  weaponSet2: number | null;
  weaponSet3: number | null;
  ascendancy: number | null;
}): Poe2ProgressionEvidence {
  const allowance = levelPassiveAllowance(build.level);
  const level = allowance === undefined ? null : allowance + 1;
  const tree = record(build.tree);
  const calculation = record(build.calculation);
  const rewardState = record(calculation?.campaignRewards);
  const campaignRewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id,
    rewardState?.[id] === 'present' || rewardState?.[id] === 'absent' ? rewardState[id] : 'unknown'])) as
      Record<string, 'present' | 'absent' | 'unknown'>;
  const provenance = tree?.pointBudgetProvenance;
  const isManual = provenance === 'manual';
  // Retain the old fully specified ascendancy scenario contract. PoB and
  // guidance imports do not carry earned budgets. A saved label alone (or an
  // arbitrary total) is insufficient, and no trial history is inferred.
  const asc = tree?.ascendancyPointBudget;
  const verifiedAscendancy = provenance === 'verified' && tree?.schemaVersion === 1 &&
    tree?.className === build.className && tree?.ascendancy === build.ascendancy &&
    typeof build.ascendancy === 'string' && !!build.ascendancy && build.ascendancy !== 'None' &&
    !build.pobSource && !build.guidanceSource && !build.guidance && !calculation?.studioFreshStart &&
    Object.values(campaignRewards).every(value => value !== 'unknown') &&
    typeof tree?.passivePointBudget === 'number' && tree.passivePointBudget <= (allowance ?? -1) &&
    ['1', '2', '3'].every(key => typeof record(tree?.weaponSetPointBudgets)?.[key] === 'number') &&
    typeof asc === 'number' && [2, 4, 6, 8].includes(asc) && allocations.ascendancy !== null &&
    allocations.ascendancy > 0 && allocations.ascendancy <= asc;
  const budgets = {
    passive: pointEvidence('passive', allocations.passive, allowance,
      isManual ? tree?.passivePointBudget : undefined),
    weaponSet1: pointEvidence('weaponSet1', allocations.weaponSet1, undefined,
      isManual ? record(tree?.weaponSetPointBudgets)?.['1'] : undefined),
    weaponSet2: pointEvidence('weaponSet2', allocations.weaponSet2, undefined,
      isManual ? record(tree?.weaponSetPointBudgets)?.['2'] : undefined),
    weaponSet3: pointEvidence('weaponSet3', allocations.weaponSet3, undefined,
      isManual ? record(tree?.weaponSetPointBudgets)?.['3'] : undefined),
    ascendancy: verifiedAscendancy ? {
      id: 'ascendancy', status: 'proven', source: 'saved-budget', allocated: allocations.ascendancy,
      planningAssumption: asc,
    } : pointEvidence('ascendancy', allocations.ascendancy, undefined,
      isManual ? tree?.ascendancyPointBudget : undefined),
  } satisfies Record<Poe2ProgressionBudgetId, Poe2ProgressionBudgetEvidence>;
  return {
    level,
    identity: {
      className: typeof build.className === 'string' ? build.className : null,
      ascendancy: typeof build.ascendancy === 'string' && build.ascendancy ? build.ascendancy : null,
    },
    campaignRewards,
    budgets,
  };
}
