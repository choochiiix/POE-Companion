import { displayItemClass } from '../../../../../calculation-engine/poe2/discovery/labels.ts';
import { developmentReference } from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import {
  equipmentPatch,
  getEquippedItem,
  itemEligibleForSlot,
  itemStableId,
  unmetItemRequirements,
  type Poe2EquipmentSlot,
} from '../character-model.ts';
import { validateBuild, type Build } from '../platform.ts';
import type { Poe2ReferenceData, ItemRecord, SkillRecord } from '../theory-data.ts';
import { grantOptions, materializeSkills } from '../canvas/materialize-model.ts';
import { hasTravellersWisdom } from '../../../../../calculation-engine/poe2/attribute-alternatives.ts';
import type {
  Poe2TreeBuildState,
  Poe2TreeData,
  TreeSnapshot,
  AttributeChoice,
} from '../tree-types.ts';
import { indexTree, ascendancyId, validateTreeSnapshot, countPoints } from '../tree-model.ts';
import { activeRoots, planPassiveRoute, alternateAccessNode } from './passive-route.ts';
import { analyzeSupports } from '../theory-lab/support-analysis.ts';
import { handClass } from '../../../../../calculation-engine/poe2/discovery/weapons.ts';
import { activeProfile } from '../advisor/profile.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import { supportSockets } from '../skills-model.ts';

export type PlanPiece = {
  id: string;
  kind: 'item' | 'node' | 'skill' | 'support' | 'unknown';
  name: string;
  selected: boolean;
  icon?: string;
  detail?: string;
  nodeId?: string;
  choiceId?: number;
};
export type PlanPreviewModel = {
  pieces: PlanPiece[];
  rejected: Array<{
    id: string;
    reason: string;
    choice?: 'grant' | 'level' | 'quality' | 'socket' | 'part' | 'travel attributes';
  }>;
  candidate?: Build;
  costs: string[];
  complete: boolean;
  choices: Array<{
    nodeId: string;
    selected?: number;
    options: Array<{ id: number; label: string }>;
  }>;
  travel: { nodeId: string; selected?: AttributeChoice; allowed: AttributeChoice[] }[];
  route?: { passive: number; ascendancy: number; nodes: string[] };
  itemChoices: Array<{ itemId: string; selected?: Poe2EquipmentSlot; slots: Poe2EquipmentSlot[] }>;
  grants: Array<{ key: string; name: string }>;
  skillLevels: number[];
  skillMaxQuality: number;
  supportChoices: Array<{
    id: string;
    name: string;
    levels: number[];
    maxQuality: number;
    sockets: number[];
    statSets: Array<{ id: string; name: string }>;
  }>;
  replacement?: { id: string; name: string };
  warnings: string[];
  canStage: boolean;
};

const slots: Poe2EquipmentSlot[] = [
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
];

function passiveReference(
  id: string,
): { token: string; nodeId: string; choiceId?: number; invalid?: boolean } | undefined {
  if (!id.startsWith('passive:')) return { token: id, nodeId: id };
  const match = id.match(/^passive:([^@]+)(?:@(\d+))?$/);
  return match
    ? { token: id, nodeId: match[1], choiceId: match[2] ? Number(match[2]) : undefined }
    : { token: id, nodeId: '', invalid: true };
}

export function sameEquippedInstance(current: Record<string, unknown>, item: ItemRecord) {
  return (
    itemStableId(current) === item.id &&
    (current.variantId ?? '') === (item.variantId ?? '') &&
    (!current.variant || current.variant === (item.variant || 'Current'))
  );
}

function recordLabel(item: ItemRecord) {
  return item.name || item.baseType || item.id;
}
const oneHanded = /^(?:One Hand |Wand$|Sceptre$|Dagger$|Claw$|Flail$|Spear$)/i;
const twoHanded = /^(?:Two Hand |Bow$|Crossbow$|Staff$|Warstaff$|Quarterstaff$)/i;
function normalizedWeaponClass(item?: ItemRecord | Record<string, unknown> | null) {
  const row = item as Record<string, unknown> | undefined;
  const raw = typeof row?.itemClass === 'string' ? row.itemClass : '';
  const tags = [
    ...(Array.isArray(row?.tags) ? row.tags : []),
    ...(Array.isArray(row?.sourceTags) ? row.sourceTags : []),
  ];
  return handClass(raw, tags);
}

