import type { Poe2Modifier } from './model.ts';

/** PoB2 DoubledInherentAttributeBonuses is a flag, so multiple copies do not stack. */
export function mapDoubledInherentAttributeBonuses(text: string, id: string): Poe2Modifier | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key).trim().replace(/[.,;]+$/, '');
  return /^(?:Inherent bonuses gained from Attributes|Inherent bonuses from Intelligence, Strength and Dexterity) are doubled$/i.test(plain)
    ? { id, stat: 'doubledInherentAttributeBonuses', kind: 'BASE', value: 1, scope: 'global' }
    : undefined;
}

export function mapHalvedLifeFromStrength(text: string, id: string): Poe2Modifier | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key).trim().replace(/[.,;]+$/, '');
  return /^Inherent Life granted by Strength is halved$/i.test(plain)
    ? { id, stat: 'halvedLifeFromStrength', kind: 'BASE', value: 1, scope: 'global' } : undefined;
}

/** The skill-cost conversion is a separate effect and must be handled separately. */
export function mapNoManaOverride(text: string, id: string): Poe2Modifier | undefined {
  const plain = text.trim().replace(/[.,;]+$/, '');
  return /^You have no Mana$/i.test(plain)
    ? { id, stat: 'noManaOverride', kind: 'BASE', value: 1, scope: 'global' } : undefined;
}
