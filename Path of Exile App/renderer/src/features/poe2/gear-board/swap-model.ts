import { pobDisplay } from '../interop/pob-rolls.ts';
import { isRecord, type Poe2ItemRecord } from '../character-model.ts';

type Modifier = { band: string; text: string };
/** Source wording is display evidence only; it does not establish an applied modifier. */
export function inspectionLines(item: Poe2ItemRecord | null): Modifier[] {
  const reference = item && isRecord(item.pobReference) ? item.pobReference : null;
  if ((Array.isArray(item?.rawExplicitRolls) && !(Array.isArray(item?.unresolvedLines) && item.unresolvedLines.length)) || !reference || !Array.isArray(reference.implicit) || !Array.isArray(reference.explicit))
    return modifierLines(item);
  return (['implicit', 'explicit'] as const).flatMap(key => {
    const band = key === 'implicit' ? 'Implicit' : 'Explicit';
    return (reference[key] as unknown[]).flatMap(line => {
      if (typeof line !== 'string') return [];
      const text = pobDisplay(line).trim();
      // PoB's slot and state metadata belongs in the technical source, not the roll list.
      return text && !/^(?:Prefix|Suffix):/i.test(text) ? [{ band, text }] : [];
    });
  });
}

export function modifierLines(item: Poe2ItemRecord | null): Modifier[] {
  if (!item) return [];
  function group(key: string, band: string) {
    const raw = item?.[key];
    const rows = typeof raw === 'string' ? raw.split(/\r?\n/) : raw;
    return Array.isArray(rows) ? rows.flatMap(line => {
      const text = typeof line === 'string' ? line : isRecord(line) && typeof line.text === 'string' ? line.text : '';
      const label = isRecord(line) && line.affixType === 'prefix' ? 'Prefix' : isRecord(line) && line.affixType === 'suffix' ? 'Suffix' : band;
      return text.trim() ? [{ band: label, text: text.trim() }] : [];
    }) : [];
  }
  const rows = [...group('implicit', 'Implicit'), ...group('explicit', 'Explicit')];
  return rows.length ? rows : group('modifiers', 'Modifier');
}

// Keep each occupant and its recorded effects together. The equipment inspector
// renders sockets separately, so they don't belong in its ordinary modifier list.
export function socketLines(item: Poe2ItemRecord | null): { band: 'Socket'; text: string }[] {
  if (!Array.isArray(item?.sockets)) return [];
  return item.sockets.flatMap(socket => {
    if (!isRecord(socket)) return [];
    const name = typeof socket.name === 'string' && socket.name.trim() ? socket.name : '';
    const effects = Array.isArray(socket.effects) ? socket.effects.filter(
      (effect): effect is string => typeof effect === 'string' && !!effect.trim(),
    ) : [];
    if (!name && !effects.length) return [];
    return [{ band: 'Socket', text: [name || 'Unknown augment', ...effects].join('\n') }];
  });
}

/** Exact source-line diff with duplicate occurrences preserved. */
export function modifierDiff(before: Poe2ItemRecord | null, after: Poe2ItemRecord) {
  const added = [...modifierLines(after), ...socketLines(after)];
  const removed: Modifier[] = [];
  const unchanged: Modifier[] = [];
  for (const line of [...modifierLines(before), ...socketLines(before)]) {
    const index = added.findIndex(candidate => candidate.band === line.band && candidate.text === line.text);
    if (index < 0) removed.push(line);
    else {
      unchanged.push(line);
      added.splice(index, 1);
    }
  }
  return { added, removed, unchanged };
}

