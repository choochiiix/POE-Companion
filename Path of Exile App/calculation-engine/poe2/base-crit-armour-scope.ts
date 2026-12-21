import type { Poe2Modifier } from './model.ts';

/** Complete source clauses for base spell critical chance and body armour scaling. */
export function mapBaseCritArmourScope(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const crit = /^Base Critical Hit Chance for Spells is (\d+(?:\.\d+)?)%$/i.exec(line);
  if (crit && Number(crit[1]) <= 100) return [{
    id, stat: 'spellBaseCritChanceOverride', kind: 'BASE', value: Number(crit[1]),
  }];
  const armour = /^(\d+(?:\.\d+)?)% (more|less) Armour from Equipped Body Armour$/i.exec(line);
  if (armour) {
    const value = Number(armour[1]) * (armour[2]!.toLowerCase() === 'less' ? -1 : 1);
    if (value >= -100) return [{
      id, stat: 'armour', kind: 'MORE', value, equippedDefenceClass: 'Body Armour',
    }];
  }
  return undefined;
}
