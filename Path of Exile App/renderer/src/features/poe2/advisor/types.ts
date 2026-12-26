import type { Build } from '../platform';
import type { SkillDefinition, SkillStatSet } from '../skills-types';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { SkillRecord } from '../theory-data';
import type { Phase33EvaluationContext } from '../support-combat-context';
import type { ConceptEvidence } from './concept-sources.ts';
import type { Constraints, SupportGoal } from './support-context.ts';

export type Goal = 'damage' | 'clear' | 'speed' | 'resource' | 'control' | 'defence';
export type DamageType = 'Physical' | 'Fire' | 'Cold' | 'Lightning' | 'Chaos';
export type Encounter = { penalty: number; enemy: number; accuracy?: number; evasion?: number; distanceMeters?: number } & Phase33EvaluationContext;
export type Profile = {
  skill: SkillRecord; group: SkillGroupSave; draft: Build;
  definition?: SkillDefinition; statSet?: SkillStatSet;
  types: ReadonlySet<string>;
  /** Damage components actually evidenced by the chosen part and weapon. Never infer from tags. */
  components: ReadonlySet<DamageType>;
  /** Hit components before global conversion/gain. Extra damage cannot feed its own stage. */
  gainInputs?: ReadonlySet<DamageType>;
  /** Permissions are not inflicted states. Only validated source effects enter this set. */
  permissions?: ReadonlySet<string>;
  attack: boolean; spell: boolean; hit: boolean; dot: boolean; minion: boolean;
  /** Whether a normal player action can be established. */
  manual: boolean;
  /** Hard conflicts vs unresolved context, both affect the recommendation label. */
  blocked: string[]; unknown: string[];
};
export type Candidate = {
  profile: Profile; support: SkillRecord; linked: SkillRecord[];
  /** Normalized text from the exact source stat set and chosen level. */
  lines: string[]; costMultiplier?: number; encounter: Encounter;
};
export type Fact = {
  goal: Goal;
  /** Exact normalized source line, or Cost multiplier N% */
  line: string;
  /** Why this applies in this exact setup. */
  why: string;
  /** A missing prerequisite makes this a conditional lead only. */
  condition?: string;
};
export type Finding = {
  benefits: Fact[];
  /** Warnings describe costs or drawbacks even on rejected suggestions. */
  tradeoffs: string[];
  blocked: string[];
};
export type LinkCheck = {
  state: 'eligible' | 'ineligible' | 'unverified';
  reasons: string[];
  /** Exact proposed group with support metadata, ready for dry-run only. */
  next?: SkillGroupSave;
};

/** Exact concept intent and assigned source evidence shared by Advisor and sequences. */
export type AdvisorConceptContext = {
  goal?: SupportGoal;
  pieces?: ConceptEvidence[];
  constraints?: Constraints;
};
