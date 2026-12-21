import type { Poe2Modifier } from './model.ts';

/** Unconditional elemental damage taken modifier. Matching Adaptation
 * modifiers require separate state and must remain unresolved.
 */
export function mapElementalDamageTaken(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^(\d+(?:\.\d+)?)% less Elemental Damage taken$/i.exec(line);
  if (!match || Number(match[1]) > 100) return undefined;
  return [{ id, stat: 'elementalDamageTaken', kind: 'MORE', value: -Number(match[1]) }];
}
