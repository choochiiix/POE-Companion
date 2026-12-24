import type { Build } from '../platform.ts';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import type { MappingIssue, MappingReport } from './report.ts';
import { mappingIssueAffectsCalculation } from './report.ts';

export type Change = 'added' | 'removed' | 'changed' | 'same';
export type Row = { key: string; label: string; before?: Record<string, unknown>; after?: Record<string, unknown>; change: Change };

const known = new Set(['className','ascendancy','level','weaponSet','selectedItemId','equipment','weaponSets','tree','poe2Skills','calculation','pobSource','guidance','importedEncounter']);
const sourceOnly = ['pobSource','guidance','importedEncounter'] as const;
export const stringValue = (value: unknown) => typeof value === 'string' && value.trim() ? value : undefined;

function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (isRecord(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  return JSON.stringify(value) ?? 'undefined';
}
function change(before: Row['before'], after: Row['after']): Change {
  if (!before) return after ? 'added' : 'same';
  if (!after) return 'removed';
  return stable(before) === stable(after) ? 'same' : 'changed';
}

function equipped(build: Build) {
  const map = new Map<string, { label:string; item: Record<string,unknown> }>();
  for (const slot of EQUIPMENT_SLOTS) {
    for (const set of slot.weapon ? [1,2,3] as const : [1] as const) {
      const item = getEquippedItem(build, slot.key,set);
      if (item) map.set(slot.key + ':' + set, {label:slot.label + (slot.weapon ? ' · Set ' + set : ''), item});
    }
  }
  return map;
}
function groups(build: Build) {
  const map = new Map<string, { label: string; item: Record<string,unknown> }>();
  if (!Array.isArray(build.poe2Skills)) return map;
  const counts = new Map<string, number>();
  for (const group of build.poe2Skills) {
    if (!isRecord(group)) continue;
    const skill = stringValue(group.skillId) ?? 'Unknown skill';
    const set = [1,2,3].includes(Number(group.weaponSet)) ? 'Set ' + group.weaponSet : 'Shared';
    const signature = JSON.stringify([skill, set]);
    const ordinal = (counts.get(signature) ?? 0) + 1;
    counts.set(signature, ordinal);
    map.set(signature + ':' + ordinal, {label:set + ' · Group ' + ordinal,item:group});
  }
  return map;
}
function diff(current: ReturnType<typeof equipped>, proposed: ReturnType<typeof equipped>): Row[] {
  return [...new Set([...proposed.keys(), ...current.keys()])].map(key => {
    const before = current.get(key), after = proposed.get(key);
    return { key, label: (after ?? before)!.label, before:before?.item, after:after?.item, change:change(before?.item, after?.item) };
  });
}
function allocations(build: Build) {
  const tree = isRecord(build.tree) ? build.tree : {};
  return { tree, ids: new Set(Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds.filter((id): id is string => typeof id === 'string') : []) };
}
export function importReview(current: Build, candidate: Build, report?: MappingReport) {
  const beforeTree = allocations(current), afterTree = allocations(candidate);
  const added = [...afterTree.ids].filter(id => !beforeTree.ids.has(id));
  const removed = [...beforeTree.ids].filter(id => !afterTree.ids.has(id));
  const shared = [...afterTree.ids].filter(id => beforeTree.ids.has(id));
  const treeFields = ['nodeWeaponSets','attributeSelections','masterySelections','variantSelections','passivePointBudget','ascendancyPointBudget','weaponSetPointBudgets','pointBudgetProvenance','savedStates'];
  const changedTreeFields = treeFields.filter(field => stable(beforeTree.tree[field]) !== stable(afterTree.tree[field]));
  const concerns = report?.issues.filter(issue => issue.status === 'unsupported' || issue.status === 'invalid') ?? [];
  const preserved = report?.issues.filter(issue => issue.status === 'preserved') ?? [];
  const impactful = concerns.filter(mappingIssueAffectsCalculation);
  const counts = Object.entries(report?.counts ?? {}).map(([domain,count]) => ({domain,...count}));
  return {
    gear: diff(equipped(current),equipped(candidate)),
    skills: diff(groups(current),groups(candidate)),
    tree: { before:beforeTree.ids.size, after:afterTree.ids.size, added, removed, shared, changedFields:changedTreeFields, provenance:afterTree.tree.pointBudgetProvenance },
    concerns, preserved, impactful, counts,
    unknown: Object.keys(candidate).filter(key => !known.has(key)).sort(),
    sourceOnly: sourceOnly.filter(key => candidate[key] !== undefined),
  };
}
export function summarize(rows: Row[]) {
  return { before:rows.filter(row => row.before).length, after:rows.filter(row => row.after).length,
    added:rows.filter(row => row.change === 'added').length, removed:rows.filter(row => row.change === 'removed').length,
    changed:rows.filter(row => row.change === 'changed').length };
}
export function issueLabel(issue: MappingIssue) {
  return issue.status === 'invalid' ? 'Invalid source' : issue.status === 'unsupported' ? 'Unsupported' : issue.status === 'preserved' ? 'Retained source' : 'Mapped';
}
