import { grantNames, uniqueGrants } from './grants.generated.ts';
export interface UniqueTemplate {
  readonly id: string;
  readonly baseId: string;
  readonly name: string;
  readonly modifiers: readonly string[];
  readonly sockets: number;
  readonly referenceImplicits?: readonly string[];
  readonly variant?: string;
}

interface UniqueText {
  readonly id?: string;
  readonly referenceImplicits?: readonly string[];
  readonly itemClass?: string;
  readonly explicit: readonly { text: string }[];
  readonly implicit: readonly { text: string }[];
  readonly variants?: readonly { id: string; label: string }[];
  readonly variantId?: string;
}

const charmSlotHeader = /^Has \(1-[23]\) Charm Slots?$/;
const marker = /^Implicits?:\s*(\d+)$/i;
const header = /^(?:Requires Level |Sockets: |Item Level: |League: |Source: )/;

function knownGrant(row: UniqueText, text: string) {
  const match = /^Grants Skill: (?:Level \(1-20\) )?(.+)$/.exec(text);
  return Boolean(match && uniqueGrants[row.id ?? '']?.some(id => grantNames[id] === match[1]));
}

/** No undeclared axes, extra grants or missing implicit lines on a Chance result. */
export function isExactChanceTemplate(row: UniqueText): boolean {
  if (row.referenceImplicits?.some(text => !knownGrant(row, text))) return false;
  if (row.variants?.length &&
      !row.variants.some(v => v.id === row.variantId && v.label === 'Current')) return false;
  const lines = row.explicit.map(m => m.text);
  if (lines.some(text => !text || /[{}]|^(?:Selected |Has Alt |Version: )/.test(text))) return false;
  const index = lines.findIndex(text => marker.test(text));
  if (index < 0) return lines.some(text => !header.test(text));
  const count = Number(marker.exec(lines[index]!)![1]);
  // Older source text lists the pre-1.0 charm cap. The Workshop rolls the pinned
  // BeltImplicitCharmSlots1/2 record instead. All other implicits must still match.
  const printed = lines.slice(index + 1, index + count + 1);
  const belt = row.itemClass === 'Belt';
  const actual = printed.filter(text => !(belt && charmSlotHeader.test(text)) && !knownGrant(row, text));
  return (!belt || printed.filter(text => charmSlotHeader.test(text)).length === 1) &&
    lines.filter(text => marker.test(text)).length === 1 &&
    actual.length === row.implicit.length &&
    row.implicit.every((line, i) => normalizeBounds(actual[i]!) === normalizeBounds(line.text)) &&
    lines.some((text, i) => (i < index || i > index + count) && !header.test(text));
}

function normalizeBounds(text: string): string {
  return text.replace(/\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)/g, (_, a, b) =>
    '(' + Math.min(+a, +b) + '-' + Math.max(+a, +b) + ')');
}

export function uniqueTemplates(raw: unknown): readonly UniqueTemplate[] {
  if (!Array.isArray(raw)) return [];
  const result: UniqueTemplate[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row.baseId !== 'string' || !row.baseId || !row.explicit?.length) continue;
    if (!/^unique:\d+$/.test(row.id) || seen.has(row.id) || !row.name || !Array.isArray(row.explicit) ||
        row.explicit.some((m: unknown) => !m || typeof (m as {text: string}).text !== 'string'))
      throw Error('Unverified unique record in equipment catalog.');
    seen.add(row.id);
    // The pinned descriptions can include header, socket-layout and implicit lines.
    // The latter are represented by actual base rolls, so never roll them twice.
    const lines = row.explicit.map((m: { text: string }) => m.text) as string[];
    const start = lines.findIndex(s => marker.test(s));
    const count = start < 0 ? 0 : Number(marker.exec(lines[start]!)![1]);
    const baseText = new Set(row.implicit?.map((m: {text: string}) => normalizeBounds(m.text)));
    // A source-only grant or charm-slot range is reference text. Never roll it
    // as an explicit affix or claim the base already supplies the effect.
    const extras = lines.slice(start + 1, start + 1 + count)
      .filter(text => !baseText.has(normalizeBounds(text)) && !knownGrant(row, text) &&
        !(row.itemClass === 'Belt' && charmSlotHeader.test(text)));
    if (row.referenceImplicits !== undefined) {
      if (!Array.isArray(row.referenceImplicits) ||
          row.referenceImplicits.some((s: unknown) => typeof s !== 'string' || !s.startsWith('Grants Skill: ')))
        throw Error('Invalid reference implicit in equipment catalog.');
      extras.push(...row.referenceImplicits.filter((text: string) => !knownGrant(row, text)));
    }
    const modifiers = lines.filter((text, i) => (start < 0 || i < start || i > start + count) &&
      !header.test(text) && !knownGrant(row, text));
    const layout = lines.find(s => /^Sockets: [JS]( [JS])*$/.test(s));
    const declared = modifiers.find(s => /^Has [1-6] (?:Augment )?Sockets?$/.test(s));
    const sockets = declared ? Number(declared.split(' ')[1]) : layout?.match(/\bS\b/g)?.length ?? 0;
    const jewels = layout?.match(/\bJ\b/g)?.length ?? 0;
    if (jewels) modifiers.push('Has ' + jewels + ' Jewel Socket' + (jewels === 1 ? '' : 's'));
    const baseSockets = row.implicit?.some((line: { text: string }) =>
      line.text === 'Has ' + sockets + ' Sockets');
    if (sockets && !declared && !baseSockets) modifiers.push('Has ' + sockets + ' Sockets');
    if (modifiers.length) result.push(Object.freeze({ id: row.id, name: row.name,
      ...(extras.length ? { referenceImplicits: Object.freeze(extras) } : {}),
      ...(row.variant && row.variant !== 'Current' ? { variant: row.variant } : {}),
      baseId: row.baseId, sockets, modifiers: Object.freeze(modifiers) }));
  }
  return Object.freeze(result);
}
