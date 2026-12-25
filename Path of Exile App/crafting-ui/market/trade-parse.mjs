// Parse English clipboard equipment text using the supplied trade stat catalogue.
// Only a single numeric placeholder and an unambiguous explicit stat are usable.
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalize = (value) => value.trim().replace(/\s+/g, ' ');

function statPattern(text) {
  const template = normalize(text);
  const placeholders = [...template.matchAll(/\+?#/g)];
  if (placeholders.length !== 1) return null;
  const match = placeholders[0];
  const before = template.slice(0, match.index);
  const after = template.slice(match.index + match[0].length);
  const number = match[0] === '+#' ? '([+-]\\d+(?:\\.\\d+)?)' : '([+-]?\\d+(?:\\.\\d+)?)';
  return new RegExp('^' + escapeRegex(before) + number + escapeRegex(after) + '$');
}

export function parseTradeItem(text, stats) {
  const result = { base: '', name: '', rarity: '', mods: [], unknown: [] };
  if (typeof text !== 'string' || !Array.isArray(stats)) return result;
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim());
  const rarityIndex = lines.findIndex((line) => /^Rarity: (Normal|Magic|Rare|Unique)$/i.test(line));
  if (rarityIndex < 0) return result;
  result.rarity = lines[rarityIndex].slice('Rarity: '.length).toLowerCase();
  const headerEnd = lines.findIndex((line, index) => index > rarityIndex && /^-{4,}$/.test(line));
  if (headerEnd < 0) return result;
  const header = lines.slice(rarityIndex + 1, headerEnd).filter(Boolean);
  if (header.length === 1) result.base = header[0];
  if (header.length === 2 && (result.rarity === 'rare' || result.rarity === 'unique')) {
    result.base = header[1];
    if (result.rarity === 'unique') result.name = header[0];
  }
  // Properties and requirements precede Item Level. Never interpret them as mods.
  const levelIndex = lines.findIndex((line, index) => index > headerEnd && /^Item Level: \d+$/.test(line));
  if (levelIndex < 0) return result;
  const patterns = stats.flatMap((stat) => {
    if (!stat || typeof stat.id !== 'string' || !stat.id.startsWith('explicit.') ||
        typeof stat.text !== 'string') return [];
    const pattern = statPattern(stat.text);
    return pattern ? [{ ...stat, pattern }] : [];
  });
  let sectionType = '';
  let started = false;
  for (const line of lines.slice(levelIndex + 1)) {
    if (!line) continue;
    if (/^-{4,}$/.test(line)) {
      sectionType = '';
      started = true;
      continue;
    }
    if (!started) continue;
    // Advanced item descriptions label each modifier with a braced heading.
    if (/^\{.*\}$/.test(line)) {
      sectionType = /\b(?:Prefix|Suffix) Modifier\b/i.test(line) ? 'explicit' : 'other';
      continue;
    }
    if (sectionType === 'other' || /\((?:implicit|enchant|crafted|rune|socketed|fractured)\)$/i.test(line)) continue;
    if (/^(?:Corrupted|Mirrored|Unidentified|Split|Cremated|Itemised Corpse|Synthesised Item)$/i.test(line)) continue;
    // Labels describe properties, requirements, granted skills and other item metadata.
    if (/^[^:]+:\s/.test(line)) continue;
    const normalized = normalize(line);
    const matches = patterns.flatMap((stat) => {
      const match = stat.pattern.exec(normalized);
      return match && Number.isFinite(Number(match[1])) ? [{ stat, min: Number(match[1]) }] : [];
    });
    const unique = new Map(matches.map((match) => [match.stat.id, match]));
    const match = unique.size === 1 ? [...unique.values()][0] : null;
    if (match && !result.mods.some((mod) => mod.id === match.stat.id)) {
      result.mods.push({ id: match.stat.id, text: match.stat.text, min: match.min });
    } else {
      result.unknown.push(line);
    }
  }
  return result;
}
