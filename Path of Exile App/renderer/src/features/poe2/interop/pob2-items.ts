import { specialRolls } from './special-rolls.ts';
import { pobDisplay } from './pob-rolls.ts';
import { parseItem } from './paste.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { recoverRollDraft, structuredSnapshot } from '../item-editor/item-bridge.ts';

const catalogs = new WeakMap<ItemCatalogData, ReturnType<typeof parseCatalog>>();

/** PoB item text is not clipboard text: Implicits counts positional modifier lines. */
export function parsePob2Item(raw: string, data: ItemCatalogData) {
  if (raw.length > 16000 || raw.includes('\0')) throw Error('PoB item text exceeds the supported limit.');
  const lines = raw.trim().split(/\r?\n/);
  const rarity = /^Rarity: (NORMAL|MAGIC|RARE|UNIQUE)$/i.exec(lines[0] ?? '')?.[1];
  if (!rarity) throw Error('Invalid PoB item rarity.');
  const headerLength = /^(RARE|UNIQUE)$/i.test(rarity) ? 3 : 2;
  if (lines.length < headerLength) throw Error('Missing PoB item name or base.');
  const header = lines.slice(0, headerLength);
  header[0] = `Rarity: ${rarity[0].toUpperCase()}${rarity.slice(1).toLowerCase()}`;
  const body = lines.slice(headerLength);
  const markers = body.flatMap((line, index) => /^Implicits: (\d+)$/.test(line.trim()) ? [index] : []);
  if (markers.length !== 1) throw Error('PoB item needs one Implicits count.');
  const marker = markers[0];
  const count = Number(/^Implicits: (\d+)$/.exec(body[marker].trim())![1]);
  if (count > 100 || marker + 1 + count > body.length) throw Error('Invalid PoB implicit count.');
  const properties = body.slice(0, marker);
  const implicit = body.slice(marker + 1, marker + 1 + count);
  const explicit = body.slice(marker + 1 + count);
  const qualityLines = properties.filter(line => /^Quality:/.test(line));
  if (qualityLines.length > 1) throw Error('Duplicate quality.');
  const qualityMatch = qualityLines.length ? /^Quality: (\d{1,3})%?$/.exec(qualityLines[0]) : null;
  if (qualityLines.length && (!qualityMatch || Number(qualityMatch[1]) > 100)) throw Error('Invalid quality.');
  const socketLines = properties.filter(line => /^Sockets:/.test(line));
  const socketKinds = socketLines.flatMap(line => {
    const match = /^Sockets: ([SJ](?:\s+[SJ])*)$/i.exec(line.trim());
    if (!match) throw Error('Unsupported PoB socket layout.');
    return match[1].split(/\s+/).map(kind => kind.toUpperCase());
  });
  if (socketKinds.length > 32) throw Error('PoB socket layout exceeds the supported limit.');
  const runes = properties.filter(line => /^Rune:/.test(line)).map(line => {
    const match = /^Rune: (.{1,128})$/.exec(line);
    if (!match) throw Error('Invalid PoB rune line.');
    return match[1];
  });
  if (runes.length > socketKinds.filter(kind => kind === 'S').length) throw Error('PoB rune count exceeds the socket count.');
  const catalyst = properties.find(line => /^Catalyst:/.test(line))?.slice('Catalyst:'.length).trim();
  const catalystQualityLine = properties.find(line => /^CatalystQuality:/.test(line));
  const catalystQualityMatch = catalystQualityLine ? /^CatalystQuality: (\d{1,3})%?$/.exec(catalystQualityLine) : null;
  if (catalystQualityLine && (!catalystQualityMatch || Number(catalystQualityMatch[1]) > 100)) throw Error('Invalid catalyst quality.');
  const typedQualityLines = properties.filter(line => /^Quality \([A-Za-z ]+ Modifiers\):/.test(line));
  if (typedQualityLines.length > 1) throw Error('Duplicate typed quality.');
  const typedQuality = typedQualityLines[0] ? /^Quality \(([A-Za-z ]+) Modifiers\): (\d{1,3})%$/.exec(typedQualityLines[0]) : null;
  if (typedQualityLines.length && (!typedQuality || Number(typedQuality[2]) > 100)) throw Error('Invalid typed quality.');
  // Unknown properties and tags remain reference-only; do not infer a local modifier.
  const clipboard = [...header, '--------', ...properties.filter(line => !/^(?:Quality|Unique ID|Source|Crafted|League|Sockets|Rune|Catalyst|CatalystQuality|LevelReq|Prefix|Suffix|Evasion|Energy Shield|Armour|Charm Slots):/.test(line)),
    ...implicit.map(line => `${line} (implicit)`), ...explicit].join('\n');
  const result = parseItem(clipboard, data);
  let socketIndex = 0;
  const socketLayout = socketKinds.map(kind => ({ kind, ...(kind === 'S' ? { occupant: runes[socketIndex++] ?? null } : {}) }));
  const charmSlots = properties.find(line => /^Charm Slots: [0-6]$/.test(line))?.slice(-1);
  const special = specialRolls(properties, explicit, result.record.name, result.instance.itemLevel ?? 0);
  const state = { ...(explicit.includes('Corrupted') ? { corrupted: true } : {}),
    ...(charmSlots ? { charmSlots: Number(charmSlots) } : {}) };
  const instance = { ...result.instance, ...state, ...(qualityMatch ? { quality: Number(qualityMatch[1]) } : {}),
      pobReference: { raw, lines: [...lines], properties: [...properties], implicit: [...implicit], explicit: [...explicit],
        socketLayout, ...(special.length ? { special } : {}),
        ...(catalyst ? { catalyst } : {}), ...(catalystQualityMatch ? { catalystQuality: Number(catalystQualityMatch[1]) } : {}),
        ...(typedQuality ? { typedQuality: { type: typedQuality[1], value: Number(typedQuality[2]) } } : {}) } };
  let catalog = catalogs.get(data);
  if (!catalog) { catalog = parseCatalog(data); catalogs.set(data, catalog); }
  const editorData = { catalog, augments: [] };
  const draft = recoverRollDraft(editorData, instance, true);
  const native = draft ? structuredSnapshot(editorData, draft).item : undefined;
  if (native && Array.isArray(native.explicit)) {
    for (const line of native.explicit) {
      const source = properties.find(value => /^(Prefix|Suffix): /.test(value) && value.endsWith('}' + line.id));
      if (!source) continue;
      for (const flag of ['fractured', 'crafted', 'desecrated']) {
        if (source.includes('{' + flag + '}')) line[flag] = true;
      }
    }
  }
  const grants = special.flatMap(row => row.effects.filter(effect => effect.id === 'attack_skill_gem_level_+'));
  for (const grant of grants) {
    const line = { id: grant.id, text: grant.text, stats: [{ id: grant.id, min: grant.value, max: grant.value }] };
    if (!instance.explicit.some(row => row.text === grant.text)) {
      instance.explicit.push(line);
      instance.modifiers.push(line);
    }
  }
  const remaining = native ? explicit.filter(line => line.includes('{custom}')).map(pobDisplay)
    : result.unknown.filter(line => line !== 'Corrupted').map(pobDisplay).filter(line => !grants.some(grant => grant.text === line));
  if (!native && properties.some(line => /^(Prefix|Suffix):/.test(line)) && !remaining.length)
    remaining.push('Named affix data could not be verified.');
  return { ...result, instance: native ? { ...instance, ...native, unresolvedLines: remaining, pobReference: instance.pobReference } as typeof instance : { ...instance, unresolvedLines: remaining },
    unknown: native ? remaining : [...remaining,
      ...(socketKinds.length ? ['PoB socket layout and occupants are preserved as source references; they are not applied to local item effects.'] : []),
      ...(catalyst || catalystQualityMatch || typedQuality ? ['PoB catalyst fields are preserved as source references; catalyst scaling is not applied to local rolls.'] : [])] };
}
