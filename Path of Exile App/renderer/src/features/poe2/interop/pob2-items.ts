import { customSuffix, specialRolls } from './special-rolls.ts';
import { pobDisplay } from './pob-rolls.ts';
import { parseItem } from './paste.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { tierLabel } from '../../../../../crafting-engine/poe2/pool-inspection.ts';
import { recoverRollDraft, designPreview } from '../item-editor/item-bridge.ts';

const catalogs = new WeakMap<ItemCatalogData, ReturnType<typeof parseCatalog>>();

export function importCatalog(data: ItemCatalogData) {
  let catalog = catalogs.get(data);
  if (!catalog) { catalog = parseCatalog(data); catalogs.set(data, catalog); }
  return catalog;
}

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
  for (const key of ['Item Level', 'Sockets', 'Charm Slots', 'Catalyst', 'CatalystQuality']) {
    if (properties.filter(line => line.startsWith(key + ':')).length > 1)
      throw Error('Duplicate PoB property ' + key + '.');
  }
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
  const satchel = result.record.name === "Shavronne's Satchel" && result.record.baseType === 'Fine Belt' &&
    result.record.variants.length === 0 && !properties.some(line => /^Variant:/.test(line));
  const beltCapacity = charmSlots && implicit.map(pobDisplay).includes('Has ' + charmSlots + ' Charm Slots') ? Number(charmSlots) : undefined;
  const beltIntelligence = satchel ? explicit.map(line => line.replace(/^\{tags:[^}]*\}/, '')).filter(line =>
    /^\{range:(?:0(?:\.\d+)?|1(?:\.0+)?)\}\+\(20-30\) to Intelligence$/.test(line)) : [];
  const state = { ...(satchel ? { uniqueId: result.record.id, variant: 'Catalog unique' } : {}), ...(explicit.includes('Corrupted') ? { corrupted: true } : {}),
    ...(beltCapacity !== undefined ? { charmSlots: beltCapacity } : {}) };
  const instance = { ...result.instance, ...state, ...(qualityMatch ? { quality: Number(qualityMatch[1]) } : {}),
      pobReference: { raw, lines: [...lines], properties: [...properties], implicit: [...implicit], explicit: [...explicit],
        socketLayout, ...(special.length ? { special } : {}),
        ...(catalyst ? { catalyst } : {}), ...(catalystQualityMatch ? { catalystQuality: Number(catalystQualityMatch[1]) } : {}),
        ...(typedQuality ? { typedQuality: { type: typedQuality[1], value: Number(typedQuality[2]) } } : {}) } };
  const catalog = importCatalog(data);
  const editorData = { catalog, augments: [] };
  // A forced essence consumes a suffix but is not a natural design candidate.
  // Validate the remaining rolls separately and retain a read-only imported item.
  const forced = special.find(row => row.id === 'EssenceAttackSkillLevel2H1');
  const inspection = forced ? { ...instance, pobReference: { ...instance.pobReference,
    properties: properties.filter(line => !line.endsWith(forced.id)),
    explicit: explicit.filter(line => !forced.effects.some(effect => effect.text === pobDisplay(line))),
  } } : instance;
  const draft = recoverRollDraft(editorData, inspection, true);
  const preview = draft ? designPreview(editorData, draft) : undefined;
  const native: Record<string, unknown> | undefined = preview?.instance;
  const families = preview?.instance.explicit.flatMap(line => {
    const mod = preview.engine.byId.get(line.id);
    if (!mod || !preview.engine.base.modPool.includes(mod.id)) return [];
    const tier = tierLabel(preview.engine, mod);
    return [{ side: line.affixType, text: line.text, range: mod.text,
      ...(/^T\d+$/.test(tier) ? { tier } : {}) }];
  });
  const editable = draft?.rarity === 'rare' && !forced && !properties.some(line => line === 'Suffix: None' || /\{(?:fractured|crafted|desecrated)\}/.test(line));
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
  if (beltIntelligence.length === 1 && !instance.explicit.some(row => /to Intelligence$/.test(row.text))) {
    const text = pobDisplay(beltIntelligence[0]);
    grants.push({ id: 'base_intelligence', text, value: Number.parseInt(text, 10) });
  }
  for (const grant of grants) {
    const line = { id: grant.id, text: grant.text, stats: [{ id: grant.id, min: grant.value, max: grant.value }] };
    if (native && Array.isArray(native.explicit) && Array.isArray(native.modifiers)) {
      const essence = { ...line, id: forced?.id, origin: 'essence', affixType: 'suffix' };
      native.explicit.push(essence);
      native.modifiers.push(essence);
    } else if (!instance.explicit.some(row => row.text === grant.text)) {
      instance.explicit.push(line);
      instance.modifiers.push(line);
    }
  }
  const inferred = native && !catalyst && !typedQuality && !catalystQualityMatch
    ? customSuffix(properties, explicit, result.record.itemClass, result.instance.itemLevel ?? 0) : undefined;
  if (inferred && Array.isArray(native?.explicit) && Array.isArray(native.modifiers)) {
    native.explicit.push(inferred);
    if (native.modifiers !== native.explicit) native.modifiers.push(inferred);
  }
  const remaining = native ? explicit.filter(line => line.includes('{custom}') && !inferred).map(pobDisplay)
    : result.unknown.filter(line => line !== 'Corrupted' && !(beltCapacity !== undefined && /^Has \d Charm Slots \(implicit\)$/.test(pobDisplay(line)))).map(pobDisplay).filter(line => !grants.some(grant => grant.text === line));
  if (!native && properties.some(line => /^(Prefix|Suffix):/.test(line)) && !remaining.length)
    remaining.push('Named affix data could not be verified.');
  return { ...result, instance: native ? { ...instance, ...native, unresolvedLines: remaining, pobReference: { ...instance.pobReference, editable, families } } as typeof instance : { ...instance, unresolvedLines: remaining },
    unknown: native ? remaining : [...remaining,
      ...(socketKinds.length && result.record.name === 'Fists of Stone' ? ['Transformed sockets require Way of the Stonefist and a verified rune. Bonded effects remain inactive.'] : socketKinds.length ? ['PoB socket layout and occupants are preserved as source references; they are not applied to local item effects.'] : []),
      ...(catalyst || catalystQualityMatch || typedQuality ? ['PoB catalyst fields are preserved as source references; catalyst scaling is not applied to local rolls.'] : [])] };
}
