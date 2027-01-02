import { AUGMENT_RULES } from '../../../../../crafting-engine/poe2/augment-rules.ts';
import { equipmentQualityCurrency } from '../../../../../crafting-engine/poe2/quality.ts';
import { formatRolledModifierText } from '../../../../../crafting-engine/poe2/roll-text.ts';
import type { Catalog } from '../../../../../crafting-engine/poe2/engine.ts';
import type { ExactDraft } from '../../../../../crafting-engine/poe2/manual-item.ts';

const fraction = /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/;
const rolled = (a: number, b: number, f: number) => Math.round((a + (b - a) * f) * 1e6) / 1e6;

/** Keep the source untouched. Resolve annotated ranges only for display and cross-checks. */
export function pobDisplay(line: string) {
  const ranges = line.match(/\{range:([^}]+)\}/)?.[1].split(',') ?? [];
  let index = 0;
  return line.replace(/^(?:\{[^{}]*\})+/, '').replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g,
    (raw, low, high) => {
      const f = ranges[index++] ?? (ranges.length === 1 ? ranges[0] : '');
      if (!fraction.test(f)) return raw;
      const precision = Math.max(...[low, high].map(n => n.split('.')[1]?.length ?? 0));
      return String(Number(rolled(Number(low), Number(high), Number(f)).toFixed(precision)));
    });
}

/** Unknown annotations can change activation or select a different variant. */
export function knownRollTags(line: string) {
  const rest = line.replace(/^(?:\{(?:tags:[^{}]+|prefix|suffix|fractured|crafted|desecrated|custom|enchant|rune|range:[\d.,]+)\})+/, '');
  return !!rest && !/[{}]/.test(rest) && (line.match(/\{range:/g)?.length ?? 0) <= 1;
}

export function namedDraft(catalog: Catalog, properties: string[], explicit: string[],
  implicit: string[], baseId: string, itemLevel: number, quality: number, name: string): ExactDraft | undefined {
  const base = catalog.bases.find(b => b.id === baseId);
  if (!base || ![...implicit, ...explicit].every(knownRollTags)) return;
  const inherent = implicit.filter(line => !line.startsWith('{enchant}{rune}'));
  if (inherent.length !== base.implicit.length) return;
  const implicitRolls: ExactDraft['implicitRolls'] = [];
  for (const [i, def] of base.implicit.entries()) {
    const [stat] = def.stats;
    if (def.stats.length !== 1 || stat.min === null || stat.max === null) return;
    const f = inherent[i].match(/\{range:([^}]+)\}/)?.[1] ?? (stat.min === stat.max ? '0' : '');
    if (!fraction.test(f)) return;
    const values = { [stat.id]: Math.round(rolled(stat.min, stat.max, Number(f))) };
    if (formatRolledModifierText({ ...def, name: null }, values) !== pobDisplay(inherent[i])) return;
    implicitRolls.push({ id: def.id, values });
  }
  const custom = explicit.filter(line => line.includes('{suffix}') && line.includes('{custom}') && line.includes('{desecrated}'));
  if (custom.length !== properties.filter(line => line === 'Suffix: None').length) return;
  if (properties.filter(line => line.startsWith('Suffix: ')).length > 3) return;
  const modifiers: ExactDraft['modifiers'] = [];
  const expected: string[] = [];
  const sockets: ExactDraft['sockets'] = [];
  for (const line of properties) {
    if (line === 'Suffix: None') continue;
    if (/^(?:Unique ID|Item Level|Quality|LevelReq|Evasion|Armour|Energy Shield|Crafted|Sockets): /.test(line)) continue;
    if (line.startsWith('Rune: ')) {
      const rune = line.slice(6);
      if (rune === 'None') { sockets.push(null); continue; }
      const matches = Object.values(AUGMENT_RULES).filter(row => row.name === rune);
      if (matches.length !== 1) return;
      sockets.push({ id: matches[0].id });
      continue;
    }
    const match = /^(Prefix|Suffix): (?:\{(?:fractured|crafted|desecrated)\})*(?:\{range:([^}]+)\})?([\w]+)$/.exec(line);
    if (!match) return;
    const def = catalog.mods.find(m => m.id === match[3]);
    if (!def || def.affixType !== match[1].toLowerCase() || !def.stats.length) return;
    const ranges = match[2]?.split(',') ?? [];
    const values: Record<string, number> = {};
    let index = 0;
    for (const stat of def.stats) {
      if (stat.min === null || stat.max === null) return;
      const f = stat.min === stat.max ? '0' : ranges[index++];
      if (!fraction.test(f)) return;
      values[stat.id] = Math.round(rolled(stat.min, stat.max, Number(f)));
    }
    if (index !== ranges.length && !(index === 0 && ranges.length === 1 && fraction.test(ranges[0]))) return;
    modifiers.push({ id: def.id, values });
    expected.push(...formatRolledModifierText(def, values).split('\n').map(text => def.affixType + ':' + text));
  }
  const layout = properties.filter(l => l.startsWith('Sockets: ')).flatMap(l => l.slice(9).split(/\s+/));
  if (layout.some(s => s !== 'S') || sockets.length > layout.length || !modifiers.length) return;
  while (sockets.length < layout.length) sockets.push(null);
  const actual = explicit.filter(line => !custom.includes(line)).map(line => {
    const kind = line.match(/\{(prefix|suffix)\}/)?.[1];
    return kind + ':' + pobDisplay(line);
  });
  if (JSON.stringify(expected.sort()) !== JSON.stringify(actual.sort())) return;
  const qualityType = quality ? equipmentQualityCurrency(base) : '';
  if (qualityType === undefined) return;
  return { baseId, itemLevel, quality, displayName: name, qualityType, rarity: 'rare',
    modifiers, implicitRolls, sockets };
}
