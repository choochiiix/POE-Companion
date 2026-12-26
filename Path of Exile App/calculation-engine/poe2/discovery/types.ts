/** A source identity never implies that its effect is active. */
export type Kind =
  | 'unique'
  | 'base'
  | 'affix'
  | 'skill'
  | 'support'
  | 'passive'
  | 'class'
  | 'ascendancy'
  | 'augment'
  | 'term'
  | 'grant';
export type Clause = {
  id: string;
  text: string;
  refs: string[];
  stats: Record<string, number>;
  statIds: string[];
  ranges?: [number, number][];
  definition?: string;
  part?: string;
  level?: number;
  quality?: string;
  original?: string;
  noise?: boolean;
  cooldownMs?: number;
  storedUses?: number;
  grantedGem?: string;
  grantMapping?: 'structured' | 'reviewed';
};
export type Entity = {
  id: string;
  rawId: string;
  kind: Kind;
  name: string;
  artifact: string;
  revision: string;
  clauses: Clause[];
  variant?: string;
  family?: string;
  slot?: string;
  weapon?: string;
  weapons?: string[];
  types?: string[];
  tags?: string[];
  manual?: boolean;
  selectable?: boolean;
  level?: number;
  dropLevel?: number;
  availability?: string;
  requirements?: Record<string, number>;
  ascendancy?: string;
  className?: string;
  choice?: string;
  icon?: string;
  grants?: string[];
  issues?: string[];
  acquisition?: 'craftable' | 'equipment' | 'unverified';
  primaryDefinition?: string;
  baseStats?: Record<string, number>;
  sourceTags?: string[];
  socketClass?: string;
  instillation?: {
    id: string;
    emotions: string[];
    currencyIds: string[];
    clauses: string[];
    refs: string[];
  };
  affixType?: string;
  spawnWeights?: { tag: string; weight: number }[];
  modPoolLinks?: {
    id: string;
    requiredItemLevel: number | null;
    family: string;
    affixType: string;
  }[];
  definitions?: {
    id: string;
    types: string[];
    manual?: boolean;
    weapons: string[];
    levels: {
      part: string;
      level: number;
      requiredLevel?: number;
      spirit?: number;
      mana?: number;
      cooldownMs?: number;
      storedUses?: number;
    }[];
  }[];
  allowedSlots?: string[];
  incompatible?: string[];
  rarity?: string;
  links?: string[];
  free?: boolean;
  support?: { allowed?: string[]; excluded?: string[]; added?: string[]; multiplier?: number };
};
export type Sources = {
  catalog?: unknown;
  skills?: unknown;
  theory?: unknown;
  tree?: unknown;
  augments?: unknown;
  character?: unknown;
};
export type Catalog = {
  entities: Entity[];
  revision: string;
  issues: string[];
  manifest: Record<string, string>;
};
export type Family =
  | 'conversion'
  | 'ailment'
  | 'scaling'
  | 'trigger'
  | 'delivery'
  | 'defence'
  | 'resource'
  | 'recovery'
  | 'drawback'
  | 'payoff'
  | 'grant'
  | 'control';
export type Effect =
  | 'adds'
  | 'converts'
  | 'gains'
  | 'scales'
  | 'enables'
  | 'contributes'
  | 'inflicts'
  | 'triggers'
  | 'grants'
  | 'generates'
  | 'consumes'
  | 'requires'
  | 'prevents'
  | 'mitigates'
  | 'repeats'
  | 'rewards'
  | 'modifies'
  | 'overrides';
