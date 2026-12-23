import { createEngine, type ModRecord } from '../../../../../crafting-engine/poe2/engine.ts';
import { nativeSockets } from '../../../../../crafting-engine/poe2/augments.ts';
import { structuredSnapshot } from '../item-editor/item-bridge.ts';
import type { ItemData, StoredItemSnapshot, VaultEntry } from './model.ts';

// V1 had no duplicate raw rolls on the equipped item. The separate draft is
// still authoritative. Keep the old snapshot through unrelated metadata saves.
const originals = new WeakMap<StoredItemSnapshot, StoredItemSnapshot>();

export function archiveEntries(entries: VaultEntry[]) {
  return entries.map(entry => {
    const original = originals.get(entry.snapshot);
    return original ? { ...entry, snapshot: original } : entry;
  });
}

type DisplayLine = { id: string; text: string; stats: { id: string; min: number }[] };
const oldDisplayIds = new Set([
  'SpearImplicitDisplaySpearThrow1', 'ShieldImplicitDisplayRaiseShield1', 'BucklerImplicitDisplayParry1',
]);

// Reproduce the previous integer-only renderer from the validated definition,
// never from submitted tooltip text. A unit conversion used to show raw stat IDs.
function oldLine(line: DisplayLine, def: Pick<ModRecord, 'id' | 'stats' | 'text'> & { name?: string | null }) {
  const text = oldDisplayIds.has(def.id) ? def.id : def.text || def.name || def.id;
  const values = Object.fromEntries(line.stats.map(s => [s.id, s.min]));
  const unresolved = 'Unresolved · ' + def.id + ' · ' +
    line.stats.map(s => s.id + ' = ' + s.min).join(' / ');
  const variable = def.stats.filter(s => s.min !== s.max);
  if (def.stats.some(s => s.min === s.max && s.min !== values[s.id]))
    return { ...line, text: unresolved };
  if (!variable.length) return { ...line, text };
  const ranges = [...text.matchAll(/\((-?\d+)[–-](-?\d+)\)/g)];
  const used = new Set<string>();
  if (ranges.length !== variable.length) return { ...line, text: unresolved };
  let result = text;
  for (const range of ranges) {
    const matches = variable.filter(s => s.min === Number(range[1]) && s.max === Number(range[2]));
    const id = matches[0]?.id;
    if (matches.length !== 1 || !id || used.has(id) || values[id] === undefined)
      return { ...line, text: unresolved };
    used.add(id);
    result = result.replace(range[0], String(values[id]));
  }
  return { ...line, text: result };
}

export function readStructuredSnapshot(
  data: ItemData, stored: StoredItemSnapshot, ordered: (value: unknown) => string,
) {
  const { raw, item } = stored;
  if (!raw) throw Error('Structured item needs raw values.');
  const legacy = item.rawImplicitRolls === undefined && item.rawExplicitRolls === undefined &&
    raw.modifiers.every(row => Object.keys(row).every(k => k === 'id' || k === 'values')) &&
    raw.special === undefined && raw.retainedCrafts === undefined && raw.craftedId === undefined;
  const base = data.catalog.bases.find(b => b.id === raw.baseId);
  if (!base) throw Error('Unknown structured item base.');
  const draft = legacy ? structuredClone(raw) : raw;
  if (legacy) while (draft.sockets.length < nativeSockets(base)) draft.sockets.push(null);
  const canonical = structuredSnapshot(data, draft);
  if (ordered(item) === ordered(canonical.item)) return canonical;
  if (legacy) {
    const engine = createEngine(data.catalog, base);
    const copy = structuredClone(canonical.item);
    delete copy.rawImplicitRolls;
    delete copy.rawExplicitRolls;
    copy.sockets = (copy.sockets as unknown[]).slice(0, raw.sockets.length);
    const implicit = (copy.implicit as DisplayLine[]).map((line, i) => oldLine(line, base.implicit[i]!));
    const explicit = (copy.explicit as DisplayLine[]).map(line => oldLine(line, engine.byId.get(line.id)!));
    if (ordered(item) === ordered({ ...copy, implicit, explicit, modifiers: [...implicit, ...explicit] })) {
      originals.set(canonical, stored);
      return canonical;
    }
  }
  throw Error('Raw rolls and equipment snapshot disagree.');
}