/** Materialize only source-backed, explicitly selected plan pieces. It never writes to the active build. */
export function materializePlan(
  base: Build,
  data: Poe2ReferenceData,
  ids: readonly string[],
  options: {
    skillId?: string;
    supportIds?: readonly string[];
    choices?: Record<string, number>;
    itemSlots?: Record<string, Poe2EquipmentSlot>;
    replaceItemIds?: readonly string[];
    grantKey?: string;
    selectedIds?: readonly string[];
    replaceId?: string;
    groupId?: string;
    newGroupId?: string;
    skillLevel?: number;
    skillQuality?: number;
    supportMetadata?: Record<
      string,
      { level?: number; quality?: number; statSetId?: string; socket?: number }
    >;
    travelChoice?: AttributeChoice;
    travelOverrides?: Record<string, AttributeChoice>;
    supportSocketBudget?: number;
  } = {},
): PlanPreviewModel {
  const uniqueIds = [...new Set(ids)];
  const selectedIds = new Set(options.selectedIds ?? uniqueIds);
  const items = [...(data.catalog?.uniques ?? []), ...(data.catalog?.bases ?? [])];
  const skills = data.skills?.gems ?? [];
  const nodes = Array.isArray(data.tree?.nodes)
    ? data.tree.nodes
    : Object.values(data.tree?.nodes ?? {});
  const itemsById = new Map<string, ItemRecord[]>();
  const itemById = new Map<string, ItemRecord>();
  for (const item of items) itemsById.set(item.id, [...(itemsById.get(item.id) ?? []), item]);
  const resolveItem = (id: string): { item?: ItemRecord; reason?: string } => {
    const exact = id.match(/^(unique):(.+)@([^@]+)$/);
    if (exact) {
      const candidates = itemsById.get(exact[2]!) ?? [];
      if (!candidates.length)
        return { reason: 'The exact unique variant is missing from the pinned item catalog.' };
      if (candidates.length !== 1)
        return { reason: 'The exact unique variant is ambiguous in the pinned item catalog.' };
      const item = candidates[0]!;
      const availableVariants = Array.isArray(item.variants)
        ? (item.variants as Array<{ id?: unknown; label?: unknown }>)
        : [];
      const namedVariant = availableVariants.find((variant) => variant.id === exact[3]);
      const selectedId = item.variantId || (availableVariants.length ? undefined : 'unversioned');
      if (selectedId !== exact[3]) {
        if (namedVariant)
          return {
            reason: `The exact unique variant “${String(namedVariant.label || exact[3])}” is historical and cannot be equipped in a trial.`,
          };
        return { reason: 'The exact unique variant is missing from the pinned item catalog.' };
      }
      if (availableVariants.length && !namedVariant)
        return { reason: 'The pinned item has no evidence for its selected variant.' };
      if (item.selectable === false)
        return { reason: 'The exact unique variant is not selectable in the pinned item catalog.' };
      return { item };
    }
    const candidates = itemsById.get(id) ?? [];
    if (!candidates.length) return {};
    if (candidates.some((item) => item.rarity === 'Unique')) {
      const current = candidates.filter((item) => {
        const variants = Array.isArray(item.variants)
          ? (item.variants as Array<{ id?: unknown }>)
          : [];
        if (item.variantId)
          return !variants.length || variants.some((variant) => variant.id === item.variantId);
        return variants.length === 0;
      });
      if (!current.length)
        return { reason: 'No catalog-selected current variant exists for this unique item.' };
      if (current.length !== 1)
        return { reason: 'The current unique variant is ambiguous in the pinned item catalog.' };
      if (current[0]!.selectable === false)
        return {
          reason: 'The current unique variant is not selectable in the pinned item catalog.',
        };
      return { item: current[0] };
    }
    if (candidates.length !== 1)
      return { reason: 'The item reference is ambiguous in the pinned item catalog.' };
    if (candidates[0]!.selectable === false)
      return { reason: 'This item record is not selectable in the pinned item catalog.' };
    return { item: candidates[0] };
  };
  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const pieces: PlanPiece[] = [];
  const rejected: PlanPreviewModel['rejected'] = [];
  const travel: PlanPreviewModel['travel'] = [];
  const warnings: string[] = [];
  const encodedChoices = new Map<string, number>();
  const selectedNodeTokens = new Map<string, string>();
  let selectedItems: ItemRecord[] = [];
  const selectedSupports = new Set(options.supportIds ?? []);
  const replaceItemIds = new Set(options.replaceItemIds ?? []);
  let selectedSkill = options.skillId ? skillById.get(options.skillId) : undefined;
  const activeIds: string[] = [];
  for (const id of uniqueIds) {
    const resolved = resolveItem(id);
    const item = resolved.item;
    if (item) {
      itemById.set(id, item);
      itemById.set(item.id, item);
    }
    const gem = skillById.get(id);
    if (selectedIds.has(id) && resolved.reason) rejected.push({ id, reason: resolved.reason });
    if (selectedIds.has(id) && developmentReference(item?.name ?? gem?.name ?? '')) {
      rejected.push({
        id,
        reason:
          'The source name marks a playtest or unused record. It is available for inspection only.',
      });
    }
    const passive = passiveReference(id);
    const node = passive && !passive.invalid ? nodeById.get(passive.nodeId) : undefined;
    if (item) {
      const variantCount = Math.max(
        (itemsById.get(item.id) ?? []).filter((row) => row.rarity === 'Unique').length,
        Array.isArray(item.variants) ? item.variants.length : 0,
      );
      pieces.push({
        id,
        kind: 'item',
        name: recordLabel(item),
        selected: selectedIds.has(id),
        icon: item.icon ?? undefined,
        detail: [
          displayItemClass(item.itemClass),
          variantCount > 1
            ? item.variant === 'Current'
              ? 'Current variant'
              : item.variant || item.variantId || 'Unversioned'
            : '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
      if (selectedIds.has(id)) selectedItems.push(item);
    } else if (gem?.kind === 'support') {
      pieces.push({
        id,
        kind: 'support',
        name: gem.name,
        selected: selectedIds.has(id),
        icon: gem.icon ?? undefined,
        detail: 'Support link',
      });
      if (selectedIds.has(id)) selectedSupports.add(id);
    } else if (gem?.kind === 'active') {
      pieces.push({
        id,
        kind: 'skill',
        name: gem.name,
        selected: selectedIds.has(id),
        icon: gem.icon ?? undefined,
        detail: 'Delivery skill',
      });
      if (selectedIds.has(id)) activeIds.push(id);
    } else if (node) {
      const selected = selectedIds.has(id);
      pieces.push({
        id,
        kind: 'node',
        name: node.name || 'Passive node',
        selected,
        icon: node.icon,
        nodeId: node.id,
        choiceId: passive?.choiceId,
        detail: passive?.choiceId ? `Effect ${passive.choiceId}` : undefined,
      });
      if (selected && selectedNodeTokens.has(node.id) && selectedNodeTokens.get(node.id) !== id) {
        rejected.push({
          id,
          reason:
            'The same raw passive node was proposed through more than one normalized reference.',
        });
      } else if (selected) selectedNodeTokens.set(node.id, id);
      if (selected && passive?.choiceId !== undefined) {
        if (encodedChoices.has(node.id) && encodedChoices.get(node.id) !== passive.choiceId) {
          rejected.push({
            id,
            reason: 'Two different exact effects were proposed for the same passive node.',
          });
        }
        encodedChoices.set(node.id, passive.choiceId);
        const effectExists = (
          node as { variantEffects?: Array<{ effectId: number }> }
        ).variantEffects?.some((effect) => effect.effectId === passive.choiceId);
        if (!effectExists)
          rejected.push({
            id,
            reason: 'The encoded effect is not present in this pinned passive record.',
          });
        if (
          options.choices?.[node.id] !== undefined &&
          options.choices[node.id] !== passive.choiceId
        ) {
          rejected.push({
            id,
            reason: 'The encoded passive effect conflicts with the separately selected effect.',
          });
        }
      }
    } else {
      pieces.push({
        id,
        kind: 'unknown',
        name: 'Unresolved proposed entity',
        selected: selectedIds.has(id),
      });
      if (selectedIds.has(id) && !resolved.reason)
        rejected.push({
          id,
          reason: passive?.invalid
            ? 'The normalized passive reference must use passive:<raw node id> or passive:<raw node id>@<effect id>.'
            : 'No matching item, passive, or gem exists in the loaded pinned data.',
        });
    }
  }
  if (options.skillId && !selectedSkill)
    rejected.push({
      id: options.skillId,
      reason: 'The selected skill is missing from local gem data.',
    });
  if (activeIds.length > 1)
    for (const id of activeIds)
      rejected.push({ id, reason: 'Only one exact active skill can be selected for this plan.' });
  if (activeIds.length === 1) {
    const proposedSkill = skillById.get(activeIds[0]);
    if (selectedSkill && selectedSkill.id !== proposedSkill?.id)
      rejected.push({
        id: activeIds[0],
        reason: 'The proposed active gem differs from the selected delivery skill.',
      });
    else selectedSkill = proposedSkill;
  }
  const grants = selectedSkill
    ? grantOptions(selectedSkill).map((row) => ({ key: row.key, name: row.name }))
    : [];

  let candidate = base;
  const planChoices = { ...(options.choices ?? {}), ...Object.fromEntries(encodedChoices) };
  for (const [nodeId, effectId] of Object.entries(options.choices ?? {})) {
    const source = nodeById.get(nodeId) as
      | { variantEffects?: Array<{ effectId: number }> }
      | undefined;
    if (!source?.variantEffects?.some((effect) => effect.effectId === effectId)) {
      rejected.push({
        id: nodeId,
        reason: 'The selected passive effect is not present in the pinned node record.',
      });
    }
  }
  const choices: PlanPreviewModel['choices'] = pieces
    .filter((piece) => piece.kind === 'node' && piece.selected)
    .flatMap((piece) => {
      const node = nodeById.get(piece.nodeId ?? piece.id) as unknown as
        | { variantEffects?: Array<{ effectId: number; stats?: string[] }> }
        | undefined;
      return (node?.variantEffects ?? []).length
        ? [
            {
              nodeId: piece.nodeId ?? piece.id,
              selected: planChoices[piece.nodeId ?? piece.id],
              options: node!.variantEffects!.map((effect) => ({
                id: effect.effectId,
                label: (effect.stats ?? []).join(' · ') || `Choice ${effect.effectId}`,
              })),
            },
          ]
        : [];
    });
  const itemChoices = selectedItems.flatMap((item) => {
    const allowed = slots.filter((slot) => itemEligibleForSlot(item, slot));
    const set = base.weaponSet === 2 || base.weaponSet === 3 ? base.weaponSet : 1;
    const fitted = allowed.filter((slot) => {
      const current = getEquippedItem(base, slot, set);
      return current && sameEquippedInstance(current, item);
    });
    return [
      {
        itemId: item.id,
        selected:
          options.itemSlots?.[item.id] ??
          (allowed.length === 1 ? allowed[0] : fitted.length === 1 ? fitted[0] : undefined),
        slots: allowed,
      },
    ];
  });
  selectedItems = [...selectedItems].sort((left, right) => {
    const priority = (item: ItemRecord) => {
      const slot = itemChoices.find((choice) => choice.itemId === item.id)?.selected;
      return slot === 'main-hand' ? 0 : slot === 'off-hand' ? 1 : 2;
    };
    return priority(left) - priority(right) || left.id.localeCompare(right.id);
  });
  const slotClaims = new Map<Poe2EquipmentSlot, string>();
  const duplicateItems = new Set<string>();
  for (const choice of itemChoices)
    if (choice.selected) {
      const previous = slotClaims.get(choice.selected);
      if (previous) {
        duplicateItems.add(previous);
        duplicateItems.add(choice.itemId);
      } else slotClaims.set(choice.selected, choice.itemId);
    }
  for (const item of selectedItems) {
    const allowed = slots.filter((slot) => itemEligibleForSlot(item, slot));
    const slot = itemChoices.find((choice) => choice.itemId === item.id)?.selected;
    if (!slot || !allowed.includes(slot)) {
      rejected.push({
        id: item.id,
        reason: allowed.length
          ? 'Choose one of the source-supported equipment slots.'
          : 'The source does not establish an equipment slot for this item.',
      });
      continue;
    }
    if (duplicateItems.has(item.id)) {
      rejected.push({
        id: item.id,
        reason: `More than one proposed item targets ${slot}. Select one item for this slot.`,
      });
      continue;
    }
    const set = candidate.weaponSet === 2 || candidate.weaponSet === 3 ? candidate.weaponSet : 1;
    const current =
      slot === 'main-hand' || slot === 'off-hand'
        ? getEquippedItem(candidate, slot, set)
        : (candidate.equipment as Record<string, unknown> | undefined)?.[slot];
    if (
      current &&
      typeof current === 'object' &&
      sameEquippedInstance(current as Record<string, unknown>, item)
    )
      continue;
    if (current && typeof current === 'object' && !replaceItemIds.has(item.id)) {
      rejected.push({
        id: item.id,
        reason: `Replacing the occupied ${slot} slot requires an explicit replacement choice.`,
      });
      continue;
    }
    const level = typeof candidate.level === 'number' ? candidate.level : undefined;
    if (level !== undefined) {
      const unmet = unmetItemRequirements(item, candidate, level);
      if (unmet.length) {
        rejected.push({ id: item.id, reason: unmet.join('. ') });
        continue;
      }
    } else if (typeof item.requirements?.level === 'number' && item.requirements.level > 0) {
      warnings.push(
        `${recordLabel(item)} level requirement cannot be verified from this build snapshot.`,
      );
    }
    const attributes =
      candidate.attributes && typeof candidate.attributes === 'object'
        ? (candidate.attributes as Record<string, unknown>)
        : {};
    const req = item.requirements ?? {};
    if (
      ['strength', 'dexterity', 'intelligence'].some(
        (key) =>
          typeof req[key] === 'number' && Number(req[key]) > 0 && attributes[key] === undefined,
      )
    ) {
      warnings.push(
        `${recordLabel(item)} attribute requirements are not verified from this build snapshot.`,
      );
    }
    candidate = validateBuild({
      ...candidate,
      ...equipmentPatch(
        candidate,
        slot,
        candidate.weaponSet === 2 || candidate.weaponSet === 3 ? candidate.weaponSet : 1,
        item,
      ),
    });
  }

  const selectedHands = new Map(
    itemChoices
      .filter((choice) => choice.selected === 'main-hand' || choice.selected === 'off-hand')
      .map((choice) => [choice.selected!, itemById.get(choice.itemId)!]),
  );
  if (selectedHands.size) {
    const set = candidate.weaponSet === 2 || candidate.weaponSet === 3 ? candidate.weaponSet : 1;
    const mainClass = normalizedWeaponClass(
      selectedHands.get('main-hand') ?? getEquippedItem(base, 'main-hand', set),
    );
    const offClass = normalizedWeaponClass(
      selectedHands.get('off-hand') ?? getEquippedItem(base, 'off-hand', set),
    );
    const reason =
      mainClass &&
      twoHanded.test(mainClass) &&
      offClass &&
      !(mainClass === 'Bow' && offClass === 'Quiver')
        ? 'The proposed main and off hand are incompatible.'
        : offClass === 'Quiver' && mainClass !== 'Bow'
          ? 'A quiver requires a bow in the active main hand.'
          : offClass && oneHanded.test(offClass) && (!mainClass || !oneHanded.test(mainClass))
            ? 'The off-hand weapon requires a compatible one-handed main hand.'
            : undefined;
    if (reason)
      for (const [slot, item] of selectedHands)
        rejected.push({ id: item.id, reason: `${slot.replace('-', ' ')}: ${reason}` });
  }

  const passiveIds = pieces
    .filter((piece) => piece.kind === 'node' && piece.selected)
    .map((piece) => piece.nodeId ?? piece.id);
  const selectedPassivePieces = pieces.filter((piece) => piece.kind === 'node' && piece.selected);
  const directMasteries = selectedPassivePieces.filter(
    (piece) => nodeById.get(piece.nodeId ?? piece.id)?.type === 'masteryMarker',
  );
  for (const piece of directMasteries)
    rejected.push({
      id: piece.id,
      reason:
        'A mastery marker cannot be allocated as a node. It requires an allocated cluster and a separately validated mastery effect.',
    });
  let route: PlanPreviewModel['route'];
  if (passiveIds.length) {
    const tree = data.tree as unknown as Poe2TreeData | undefined;
    const className = typeof base.className === 'string' ? base.className : '';
    const ascendancy =
      typeof base.ascendancy === 'string' && base.ascendancy !== 'None' ? base.ascendancy : '';
    const cls = tree?.classes?.find((row) => row.name === className);
    if (!tree?.nodes || !className || !cls) {
      for (const id of passiveIds)
        rejected.push({
          id,
          reason:
            'The full pinned passive tree or selected class is unavailable for route validation.',
        });
    } else {
      const rawTree =
        base.tree && typeof base.tree === 'object' && !Array.isArray(base.tree)
          ? (base.tree as Partial<Poe2TreeBuildState>)
          : {};
      const hasExplicitBudgets =
        typeof rawTree.passivePointBudget === 'number' &&
        typeof rawTree.ascendancyPointBudget === 'number' &&
        rawTree.weaponSetPointBudgets !== undefined;
      if (
        (typeof rawTree.className === 'string' && rawTree.className !== className) ||
        (typeof rawTree.ascendancy === 'string' && rawTree.ascendancy !== ascendancy)
      ) {
        for (const id of passiveIds)
          rejected.push({
            id,
            reason: 'Saved tree class or ascendancy differs from the supplied build identity.',
          });
      }
      const snapshot: TreeSnapshot = {
        className,
        ascendancy,
        allocatedNodeIds: Array.isArray(rawTree.allocatedNodeIds)
          ? rawTree.allocatedNodeIds.filter((id): id is string => typeof id === 'string')
          : [],
        nodeWeaponSets: rawTree.nodeWeaponSets ?? {},
        attributeSelections: rawTree.attributeSelections ?? {},
        variantSelections: { ...(rawTree.variantSelections ?? {}), ...planChoices },
        masterySelections: rawTree.masterySelections ?? {},
        passivePointBudget:
          typeof rawTree.passivePointBudget === 'number' ? rawTree.passivePointBudget : 0,
        ascendancyPointBudget:
          typeof rawTree.ascendancyPointBudget === 'number' ? rawTree.ascendancyPointBudget : 0,
        weaponSetPointBudgets: rawTree.weaponSetPointBudgets ?? { '1': 0, '2': 0, '3': 0 },
        pointBudgetProvenance:
          rawTree.pointBudgetProvenance === 'verified' || rawTree.pointBudgetProvenance === 'manual'
            ? rawTree.pointBudgetProvenance
            : 'unverified',
      };
      const pathSeekerId = alternateAccessNode;
      const indexedNodes = indexTree(tree, className, undefined, ascendancy);
      for (const allocatedId of snapshot.allocatedNodeIds) {
        const allocatedNode = indexedNodes.get(allocatedId);
        if (
          (allocatedNode?.variantEffects?.length ?? 0) <= 1 ||
          choices.some((choice) => choice.nodeId === allocatedId)
        )
          continue;
        choices.push({
          nodeId: allocatedId,
          selected: planChoices[allocatedId] ?? snapshot.variantSelections[allocatedId],
          options: allocatedNode!.variantEffects!.map((effect) => ({
            id: effect.effectId,
            label: effect.stats.join(' · ') || `Choice ${effect.effectId}`,
          })),
        });
      }
      const missingChoice = choices.find(
        (choice) => choice.options.length > 1 && choice.selected === undefined,
      );
      const invalidChoice = choices.find(
        (choice) =>
          choice.selected !== undefined &&
          !choice.options.some((row) => row.id === choice.selected),
      );
      const currentRoots = activeRoots(tree, indexedNodes, snapshot);
      if (directMasteries.length || rejected.some((row) => passiveIds.includes(row.id))) {
        // Keep the selected tree pieces blocked when their starting identity cannot be trusted.
      } else if (
        !hasExplicitBudgets ||
        (snapshot.pointBudgetProvenance !== 'verified' &&
          snapshot.pointBudgetProvenance !== 'manual')
      ) {
        for (const id of passiveIds)
          rejected.push({
            id,
            reason:
              'Provide verified or manual passive, ascendancy, and weapon-set point budgets before allocating this route.',
          });
      } else if (missingChoice)
        rejected.push({
          id: missingChoice.nodeId,
          reason: 'Select one exact mastery or variant effect before routing this plan.',
        });
      else if (invalidChoice)
        rejected.push({
          id: invalidChoice.nodeId,
          reason: 'The selected effect is not present in the pinned node record.',
        });
      else {
        const nodes = indexedNodes;
        const roots = currentRoots;
        const ascId = ascendancyId(tree, className, ascendancy);
        const structural = validateTreeSnapshot(snapshot, nodes, roots, cls.treeIndex, ascId);
        if (structural.length) {
          for (const id of passiveIds)
            rejected.push({
              id,
              reason: `Existing tree is structurally invalid: ${structural[0]}`,
            });
        } else {
          const weaponSet = base.weaponSet === 2 || base.weaponSet === 3 ? base.weaponSet : 1;
          const planned = planPassiveRoute(
            tree,
            nodes,
            snapshot,
            cls.treeIndex,
            passiveIds,
            undefined,
            weaponSet,
          );
          const { routeRoots, hasSeeker, alternateRoot } = planned;
          for (const id of planned.rows.flatMap((row) => row.path)) {
            const node = nodes.get(id);
            if (node?.isGenericAttribute) {
              const allowed: AttributeChoice[] = ['strength', 'dexterity', 'intelligence'];
              // A new travel node is shared. Its replacement must be available
              // in every accessible set, including after changing weapon sets.
              const sets = planned.next.allocatedNodeIds.includes('50042') ? [1, 2, 3] : [1, 2];
              if (sets.every((set) => hasTravellersWisdom(planned.next, set)))
                allowed.push('damage', 'defences', 'costEfficiency');
              const pick = options.travelOverrides?.[id] ?? options.travelChoice;
              const selected = pick && allowed.includes(pick) ? pick : undefined;
              travel.push({ nodeId: id, selected, allowed });
              if (selected) planned.next.attributeSelections[id] = selected;
              else delete planned.next.attributeSelections[id];
            }
            if (
              node?.type !== 'variant' ||
              (node.variantEffects?.length ?? 0) <= 1 ||
              snapshot.variantSelections[id] !== undefined
            )
              continue;
            const source = node as unknown as {
              variantEffects: Array<{ effectId: number; stats?: string[] }>;
            };
            const choice = choices.find((row) => row.nodeId === id) ?? {
              nodeId: id,
              options: source.variantEffects.map((effect) => ({
                id: effect.effectId,
                label: effect.stats?.join(' · ') || `Choice ${effect.effectId}`,
              })),
            };
            choice.selected = planChoices[id];
            if (!choices.some((row) => row.nodeId === id)) choices.push(choice);
            if (choice.selected === undefined)
              rejected.push({
                id,
                reason: 'Select the exact effect for this intermediate route choice.',
              });
            else if (!choice.options.some((row) => row.id === choice.selected))
              rejected.push({
                id,
                reason: 'The selected intermediate route effect is not in the pinned node record.',
              });
          }
          const unchosen = travel.filter((t) => !t.selected);
          if (unchosen.length)
            rejected.push({
              id: unchosen[0]!.nodeId,
              choice: 'travel attributes',
              reason:
                'Choose attributes for ' +
                unchosen.length +
                ' new travel ' +
                (unchosen.length === 1 ? 'node.' : 'nodes.'),
            });
          if (passiveIds.some((id) => id !== pathSeekerId) && hasSeeker && !alternateRoot) {
            for (const id of passiveIds.filter((value) => value !== pathSeekerId))
              rejected.push({
                id,
                reason:
                  'Path Seeker’s chosen effect does not resolve to a class start in the pinned tree.',
              });
          }
          for (const row of planned.rows)
            if (row.error) rejected.push({ id: row.id, reason: row.error });
          if (planned.errors.length) {
            for (const id of passiveIds) rejected.push({ id, reason: planned.errors[0] });
          } else {
            candidate = validateBuild({
              ...candidate,
              className,
              ascendancy,
              tree: {
                ...planned.next,
                pointBudgetProvenance: snapshot.pointBudgetProvenance,
                schemaVersion: 1,
                allocationMode:
                  rawTree.allocationMode === 1 ||
                  rawTree.allocationMode === 2 ||
                  rawTree.allocationMode === 3
                    ? rawTree.allocationMode
                    : 0,
                savedStates:
                  rawTree.savedStates && typeof rawTree.savedStates === 'object'
                    ? rawTree.savedStates
                    : {},
              },
            });
            const after = countPoints(nodes, routeRoots, planned.next, 1);
            const before = countPoints(nodes, routeRoots, snapshot, 1);
            route = {
              passive: after.passive - before.passive,
              ascendancy: after.ascendancy - before.ascendancy,
              nodes: planned.rows.flatMap((row) => row.path),
            };
          }
        }
      }
    }
  }

  if (selectedSupports.size && !selectedSkill) {
    for (const id of selectedSupports)
      rejected.push({ id, reason: 'Choose the active skill this support package belongs to.' });
  } else if (selectedSkill) {
    const skill = selectedSkill as SkillRecord;
    const groups = Array.isArray(candidate.poe2Skills)
      ? (candidate.poe2Skills.filter((row) => row && typeof row === 'object') as Array<
          Record<string, unknown>
        >)
      : [];
    const set = candidate.weaponSet === 2 || candidate.weaponSet === 3 ? candidate.weaponSet : 1;
    const matches = groups.filter(
      (group) => group.skillId === skill.id && (group.weaponSet ?? 1) === set,
    );
    const exactGroup = options.groupId
      ? matches.find((group) => group.groupId === options.groupId)
      : undefined;
    const prior = options.groupId ? exactGroup : matches.length === 1 ? matches[0] : undefined;
    if (selectedSupports.size) {
      const priorLinks = new Set((prior?.supports as string[] | undefined) ?? []);
      const added = [...selectedSupports].filter((id) => !priorLinks.has(id)).length;
      const netAdded = Math.max(
        0,
        added - (options.replaceId && priorLinks.has(options.replaceId) ? 1 : 0),
      );
      if (options.supportSocketBudget === undefined) {
        if (netAdded > 0)
          warnings.push(
            `Confirm ${netAdded} free support ${netAdded === 1 ? 'socket' : 'sockets'} on ${skill.name}. Set Open support sockets in Goals & limits.`,
          );
      } else if (netAdded > Math.max(0, options.supportSocketBudget))
        for (const id of selectedSupports) {
          if (!priorLinks.has(id))
            rejected.push({
              id,
              reason: `This plan adds ${netAdded} support socket(s), above the explicit budget of ${Math.max(0, options.supportSocketBudget)}.`,
            });
        }
    }
    if (options.groupId && !exactGroup)
      rejected.push({
        id: skill.id,
        reason: 'The selected skill group no longer exists on this weapon set.',
      });
    if (!prior && options.newGroupId && groups.some((g) => g.groupId === options.newGroupId)) {
      rejected.push({
        id: skill.id,
        reason: 'The proposed skill group identity is already in use.',
      });
    }
    const replacement = options.replaceId
      ? skills.find((row) => row.id === options.replaceId && row.kind === 'support')
      : undefined;
    if (
      options.replaceId &&
      (!replacement ||
        !prior ||
        !(prior.supports as string[] | undefined)?.includes(options.replaceId))
    ) {
      rejected.push({
        id: options.replaceId,
        reason:
          'The requested support replacement is not present in the exact selected skill group.',
      });
    }
    if (
      options.replaceId &&
      ![...selectedSupports].some((id) => !(prior?.supports as string[] | undefined)?.includes(id))
    ) {
      rejected.push({
        id: options.replaceId,
        reason: 'Choose a new support before removing the existing link.',
      });
    }
    if (options.replaceId && selectedSupports.has(options.replaceId)) {
      rejected.push({
        id: options.replaceId,
        reason: 'Choose the replacement support separately from the support being removed.',
      });
    }
    if (matches.length > 1 && !options.groupId)
      rejected.push({
        id: skill.id,
        reason:
          'Multiple groups use this gem on the active weapon set. Choose or consolidate the exact group in Skills first.',
      });
    if (!skill.selectable)
      rejected.push({
        id: skill.id,
        reason: 'This active gem is not selectable in the current pinned skill data.',
      });
    const availableGrants = grantOptions(skill);
    const exactPrior =
      prior && typeof prior.skillDefinitionId === 'string' && typeof prior.statSetId === 'string'
        ? skill.skillDefinitions.some(
            (definition) =>
              definition.id === prior.skillDefinitionId &&
              definition.statSets.some(
                (statSet) => statSet.id === prior.statSetId && !definition.supportRules,
              ) &&
              availableGrants.some(
                (grant) =>
                  grant.definitionId === prior.skillDefinitionId &&
                  grant.statSetId === prior.statSetId &&
                  (prior.skillPart === undefined || grant.part === prior.skillPart),
              ),
          )
        : false;
    const chosenGrant = options.grantKey
      ? availableGrants.find((grant) => grant.key === options.grantKey)
      : undefined;
    if ((!prior || !exactPrior) && !chosenGrant)
      rejected.push({
        id: skill.id,
        choice: 'grant',
        reason: 'Choose a valid exact skill grant and stat-set part for this group.',
      });
    if (options.grantKey && !chosenGrant)
      rejected.push({
        id: skill.id,
        reason: 'The selected grant or stat-set part is not available for this gem.',
      });
    if (prior?.enabled === false)
      rejected.push({
        id: skill.id,
        reason:
          'The existing skill group is disabled. Enable it explicitly in Skills before staging this trial.',
      });
    const skillLevels = chosenGrant?.statSetId
      ? (skill.skillDefinitions
          .find((definition) => definition.id === chosenGrant.definitionId)
          ?.statSets.find((statSet) => statSet.id === chosenGrant.statSetId)
          ?.levels.map((level) => level.level) ?? [])
      : [];
    if (
      !prior &&
      (!Number.isInteger(options.skillLevel) || !skillLevels.includes(options.skillLevel!))
    ) {
      rejected.push({
        id: skill.id,
        choice: 'level',
        reason: 'Choose an explicit skill level present in the selected grant and part.',
      });
    }
    if (
      !prior &&
      (!Number.isInteger(options.skillQuality) ||
        options.skillQuality! < 0 ||
        options.skillQuality! > skill.maxQuality)
    ) {
      rejected.push({
        id: skill.id,
        choice: 'quality',
        reason: skill.maxQuality
          ? `Choose a skill quality from 0% through ${skill.maxQuality}%.`
          : 'The selected skill only supports 0% quality.',
      });
    }
    for (const id of selectedSupports) {
      const metadata =
        prior?.supportMetadata && typeof prior.supportMetadata === 'object'
          ? (prior.supportMetadata as Record<string, Record<string, unknown>>)[id]
          : undefined;
      if ((prior?.supports as string[] | undefined)?.includes(id) && metadata?.enabled === false) {
        rejected.push({
          id,
          reason:
            'This saved support link is disabled. Enable it explicitly in Skills before staging this trial.',
        });
      }
    }
    const supportRecords = (data.skills?.gems ?? []).filter((gem) => gem.kind === 'support');
    for (const id of selectedSupports) {
      const support = supportRecords.find((row) => row.id === id);
      const metadata = options.supportMetadata?.[id];
      const levels =
        support?.skillDefinitions
          .filter((definition) => definition.supportRules)
          .flatMap((definition) =>
            definition.statSets.flatMap((statSet) => statSet.levels.map((level) => level.level)),
          ) ?? [];
      if (!prior || !(prior.supports as string[] | undefined)?.includes(id)) {
        if (!Number.isInteger(metadata?.level) || !levels.includes(metadata!.level!))
          rejected.push({
            id,
            choice: 'level',
            reason: 'Choose an explicit support level present in the pinned support data.',
          });
        if (
          !Number.isInteger(metadata?.quality) ||
          metadata!.quality! < 0 ||
          metadata!.quality! > (support?.maxQuality ?? 0)
        )
          rejected.push({
            id,
            choice: 'quality',
            reason: support?.maxQuality
              ? `Choose a support quality from 0% through ${support.maxQuality}%.`
              : 'The selected support only allows 0% quality.',
          });
        if (!Number.isInteger(metadata?.socket) || metadata!.socket! < 1 || metadata!.socket! > 5)
          rejected.push({ id, choice: 'socket', reason: 'Choose an explicit support socket.' });
        const matchingStatSets =
          support?.skillDefinitions
            .filter((definition) => definition.supportRules)
            .flatMap((definition) =>
              definition.statSets.filter((statSet) =>
                statSet.levels.some((level) => level.level === metadata?.level),
              ),
            ) ?? [];
        if (
          !metadata?.statSetId ||
          !matchingStatSets.some((statSet) => statSet.id === metadata.statSetId)
        ) {
          rejected.push({
            id,
            choice: 'part',
            reason: 'Choose an exact support part for the selected level.',
          });
        }
      }
    }
    try {
      const skillBase =
        options.groupId || options.replaceId
          ? validateBuild({
              ...candidate,
              poe2Skills: groups.map((group) => {
                const target = options.groupId
                  ? group.groupId === options.groupId
                  : group.skillId === skill.id && (group.weaponSet ?? 1) === set;
                if (target && options.replaceId) {
                  const supportMetadata = {
                    ...((group.supportMetadata as Record<string, unknown> | undefined) ?? {}),
                  };
                  delete supportMetadata[options.replaceId];
                  return {
                    ...group,
                    selected: true,
                    supports: (group.supports as string[] | undefined)?.filter(
                      (id) => id !== options.replaceId,
                    ),
                    supportMetadata,
                  };
                }
                return {
                  ...group,
                  selected: target ? true : (group.weaponSet ?? 1) === set ? false : group.selected,
                };
              }),
            })
          : candidate;
      const result = materializeSkills(
        skillBase,
        skill,
        [...selectedSupports],
        data,
        options.grantKey ?? '',
      );
      for (const reason of result.errors) {
        if (
          !chosenGrant &&
          reason === 'Choose an exact source grant and skill part.' &&
          rejected.some((r) => r.id === skill.id && r.choice === 'grant')
        )
          continue;
        rejected.push({ id: skill.id, reason });
      }
      if (
        !result.errors.length &&
        !rejected.some((row) => row.id === skill.id || selectedSupports.has(row.id))
      ) {
        const grant = chosenGrant ?? (exactPrior ? undefined : availableGrants[0]);
        const staged = {
          ...result.build,
          poe2Skills: (result.build.poe2Skills as Array<Record<string, unknown>>).map((group) => {
            const target = options.groupId
              ? group.groupId === options.groupId
              : group.skillId === skill.id && (group.weaponSet ?? 1) === set;
            if (!target) return group;
            let next: Record<string, unknown> = {
              ...group,
              ...(grant
                ? {
                    skillDefinitionId: grant.definitionId,
                    statSetId: grant.statSetId,
                    skillPart: grant.part,
                  }
                : {}),
            };
            if (!prior)
              next = {
                ...next,
                groupId: options.newGroupId ?? group.groupId,
                level: options.skillLevel,
                quality: options.skillQuality,
              };
            const metadata = {
              ...((next.supportMetadata as Record<string, Record<string, unknown>> | undefined) ??
                {}),
            };
            for (const id of selectedSupports)
              if (!(prior?.supports as string[] | undefined)?.includes(id)) {
                const selected = options.supportMetadata?.[id];
                metadata[id] = {
                  level: selected?.level,
                  quality: selected?.quality,
                  socket: selected?.socket,
                  statSetId: selected?.statSetId,
                  enabled: true,
                };
              }
            if (selectedSupports.size) next = { ...next, supportMetadata: metadata };
            return next;
          }),
        };
        const targetGroup = (staged.poe2Skills as Array<Record<string, unknown>>).find((group) =>
          options.groupId
            ? group.groupId === options.groupId
            : group.skillId === skill.id && (group.weaponSet ?? 1) === set,
        );
        if (!targetGroup)
          rejected.push({
            id: skill.id,
            reason: 'The handoff did not preserve this selected group.',
          });
        if (targetGroup) {
          const profile = activeProfile(skill, targetGroup as SkillGroupSave, staged);
          for (const reason of profile.blocked) rejected.push({ id: skill.id, reason });
          warnings.push(...profile.unknown);
          const linked = (targetGroup.supports as string[] | undefined) ?? [];
          const checked = analyzeSupports(
            skill,
            supportRecords,
            data.skills?.skillTypes ?? [],
            linked,
            targetGroup as SkillGroupSave,
          );
          for (const id of linked) {
            const fit = checked.find((row) => row.support.id === id);
            if (fit?.disabled) continue;
            if (!fit || fit.state !== 'eligible' || !fit.linked)
              rejected.push({
                id,
                reason:
                  fit?.reasons.join(' ') ||
                  'An enabled support is missing or unverified on this exact grant.',
              });
          }
          const sockets = supportSockets(linked, (targetGroup as SkillGroupSave).supportMetadata);
          const collisions = linked.filter((id) => {
            const socket = (
              targetGroup.supportMetadata as Record<string, { socket?: number }> | undefined
            )?.[id]?.socket;
            return (
              socket !== undefined &&
              linked.some(
                (other) =>
                  other !== id &&
                  (
                    targetGroup.supportMetadata as Record<string, { socket?: number }> | undefined
                  )?.[other]?.socket === socket,
              )
            );
          });
          const mismatched = [...selectedSupports].some((id) => {
            const selected = options.supportMetadata?.[id];
            return selected?.socket !== undefined && sockets[selected.socket - 1] !== id;
          });
          if (collisions.length || mismatched) {
            rejected.push({
              id: skill.id,
              reason:
                'The selected support sockets overlap or conflict with preserved group metadata.',
            });
          }
        }
        candidate = validateBuild(staged);
      }
    } catch (error) {
      rejected.push({
        id: skill.id,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  const stagedGroup = selectedSkill
    ? groupsForCost(candidate, selectedSkill.id, options.groupId)
    : undefined;
  const currentLevel = stagedGroup?.level ?? options.skillLevel;
  const costs = [
    ...selectedItems.map((item) => {
      const choice = itemChoices.find((row) => row.itemId === item.id);
      const requirements = ['level', 'strength', 'dexterity', 'intelligence'].flatMap((key) => {
        const value = item.requirements?.[key];
        return typeof value === 'number' && value > 0
          ? [key === 'level' ? 'level ' + value : value + ' ' + key]
          : [];
      });
      return `${recordLabel(item)} · ${choice?.selected ? choice.selected.replaceAll('-', ' ') : 'choose a slot'}${requirements.length ? ' · requires ' + requirements.join(', ') : ''}${replaceItemIds.has(item.id) ? ' · replaces equipped item' : ''}`;
    }),
    ...(selectedSkill
      ? [
          `${selectedSkill.name} · ${currentLevel ? 'Level ' + currentLevel : 'Choose a level'} · ${stagedGroup?.statSetId ? 'Exact grant and part selected' : 'Choose a grant and part'}${selectedSupports.size ? ` · ${selectedSupports.size} explicit support socket${selectedSupports.size === 1 ? '' : 's'}` : ''}`,
        ]
      : []),
    ...selectedPassivePieces.flatMap((piece) => {
      const assigned = (candidate.tree as TreeSnapshot | undefined)?.nodeWeaponSets?.[
        piece.nodeId ?? piece.id
      ];
      return assigned?.length
        ? [
            piece.name +
              ' · Weapon ' +
              (assigned.length === 1 ? 'set ' : 'sets ') +
              assigned.join(', '),
          ]
        : [];
    }),
    ...(route
      ? [
          `Passive route costs ${route.passive} passive and ${route.ascendancy} ascendancy points across ${route.nodes.length} connected nodes`,
        ]
      : []),
  ];
  const hasSelection = selectedIds.size > 0;
  const skillLevels = selectedSkill
    ? grantOptions(selectedSkill).flatMap((grant) =>
        grant.key === options.grantKey
          ? (selectedSkill!.skillDefinitions
              .find((definition) => definition.id === grant.definitionId)
              ?.statSets.find((statSet) => statSet.id === grant.statSetId)
              ?.levels.map((level) => level.level) ?? [])
          : [],
      )
    : [];
  const supportChoices = [...selectedSupports].flatMap((id) => {
    const support = skills.find((row) => row.id === id && row.kind === 'support');
    if (!support) return [];
    const levels = support.skillDefinitions
      .filter((definition) => definition.supportRules)
      .flatMap((definition) =>
        definition.statSets.flatMap((statSet) => statSet.levels.map((level) => level.level)),
      );
    const statSets = support.skillDefinitions
      .filter((definition) => definition.supportRules)
      .flatMap((definition) =>
        definition.statSets.map((statSet) => ({
          id: statSet.id,
          name: statSet.label || statSet.id,
        })),
      );
    return [
      {
        id,
        name: support.name,
        maxQuality: support.maxQuality,
        levels: [...new Set(levels)].sort((a, b) => a - b),
        sockets: [1, 2, 3, 4, 5],
        statSets,
      },
    ];
  });
  // Smith's Masterwork is a persistent tree restriction. Check after both
  // equipment and passive materialization so either proposal direction works.
  const finalTree =
    candidate.tree && typeof candidate.tree === 'object'
      ? (candidate.tree as { allocatedNodeIds?: unknown })
      : undefined;
  const finalAllocated = Array.isArray(finalTree?.allocatedNodeIds)
    ? finalTree.allocatedNodeIds.filter((id): id is string => typeof id === 'string')
    : [];
  const masterwork = nodeById.get('9988');
  const masterworkStats = Array.isArray(masterwork?.stats) ? masterwork.stats.join(' ') : '';
  if (
    finalAllocated.includes('9988') &&
    /Can only use a .*Normal.* Body Armour/i.test(masterworkStats)
  ) {
    const chest = (candidate.equipment as Record<string, unknown> | undefined)?.['body-armour'];
    if (chest && typeof chest === 'object') {
      const record = chest as Record<string, unknown>;
      const stableId = itemStableId(record);
      const source = itemById.get(stableId) ?? resolveItem(stableId).item;
      const rarity = typeof record.rarity === 'string' ? record.rarity : source?.rarity;
      if (rarity && rarity.toLowerCase() !== 'normal') {
        rejected.push({
          id: stableId || '9988',
          reason: `Smith's Masterwork permits only Normal body armour, but the selected body armour is ${rarity}.`,
        });
      } else if (!rarity) {
        warnings.push(
          "Smith's Masterwork body-armour rarity cannot be verified from this build snapshot.",
        );
      }
    }
  }
  const canStage = rejected.length === 0 && hasSelection;
  return {
    pieces,
    rejected,
    travel,
    candidate: canStage ? validateBuild(candidate) : undefined,
    costs,
    complete: canStage && warnings.length === 0,
    canStage,
    choices,
    route,
    itemChoices,
    grants,
    skillLevels,
    skillMaxQuality: selectedSkill?.maxQuality ?? 0,
    supportChoices,
    replacement: options.replaceId
      ? {
          id: options.replaceId,
          name: skills.find((row) => row.id === options.replaceId)?.name ?? 'Unknown support',
        }
      : undefined,
    warnings,
  };
}

function groupsForCost(build: Build, skillId: string, groupId?: string) {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills : [];
  return groups.find(
    (group) =>
      group &&
      typeof group === 'object' &&
      (group as Record<string, unknown>).skillId === skillId &&
      ((group as SkillGroupSave).weaponSet ?? 1) === (build.weaponSet ?? 1) &&
      (!groupId || (group as SkillGroupSave).groupId === groupId),
  ) as Record<string, unknown> | undefined;
}
