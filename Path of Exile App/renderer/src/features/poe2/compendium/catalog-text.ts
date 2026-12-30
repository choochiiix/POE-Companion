import type { ItemRecord, SkillRecord, treeNodes } from '../theory-data.ts';

function cleanLines(values: Array<string | null | undefined>) {
  return [...new Set(values.map(value => value?.trim()).filter((value): value is string => Boolean(value)))];
}

function joinText(values: Array<string | null | undefined>) {
  return cleanLines(values).join('\n\n');
}

// These records have a command id, but no descriptive lines in the packaged skill file.
const commands: Record<string, string> = {
  'Bolstered Bulwark': '[Command] your Squire to use Shield Wall.',
  'Fervent Cry': '[Command] your Squire to perform its [Warcry|warcry].',
  'Rapid Reposition': '[Command] your Squire to reposition with Leap Slam.',
  "Kelari's Deception": '[Command] Kelari to blast an area and leave a temporary clone. Using the command again while the clone is present detonates it for additional damage.',
  "Kelari's Judgement": '[Channelling|Channel] alongside Kelari to suspend blades over a location. Channel longer to create more blades. Releasing drops the blades, sending out damaging shockwaves.',
  "Navira's Fracturing": 'Navira breaks nearby areas of Chilled Ground occupied by enemies. The burst deals spell damage and is particularly effective at building [Freeze].',
  "Navira's Oasis": 'Navira turns nearby Chilled Ground into an oasis. Allies standing inside gain flask charges and [Recoup] damage as Life and Mana. Plants in the area become Overgrown.',
  "Navira's Well": 'Navira immediately starts your [ESRecharge|Energy Shield recharge] and temporarily increases its rate.',
  "Ruzhan's Fury": 'Ruzhan fires two volleys of burning embers. The embers explode on impact for spell damage.',
  "Ruzhan's Gambit": 'Ruzhan throws his sword, scattering runes where it lands. Enemies that step on a rune set off a fiery tornado that deals spell damage.',
  "Ruzhan's Reckoning": 'Ruzhan teleports to the chosen spot, damaging nearby enemies. He then brings down his sword to send out a wave of lava. Both effects deal spell damage.',
};

export function commandSource(gem: SkillRecord) {
  if (!gem.description && Object.hasOwn(commands, gem.name)) {
    return 'https://poe2db.tw/us/' + gem.name.replaceAll("'", '').replaceAll(' ', '_');
  }
}

/** Builds searchable reference text from the pinned gem's own descriptions and stat text. */
export function gemText(gem: SkillRecord): string {
  const details = (gem.skillDefinitions || []).flatMap(definition => [
    definition.description,
    ...(definition.statSets || []).flatMap(set => [
      ...(set.staticLines || []).map(line => line.text),
      ...(set.qualityLines || []).map(line => line.text),
      ...(set.alternateQualityLines || []).map(line => line.text),
      ...(set.levels?.[0]?.statLines || []).map(line => line.text),
    ]),
  ]);
  const text = joinText([gem.description, ...details]);
  if (text) return text;
  if (commandSource(gem)) return commands[gem.name];
  return gem.name === 'Coming Soon'
    ? 'Placeholder skill record. The pinned source supplies no description.'
    : 'No description supplied by the pinned skill source.';
}

/** Builds readable passive text while identifying structural tree records without stat text. */
export function passiveText(node: ReturnType<typeof treeNodes>[number]): string {
  const stats = cleanLines(node.stats || []);
  if (stats.length) return stats.join('\n');
  if (node.isJewelSocket || node.type === 'jewelSocket') return 'Jewel socket.';
  if (node.isMastery || node.type === 'masteryMarker') return node.name ? `${node.name} marker.` : 'Mastery marker.';
  if (node.isAscendancyStart || node.type === 'ascendancyStart')
    return node.name ? `${node.name} starting node.` : 'Ascendancy starting node.';
  if (node.type === 'classStart') return node.name ? `${node.name} starting node.` : 'Class starting node.';
  if (node.type === 'variant') return 'Passive choice marker.';
  return 'The pinned tree record does not include stat text for this node.';
}

/** Builds searchable item text from the base type, actual modifiers, and flavor text. */
export function itemText(item: ItemRecord): string {
  const mods = [...(item.implicit || []), ...(item.explicit || [])]
    .map(mod => mod.text?.trim() || mod.name?.trim())
    .filter((value): value is string => Boolean(value?.trim()));
  const details = joinText([
    item.baseType && item.baseType !== item.name ? item.baseType : undefined,
    ...mods,
    item.flavorText,
  ]);
  if (details) return details;
  const category = item.category || item.itemClass;
  return category ? `${category} record. No additional description is supplied by the pinned item source.`
    : 'No description supplied by the pinned item source.';
}
