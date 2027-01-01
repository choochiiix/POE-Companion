import { parseItem } from '../interop/paste.ts';
import { availableEquipmentSlots, type Poe2ItemRecord } from '../character-model.ts';
import { validateEquipmentItem } from '../platform.ts';
import type { ItemCatalogData } from '../items-types.ts';
import type { StoredItemSnapshot } from '../item-editor/item-bridge.ts';

export const maxInboxItems = 24;
export const maxBatchLength = maxInboxItems * 16000;
export type InboxEntry = { id: string; raw: string; saved?: boolean };
export type ReviewedEntry = InboxEntry & {
  parsed?: ReturnType<typeof parseItem>;
  error?: string;
};

type InboxState = {
  draft: string;
  entries: InboxEntry[];
  savedDraft: string[];
};

/** Item text starts at a Rarity header, optionally immediately after Item Class.
 * The separators inside a normal game item are deliberately kept intact.
 */
export function splitClipboardBatch(raw: string): string[] {
  if (!raw.trim()) return [];
  if (raw.length > maxBatchLength) throw Error('Clipboard batch exceeds 384,000 characters.');
  const headers = [...raw.matchAll(/^(?:Item Class: [^\r\n]+\r?\n)?Rarity: [^\r\n]+(?=\r?$)/gm)];
  const starts = headers.map(header => header.index);
  if (!starts.length || starts[0] > 0 && raw.slice(0, starts[0]).trim()) starts.unshift(0);
  else starts[0] = 0;
  if (starts.length > maxInboxItems) throw Error('Review at most 24 clipboard items at a time.');
  return starts.map((start, index) => raw.slice(start, starts[index + 1])).filter(text => text.trim());
}

export function draftEntries(raw: string, saved: string[]): InboxEntry[] {
  return splitClipboardBatch(raw).map((text, index) => ({
    id: 'draft-' + index, raw: text, saved: saved.includes(text + '\0' + index),
  }));
}

export function reviewEntry(entry: InboxEntry, data: ItemCatalogData): ReviewedEntry {
  try {
    const parsed = parseItem(entry.raw, data);
    validateEquipmentItem(parsed.instance);
    return { ...entry, parsed };
  }
  catch (error) { return { ...entry, error: error instanceof Error ? error.message : String(error) }; }
}

// A unique can have a broader class than its base (Shield vs TowerShield).
// These destinations are for reading the pasted rolls only.
export function uniqueReferenceSlots(
  build: Record<string, unknown>, parsed: NonNullable<ReviewedEntry['parsed']>, catalog?: ItemCatalogData,
) {
  const item: Poe2ItemRecord = parsed.instance;
  if (!catalog || item.rarity !== 'Unique' || !item.itemId || !item.baseId ||
      parsed.record.id !== item.itemId || parsed.record.baseId !== item.baseId) return [];
  const unique = catalog.uniques.find(row => row.id === item.itemId && row.baseId === item.baseId);
  const base = catalog.bases.find(row => row.id === item.baseId);
  if (!base || !unique || unique.itemClass !== item.itemClass) return [];
  return availableEquipmentSlots(build).filter(slot => {
    const position = slot === 'ring-three' ? 'ring-two' : slot;
    return parsed.slots.includes(position) && unique.allowedSlots.includes(position) &&
      base.allowedSlots.includes(position);
  });
}

export function referenceSnapshot(row: ReviewedEntry): StoredItemSnapshot {
  if (!row.parsed) throw Error('Choose a recognized equipment item.');
  return {
    status: 'reference',
    item: structuredClone(row.parsed.instance),
    warnings: ['Clipboard text retained. Rolls, quality and sockets are unverified.'],
  };
}

