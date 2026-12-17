import { createItem, eligibleMods, type Engine, type Item, type RolledModifier } from './engine.ts';

/** Recover a local item only from the exact crafted-item bridge shape. */
export function recover(engine: Engine, raw: unknown): Item {
  const fail = (): never => { throw new Error('Saved item is unresolved or uses unsupported data.'); };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail();
  const value = raw as Record<string, unknown>;
  if (value.crafted !== true || value.baseId !== engine.base.id || !Number.isInteger(value.level) ||
      (value.level as number) < 1 || (value.level as number) > 100 ||
      !['Normal', 'Magic', 'Rare'].includes(String(value.rarity)) || !Array.isArray(value.explicit) ||
      !Array.isArray(value.sockets) || !Number.isInteger(value.quality) || typeof value.qualityType !== 'string') return fail();
  const rarity = ({ Normal: 'normal', Magic: 'magic', Rare: 'rare' } as const)[value.rarity as 'Normal' | 'Magic' | 'Rare'];
  const quality = value.quality as number;
  if (quality !== 0 || value.qualityType || value.unresolvedLines || value.clipboardText) return fail();
  const sockets = value.sockets;
  if (sockets.length !== 0) return fail();
  let fracturedId: string | undefined;
  let craftedId: string | undefined;
  const modifiers: RolledModifier[] = value.explicit.map((entry): RolledModifier => {
    if (!entry || typeof entry !== 'object') return fail();
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.fractured !== 'boolean' || typeof row.crafted !== 'boolean' || !Array.isArray(row.stats)) return fail();
    const mod = engine.byId.get(row.id);
    if (!mod || row.stats.length !== mod.stats.length) return fail();
    const values: Record<string, number> = {};
    for (const stat of mod.stats) {
      const matching = row.stats.find(candidate => candidate && typeof candidate === 'object' && (candidate as Record<string, unknown>).id === stat.id) as Record<string, unknown> | undefined;
      if (!matching || typeof matching.min !== 'number' || matching.min !== matching.max) return fail();
      if (!Number.isSafeInteger(matching.min)||stat.min===null||stat.max===null||
          matching.min<Math.min(stat.min,stat.max)||matching.min>Math.max(stat.min,stat.max))return fail();
      values[stat.id] = matching.min;
    }
    if (row.fractured) { if (fracturedId) return fail(); fracturedId = row.id; }
    if (row.crafted) { if (craftedId) return fail(); craftedId = row.id; }
    return { id: row.id, values };
  });
  const start=createItem(engine.base,value.level as number,rarity)
  if(craftedId || rarity==='normal'&&modifiers.length || !Array.isArray(value.implicit) ||
    value.implicit.length!==engine.base.implicit.length || engine.base.implicit.some(m=>m.stats.some(s=>s.min!==s.max)))return fail()
  for(let i=0;i<modifiers.length;i++){
    if(!eligibleMods(engine,{...start,modifiers:modifiers.slice(0,i)}).some(m=>m.mod.id===modifiers[i]!.id))return fail()
  }
  return {
    base: engine.base, itemLevel: value.level as number, rarity, modifiers,
    sockets: sockets as Item['sockets'], quality, qualityType: value.qualityType,
    ...(fracturedId ? { fracturedId } : {}), ...(craftedId ? { craftedId } : {}),
  };
}