export type Scope = {
  actor?: string;
  target?: string;
  owner?: string;
  event?: string;
  stage?: string;
  damage?: string;
  source?: string;
  skill?: string;
  definition?: string;
  part?: string;
  hand?: string;
  set?: number;
  slot?: string;
  encounter?: string;
  window?: string;
  supported?: boolean;
  local?: boolean;
};
export type RuleSpec = {
  family: Family;
  effect: Effect;
  gives: string;
  needs?: string[];
  any?: string[];
  forbids?: string[];
  count?: { facts: string[]; min: number };
  threshold?: { key: string; min: number };
  scope?: Scope;
  /** Contextual answers are useful only when their source problem is present or explicitly requested. */
  answers?: string[];
  summary: string;
  gaps?: string[];
  costs?: string[];
  mapping?: 'structured' | 'reviewed' | 'partial';
  reason?: string;
  priority?: number;
  /** Fraction converted out of a component at this stage, in percent. */
  conversion?: number;
  /** Bind a keyword effect to a particular hit producer, including grant and part. */
  origin?: string;
  /** Some joined rules use a keyword owned by a different source. */
  clauseOwner?: string;
  /** Exact positive clauses for a single stat set, indexed once for discovery. */
  levels?: Clause[];
};
export type Rule = RuleSpec & { id: string; entity: string; clause: Clause };
export type Emit = (clause: Clause, spec: RuleSpec) => void;
export type Mapper = (entity: Entity, emit: Emit) => void;
/** Access paths are not combat modifiers. Keep them out of damage and passive routing. */
export type InstillationPath = {
  passive: Entity;
  recipe: Rule;
  installed: Rule[];
  currencyIds: [string, string, string];
};
export type InstillationAccess = {
  byRecipe: Map<string, InstillationPath>;
  byPassive: Map<string, InstillationPath>;
  byCurrency: Map<string, InstillationPath[]>;
};
export type Index = Catalog & {
  instillations?: InstillationAccess;
  byId: Map<string, Entity>;
  rules: Rule[];
  byEntity: Map<string, Rule[]>;
  producers: Map<string, Rule[]>;
  consumers: Map<string, Rule[]>;
  conflicts: Map<string, Rule[]>;
  bySource: Map<string, Rule[]>;
  byScope: Map<string, Rule[]>;
  validate?: (pieces: Entity[], query: Query) => Validation;
};
export type Validation = {
  conflicts: string[];
  gaps: string[];
  costs: string[];
  placements?: Record<string, string>;
};
export type Mode =
  | 'forward'
  | 'backward'
  | 'connect'
  | 'missing'
  | 'solve'
  | 'scaling'
  | 'trigger'
  | 'remove';
export type Intent = 'Discover' | 'Complete' | 'Solve' | 'Experiment' | 'Budget' | 'Optimize';
/** One actor, one target, one overlapping event window, in one weapon set.
 * Unqualified facts supplied by a caller describe this same event only. */
export type EventIdentity = {
  actorId?: string;
  targetId?: string;
  windowId?: string;
  eventId?: string;
  set?: number;
};
export type Observation = EventIdentity & { fact: string };
/** Canonical, checked occupants of one equipped item in the selected weapon
 * set. A topology change consumes the augment and leaves no occupant. */
export type SocketHost = {
  host: string;
  slot: string;
  set: number;
  capacity: number;
  occupants: { id: string; position: number; targets: string[] }[];
  transformedBy?: string;
};
export type Query = {
  socketHosts?: SocketHost[];
  event?: EventIdentity;
  observations?: Observation[];
  seeds: string[];
  mode?: Mode;
  intent?: Intent;
  goal?: string;
  exclude?: string[];
  assume?: string[];
  facts?: string[];
  forbid?: string[];
  values?: Record<string, number>;
  active?: string[];
  locked?: string[];
  openSlots?: string[];
  className?: string;
  ascendancy?: string;
  level?: number;
  points?: number;
  sockets?: number;
  set?: number;
  encounter?: string;
  maxPieces?: number;
  limit?: number;
  budget?: number;
  skill?: string;
  part?: string;
  clause?: string;
  remove?: string;
  preferWeapon?: boolean;
  definition?: string;
  disabled?: string[];
  skillLevel?: number;
  role?: string;
  payload?: string;
  singleType?: boolean;
  ascPoints?: number;
  augmentSockets?: number;
  fixedSlots?: Record<string, string>;
  /** Bound the frontier independently of machine speed. */
  beam?: number;
};
export type Step = {
  rule: Rule;
  missing: string[];
  state: 'established' | 'conditional' | 'assumed';
  parents: string[];
};
export type Concept = {
  id: string;
  headline: string;
  pieces: string[];
  steps: Step[];
  facts: string[];
  missing: string[];
  conflicts: string[];
  costs: string[];
  gaps: string[];
  /** Unsettled source or loadout checks, separate from caveats about the effect. */
  setupGaps?: string[];
  score: Record<string, number>;
  rank: number;
  family: Family;
  target: string;
  alternatives: string[];
  lost?: string[];
  redundant?: string[];
  surviving?: string[];
  consequences?: Step[];
  /** Conditional downstream changes are reported separately from established facts. */
  lostPossible?: string[];
  newMissing?: string[];
  newLimits?: string[];
};
export type Report = {
  results: Concept[];
  rejected: Concept[];
  visited: number;
  cuts: Record<string, number>;
  truncated: boolean;
  issues: string[];
};
