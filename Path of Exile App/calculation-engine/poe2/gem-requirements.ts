import type { Poe2Attribute } from './model.ts';

const attributes = ['strength', 'dexterity', 'intelligence'] as const;
type AttributeRequirements = Record<Poe2Attribute, number>;

export interface Poe2GemRequirementEvidence {
  readonly selectedSkillId: string;
  /** The actual source of this skill, established by the caller's source resolver. */
  readonly source?: {
    readonly id: string;
    readonly skillId: string;
    readonly kind: 'socketed-gem' | 'equipment-grant' | 'passive-grant';
  };
  readonly requiredLevel?: number;
  readonly weights?: Partial<Record<Poe2Attribute, number>>;
  readonly support?: boolean;
}

export interface Poe2EquipmentGrantEvidence {
  readonly itemId: string;
  readonly baseId: string;
  readonly active: boolean;
  /** Exact base record from the pinned item catalogue. */
  readonly base?: { readonly id: string; readonly skillsGranted?: readonly string[] | null };
  readonly gemId: string;
  readonly gemGrantIds: readonly string[];
  readonly selectedSkillId: string;
}

/** Match the equipped base's explicit grant to the selected skill definition. */
export function resolvePoe2EquipmentGrant(evidence: Poe2EquipmentGrantEvidence):
  Poe2GemRequirementEvidence['source'] {
  if (!evidence.active || !evidence.itemId || !evidence.baseId ||
      evidence.base?.id !== evidence.baseId ||
      !evidence.base.skillsGranted?.includes(evidence.gemId) ||
      !evidence.selectedSkillId || !evidence.gemGrantIds.includes(evidence.selectedSkillId)) return undefined;
  return { id: evidence.itemId, skillId: evidence.selectedSkillId, kind: 'equipment-grant' };
}

/** Resolve gem requirements only after identifying the selected skill's source. */
export function resolvePoe2GemRequirements(evidence: Poe2GemRequirementEvidence): {
  requiredLevel?: number;
  requiredAttributes?: AttributeRequirements;
  requirementsKnown: boolean;
} {
  const source = evidence.source;
  if (!source?.id || !evidence.selectedSkillId || source.skillId !== evidence.selectedSkillId) {
    return { requirementsKnown: false };
  }
  // Granted skills have no socketed gem requirements. Their equipment/passive
  // requirements must still be evaluated independently by the source resolver.
  if (source.kind === 'equipment-grant' || source.kind === 'passive-grant') {
    return { requirementsKnown: true };
  }
  const level = evidence.requiredLevel;
  if (source.kind !== 'socketed-gem' || level === undefined || !Number.isInteger(level) || level < 0) {
    return { requirementsKnown: false };
  }
  const result = {} as AttributeRequirements;
  for (const attribute of attributes) {
    const weight = evidence.weights?.[attribute];
    if (!evidence.support && (weight === undefined || !Number.isFinite(weight) || weight < 0 || weight > 100)) {
      return { requiredLevel: level, requirementsKnown: false };
    }
    const raw = evidence.support || !weight ? 0 : Math.floor(
      (5 + (level - 3) * 1.7) * (weight / 100) ** 0.9 + 0.5,
    ) + 4;
    result[attribute] = raw < 8 ? 0 : raw;
  }
  return { requiredLevel: level, requiredAttributes: result, requirementsKnown: true };
}
