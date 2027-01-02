import { shieldSourceFields } from './poe2-shield-source.mjs';
import { statSetCriticalChance } from './poe2-critical-chance.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(appRoot, 'data-sources/poe2/skills');
const rawRoot = path.join(sourceRoot, 'raw');
const artRoot = path.join(sourceRoot, 'assets');
const outputRoot = path.join(appRoot, 'renderer/public/poe2/skills');
const publicArtRoot = path.join(outputRoot, 'assets');
const sourceCommit = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511';
const sourceVersion = fs.readFileSync(path.join(rawRoot, 'version.txt'), 'utf8').trim();
const patch = '1.0.0 Hotfix 9';
const snapshotVersion = 'poe2-1.0.0-hotfix9';

const readJson = file => JSON.parse(fs.readFileSync(path.join(rawRoot, file), 'utf8'));
const gems = readJson('skill_gems.json');
const skills = readJson('skills.json');
const gemTags = readJson('gem_tags.json');
const baseItems = JSON.parse(fs.readFileSync(path.join(appRoot, 'data-sources/poe2/items/raw/base_items.json'), 'utf8'));
// Read only named fields from the pinned PoB2 export. Never execute the Lua files.
const pobFiles = ['Gems', 'act_int', 'act_str', 'act_dex', 'CalcTools'].map(name => 'pob2/' + name + '.lua');
const lua = name => fs.readFileSync(path.join(sourceRoot, 'pob2', name + '.lua'), 'utf8');
const cards = new Map();
for (const [, id, body] of lua('Gems').matchAll(/^\t\["([^"]+)"\] = \{([\s\S]*?)^\t\},/gm)) {
  const field = key => body.match(new RegExp('\\b' + key + ' = "([^"]+)"'))?.[1];
  cards.set(field('gameId') ?? id, {
    variantId: field('variantId'), primaryGrant: field('grantedEffectId'),
    type: field('gemType'), tags: field('tagString'), weapons: field('weaponRequirements'),
    naturalMax: Number(body.match(/naturalMaxLevel = (\d+)/)?.[1]) || undefined,
  });
}
const requirements = new Map();
const criticalChances = new Map();
const additionalAttackTimes = new Map();
const grenadeBaseMultipliers = new Map();
for (const file of ['act_int', 'act_str', 'act_dex']) {
  for (const [, id, body] of lua(file).matchAll(/^skills\["([^"]+)"\] = \{([\s\S]*?)^\}/gm)) {
    const levels = body.match(/\n\tlevels = \{([\s\S]*?)\n\t\}/)?.[1] || '';
    requirements.set(id, Object.fromEntries([...levels.matchAll(/\[(\d+)\] = \{[^\n]*?levelRequirement = (\d+)/g)]
      .map(([, level, value]) => [level, Number(value)])));
    criticalChances.set(id, Object.fromEntries([...levels.matchAll(/\[(\d+)\] = \{[^\n]*?critChance = ([\d.]+)/g)]
      .map(([, level, value]) => [level, Number(value)])));
    if (body.includes('[SkillType.Grenade] = true') && !body.replace(levels, '').includes('baseMultiplier =')) {
      grenadeBaseMultipliers.set(id, Object.fromEntries([...levels.matchAll(/^\s*\[(\d+)\] = \{([^\n]*)/gm)]
        .map(([, level, row]) => [level, Number(row.match(/\bbaseMultiplier = ([\d.]+)/)?.[1] ?? 1) * 100])));
    }
    additionalAttackTimes.set(id, Object.fromEntries([...levels.matchAll(/^\s*\[(\d+)\] = \{([^\n]*)/gm)]
      .map(([, level, row]) => [level, Number(row.match(/\badditionalAttackTime = ([\d.]+)/)?.[1] ?? 0)])));
  }
}
const byIcon = new Map();
for (const file of fs.readdirSync(artRoot, { recursive: true })) {
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.webp')) continue;
  const key = file.replaceAll('\\', '/').toLowerCase();
  byIcon.set(key, file.replaceAll('\\', '/'));
}

function iconFor(sourcePath) {
  if (!sourcePath) return null;
  const webp = sourcePath.replace(/\.dds$/i, '.webp');
  return byIcon.get(webp.toLowerCase()) ?? null;
}
const readable = value => typeof value === 'string'
  ? value.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1')
  : '';

function statLines(record) {
  const lines = [];
  for (const [id, text] of Object.entries(record?.stat_text ?? {})) {
    if (typeof text !== 'string' || !text.trim()) continue;
    const sourceIds = id.split('\n');
    const sourceStats = (record.stats ?? []).filter(row => row && typeof row.id === 'string' &&
      sourceIds.includes(row.id) && typeof row.value === 'number');
    const values = Object.fromEntries(sourceStats.map(row => [row.id, row.value]));
    // Keep the historical compound-key value alongside the exact individual
    // coefficients so existing captured and imported source consumers remain readable.
    if (sourceIds.length > 1 && sourceStats.length) values[id] = sourceStats[0].value;
    const readableText = readable(text);
    const damage = readableText.match(/(?:deals?\s+)?([\d,.]+)\s+to\s+([\d,.]+)\s+(physical|fire|cold|lightning|chaos) damage/i);
    lines.push({ text: readableText, ...(sourceStats.length ? { valuesById: values } : {}), ...(damage ? { values: [Number(damage[1].replaceAll(',', '')), Number(damage[2].replaceAll(',', ''))] } : {}), sourceIds });
  }
  return lines;
}

function normalizeSkill(id) {
  const row = skills[id];
  if (!row) return null;
  const active = row.active_skill ?? {};
  const perLevels = row.per_level ?? {};
  const primarySet = row.stat_sets?.[0];
  const statSets = (row.stat_sets ?? []).map(set => {
    const levels = set.per_level ?? {};
    const allLevels = new Set([...Object.keys(levels), ...Object.keys(perLevels)].filter(key => /^\d+$/.test(key)));
    return {
      id: set.id,
      staticLines: statLines(set.static),
      label: Array.isArray(set.label) ? set.label.filter(value => typeof value === 'string').join(' · ') : set.label ?? '',
      ...(set.translation_file ? { translationFile: set.translation_file } : {}),
      qualityLines: (set.static?.quality_stats ?? []).map(value => ({ text: readable(value.stat), valuesById: value.stats ?? {}, sourceIds: Object.keys(value.stats ?? {}) })),
      alternateQualityLines: (set.static?.alt_quality_stats ?? []).map(value => ({ text: readable(value.stat), valuesById: value.stats ?? {}, sourceIds: Object.keys(value.stats ?? {}) })),
      levels: [...allLevels].map(Number).sort((a, b) => a - b).map(level => {
        const setLevel = levels[level] ?? {};
        const skillLevel = perLevels[level] ?? {};
        return {
          level,
          ...shieldSourceFields(set, setLevel),
          requiredLevel: requirements.get(id)?.[level],
          // RePoE stores static critical chance in hundredths of a percent.
          baseCritChance: statSetCriticalChance(set, primarySet, level, criticalChances.get(id)?.[level]),
          damageMultiplier: setLevel.damage_multiplier ?? set.static?.damage_multiplier ??
            (set === primarySet ? grenadeBaseMultipliers.get(id)?.[level] : undefined) ??
            (id === 'TempestFlurryPlayer' && set.id === 'TempestFlurryPlayerThirdStrike'
              ? primarySet?.per_level?.[level]?.damage_multiplier ?? primarySet?.static?.damage_multiplier : undefined),
          attackSpeedModifier: skillLevel.attack_speed_multiplier ?? row.static?.attack_speed_multiplier,
          additionalAttackTime: additionalAttackTimes.get(id)?.[level],
          cooldownMs: skillLevel.cooldown ?? row.static?.cooldown,
          storedUses: skillLevel.stored_uses ?? row.static?.stored_uses,
          cooldownBypassType: skillLevel.cooldown_bypass_type ?? row.static?.cooldown_bypass_type,
          reservations: skillLevel.reservations ?? row.static?.reservations,
          costs: Object.fromEntries(Object.entries(skillLevel.costs ?? {}).filter(([, value]) => typeof value === 'number')),
          statLines: statLines(setLevel),
          valuesById: Object.fromEntries((setLevel.stats ?? []).filter(value => value && typeof value.id === 'string' && typeof value.value === 'number').map(value => [value.id, value.value])),
        };
      }),
    };
  });
  const support = row.support_gem;
  const types = active.types ?? [];
  const primaryLevels = statSets[0]?.levels ?? [];
  const levels = {};
  for (const level of primaryLevels) {
    const damage = {};
    for (const line of level.statLines) {
      const match = line.text.match(/(?:deals?\s+)?([\d,.]+)\s+to\s+([\d,.]+)\s+(physical|fire|cold|lightning|chaos) damage/i);
      if (match) damage[match[3].toLowerCase()] = { min: Number(match[1].replaceAll(',', '')), max: Number(match[2].replaceAll(',', '')) };
    }
    if (Object.keys(damage).length) levels[level.level] = {
      damage,
      ...(typeof level.baseCritChance === 'number' ? { baseCritChance: level.baseCritChance } : {}),
    };
  }
  const definition = {
    id: active.id ?? id,
    sourceGrantId: id,
    displayName: active.display_name ?? '',
    description: readable(active.description),
    types: active.types ?? [],
    manuallyCasted: typeof active.is_manually_casted === 'boolean' ? active.is_manually_casted : null,
    weaponRestrictions: active.weapon_restrictions ?? [],
    castTimeMs: typeof row.cast_time === 'number' ? row.cast_time : null,
    ...(support ? { supportRules: {
      allowedTypes: support.allowed_types,
      excludedTypes: support.excluded_types,
      addedTypes: support.added_types,
      supportsGemsOnly: support.supports_gems_only === true,
      ...(typeof row.static?.cost_multiplier === 'number' ? { costMultiplier: row.static.cost_multiplier } : {}),
    } } : {}),
    statSets,
    primary: true,
    ...(Object.keys(levels).length && types.includes('Spell') && typeof row.cast_time === 'number' && row.cast_time > 0
      ? { calculation: { kind: 'spell', baseTime: row.cast_time / 1000, levels: Object.entries(levels).map(([level, value]) => ({ level: Number(level), ...value })) } }
      : {}),
  };
  return definition;
}

function gemKind(type) { return type === 'support' ? 'support' : 'active'; }
function selectableReason(gem, base, grantRows) {
  if (gem.base_item?.release_state !== 'released') return 'Source does not mark this gem released.';
  if (base?.release_state !== 'released') return 'The matching base item is not marked released.';
  if (/\bDNT\b|\bUNUSED\b/i.test(gem.base_item?.display_name ?? '')) return 'Source name marks this gem DNT or unused.';
  if (gem.gem_type === 'support') return undefined;
  if (!gem.grants_skills?.length) return 'No granted skill ID is present in the source record.';
  if (!grantRows.length) return 'No granted skill definition is present in the source snapshot.';
  return undefined;
}

const normalized = Object.entries(gems).map(([id, gem]) => {
  const base = baseItems[id];
  const defs = (gem.grants_skills ?? []).map(normalizeSkill).filter(Boolean);
  const reason = selectableReason(gem, base, defs);
  const sourceArt = iconFor(gem.icon_dds_file) ?? iconFor(base?.visual_identity?.dds_file);
  const gemType = gem.gem_type === 'support' ? 'support' : gem.gem_type === 'spirit' ? 'spirit' : 'active';
  const tagLabels = (gem.tags ?? []).map(tag => readable(gemTags[tag]) || tag.replaceAll('_', ' '));
  const maxLevel = Math.max(1, ...defs.flatMap(def => def.statSets.flatMap(set => set.levels.map(level => level.level))));
  return {
    id,
    name: gem.base_item?.display_name ?? gem.skill_name ?? gem.support_name ?? id,
    kind: gemKind(gem.gem_type), gemType,
    itemClass: gem.gem_type === 'support' ? 'Support Gem' : gem.gem_type === 'spirit' ? 'Spirit Gem' : 'Skill Gem',
    releaseState: gem.base_item?.release_state ?? 'unknown',
    selectable: !reason,
    ...(reason ? { selectabilityReason: reason } : {}),
    tags: gem.tags ?? [], tagLabels,
    card: cards.get(id),
    description: readable(gem.support_text) || (defs.find(def => def.description)?.description ?? ''),
    icon: sourceArt ? `/poe2/skills/assets/${sourceArt}` : null,
    sourceIcon: gem.icon_dds_file ?? null,
    grantIds: gem.grants_skills ?? [],
    color: gem.color ?? null,
    dropLevel: typeof base?.drop_level === 'number' ? base.drop_level : null,
    craftingTypes: gem.crafting_types ?? [],
    craftingLevel: typeof gem.crafting_level === 'number' ? gem.crafting_level : null,
    requirementWeights: {
      strength: gem.requirement_weights?.strength ?? 0,
      dexterity: gem.requirement_weights?.dexterity ?? 0,
      intelligence: gem.requirement_weights?.intelligence ?? 0,
    },
    weaponTypes: [...new Set(defs.flatMap(def => def.weaponRestrictions))],
    maxLevel,
    maxQuality: defs.some(def => def.statSets.some(set => set.qualityLines.length || set.alternateQualityLines.length)) ? 20 : 0,
    qualityApplicable: defs.some(def => def.statSets.some(set => set.qualityLines.length || set.alternateQualityLines.length)),
    skillDefinitions: defs,
    recommendedSupportIds: gem.recommended_supports ?? [],
  };
}).filter(gem => gem.selectable).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

const counts = { active: 0, spirit: 0, support: 0, excluded: 0 };
for (const [id, gem] of Object.entries(gems)) {
  const usable = gem.base_item?.release_state === 'released' && baseItems[id]?.release_state === 'released' && !/\bDNT\b|\bUNUSED\b/i.test(gem.base_item?.display_name ?? '');
  if (!usable) { counts.excluded++; continue; }
  const normalizedGem = normalized.find(row => row.id === id);
  if (!normalizedGem) { counts.excluded++; continue; }
  if (normalizedGem.gemType === 'active') counts.active++;
  else if (normalizedGem.gemType === 'spirit') counts.spirit++;
  else counts.support++;
}
fs.mkdirSync(outputRoot, { recursive: true });
fs.mkdirSync(publicArtRoot, { recursive: true });
let available = 0;
for (const gem of normalized) {
  if (!gem.icon) continue;
  const relative = gem.icon.replace('/poe2/skills/assets/', '');
  const from = path.join(artRoot, relative);
  const to = path.join(publicArtRoot, relative);
  if (!fs.existsSync(from)) { gem.icon = null; continue; }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (!fs.existsSync(to)) fs.copyFileSync(from, to);
  available++;
}
const snapshot = {
  game: 'poe2', patch, sourceVersion, snapshotVersion,
  retrievedAt: '2026-12-14', sourceCommit,
  gemCounts: counts,
  artwork: { available, missing: normalized.length - available },
  tagLabels: gemTags,
  skillTypes: [...new Set(Object.values(skills).flatMap(skill => skill.active_skill?.types ?? []))].sort(),
  gems: normalized,
};
const outFile = path.join(outputRoot, 'data.json');
fs.writeFileSync(outFile, `${JSON.stringify(snapshot)}\n`);
const outputHash = crypto.createHash('sha256').update(fs.readFileSync(outFile)).digest('hex');
const inputFiles = [...pobFiles, 'README.md', 'skill_gems.json', 'raw/skill_gems.json', 'raw/skills.json', 'raw/gem_tags.json', 'raw/version.txt', 'raw/exported-version.txt', 'assets', '../items/raw/base_items.json'];
const provenanceInputs = inputFiles.map(file => {
  const absolute = path.resolve(sourceRoot, file);
  const stat = fs.statSync(absolute);
  return {
    path: file,
    ...(stat.isFile() ? { sha256: crypto.createHash('sha256').update(fs.readFileSync(absolute)).digest('hex') } : {}),
  };
});
const provenance = {
  source: 'https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data',
  cardReference: {
    revision: '3d6df1a6600976d50131baa5698e606f31e51db5',
    url: 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5/src',
    paths: ['Data/Gems.lua', 'Data/Skills/act_int.lua', 'Data/Skills/act_str.lua', 'Data/Skills/act_dex.lua', 'Modules/CalcTools.lua'],
    license: 'data-sources/poe2/reference/LICENSE.md',
  },
  sourceCommit, sourceVersion, patch, snapshotVersion, retrievedAt: '2026-12-14',
  attribution: 'Path of Exile game data and artwork are owned by Grinding Gear Games; RePoE is an unofficial export. Not affiliated with or endorsed by GGG.',
  generator: 'scripts/poe2-skills.mjs',
  normalization: ['Keep only gems and gem bases marked released; exclude DNT and unused names. Active/spirit gems also need at least one granted skill definition; every remaining support is discoverable.', 'Preserve grant IDs, exact type arrays and postfix support eligibility rules.', 'Convert source stat_text, per-level costs, explicit spell damage ranges, and static quality stat rows into readable stat sets.', 'Preserve each numeric compound stat coefficient under its exact source identity, also retaining the legacy compound key.', 'Preserve paired off-hand base physical ranges and shield interval coefficients by matching static stat indexes to per-level values.', 'Map source DDS references or base visual_identity DDS references only to matching local WebP artwork; missing art remains null.'],
  inputs: provenanceInputs,
  outputs: [
    { path: 'renderer/public/poe2/skills/data.json', sha256: outputHash, gemCount: normalized.length, counts, artwork: snapshot.artwork },
    { path: 'renderer/public/poe2/skills/assets', kind: 'directory' },
  ],
  unresolved: {
    gemsWithoutGrantDefinitions: normalized.filter(g => g.gemType !== 'support' && g.grantIds.length && !g.skillDefinitions.length).map(g => g.id),
    missingArtwork: normalized.filter(g => !g.icon).map(g => g.id),
    excludedSelectable: Object.entries(gems).filter(([id, gem]) => gem.base_item?.release_state !== 'released' || baseItems[id]?.release_state !== 'released' || /\bDNT\b|\bUNUSED\b/i.test(gem.base_item?.display_name ?? '')).map(([id, gem]) => ({ id, name: gem.base_item?.display_name, reason: 'Unreleased, missing released base, DNT, or unused source record.' })),
    quality: 'Quality definitions are preserved from source quality_stats and alt_quality_stats rows. Maximum quality is 20 where definitions exist; current calculation adapters do not model the effects.',
  },
};
fs.writeFileSync(path.join(sourceRoot, 'provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`);
console.log(JSON.stringify({ gemCount: normalized.length, counts, artwork: snapshot.artwork, outputHash }, null, 2));
