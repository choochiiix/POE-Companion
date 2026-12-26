import type { Build } from '../platform';

export const protectedInteractionsKey = 'poe-companion.poe2.protected-interactions.v1';
export const protectedInteractionsChangedEvent = 'poe-companion:protected-interactions-changed';
export type ProtectedInteraction = {
  id: string;
  buildId: string;
  title: string;
  protectedAt: number;
};
export type ProtectedInteractionStore = { version: 1; interactions: ProtectedInteraction[] };
export type InteractionSource = { id: string; label: string; present: boolean; detail: string };
export type InteractionCheck = {
  id: string;
  label: string;
  state: 'rule-still-present' | 'condition-unconfirmed' | 'source-removed' | 'conflict';
  detail: string;
  evidence: string[];
  sources: InteractionSource[];
};

export const ailmentInteractionId = 'voltaxic-multi-ailment';
export const ailmentInteractionTitle = 'Voltaxic Rift · multiple ailment types';
export const interactionSourceIds = {
  voltaxic: 'unique:345',
  beyondReach: 'unique:254',
  yoke: 'unique:270',
  xophsPyre: 'Metadata/Items/Gem/SupportGemXophsPyre',
  elementalFocus: 'Metadata/Items/Gems/SupportGemElementalFocus',
} as const;
const sourceEntityIds = {
  voltaxic: 'unique:unique:345@variant-2',
  beyondReach: 'unique:unique:254@unversioned',
  yoke: 'unique:unique:270@variant-2',
  xophsPyre: 'support:Metadata/Items/Gem/SupportGemXophsPyre',
  elementalFocus: 'support:Metadata/Items/Gems/SupportGemElementalFocus',
} as const;

type ItemLike = Record<string, unknown>;
type SkillLike = Record<string, unknown>;
const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

function exactItem(item: unknown, id: string, variantId?: string): boolean {
  const row = record(item);
  if (!row || (row.itemId !== id && row.id !== id && row.baseId !== id && row.pobItemId !== id)) return false;
  return !variantId || row.variantId === variantId || row.variant === variantId;
}

function activeEquipment(build: Build): Array<[string, ItemLike]> {
  const setId = String(build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1);
  const ordinary = record(build.equipment);
  const sets = record(build.weaponSets);
  const activeSet = record(sets?.[setId]);
  return Object.entries({ ...ordinary, ...activeSet }).flatMap(([slot, item]): Array<[string, ItemLike]> => {
    const row = record(item);
    return row ? [[slot, row]] : [];
  });
}

function activeSupportIds(build: Build): Map<string, string> {
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const skills = Array.isArray(build.poe2Skills) ? build.poe2Skills : [];
  const ids = new Map<string, string>();
  const active = skills.map(record).filter((group): group is SkillLike =>
    !!group && Number(group.weaponSet ?? 1) === set && group.enabled !== false);
  const selected = active.filter(group => group.selected === true);
  const groups = selected.length ? selected : active;
  if (groups.length !== 1 || groups[0].selected === false) return ids;
  for (const value of groups) {
    const group = record(value) as SkillLike | undefined;
    if (!group || group.enabled === false || Number(group.weaponSet ?? 1) !== set) continue;
    if (!Array.isArray(group.supports)) continue;
    const metadata = record(group.supportMetadata);
    for (const rawId of group.supports) {
      if (typeof rawId === 'string' && record(metadata?.[rawId])?.enabled !== false)
        ids.set(rawId, String(group.name ?? group.skillId ?? group.groupId ?? 'active skill'));
    }
  }
  return ids;
}

function source(id: string, label: string, present: boolean, detail: string): InteractionSource {
  return { id, label, present, detail };
}

