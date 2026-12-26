import { activeProfile } from '../advisor/profile.ts';
import { grantOptions } from '../canvas/materialize-model.ts';
import { getEquippedItem, itemStableId } from '../character-model.ts';
import { supportCompatibility } from '../skills-model.ts';
import { indexTree, ascendancyId, validateTreeSnapshot } from '../tree-model.ts';
import { activeRoots } from './passive-route.ts';
import { validateBuild, type Build } from '../platform.ts';
import type { Poe2ReferenceData, SkillRecord, TreeNode } from '../theory-data.ts';
import type { Poe2TreeData, TreeSnapshot } from '../tree-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import { fireSpellMaximumEnergy } from '../../../../../calculation-engine/poe2/discovery/triggers.ts';

export type TriggerWeaponSet = 1 | 2 | 3;
export type TriggerGrantOwner =
  | { kind: 'tree-node'; id: string }
  | { kind: 'item'; id: string; variantId?: string };

export type ExactTriggerSkill = {
  skillId: string;
  definitionId: string;
  statSetId: string;
  part: number;
  level: number;
  quality: number;
};

export type TriggerPlanInput = {
  build: Build;
  data: Poe2ReferenceData;
  weaponSet: TriggerWeaponSet;
  driverGroupId: string;
  triggerSource: ExactTriggerSkill & {
    /** Existing group identity when the meta skill is already represented in the build. */
    groupId?: string;
    /** Required when the trigger skill is granted but has no saved skill group. */
    grantOwner?: TriggerGrantOwner;
  };
  payload: ExactTriggerSkill;
  /** Number of explicitly available sockets in the trigger host. */
  availableSockets: number;
};

export type IsolatedTriggerPlan = {
  kind: 'isolated-trigger-plan';
  schemaVersion: 1;
  weaponSet: TriggerWeaponSet;
  driver: { groupId: string; skillId: string; name: string };
  triggerSource: ExactTriggerSkill & {
    groupId?: string;
    name: string;
    grantOwner?: TriggerGrantOwner & { name: string };
  };
  payload: ExactTriggerSkill & { name: string; socketsUsed: 1; availableSockets: number };
  energyThreshold?: { value: number; unit: 'Energy'; source: string };
  prerequisites: string[];
  conditions: string[];
  costs: string[];
  sourceRevision: string;
};

export type TriggerPlanResult = {
  canStage: boolean;
  complete: boolean;
  /** A validated copy of the already-staged build. No trigger or payload field is added to it. */
  stagedBuild?: Build;
  /** Session-only trigger configuration. It is not a Build or save-format extension. */
  sidecar?: IsolatedTriggerPlan;
  blockers: string[];
  prerequisites: string[];
  conditions: string[];
  costs: string[];
};

const equipmentSlots = [
  'helmet',
  'body-armour',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring-one',
  'ring-two',
  'main-hand',
  'off-hand',
] as const;
const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
const treeNodes = (data: Poe2ReferenceData['tree']): TreeNode[] => {
  const nodes = data?.nodes;
  if (Array.isArray(nodes)) return nodes.filter((node) => typeof node?.id === 'string');
  if (nodes && typeof nodes === 'object')
    return Object.entries(nodes).map(([id, node]) => ({ ...node, id }));
  return [];
};

