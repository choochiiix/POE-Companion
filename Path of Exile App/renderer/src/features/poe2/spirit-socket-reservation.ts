import { isSocketableSpiritSkill, socketedSkillKind } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';

export function socketedSpiritReservation(
  skillId: string, socketedIds: unknown, lines: readonly unknown[], gems: readonly SkillGem[],
): { sourceId: string; cost: number } | undefined {
  const kind = socketedSkillKind(skillId);
  if (!kind || !Array.isArray(socketedIds) || socketedIds.length > 100 ||
      !socketedIds.every(id => typeof id === 'string' &&
        gems.some(gem => gem.id === id && isSocketableSpiritSkill(gem, kind))) ||
      new Set(socketedIds).size !== socketedIds.length) return undefined;
  const sourceId = kind === 'curse' ? 'blasphemy_base_spirit_reservation_per_socketed_curse'
    : 'enduring_legacy_base_spirit_reservation_per_socketed_banner';
  const matches = lines.filter(value => value && typeof value === 'object' &&
    Array.isArray((value as { sourceIds?: unknown }).sourceIds) &&
    ((value as { sourceIds: unknown[] }).sourceIds).includes(sourceId));
  if (matches.length !== 1) return undefined;
  const line = matches[0] as { sourceIds: unknown[]; text?: unknown; valuesById?: Record<string, unknown> };
  const value = line.valuesById?.[sourceId];
  const label = kind === 'curse' ? 'Curse' : 'Banner skill';
  if (line.sourceIds.length !== 1 || typeof value !== 'number' || !Number.isSafeInteger(value) ||
      value < 0 || line.text !== 'Reserves ' + value + ' Spirit per socketed ' + label) return undefined;
  return { sourceId, cost: value * socketedIds.length };
}
