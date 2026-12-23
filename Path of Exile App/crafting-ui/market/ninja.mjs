import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/** @type {import('./model.ts').Category[]} */
export const categories = [
  ...[
    ['Currency', 'Currency'],
    ['Fragments', 'Fragments'],
    ['Abyss', 'Abyssal Bones'],
    ['UncutGems', 'Uncut Gems'],
    ['LineageSupportGems', 'Lineage Gems'],
    ['Essences', 'Essences'],
    ['SoulCores', 'Soul Cores'],
    ['Idols', 'Idols'],
    ['Runes', 'Runes'],
    ['Ritual', 'Omens'],
    ['Expedition', 'Expedition'],
    ['Delirium', 'Liquid Emotions'],
    ['Breach', 'Catalysts'],
    ['Verisium', 'Verisium'],
    ['Forgemarks', 'Forgemarks & Bloodmarks'],
  ].map(([type, label]) => ({ type, label, feed: 'exchange' })),
  ...[
    ['UniqueWeapons', 'Unique Weapons'],
    ['UniqueArmours', 'Unique Armour'],
    ['UniqueAccessories', 'Unique Accessories'],
    ['UniqueFlasks', 'Unique Flasks'],
    ['UniqueCharms', 'Unique Charms'],
    ['UniqueJewels', 'Unique Jewels'],
    ['UniqueSanctumRelics', 'Unique Relics'],
    ['UniqueTablets', 'Unique Tablets'],
    ['PrecursorTablets', 'Precursor Tablets'],
  ].map(([type, label]) => ({ type, label, feed: 'stash' })),
];

const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const finite = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const clean = (value) =>
  typeof value === 'string' ? value.replace(/[\x00-\x1f]/g, ' ').trim() : '';
const localArtwork = (() => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../renderer/public');
  const maps = new Map();
  let itemsLoaded = false;
  try {
    const payload = JSON.parse(readFileSync(resolve(root, 'poe2/currency/catalog.json'), 'utf8'));
    for (const row of payload.currencies ?? [])
      if (clean(row.name) && clean(row.icon)) maps.set(row.name.toLocaleLowerCase(), row.icon);
  } catch {}
  try {
    const { entries } = JSON.parse(readFileSync(resolve(root, 'poe2/augments/index.json'), 'utf8'));
    for (const row of entries) if (row.name && row.icon) maps.set(row.name.toLowerCase(), row.icon);
  } catch {}
  return (name, includeItems) => {
    if (includeItems && !itemsLoaded) {
      itemsLoaded = true;
      try {
        const payload = JSON.parse(readFileSync(resolve(root, 'poe2/items/items.json'), 'utf8'));
        for (const row of payload.uniques ?? [])
          if (clean(row.name) && clean(row.icon)) maps.set(row.name.toLocaleLowerCase(), row.icon);
      } catch {}
    }
    return maps.get(clean(name).toLocaleLowerCase());
  };
})();

export function normalizeLeagues(raw) {
  if (!Array.isArray(raw)) throw new TypeError('poe.ninja leagues response must be an array');
  const seen = new Set();
  return raw.flatMap((entry) => {
    const id = clean(object(entry) ? entry.id : '');
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [id];
  });
}

function artwork(value) {
  const url = clean(value);
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' ||
      !['poe.ninja', 'www.poe.ninja', 'web.poecdn.com'].includes(parsed.hostname)
    )
      return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

function stats(line) {
  return [
    'implicitModifiers',
    'explicitModifiers',
    'grantedSkillModifiers',
    'propertyModifiers',
    'requirementModifiers',
    'utilityModifiers',
  ].flatMap((key) =>
    Array.isArray(line[key])
      ? line[key]
          .map((value) => (typeof value === 'string' ? value : object(value) ? value.text : ''))
          .map((value) => clean(value))
          .filter(Boolean)
      : [],
  );
}

