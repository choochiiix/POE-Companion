import type { useLab } from '../intelligence/lab';
import type { EncounterPreset } from '../intelligence/encounter-presets';
import { normalizeSupportCombatContext } from '../support-combat-context.ts';

export type Encounter = ReturnType<typeof useLab>['encounter'];
export type EncounterDraft = Omit<Encounter, 'penalty' | 'enemy' | 'accuracy' | 'evasion' | 'distanceMeters'> & {
  penalty: string;
  enemy: string;
  accuracy: string;
  evasion: string;
  distanceMeters: string;
};

export function toDraft(encounter: Encounter): EncounterDraft {
  return {
    ...encounter,
    penalty: String(encounter.penalty),
    enemy: String(encounter.enemy),
    accuracy: encounter.accuracy === undefined ? '' : String(encounter.accuracy),
    evasion: encounter.evasion === undefined ? '' : String(encounter.evasion),
    distanceMeters: encounter.distanceMeters === undefined ? '' : String(encounter.distanceMeters),
  };
}

function range(value: string, minimum: number, maximum: number, optional = false) {
  if (!value.trim()) return optional ? undefined : null;
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
}

export function parseDraft(draft: EncounterDraft): Encounter | null {
  const penalty = range(draft.penalty, -200, 0);
  const enemy = range(draft.enemy, -100, 100);
  const accuracy = range(draft.accuracy, 0, 1e9, true);
  const evasion = range(draft.evasion, 0, 1e9, true);
  const distanceMeters = range(draft.distanceMeters, 0, 1000, true);
  if (typeof penalty !== 'number' || typeof enemy !== 'number' || accuracy === null || evasion === null || distanceMeters === null) return null;
  const supportCombat = draft.supportCombat === undefined ? undefined : normalizeSupportCombatContext(draft.supportCombat);
  return {
    ...draft, penalty, enemy, accuracy, evasion, distanceMeters, supportCombat,
  };
}

export function presetDraft(draft: EncounterDraft, preset: EncounterPreset): EncounterDraft {
  return {
    ...draft,
    penalty: String(preset.penalty), enemy: String(preset.enemy),
    targetInCullingRange: preset.targetInCullingRange,
    noOtherTargets: preset.noOtherTargets,
    supportCombat: preset.supportCombat,
  };
}

export function signature(encounter: Encounter) {
  const draft = toDraft(encounter);
  return JSON.stringify([
    draft.penalty, draft.enemy, draft.accuracy, draft.evasion, draft.distanceMeters,
    draft.targetInCullingRange, draft.noOtherTargets,
    Object.entries(normalizeSupportCombatContext(draft.supportCombat)).sort(([a], [b]) => a.localeCompare(b)),
  ]);
}
