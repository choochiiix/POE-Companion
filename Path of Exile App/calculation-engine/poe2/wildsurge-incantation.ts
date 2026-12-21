import type { Poe2Modifier, Poe2UnsupportedIssue } from './model.ts';
import type { Poe2LineContext } from './scoped-stat-lines.ts';

export interface WildsurgeMapping {
  readonly modifiers: readonly Poe2Modifier[];
  readonly issues: readonly Poe2UnsupportedIssue[];
}

/**
 * PoB2 ModParser uses KeywordFlag.Spell and SkillTypeList {Storm, Plant}.
 * ModStore matches any member of the list. Cost and duration remain separate.
 */
export function mapWildsurgeIncantation(
  text: string, id: string, context: Poe2LineContext | undefined,
): WildsurgeMapping | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key)
    .replace(/•/g, '').replace(/\s+/g, ' ').trim();
  const match = /^Storm and Plant Spells: deal (\d+(?:\.\d+)?)% more damage cost (\d+(?:\.\d+)?)% less have (\d+(?:\.\d+)?)% less duration$/i.exec(plain);
  if (!match) return undefined;
  if (context?.kind === 'attack') return { modifiers: [], issues: [] };
  if (!context?.kind || !context.skillTypes) {
    return { modifiers: [], issues: [{ effect: `${id}: Storm or Plant spell applicability is unknown.`,
      domains: ['offence', 'cost', 'duration'] }] };
  }
  if (!context.skillTypes.some(type => ['storm', 'plant'].includes(type.toLowerCase())))
    return { modifiers: [], issues: [] };
  return {
    modifiers: [{ id, stat: 'damage', kind: 'MORE', value: Number(match[1]), scope: 'global',
      skillId: context.skillId, skillKind: 'spell' }],
    issues: [{ effect: `${id}: ${match[2]}% less Storm or Plant spell cost.`, domains: ['cost'] },
      { effect: `${id}: ${match[3]}% less Storm or Plant spell duration.`, domains: ['duration'] }],
  };
}
