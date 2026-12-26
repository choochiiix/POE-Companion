import { createEngine, type ModRecord } from '../../../../../crafting-engine/poe2/engine.ts';
import { nativeSockets } from '../../../../../crafting-engine/poe2/augments.ts';
import { structuredSnapshot } from '../item-editor/item-bridge.ts';
import { augmentTarget, type AugmentRecord } from '../augments.ts';
import type { ItemData, StoredItemSnapshot, VaultEntry } from './model.ts';

// V1 had no duplicate raw rolls on the equipped item. The separate draft is
// still authoritative. Keep the old snapshot through unrelated metadata saves.
const originals = new WeakMap<StoredItemSnapshot, StoredItemSnapshot>();
const readOnlyLegacy = new WeakSet<StoredItemSnapshot>();
const ordered = (value: unknown) => JSON.stringify(value, (_key, row) => row && typeof row === 'object' && !Array.isArray(row)
  ? Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]])) : row);

export function isReadOnlyLegacySnapshot(snapshot: StoredItemSnapshot) {
  return readOnlyLegacy.has(snapshot);
}

export const redactedClipboardWarning =
  'Original clipboard text was omitted from the backup. Paste the full item again before equipping it.';

export function legacyHandoffBlock(snapshot: StoredItemSnapshot) {
  if (snapshot.warnings.includes(redactedClipboardWarning)) return redactedClipboardWarning;
  return isReadOnlyLegacySnapshot(snapshot)
    ? 'Legacy Augment evidence is incomplete. This item is available as a read-only reference and cannot be equipped.'
    : null;
}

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

function sameLegacyLines(oldValue: unknown, currentValue: unknown, canonicalValue: unknown = currentValue) {
  if (!Array.isArray(oldValue) || !Array.isArray(currentValue) || !Array.isArray(canonicalValue) ||
      oldValue.length !== currentValue.length || oldValue.length !== canonicalValue.length) return false;
  return oldValue.every((oldLine, index) => {
    const current = currentValue[index];
    const canonical = canonicalValue[index];
    if (!oldLine || !current || !canonical || typeof oldLine !== 'object' || typeof current !== 'object' ||
        typeof canonical !== 'object') return false;
    const omitText = (line: Record<string, unknown>) => Object.fromEntries(
      Object.entries(line).filter(([key]) => key !== 'text'));
    const old = oldLine as Record<string, unknown>;
    return ordered(omitText(old)) === ordered(omitText(current as Record<string, unknown>)) &&
      (old.text === (current as Record<string, unknown>).text || old.text === (canonical as Record<string, unknown>).text);
  });
}

function legacySocketProjection(data: ItemData, item: Record<string, unknown>, raw: NonNullable<StoredItemSnapshot['raw']>,
  base: ItemData['catalog']['bases'][number], canonical: StoredItemSnapshot, ordered: (value: unknown) => string) {
  const itemSockets = item.sockets as Array<Record<string, unknown> | null> | undefined;
  if (!itemSockets || itemSockets.length !== raw.sockets.length ||
      !itemSockets.every((socket, index) => socket?.id === raw.sockets[index]?.id &&
        (socket === null) === (raw.sockets[index] === null))) return false;
  const tags = Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === 'string') : [];
  for (const [index, socket] of itemSockets.entries()) {
    if (!socket) continue;
    if (Object.keys(socket).some(key => !['id','name','effects','icon','limit','level'].includes(key))) return false;
    const record = data.augments.find(row => row.id === socket.id) as AugmentRecord | undefined;
    const target = record && augmentTarget(record, base.itemClass, tags);
    if (!record || !target || socket.name !== record.name || socket.icon !== record.icon ||
        ordered(socket.effects) !== ordered(target.effects) ||
        (socket.limit !== undefined && socket.limit !== record.limit) ||
        (socket.level !== undefined && socket.level !== record.level) ||
        raw.sockets[index]?.id !== record.id) return false;
  }
  const oldComparable = item;
  const currentComparable = structuredClone(canonical.item);
  delete currentComparable.rawImplicitRolls;
  delete currentComparable.rawExplicitRolls;
  const { sockets: _oldSockets, implicit: oldImplicit, explicit: oldExplicit, modifiers: oldModifiers, ...oldRest } = oldComparable;
  const { sockets: _canonicalSockets, implicit: currentImplicit, explicit: currentExplicit,
    modifiers: currentModifiers, ...canonicalRest } = currentComparable;
  const engine = createEngine(data.catalog, base);
  const expectedImplicit = (canonical.item.implicit as DisplayLine[]).map((line, index) =>
    oldLine(line, base.implicit[index]!));
  const expectedExplicit = (canonical.item.explicit as DisplayLine[]).map(line =>
    oldLine(line, engine.byId.get(line.id)!));
  return ordered(oldRest) === ordered(canonicalRest) &&
    sameLegacyLines(oldImplicit, expectedImplicit, canonical.item.implicit) &&
    sameLegacyLines(oldExplicit, expectedExplicit, canonical.item.explicit) &&
    sameLegacyLines(oldModifiers, [...expectedImplicit, ...expectedExplicit], canonical.item.modifiers);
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
  let canonical: StoredItemSnapshot;
  try { canonical = structuredSnapshot(data, draft); }
  catch (error) {
    if (!legacy) throw error;
    const safeRaw = { ...draft, sockets: Array(nativeSockets(base)).fill(null) };
    const blank = structuredSnapshot(data, safeRaw);
    if (!legacySocketProjection(data, item, raw, base, blank, ordered)) throw error;
    const reference: StoredItemSnapshot = { item: structuredClone(item), status: 'reference',
      warnings: [...stored.warnings, 'Legacy Augment transformation is retained as a read-only reference. Its original operation cannot be reconstructed safely.'] };
    originals.set(reference, stored);
    readOnlyLegacy.add(reference);
    return reference;
  }
  if (ordered(item) === ordered(canonical.item)) return canonical;
  if (legacy) {
    const engine = createEngine(data.catalog, base);
    const copy = structuredClone(canonical.item);
    delete copy.rawImplicitRolls;
    delete copy.rawExplicitRolls;
    copy.sockets = (copy.sockets as unknown[]).slice(0, raw.sockets.length);
    // Previous-main snapshots serialized only the Augment identity and display
    // data. socketBound was added later and must not invalidate those bytes.
    copy.sockets = (copy.sockets as Array<Record<string, unknown> | null>).map(socket => {
      if (socket) delete socket.socketBound;
      return socket;
    });
    const implicit = (copy.implicit as DisplayLine[]).map((line, i) => oldLine(line, base.implicit[i]!));
    const explicit = (copy.explicit as DisplayLine[]).map(line => oldLine(line, engine.byId.get(line.id)!));
    if (ordered(item) === ordered({ ...copy, implicit, explicit, modifiers: [...implicit, ...explicit] })) {
      originals.set(canonical, stored);
      return canonical;
    }
    if (legacySocketProjection(data, item, raw, base, canonical, ordered)) {
      const referenceItem = structuredClone(item);
      const reference: StoredItemSnapshot = { item: referenceItem, status: 'reference',
        warnings: [...stored.warnings, 'Legacy Augment evidence is no longer complete for equipment handoff. Kept as a read-only reference.'] };
      originals.set(reference, stored);
      readOnlyLegacy.add(reference);
      return reference;
    }
  }
  throw Error('Raw rolls and equipment snapshot disagree.');
}