/** @returns {import('./model.ts').Snapshot} */
export function normalize(raw, type, time, fetched) {
  const category = categories.find((entry) => entry.type === type);
  if (!category) throw new TypeError(`Unsupported poe.ninja category: ${type}`);
  if (!object(raw) || !Array.isArray(raw.lines))
    throw new TypeError('Invalid poe.ninja overview response');
  const core = object(raw.core) ? raw.core : {};
  const metadataRows = [raw.items, core.items].filter(Array.isArray).flat();
  const metadata = new Map(metadataRows.filter(object).map((item) => [String(item.id), item]));
  const primary = clean(String(core.primary ?? '')) || 'Unknown';
  const providerRates = Object.create(null);
  const rates = Object.create(null);
  if (object(core.rates))
    for (const [key, value] of Object.entries(core.rates)) {
      if (finite(value)) providerRates[key] = value;
    }
  const items = raw.lines.flatMap((line, index) => {
    if (!object(line)) throw new TypeError(`Invalid poe.ninja line at index ${index}`);
    const id = category.feed === 'exchange' ? line.id : (line.itemId ?? line.id);
    if ((!Number.isSafeInteger(id) && typeof id !== 'string') || !clean(String(id)))
      throw new TypeError(`Missing item id at line ${index}`);
    const value = line.primaryValue;
    if (value != null && typeof value !== 'number') throw TypeError('Invalid price');
    const numericPrice = finite(value) && value > 0 ? value : null;
    const info = metadata.get(String(id)) ?? {};
    const name = clean(line.name) || clean(info.name) || clean(line.baseType) || String(id);
    const rawTrend = line.sparkline ?? line.sparkLine;
    const trendData = Array.isArray(rawTrend)
      ? rawTrend
      : object(rawTrend) && Array.isArray(rawTrend.data)
        ? rawTrend.data
        : null;
    const trend = trendData
      ? trendData.map((point) =>
          typeof point === 'number' && Number.isFinite(point) ? point : null,
        )
      : undefined;
    const detailId = clean(line.detailsId);
    const variant = clean(line.variant);
    const corrupted = typeof line.corrupted === 'boolean' ? line.corrupted : undefined;
    const stableId =
      category.feed === 'stash'
        ? [
            type,
            String(id),
            detailId,
            variant,
            corrupted === undefined ? '' : String(corrupted),
          ].join('|')
        : String(id);
    const localArt = localArtwork(name, category.feed === 'stash');
    const art = localArt || artwork(line.icon ?? info.icon);
    const item = {
      id: stableId,
      type,
      name,
      detailsId: detailId,
      category: clean(line.category),
      rarity: type.startsWith('Unique') ? 'Unique' : clean(line.rarity),
      ...(clean(line.baseType) ? { baseType: clean(line.baseType) } : {}),
      ...(variant ? { variant } : {}),
      ...(corrupted !== undefined ? { corrupted } : {}),
      ...(art ? { art } : {}),
      price: numericPrice,
      primary,
      ...(category.feed === 'exchange' && finite(line.volumePrimaryValue)
        ? { volume: line.volumePrimaryValue, volumeUnit: primary }
        : {}),
      ...(category.feed === 'stash' && finite(line.listingCount)
        ? { listings: line.listingCount }
        : {}),
      ...(trend ? { trend } : {}),
      ...(line.maxVolumeCurrency !== undefined && line.maxVolumeCurrency !== null
        ? { pair: String(line.maxVolumeCurrency) }
        : {}),
      ...(finite(line.maxVolumeRate) ? { rate: line.maxVolumeRate } : {}),
      ...(category.feed === 'stash' && stats(line).length ? { stats: stats(line) } : {}),
      time,
      fetched,
    };
    return [item];
  });
  if (type === 'Currency' && raw.lines.length) {
    const known = new Set(items.map((item) => item.id));
    for (const item of items) if (item.price > 0) rates[item.id] = item.price;
    // Only apply a raw rate when a quoted line independently establishes its direction.
    const witnesses = items.filter((i) => i.price > 0 && i.price !== 1 && providerRates[i.id] > 0);
    const direct =
      witnesses.length &&
      witnesses.every((i) => Math.abs(providerRates[i.id] / i.price - 1) < 0.001);
    const inverse =
      witnesses.length &&
      witnesses.every((i) => Math.abs(providerRates[i.id] * i.price - 1) < 0.001);
    if (!!direct !== !!inverse)
      for (const [id, value] of Object.entries(providerRates)) {
        if (value > 0) rates[id] ??= direct ? value : 1 / value;
      }
    for (const key of [core.primary, core.secondary, ...Object.keys(providerRates)]) {
      const id = key === undefined || key === null ? '' : String(key);
      const info = metadata.get(id);
      if (!id || known.has(id) || (!info && id !== primary)) continue;
      const name = clean(info?.name) || id;
      const art = localArtwork(name, false) || artwork(info?.icon);
      items.push({
        id,
        type,
        name,
        price: id === String(core.primary) ? 1 : (rates[id] ?? null),
        primary,
        ...(art ? { art } : {}),
        time,
        fetched,
      });
      known.add(id);
    }
  }
  return { items, rates, primary, providerRates, secondary: core.secondary, time, fetched };
}
