import { isRecord, type Poe2ItemRecord } from '../character-model.ts';

type Modifier = { band: string; text: string };
function lines(item: Poe2ItemRecord | null): Modifier[] {
  if (!item) return [];
  function group(key: string, band: string) {
    const raw = item?.[key];
    return Array.isArray(raw) ? raw.flatMap(line => {
      const text = typeof line === 'string' ? line : isRecord(line) && typeof line.text === 'string' ? line.text : '';
      return text.trim() ? [{ band, text: text.trim() }] : [];
    }) : [];
  }
  const rows = [...group('implicit', 'Implicit'), ...group('explicit', 'Explicit')];
  return rows.length ? rows : group('modifiers', 'Modifier');
}

/** Exact source-line diff with duplicate occurrences preserved. */
export function modifierDiff(before: Poe2ItemRecord | null, after: Poe2ItemRecord) {
  const added = lines(after);
  const removed: Modifier[] = [];
  const unchanged: Modifier[] = [];
  for (const line of lines(before)) {
    const index = added.findIndex(candidate => candidate.band === line.band && candidate.text === line.text);
    if (index < 0) removed.push(line);
    else {
      unchanged.push(line);
      added.splice(index, 1);
    }
  }
  return { added, removed, unchanged };
}