// Display only. Pair simple rolls within a band without inferring the effect of a line.
export function displayRoll({ band, text }: Modifier) {
  const flat = /^([+-]\d+(?:\.\d+)?%?) to ([A-Za-z][A-Za-z '-]*)$/.exec(text);
  // Keep scaling and its direction in the label. A flat roll and a percent
  // increase to the same stat must never occupy the same comparison row.
  const scaling = /^(\d+(?:\.\d+)?%) ((?:increased|reduced|more|less) [A-Za-z][A-Za-z '-]*)$/.exec(text);
  const damage = /^Adds (\d+) to (\d+) ([A-Za-z]+ Damage(?: to Attacks| to Spells)?)$/.exec(text);
  const range = damage && Number(damage[1]) <= Number(damage[2]) ? damage : null;
  const label = flat?.[2] ?? scaling?.[2] ?? range?.[3] ?? text;
  const value = flat?.[1] ?? scaling?.[1] ?? (range ? range[1] + '–' + range[2] : 'Present');
  const kind = flat ? (value.endsWith('%') ? 'percent' : 'flat')
    : scaling ? 'scaling' : range ? 'range' : 'text';
  return { band, text, label, value, key: [band, kind, label].join('\n') };
}

/** Align the incoming item and each possible replacement by source line. */
export function modifierTable(before: (Poe2ItemRecord | null)[], after: Poe2ItemRecord | null = null) {
  type Roll = ReturnType<typeof displayRoll>;
  type Row = { roll: Roll; values: (string | undefined)[] };
  const columns = [after, ...before];
  const rows: Row[] = [];
  const groups = new Map<string, Row[]>();

  // Match exact occurrences across all slots before a changed value can claim a row.
  columns.forEach((item, column) => {
    for (const roll of [...modifierLines(item), ...socketLines(item)].map(displayRoll)) {
      const group = groups.get(roll.key) ?? [];
      let row = group.find(r => r.roll.text === roll.text && r.values[column] === undefined);
      if (!row) {
        row = { roll, values: columns.map(() => undefined) };
        rows.push(row);
        group.push(row);
        groups.set(roll.key, group);
      }
      row.values[column] = roll.value;
    }
  });

  // Set aside identical rolls shared by every item with this stat. Only merge
  // the rest if each column has at most one remaining value for the stat.
  const merged = new Set<Row>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const present = columns.map((_, i) => group.some(row => row.values[i] !== undefined));
    const remaining = group.filter(row =>
      present.some((has, i) => has && row.values[i] === undefined));
    if (remaining.length < 2) continue;
    const values = columns.map((_, i) =>
      remaining.map(row => row.values[i]).filter(v => v !== undefined));
    if (values.some(column => column.length > 1)) continue;
    remaining[0].values = values.map(column => column[0]);
    for (const row of remaining.slice(1)) merged.add(row);
  }
  return rows.filter(row => !merged.has(row)).map(({ roll, values: [after, ...before] }) => ({
    label: roll.label, band: roll.band, before, after,
  }));
}

// Compare the short label used in SwapOverview, ignoring formatting but retaining units.
const hintLabel = (label: string) =>
  label.toLowerCase().replace(/\s+/g, ' ').replace(/ resistance$/, '');

/** Compact labels omit source bands. A roll must still identify just one namesake. */
export function distinguishingRolls(items: (Poe2ItemRecord | null)[]) {
  const slots = items.map(item => {
    const name = item?.name || item?.baseType;
    // Raw clipboard lines may hide any peer's roll. Keep the namesake in the
    // group as missing evidence without interpreting those lines as modifiers.
    const incomplete = Array.isArray(item?.unresolvedLines) && item.unresolvedLines.length > 0;
    const lines = incomplete ? [] : modifierLines(item).map(displayRoll);
    const unresolved = lines.filter(line => line.value === 'Present').map(line => hintLabel(line.text));
    const rolls = lines.filter(roll => roll.value !== 'Present')
      .map(({ label, value }) => ({
        label, value, stat: hintLabel(label),
        amount: value.replace(/[+-]?\d+(?:\.\d+)?/g, n => String(Number(n))),
      }));
    return { name: typeof name === 'string' ? name.trim() : '', rolls, unresolved };
  });
  return slots.map(slot => {
    const group = slots.filter(other => other.name === slot.name);
    if (!slot.name || group.length < 2 || group.some(peer => !peer.rolls.length)) return [];
    return slot.rolls.flatMap(({ label, value, stat, amount }) => {
      if (label.length + value.length > 32) return [];
      for (const peer of group) {
        if (peer.unresolved.some(text => text.endsWith(' ' + stat))) return [];
        const matches = peer.rolls.filter(roll => roll.stat === stat);
        if (matches.length > 1 || (peer !== slot && matches[0]?.amount === amount)) return [];
      }
      return [{ label, value }];
    }).slice(0, 2);
  });
}