// Session-only inbox shared by the existing Character, Items and Workshop
// entry points. Nothing is written to storage until an explicit Vault save.
let state: InboxState = { draft: '', entries: [], savedDraft: [] };
const listeners = new Set<() => void>();
function update(next: InboxState) {
  state = next;
  listeners.forEach(listener => listener());
}
export const clipboardInbox = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  getSnapshot() { return state; },
  edit(draft: string) {
    let savedDraft: string[] = [];
    try {
      savedDraft = draftEntries(draft, state.savedDraft)
        .filter(row => row.saved).map(row => row.raw + '\0' + row.id.slice(6));
    } catch { /* Oversized text is retained for correction in the editor. */ }
    update({ ...state, draft, savedDraft });
  },
  add() {
    const draft = draftEntries(state.draft, state.savedDraft);
    if (!draft.length) return;
    if (draft.length + state.entries.length > maxInboxItems) throw Error('Inbox limit is 24 items. Remove entries before adding more.');
    const added = draft.map(row => ({ ...row, id: crypto.randomUUID() }));
    update({ draft: '', savedDraft: [], entries: [...state.entries, ...added] });
    return added[0]?.id;
  },
  remove(id: string) {
    update({ ...state, entries: state.entries.filter(entry => entry.id !== id) });
  },
  removeSaved() {
    update({ ...state, entries: state.entries.filter(entry => !entry.saved) });
  },
  markSaved(rows: InboxEntry[]) {
    const ids = new Set(rows.map(row => row.id));
    const savedDraft = rows.filter(row => row.id.startsWith('draft-')).map(row => row.raw + '\0' + row.id.slice(6));
    update({
      ...state,
      savedDraft: [...state.savedDraft, ...savedDraft],
      entries: state.entries.map(entry => ids.has(entry.id) ? { ...entry, saved: true } : entry),
    });
  },
};

export type ReviewGroup = 'accepted' | 'review' | 'saved';
export function reviewGroup(row: ReviewedEntry): ReviewGroup {
  return row.saved ? 'saved' : row.parsed && !row.parsed.unknown.length ? 'accepted' : 'review';
}

export function sourceLineFeedback(row: ReviewedEntry) {
  const lines = row.raw.split(/\r?\n/);
  if (!row.parsed) return lines.flatMap((text, index) => text.trim() ? [{
    number: index + 1, text: text.trim(), status: 'unreviewed', reason: 'Item header or equipment source rejected; line interpretation withheld.',
  }] : []);
  const accepted = row.parsed.instance.modifiers.map(line => line.source ?? line.text);
  const unresolved = [...row.parsed.unknown];
  let header = true;
  return lines.flatMap((raw, index) => {
    const text = raw.trim();
    if (!text) return [];
    const take = (values: string[]) => {
      const found = values.indexOf(text);
      if (found < 0) return false;
      values.splice(found, 1);
      return true;
    };
    let status: 'identity' | 'field' | 'accepted' | 'unresolved' | 'separator';
    let reason: string;
    if (/^-{5,}$/.test(text)) { header = false; status = 'separator'; reason = 'Item section delimiter.'; }
    else if (header) { status = 'identity'; reason = 'Recognized equipment header and pinned base identity.'; }
    else if (take(accepted)) { status = 'accepted'; reason = 'Simple global modifier accepted by the clipboard parser.'; }
    else if (take(unresolved)) {
      status = 'unresolved';
      reason = /damage|speed|armour|evasion|energy shield|critical/i.test(text) ?
        'This parser excludes damage, speed, defence and critical wording; retained as source text.' :
        'No supported clipboard interpretation; retained as source text.';
    } else { status = 'field'; reason = 'Source item level or requirement field recognized.'; }
    return [{ number: index + 1, text, status, reason }];
  });
}

export function rejectionFeedback(rows: ReviewedEntry[]) {
  return rows.map((row, index) => {
    const name = row.parsed?.instance.name ?? 'Unsupported item ' + (index + 1);
    const source = row.parsed ? 'Pinned record: ' + row.parsed.record.id + '\nSlots: ' + row.parsed.slots.join(', ') :
      'Parser result: ' + (row.error ?? 'Unreviewed source.');
    const lines = sourceLineFeedback(row).filter(line => line.status === 'unresolved' || line.status === 'unreviewed');
    return [name, source, ...lines.map(line => 'Line ' + line.number + ': ' + line.text + '\n  ' + line.reason),
      ...(lines.length ? [] : ['No unresolved source lines reported.'])].join('\n');
  }).join('\n\n');
}