function exactSkill(
  data: Poe2ReferenceData,
  selection: ExactTriggerSkill,
  role: 'trigger' | 'payload',
) {
  const skill = data.skills?.gems?.find((row) => row.id === selection.skillId);
  if (!skill || skill.kind !== 'active' || !skill.selectable)
    return {
      error: `The selected ${role} gem is missing or unavailable in the pinned skill data.`,
    };
  const definition = skill.skillDefinitions.find((row) => row.id === selection.definitionId);
  const part = definition?.statSets.findIndex((row) => row.id === selection.statSetId) ?? -1;
  const statSet = part >= 0 ? definition!.statSets[part] : undefined;
  if (!definition || !statSet || selection.part !== part + 1)
    return { error: `Choose the exact pinned definition, stat set, and part for the ${role} gem.` };
  if (
    !Number.isInteger(selection.level) ||
    !statSet.levels.some((row) => row.level === selection.level)
  ) {
    return { error: `Choose a level present in the exact ${role} stat set.` };
  }
  if (
    !Number.isInteger(selection.quality) ||
    selection.quality < 0 ||
    selection.quality > skill.maxQuality
  ) {
    return { error: `Choose a quality from 0% through ${skill.maxQuality}% for the ${role} gem.` };
  }
  return { skill, definition, statSet };
}

function groupById(build: Build, groupId: string) {
  const rows = rawSkillGroups(build).filter((row) => row.groupId === groupId);
  return rows.length === 1 ? rows[0] : undefined;
}

function rawSkillGroups(build: Build): Record<string, unknown>[] {
  return (Array.isArray(build.poe2Skills) ? build.poe2Skills : [])
    .map(asRecord)
    .filter((row): row is Record<string, unknown> => !!row);
}

function ownerName(
  owner: TriggerGrantOwner,
  build: Build,
  data: Poe2ReferenceData,
  set: TriggerWeaponSet,
  skillId: string,
) {
  if (owner.kind === 'tree-node') {
    const node = treeNodes(data.tree).find((row) => row.id === owner.id);
    if (!node || !node.stats?.some((text) => /grants skill:.*fire spell on hit/i.test(text))) {
      return {
        error: 'The proposed tree node does not contain the pinned Fire Spell on Hit grant.',
      };
    }
    const rawTree = asRecord(build.tree);
    const className = typeof build.className === 'string' ? build.className : '';
    const ascendancy = typeof build.ascendancy === 'string' ? build.ascendancy : '';
    const savedStates = asRecord(rawTree?.savedStates);
    const state = asRecord(savedStates?.[`${className}|${ascendancy}`]) ?? rawTree;
    const allocated = Array.isArray(state?.allocatedNodeIds) ? state.allocatedNodeIds : [];
    if (!allocated.includes(owner.id))
      return { error: `${node.name} is not allocated in the selected build tree.` };
    if (
      (node.className && node.className !== className) ||
      (node.ascendancyName && node.ascendancyName !== ascendancy)
    ) {
      return { error: `${node.name} belongs to a different class or ascendancy.` };
    }
    const tree = data.tree as unknown as Poe2TreeData | undefined;
    const cls = tree?.classes?.find((row) => row.name === className);
    if (!tree?.nodes || !cls || !className || !ascendancy)
      return {
        error:
          'The grant node route cannot be verified without pinned class and ascendancy identity.',
      };
    const snapshot = {
      className,
      ascendancy,
      allocatedNodeIds: allocated.filter((id): id is string => typeof id === 'string'),
      nodeWeaponSets: asRecord(state?.nodeWeaponSets) ?? {},
      attributeSelections: asRecord(state?.attributeSelections) ?? {},
      variantSelections: asRecord(state?.variantSelections) ?? {},
      masterySelections: asRecord(state?.masterySelections) ?? {},
      passivePointBudget:
        typeof state?.passivePointBudget === 'number' ? state.passivePointBudget : -1,
      ascendancyPointBudget:
        typeof state?.ascendancyPointBudget === 'number' ? state.ascendancyPointBudget : -1,
      weaponSetPointBudgets: asRecord(state?.weaponSetPointBudgets) ?? {},
      pointBudgetProvenance: state?.pointBudgetProvenance,
    } as unknown as TreeSnapshot;
    if (
      snapshot.passivePointBudget < 0 ||
      snapshot.ascendancyPointBudget < 0 ||
      !snapshot.weaponSetPointBudgets ||
      (snapshot.pointBudgetProvenance !== 'verified' && snapshot.pointBudgetProvenance !== 'manual')
    ) {
      return {
        error:
          'The grant node is present, but this tree snapshot lacks verified or manual point-budget evidence.',
      };
    }
    const indexed = indexTree(tree, className, undefined, ascendancy);
    const roots = activeRoots(tree, indexed, snapshot);
    const structural = validateTreeSnapshot(
      snapshot,
      indexed,
      roots,
      cls.treeIndex,
      ascendancyId(tree, className, ascendancy),
    );
    if (structural.length)
      return { error: `The grant node tree is not structurally valid: ${structural[0]}` };
    return { name: node.name };
  }

  const sources = [...(data.catalog?.uniques ?? []), ...(data.catalog?.bases ?? [])].filter(
    (item) => item.id === owner.id && (!owner.variantId || item.variantId === owner.variantId),
  );
  if (sources.length !== 1)
    return {
      error: sources.length
        ? 'Choose the exact equipment grant-owner variant from the pinned item catalog.'
        : 'The equipment grant owner is missing from the pinned item catalog.',
    };
  const sourceItem = sources[0]!;
  const grantedIds = [
    sourceItem.grantedSkillId,
    sourceItem.grantedGemId,
    sourceItem.grantsSkillId,
  ].filter((id): id is string => typeof id === 'string');
  if (!grantedIds.includes(skillId))
    return { error: 'The pinned item record does not structurally identify this granted skill.' };
  const equipped = equipmentSlots.some((slot) => {
    const instance = getEquippedItem(build, slot, set);
    return (
      itemStableId(instance) === sourceItem.id &&
      (!owner.variantId || instance?.variantId === owner.variantId)
    );
  });
  return equipped
    ? { name: sourceItem.name }
    : { error: `${sourceItem.name} is not equipped in weapon set ${set}.` };
}

