import { siblingEngine, type Engine, type Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { tierLabel } from '../../../../../crafting-engine/poe2/pool-inspection.ts';
import { sanctifiedValues } from '../../../../../crafting-engine/poe2/incursion.ts';
import { buildItemInstance } from '../item-editor/item-bridge.ts';
import type { SessionState } from '../workshop-model.ts';

export function comparisonPoint(row: SessionState, step = row.session.step) {
  const history = row.session.history;
  if (!Number.isInteger(step) || step < 0 || step > history.length) throw Error('Unavailable history step.');
  const item = step === row.session.step ? row.session.item : history[step]!.before;
  const engine = siblingEngine(row.session.engine, item.base.id);
  if (!engine) throw Error('Historical base unavailable.');
  const costs: Record<string, number> = {};
  for (const entry of history.slice(0, step)) {
    for (const id of entry.costs) costs[id] = (costs[id] ?? 0) + (entry.amounts?.[id] ?? 1);
  }
  return { item, engine, step, costs, label: row.label };
}
export type ComparisonPoint = ReturnType<typeof comparisonPoint>;

type Roll = { id: string; raw?: number; effective?: number; min: number | null; max: number | null };
type Line = {
  id: string; family: string; scope: 'implicit' | 'prefix' | 'suffix' | 'other';
  text: string; title: string; tier: string; instance?: string; origin?: string; rolls: Roll[];
};
function collect(point: ComparisonPoint): Line[] {
  const { item, engine } = point;
  const model = buildItemInstance(item, engine, 'diff', point.step);
  const implicit = itemImplicits(item);
  const explicit = item.modifiers.map((roll, index): Line => {
    const mod = engine.byId.get(roll.id)!;
    const rendered = model.explicit[index]!;
    const sanctified = sanctifiedValues(item, 'explicit', index);
    return {
      id: roll.id, instance: roll.instanceId, origin: roll.origin,
      family: engine.familyById.get(roll.id) ?? mod.family ?? roll.id,
      scope: mod.affixType === 'prefix' || mod.affixType === 'suffix' ? mod.affixType : 'other',
      title: mod.name ?? mod.id, text: rendered.text, tier: tierLabel(engine, mod),
      rolls: mod.stats.filter(stat => stat.id !== 'dummy_stat_display_nothing').map(stat => {
        const raw = roll.values[stat.id];
        const effective = rendered.stats.find(row => row.id === stat.id);
        return { id: stat.id, raw, effective: sanctified?.[stat.id] ?? (raw !== undefined && effective?.min === effective?.max ? effective?.min ?? undefined : undefined),
          min: stat.min, max: stat.max };
      }),
    };
  });
  return [...implicit.map((line, index): Line => {
    const raw = item.implicitRolls?.[index]?.values;
    const rendered = model.implicit[index]!;
    const sanctified = sanctifiedValues(item, 'implicit', index);
    return { id: line.id, family: line.id, scope: 'implicit', title: 'Implicit', text: rendered.text, tier: '—',
      rolls: line.stats.map(stat => {
        const value = raw?.[stat.id];
        const effective = rendered.stats.find(row => row.id === stat.id);
        return { id: stat.id, raw: value, effective: sanctified?.[stat.id] ?? (value !== undefined && effective?.min === effective?.max ? effective?.min ?? undefined : undefined),
          min: stat.min, max: stat.max };
      }) };
  }), ...explicit];
}

function equalLine(a: Line, b: Line) {
  return a.id === b.id && a.text === b.text && a.tier === b.tier &&
    a.origin === b.origin && JSON.stringify(a.rolls) === JSON.stringify(b.rolls);
}

export function comparePoints(a: ComparisonPoint, b: ComparisonPoint) {
  const before = collect(a), after = collect(b);
  const remaining = new Set(after.map((_, index) => index));
  const matches = before.map(line => {
    const candidates = [...remaining].filter(index => after[index]!.scope === line.scope);
    const index = candidates.find(index => line.instance && after[index]!.instance === line.instance && after[index]!.family === line.family)
      ?? candidates.find(index => after[index]!.id === line.id)
      ?? candidates.find(index => after[index]!.family === line.family);
    if (index === undefined) return { before: line, after: undefined, change: 'Removed' as const };
    remaining.delete(index);
    const next = after[index]!;
    const change = equalLine(line, next) ? 'Unchanged' : line.id !== next.id || line.tier !== next.tier ? 'Tier / identity changed' : 'Roll / effect changed';
    return { before: line, after: next, change };
  });
  const mods = [...matches, ...[...remaining].map(index => ({ before: undefined, after: after[index]!, change: 'Added' }))];
  const spend = [...new Set([...Object.keys(a.costs), ...Object.keys(b.costs)])]
    .map(id => ({ id, before: a.costs[id] ?? 0, after: b.costs[id] ?? 0 }))
    .map(row => ({ ...row, delta: row.after - row.before })).sort((x,y) => Math.abs(y.delta) - Math.abs(x.delta));
  const describe = (item: Item, engine: Engine) => {
    const model = buildItemInstance(item, engine, 'diff', 0);
    return {
      Base: item.base.name, Rarity: item.rarity, 'Item level': item.itemLevel,
      Quality: (item.quality ?? 0) + '% ' + (item.qualityType ?? ''),
      'Socket layout': item.sockets.map(s => s?.name ?? 'Empty').join(' · ') || 'No sockets',
      Fractured: item.fracturedId ?? 'No',
      'Granted skills': item.grantedSkills?.ids.join(' · ') ?? 'None',
      'Item status': item.special?.destroyed ? 'Destroyed' : item.pending || item.forgemark ? 'Decision pending' : item.corruption ? 'Corrupted' : 'Available',
      ...Object.fromEntries(Object.entries(model.baseStats).map(([key,value]) => [key.replaceAll('_', ' '), value])),
    } as Record<string, string | number>;
  };
  const left = describe(a.item, a.engine), right = describe(b.item, b.engine);
  const facts = [...new Set([...Object.keys(left), ...Object.keys(right)])].map(label => ({ label, before: left[label], after: right[label] }))
    .filter(row => row.before !== row.after);
  return { mods, spend, facts };
}