export function interactionChecks(build: Build): InteractionCheck[] {
  const equipment = activeEquipment(build);
  const supports = activeSupportIds(build);
  const hasVoltaxic = equipment.some(([slot, item]) =>
    slot === 'main-hand' && exactItem(item, interactionSourceIds.voltaxic, 'variant-2'));
  const hasQuiver = equipment.some(([slot, item]) =>
    slot === 'off-hand' && exactItem(item, interactionSourceIds.beyondReach));
  const hasYoke = equipment.some(([slot, item]) =>
    slot === 'amulet' && exactItem(item, interactionSourceIds.yoke, 'variant-2'));
  const hasFocus = supports.has(interactionSourceIds.elementalFocus);
  const hasPyre = supports.has(interactionSourceIds.xophsPyre);
  const missing = [!hasVoltaxic && 'current Voltaxic Rift', !hasQuiver && 'Beyond Reach', !hasYoke && 'current Yoke of Suffering']
    .filter((name): name is string => !!name);
  const state: InteractionCheck['state'] = hasFocus
    ? 'conflict'
    : missing.length
      ? 'source-removed'
      : 'condition-unconfirmed';
  const detail = hasFocus
    ? 'Elemental Focus linked to ' + supports.get(interactionSourceIds.elementalFocus) + ' prevents elemental ailments from that skill and conflicts with this route.'
    : missing.length
      ? `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} absent from active sources. ${hasQuiver ? '' : 'Freeze and Electrocute buildup sources are lost with Beyond Reach. '}${hasVoltaxic ? 'The Voltaxic Shock permission remains.' : 'The Voltaxic Shock permission is also absent.'}${hasPyre ? ' The separate Xoph’s Pyre Ignite path remains.' : ''}`
      : `The exact source rules remain. Beyond Reach supplies Freeze and Electrocute buildup, Voltaxic Rift supplies Shock chance, and Yoke counts distinct elemental ailments. Application, threshold and target overlap are unconfirmed.${hasPyre ? ' Xoph’s Pyre also supplies a separate Ignite path.' : ''}`;
  const main: InteractionCheck = {
    id: ailmentInteractionId,
    label: stateLabel(state),
    state,
    detail,
    evidence: [
      'Voltaxic Rift · unique:345@variant-2 · Chaos hits can contribute to Shock chance.',
      'Beyond Reach · unique:254 · adds Freeze and Electrocute buildup; quiver slot required.',
      'Yoke of Suffering · unique:270@variant-2 · counts distinct elemental ailments on your enemy.',
      'Conditions: an ailment must apply and overlap on the target. This is not a DPS estimate.',
    ],
    sources: [
      source(sourceEntityIds.voltaxic, 'Voltaxic Rift · Shock chance', hasVoltaxic, hasVoltaxic ? 'Rule retained in active equipment.' : 'Current variant is absent from active equipment.'),
      source(sourceEntityIds.beyondReach, 'Beyond Reach · Freeze and Electrocute buildup', hasQuiver, hasQuiver ? 'Rule retained in active equipment.' : 'Quiver source is absent from active equipment.'),
      source(sourceEntityIds.yoke, 'Yoke of Suffering · ailment payoff', hasYoke, hasYoke ? 'Current variant retained in active equipment.' : 'Current variant is absent from active equipment.'),
      ...(hasFocus ? [source(sourceEntityIds.elementalFocus, 'Elemental Focus · conflict', true, 'Enabled support in an active skill group prevents elemental ailments.')] : []),
      ...(hasPyre ? [source(sourceEntityIds.xophsPyre, 'Xoph’s Pyre · alternate Ignite path', true, 'Enabled support in an active skill group provides a separate Ignite permission.')] : []),
    ],
  };
  const alternate: InteractionCheck = {
    id: 'alternate-ignite-path',
    label: hasPyre ? 'Rule still present' : 'Alternate path',
    state: hasPyre ? 'rule-still-present' : 'condition-unconfirmed',
    detail: hasPyre
      ? 'Enabled Xoph’s Pyre support provides a separate Ignite permission. Application and target overlap are unconfirmed.'
      : 'Xoph’s Pyre could allow Ignite. Check the link on the selected skill and confirm that it can apply ailments.',
    evidence: [
      'Xoph’s Pyre · Metadata/Items/Gem/SupportGemXophsPyre · separate Ignite permission.',
      'An enabled rule is not evidence that Ignite lands or overlaps on a boss.',
    ],
    sources: [source(sourceEntityIds.xophsPyre, 'Xoph’s Pyre · alternate Ignite path', hasPyre, hasPyre ? 'Enabled support in an active skill group.' : 'Not enabled in an active skill group.')],
  };
  return [main, alternate];
}

export function trialWithoutSource(build: Build, id: string): Build {
  const clone = JSON.parse(JSON.stringify(build)) as Record<string, unknown>;
  if (id === interactionSourceIds.beyondReach) {
    const setId = String(clone.weaponSet === 2 || clone.weaponSet === 3 ? clone.weaponSet : 1);
    for (const source of [record(clone.equipment), record(record(clone.weaponSets)?.[setId])]) {
      if (source) {
        for (const [slot, item] of Object.entries(source)) {
          if (exactItem(item, id)) source[slot] = null;
        }
      }
    }
  } else if (id === interactionSourceIds.elementalFocus || id === interactionSourceIds.xophsPyre) {
    if (Array.isArray(clone.poe2Skills) && activeSupportIds(build).has(id)) {
      const setId = clone.weaponSet === 2 || clone.weaponSet === 3 ? clone.weaponSet : 1;
      for (const row of clone.poe2Skills) {
        const group = record(row);
        if (!group || group.enabled === false || Number(group.weaponSet ?? 1) !== setId || !Array.isArray(group.supports)) continue;
        if (group.selected !== true && clone.poe2Skills.some(other =>
          record(other)?.selected === true && Number(record(other)?.weaponSet ?? 1) === setId)) continue;
        const metadata = record(group.supportMetadata);
        if (record(metadata?.[id])?.enabled === false) continue;
        group.supports = group.supports.filter(supportId => supportId !== id);
        if (metadata) delete metadata[id];
      }
    }
  }
  return clone as Build;
}

export function stateLabel(state: InteractionCheck['state']): string {
  return {
    'rule-still-present': 'Rule still present',
    'condition-unconfirmed': 'Condition unconfirmed',
    'source-removed': 'Source removed',
    conflict: 'Conflict',
  }[state];
}

export function readProtectedInteractions(raw: string | null): ProtectedInteractionStore {
  if (raw === null) return { version: 1, interactions: [] };
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
      (value as { version?: unknown }).version !== 1 ||
      !Array.isArray((value as { interactions?: unknown }).interactions)) return { version: 1, interactions: [] };
    const interactions = (value as { interactions: unknown[] }).interactions.filter((row): row is ProtectedInteraction =>
      !!row && typeof row === 'object' && !Array.isArray(row) &&
      typeof (row as ProtectedInteraction).id === 'string' &&
      typeof (row as ProtectedInteraction).buildId === 'string' &&
      typeof (row as ProtectedInteraction).title === 'string' &&
      Number.isFinite((row as ProtectedInteraction).protectedAt));
    return { version: 1, interactions: interactions.slice(0, 200) };
  } catch { return { version: 1, interactions: [] }; }
}
