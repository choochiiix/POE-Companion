import type { Check, Decision } from './compare.ts';
import type { Impact, ImpactKey } from './impact.ts';

const order: ImpactKey[] = [
  'life', 'mana', 'energyShield', 'spirit', 'armour', 'evasion',
  'strength', 'dexterity', 'intelligence', 'accuracy', 'averageHit', 'hitDps',
  'fire', 'cold', 'lightning', 'chaos',
];

export type ImpactRow = {
  key: ImpactKey;
  before: number | null;
  goal?: number;
  cells: { impact?: Impact; check?: Check }[];
};

/** Use the union of changing stats so the rows stay put when switching slots.
 * A capped resistance can lose headroom without changing its effective value. */
export function impactRows(destinations: Decision[]) {
  const changes: ImpactRow[] = [];
  const unchanged: ImpactRow[] = [];
  const unverified: ImpactRow[] = [];
  for (const key of order) {
    const cells = destinations.map(row => ({
      check: row.checks.find(check => check.key === key),
      impact: row.impact?.find(value => value.key === key),
    }));
    const goal = cells.find(cell => cell.check)?.check?.goal;
    const before = cells.find(cell => cell.impact)?.impact?.before ??
      cells.find(cell => cell.check?.before != null)?.check?.before ?? null;
    const changed = cells.some(({ impact, check }) => {
      const pair = impact ?? check;
      return pair && pair.before != null && pair.value != null && (pair.before !== pair.value ||
        impact?.uncapped !== impact?.beforeUncapped || impact?.maximum !== impact?.beforeMaximum);
    });
    const row = { key, goal, before, cells };
    if (changed) changes.push(row);
    else if (goal != null) {
      if (cells.some(({ check }) => !check || check.status === 'unknown')) unverified.push(row);
      else unchanged.push(row);
    }
  }
  return { changes, unchanged, unverified };
}