function sourceRevision(data: Poe2ReferenceData) {
  const items = asRecord(data.catalog?.source);
  const tree = data.tree?.sourceCommit ?? data.tree?.snapshotVersion ?? data.tree?.sourceVersion;
  return [
    'Skills · ' +
      (data.skills?.snapshotVersion ?? data.skills?.sourceVersion ?? 'unknown revision'),
    'Tree · ' + (tree ?? 'unknown revision'),
    'Items · ' +
      (items?.revision ??
        data.catalog?.snapshotVersion ??
        data.catalog?.sourceVersion ??
        'unknown revision'),
  ].join(' / ');
}

/** Build a safe, session-only trigger plan from an already validated delivery build. */
export function buildTriggerPlan(input: TriggerPlanInput): TriggerPlanResult {
  const blockers: string[] = [];
  let stagedBuild: Build | undefined;
  try {
    stagedBuild = validateBuild(input.build);
  } catch (error) {
    blockers.push(
      error instanceof Error
        ? `The staged build is invalid: ${error.message}`
        : 'The staged build is invalid.',
    );
  }
  const noPlan = (): TriggerPlanResult => ({
    canStage: false,
    complete: false,
    blockers: [...new Set(blockers)],
    prerequisites: [],
    conditions: [],
    costs: [],
    ...(stagedBuild ? { stagedBuild } : {}),
  });
  if (!stagedBuild) return noPlan();

  const driverGroup = groupById(stagedBuild, input.driverGroupId);
  if (!driverGroup)
    blockers.push('Choose one exact saved delivery skill group for this trigger plan.');
  else if ((driverGroup.weaponSet ?? 1) !== input.weaponSet)
    blockers.push('The delivery skill group belongs to a different weapon set.');
  else if (driverGroup.enabled === false)
    blockers.push(
      'The delivery skill group is disabled. Enable it before staging this trigger plan.',
    );
  const driverSkill =
    driverGroup && input.data.skills?.gems?.find((row) => row.id === driverGroup.skillId);
  let driverProfile: ReturnType<typeof activeProfile> | undefined;
  if (driverGroup && driverSkill?.kind === 'active' && driverSkill.selectable) {
    driverProfile = activeProfile(
      driverSkill,
      driverGroup as unknown as SkillGroupSave,
      stagedBuild,
    );
    blockers.push(...driverProfile.blocked.map((reason) => `Delivery skill · ${reason}`));
    if (
      !driverProfile.manual ||
      !driverProfile.attack ||
      !driverProfile.hit ||
      !driverProfile.types.has('Melee')
    ) {
      blockers.push('The exact delivery part must be an enabled, manually used melee Attack Hit.');
    }
  } else if (driverGroup)
    blockers.push('The delivery group does not resolve to a selectable active gem.');

  const source = exactSkill(input.data, input.triggerSource, 'trigger');
  if ('error' in source) blockers.push(source.error ?? 'The exact trigger source is unresolved.');
  else {
    const types = new Set(source.definition.types);
    if (
      !types.has('Meta') ||
      !types.has('Persistent') ||
      !types.has('TriggersOtherSkill') ||
      source.definition.manuallyCasted !== false
    ) {
      blockers.push(
        'The selected trigger definition is not a pinned, non-self-used persistent meta trigger.',
      );
    }
    const sourceText = [
      source.skill.description,
      source.definition.description,
      ...(source.statSet.staticLines?.map((row) => row.text) ?? []),
    ].join(' ');
    if (
      !/triggers socketed fire spells/i.test(sourceText) ||
      !/can only socket fire spells/i.test(sourceText)
    ) {
      blockers.push(
        'The exact trigger source does not establish socketed Fire spell behavior in the pinned data.',
      );
    }
    if (input.triggerSource.groupId) {
      const row = groupById(stagedBuild, input.triggerSource.groupId);
      if (!row) blockers.push('The exact trigger source group is stale or missing.');
      else if (row.skillId !== source.skill.id || (row.weaponSet ?? 1) !== input.weaponSet)
        blockers.push('The trigger source group has a different skill identity or weapon set.');
      else if (row.enabled === false)
        blockers.push('The persistent trigger source group is disabled.');
      else if (
        row.skillDefinitionId !== source.definition.id ||
        row.statSetId !== source.statSet.id ||
        row.skillPart !== input.triggerSource.part ||
        row.level !== input.triggerSource.level ||
        row.quality !== input.triggerSource.quality
      )
        blockers.push(
          'The saved trigger source differs from the explicitly selected grant, part, level, or quality.',
        );
      // The legacy field is not a Fire Spell on Hit socket contract. Ignore
      // unrelated stale IDs, but never duplicate this selected payload.
      if (
        row &&
        Array.isArray(row.socketedSkillIds) &&
        row.socketedSkillIds.includes(input.payload.skillId)
      ) {
        blockers.push(
          'The chosen payload already appears in the saved trigger group. Resolve that placement before staging another.',
        );
      }
    } else if (input.triggerSource.grantOwner) {
      const ownership = ownerName(
        input.triggerSource.grantOwner,
        stagedBuild,
        input.data,
        input.weaponSet,
        source.skill.id,
      );
      if (ownership.error) blockers.push(ownership.error);
    } else
      blockers.push(
        'The trigger source has neither an exact saved group nor a verified grant owner.',
      );
  }

  const payload = exactSkill(input.data, input.payload, 'payload');
  let payloadLevelUnverified = false;
  if ('error' in payload) blockers.push(payload.error ?? 'The exact payload is unresolved.');
  else {
    const types = new Set(payload.definition.types);
    if (
      !types.has('Fire') ||
      !types.has('Spell') ||
      !types.has('Triggerable') ||
      types.has('InbuiltTrigger') ||
      types.has('Triggered')
    ) {
      blockers.push(
        'The exact payload part must be a socketable Fire Spell without an inbuilt or already-triggered identity.',
      );
    }
    const meta = input.data.skills?.gems?.find((row) => row.id === input.triggerSource.skillId);
    if (meta) {
      // The meta skill is an active Spirit gem whose second source definition
      // carries the canonical support type rules for its socketed payload.
      const metaAsSupport = { ...meta, kind: 'support' as const };
      const compatibility = supportCompatibility(
        payload.skill,
        metaAsSupport,
        input.data.skills?.skillTypes ?? [],
      );
      if (compatibility.state === 'ineligible')
        blockers.push(`Payload link · ${compatibility.message}`);
      else if (
        compatibility.state === 'unverified' &&
        !(
          compatibility.message.includes('changes skill types') &&
          compatibility.evidence.includes('Triggered')
        )
      ) {
        blockers.push(`Payload link · ${compatibility.message}`);
      }
    }
    const existingGroups = rawSkillGroups(stagedBuild);
    const duplicateGroups = existingGroups.filter((group) => group.skillId === payload.skill.id);
    if (duplicateGroups.length)
      blockers.push(
        'The payload gem already appears as a self-used skill group. Remove it there before treating it as socketed.',
      );
    if (
      existingGroups.some(
        (group) =>
          Array.isArray(group.socketedSkillIds) &&
          group.socketedSkillIds.includes(payload.skill.id),
      )
    ) {
      blockers.push(
        'The payload already appears in saved socketed-skill data. Resolve that placement before staging another.',
      );
    }
    const levelRow = payload.statSet.levels.find((row) => row.level === input.payload.level);
    if (
      levelRow?.requiredLevel !== undefined &&
      typeof stagedBuild.level === 'number' &&
      levelRow.requiredLevel > stagedBuild.level
    ) {
      blockers.push(
        `The selected payload level requires character level ${levelRow.requiredLevel}.`,
      );
    } else if (levelRow?.requiredLevel !== undefined && typeof stagedBuild.level !== 'number') {
      payloadLevelUnverified = true;
    }
  }

  if (
    !Number.isInteger(input.availableSockets) ||
    input.availableSockets < 0 ||
    input.availableSockets > 5
  ) {
    blockers.push('Supply an explicit available trigger socket count from 0 through 5.');
  } else if (input.availableSockets < 1)
    blockers.push('No free trigger socket is available for the selected payload.');
  if (input.triggerSource.groupId === input.driverGroupId)
    blockers.push('The delivery and persistent trigger must remain separate skill groups.');
  if (blockers.length || 'error' in source || 'error' in payload || !driverGroup || !driverSkill)
    return noPlan();

  const prerequisites = [
    `${driverSkill.name} is the selected delivery group for weapon set ${input.weaponSet}.`,
    `${source.skill.name} is granted by ${input.triggerSource.groupId ? 'the saved trigger group' : input.triggerSource.grantOwner?.kind === 'tree-node' ? 'the allocated passive tree node' : 'the equipped source item'}.`,
    `${payload.skill.name} uses ${payload.definition.displayName || payload.definition.id}, part ${input.payload.part}, level ${input.payload.level}, and ${input.payload.quality}% quality.`,
  ];
  const conditions = [
    `${source.skill.name} must be active. Activation is not simulated by this trigger trial.`,
    'The delivery skill must hit with a Melee Attack. Each hit gains Energy according to enemy Power and the hit share of enemy Ailment Threshold.',
    'The trigger fires only after its maximum Energy threshold is reached. Hit cadence, enemy Power, ailment threshold contribution, and stored Energy are not calculated here.',
  ];
  if (payloadLevelUnverified)
    conditions.push(
      'The character level is missing, so the selected payload gem-level requirement cannot be verified.',
    );
  if (input.triggerSource.groupId === undefined)
    conditions.push(
      'The granted trigger has no saved skill group. This plan does not add one or record an activation state.',
    );
  const payloadLevel = payload.statSet.levels.find((row) => row.level === input.payload.level)!;
  const costs = Object.entries(payloadLevel.costs ?? {}).map(
    ([resource, amount]) =>
      `${payload.skill.name} source row · ${amount} ${resource} before trigger effects.`,
  );
  const supportDefinition = source.skill.skillDefinitions.find((row) => row.supportRules);
  const costless = supportDefinition?.statSets.some((set) =>
    set.staticLines?.some((line) => /supported skills cost nothing/i.test(line.text)),
  );
  if (costless)
    costs.push(
      `${payload.skill.name} trigger cost · 0 Mana according to the pinned “Supported Skills Cost nothing” source line.`,
    );
  else costs.push('Triggered payload cost is unresolved in the pinned source data.');

  let energyThreshold: IsolatedTriggerPlan['energyThreshold'];
  const heat =
    input.triggerSource.grantOwner?.kind === 'tree-node'
      ? treeNodes(input.data.tree).find((node) => node.id === input.triggerSource.grantOwner!.id)
      : undefined;
  const heatRecord = asRecord((heat as unknown as Record<string, unknown> | undefined)?.skill);
  const gemTabs = Array.isArray(heatRecord?.gemTabs)
    ? (heatRecord!.gemTabs as Array<Record<string, unknown>>)
    : [];
  const formulaText = gemTabs
    .flatMap((tab) =>
      Array.isArray(tab.pages) ? (tab.pages as Array<Record<string, unknown>>) : [],
    )
    .flatMap((page) =>
      Array.isArray(page.stats)
        ? page.stats.filter((text): text is string => typeof text === 'string')
        : [],
    )
    .find((text) =>
      /has (\d+) maximum energy per 0\.1 seconds of base cast time of socketed.*spell/i.test(text),
    );
  const castTimeMs =
    payload.definition.castTimeMs ??
    (payload.definition.calculation?.baseTime !== undefined
      ? payload.definition.calculation.baseTime * 1000
      : undefined);
  const maximumEnergy = fireSpellMaximumEnergy(formulaText, castTimeMs);
  if (maximumEnergy !== undefined) {
    energyThreshold = {
      value: maximumEnergy,
      unit: 'Energy',
      source: `${heat?.name ?? 'The selected grant'} · ${formulaText} · ${payload.skill.name} base cast time ${castTimeMs} ms.`,
    };
  } else
    conditions.push(
      'A numeric maximum Energy threshold is unavailable from the selected grant and exact payload base cast time.',
    );

  const ownership = input.triggerSource.grantOwner
    ? ownerName(
        input.triggerSource.grantOwner,
        stagedBuild,
        input.data,
        input.weaponSet,
        source.skill.id,
      )
    : undefined;
  const grantedOwner =
    input.triggerSource.grantOwner && ownership?.name
      ? ({ ...input.triggerSource.grantOwner, name: ownership.name } as TriggerGrantOwner & {
          name: string;
        })
      : undefined;
  const sidecar: IsolatedTriggerPlan = {
    kind: 'isolated-trigger-plan',
    schemaVersion: 1,
    weaponSet: input.weaponSet,
    driver: { groupId: input.driverGroupId, skillId: driverSkill.id, name: driverSkill.name },
    triggerSource: {
      skillId: input.triggerSource.skillId,
      definitionId: input.triggerSource.definitionId,
      statSetId: input.triggerSource.statSetId,
      part: input.triggerSource.part,
      level: input.triggerSource.level,
      quality: input.triggerSource.quality,
      groupId: input.triggerSource.groupId,
      name: source.skill.name,
      ...(grantedOwner ? { grantOwner: grantedOwner } : {}),
    },
    payload: {
      ...input.payload,
      name: payload.skill.name,
      socketsUsed: 1,
      availableSockets: input.availableSockets,
    },
    ...(energyThreshold ? { energyThreshold } : {}),
    prerequisites,
    conditions,
    costs,
    sourceRevision: sourceRevision(input.data),
  };
  return {
    canStage: true,
    complete: false,
    stagedBuild,
    sidecar,
    blockers: [],
    prerequisites,
    conditions,
    costs,
  };
}
