import { redactedClipboardWarning } from '../item-vault/legacy.ts';

const originalFields = new Set(['clipboardText', 'xml', 'rawXml', 'rawImport', 'originalText', 'sourceDocument']);

/** Keep the Vault ID and metadata so a private backup can still resolve loadout references. */
export function omitOriginals(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitOriginals);
  if (!value || typeof value !== 'object') return value;
  const row = value as Record<string, unknown>;
  const sanitized = Object.fromEntries(Object.entries(row)
    .filter(([key]) => !originalFields.has(key))
    .map(([key, child]) => [key, omitOriginals(child)]));
  if (row.source === 'clipboard' && sanitized.snapshot && typeof sanitized.snapshot === 'object') {
    // The clipboard source contract requires original text. Use a read-only manual reference
    // when that evidence has been intentionally left out of this backup.
    const snapshot = sanitized.snapshot as Record<string, unknown>;
    const item = snapshot.item as Record<string, unknown> | undefined;
    if (item && snapshot.status === 'reference') {
      delete item.unresolvedLines;
      snapshot.warnings = [redactedClipboardWarning];
      sanitized.source = 'manual';
    }
  }
  return sanitized;
}
