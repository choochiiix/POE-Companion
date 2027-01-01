import { useSyncExternalStore } from 'react';
import { useLab } from '../intelligence/lab';
import { useItemVault } from '../item-vault/provider';
import { useProtection } from '../discovery/InteractionChecks';
import { EQUIPMENT_SLOTS, isRecord, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { poe2SnapshotVersion, validateEquipmentItem } from '../platform';
import { useGoals, validateGoals, type Goals } from './goals';
import { decisionPlanContextIsStale } from './plan-model';
import type { Encounter } from './compare';

export type DecisionPlan = {
  buildId: string; name: string; slot: Poe2EquipmentSlot; item: Poe2ItemRecord;
  goals: Goals; rolls: Goals; baseId: string; itemLevel: number; snapshot: string;
  set: number; encounter: Encounter; protectInteractions?: boolean; vaultId?: string; vaultRevision?: number;
};
export const planPrefix = 'poe-companion.poe2.item-plan.v1:';
const listeners = new Set<() => void>();
const session = new Map<string, { plan: DecisionPlan; baseline: string; temporary: boolean }>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  function refresh(event: StorageEvent) {
    if (event.key === null) session.clear();
    else if (event.key.startsWith(planPrefix)) session.delete(event.key.slice(planPrefix.length));
    else return;
    listener();
  }
  window.addEventListener('storage', refresh);
  return () => { listeners.delete(listener); window.removeEventListener('storage', refresh); };
}
export function validatePlan(raw: unknown, id: string): DecisionPlan {
  if (!isRecord(raw) || raw.buildId !== id || raw.snapshot !== poe2SnapshotVersion ||
      typeof raw.name !== 'string' || !isRecord(raw.item) || !isRecord(raw.encounter) ||
      !Number.isFinite(raw.encounter.penalty) || !Number.isFinite(raw.encounter.enemy) ||
      !EQUIPMENT_SLOTS.some(s => s.key === raw.slot) || ![1, 2, 3].some(set => raw.set === set) ||
      typeof raw.baseId !== 'string' || raw.item.baseId !== raw.baseId ||
      !Number.isSafeInteger(raw.itemLevel) || raw.item.itemLevel !== raw.itemLevel ||
      (raw.protectInteractions !== undefined && typeof raw.protectInteractions !== 'boolean') ||
      (raw.vaultId !== undefined && (typeof raw.vaultId !== 'string' || !Number.isSafeInteger(raw.vaultRevision))))
    throw Error('This item plan needs a new comparison.');
  validateEquipmentItem(raw.item);
  return { ...raw, goals: validateGoals(raw.goals), rolls: validateGoals(raw.rolls) } as DecisionPlan;
}
function read(id: string) {
  if (!session.has(id)) {
    try {
      const raw = localStorage.getItem(planPrefix + id);
      if (raw && raw.length <= 1_048_576)
        session.set(id, { plan: validatePlan(JSON.parse(raw), id), baseline: '', temporary: false });
    } catch { return null; }
  }
  return session.get(id) ?? null;
}
export function pinPlan(plan: DecisionPlan, build: Record<string, unknown>) {
  const checked = validatePlan(structuredClone(plan), plan.buildId);
  const raw = JSON.stringify(checked);
  if (raw.length > 1_048_576) throw Error('The item plan exceeds 1 MiB.');
  let temporary = false;
  try { localStorage.setItem(planPrefix + plan.buildId, raw); }
  catch { temporary = true; }
  // The exact build revision stays in memory. Reopening a saved plan requires a fresh check.
  session.set(plan.buildId, { plan: checked, baseline: JSON.stringify(build), temporary });
  listeners.forEach(listener => listener());
  return temporary;
}
export function useDecisionPlan() {
  const lab = useLab();
  const vault = useItemVault();
  const { goals } = useGoals(lab.id);
  const { protectedNow } = useProtection(lab.id);
  const selected = useSyncExternalStore(subscribe, () => read(lab.id));
  if (!selected) return null;
  const { plan, baseline, temporary } = selected;
  const stale = decisionPlanContextIsStale(plan, baseline, lab.build, lab.encounter, goals, protectedNow) ||
    (!!plan.vaultId && (vault.status === 'conflict' ||
      !vault.entries.some(e => e.id === plan.vaultId && e.updatedAt === plan.vaultRevision)));
  return { ...plan, stale, temporary };
}
