import type { Build } from '../platform.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { Poe2CharacterData } from '../character-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { EQUIPMENT_SLOTS, characterPortrait, isRecord } from '../character-model.ts';
import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';

export type CardImage = { name: string; url: string | null };
export type Sections = { stats: boolean; skill: boolean; gear: boolean; notes: boolean };
type Stat = { label: string; value: string; status: string };

export function safeCardArtwork(path: unknown): string | null {
  return typeof path === 'string' && /^\/poe2\/(?:character|tree\/assets|skills\/assets|items\/art)\//.test(path) &&
    !path.includes('..') && !/[?#\\%]/.test(path) && /\.(?:webp|png|jpg|jpeg)$/i.test(path) ? path : null;
}

const nameOf = (value: unknown, fallback: string) => typeof value === 'string' && value.trim() ? value.trim() : fallback;

export function buildCardSnapshot(build: Build, data: Poe2CalculationData, encounter: Parameters<typeof evaluateBuild>[5] & { penalty: number; enemy: number }) {
  const classes = (data.characters as Poe2CharacterData | undefined)?.classes ?? [];
  const className = nameOf(build.className, 'Unknown class');
  const cls = classes.find(row => row.name === className);
  const ascendancy = nameOf(build.ascendancy, '');
  const portrait = characterPortrait(cls, ascendancy);
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const level = typeof build.level === 'number' && Number.isInteger(build.level) && build.level >= 1 && build.level <= 100 ? String(build.level) : 'Unknown';
  const group = resolveSelectedSkillGroup(build.poe2Skills, set);
  const gems = (data.skills as SkillsSnapshot | undefined)?.gems ?? [];
  const selected = gems.find(row => row.id === group?.skillId);
  const supports = Array.isArray(group?.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : [];
  const metadata = isRecord(group?.supportMetadata) ? group.supportMetadata : {};
  const linked: CardImage[] = supports.filter(id => !(isRecord(metadata[id]) && metadata[id].enabled === false)).map(id => {
    const match = gems.find(row => row.id === id);
    return { name: match?.name ?? 'Unresolved support', url: safeCardArtwork(match?.icon) };
  });
  const items = data.items as ItemCatalogData | undefined;
  const equipment = isRecord(build.equipment) ? build.equipment : {};
  const setMap = isRecord(build.weaponSets) ? build.weaponSets[String(set)] : undefined;
  const activeHands = isRecord(setMap) ? setMap : equipment;
  const gear = EQUIPMENT_SLOTS.flatMap(slot => {
    const item = (slot.weapon ? activeHands : equipment)[slot.key];
    if (!isRecord(item)) return [];
    const preciseId = item.itemId ?? item.id;
    const catalog = [...(items?.uniques ?? []), ...(items?.bases ?? [])].find(row => row.id === preciseId) ??
      items?.bases.find(row => row.id === item.baseId);
    return [{ slot: slot.label, name: nameOf(item.name, catalog?.name ?? 'Unresolved item'), url: safeCardArtwork(catalog?.icon) }];
  });
  let stats: Stat[] = [];
  let calculationStatus = 'Calculation unavailable';
  let diagnosticCount = 0;
  try {
    const evaluation = evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter);
    const result = evaluation.result;
    const metric = (id: string, label: string, value: number | null | undefined, suffix = '') => ({
      label,
      value: value == null || !Number.isFinite(value) ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 2 }) + suffix,
      status: value == null || !Number.isFinite(value) ? 'Unavailable' :
        evaluateBuildMetricEligibility(evaluation, id).status === 'eligible' ? 'Verified' : 'Provisional',
    });
    stats = [
      metric('offence.dps', 'Hit DPS', result.offence?.dps),
      metric('offence.averageHit', 'Average hit', result.offence?.averageHit),
      metric('resources.life', 'Life', result.resources.life.value),
      metric('resources.mana', 'Mana', result.resources.mana.value),
      metric('resources.armour', 'Armour', result.resources.armour.value),
      metric('resources.evasion', 'Evasion', result.resources.evasion.value),
      metric('resources.energyShield', 'Energy shield', result.resources.energyShield.value),
      metric('reservation.remaining', 'Unreserved Spirit', result.reservation.remaining.value),
      ...(['fire', 'cold', 'lightning', 'chaos'] as const).map(type =>
        metric('resistances.' + type, type[0].toUpperCase() + type.slice(1) + ' resist.', result.resistances[type].effective, '%')),
    ];
    calculationStatus = result.status === 'partial' || stats.some(stat => stat.status !== 'Verified') ? 'Partial model' : 'Supported subset';
    diagnosticCount = result.diagnostics.length;
  } catch { /* The card still records the build identity when the calculation is unavailable. */ }
  return {
    className, ascendancy, level, set, portrait: portrait && { ...portrait, url: safeCardArtwork(portrait.url) },
    skill: { name: selected?.name ?? nameOf(group?.name, 'No selected modeled skill'), url: safeCardArtwork(selected?.icon) },
    skillLevel: typeof group?.level === 'number' ? String(group.level) : '—',
    skillQuality: typeof group?.quality === 'number' ? String(group.quality) : '—',
    linked, gear, stats, calculationStatus, diagnosticCount,
    patch: data.patch ?? 'Unknown snapshot',
    penalty: Number.isFinite(encounter.penalty) ? String(encounter.penalty) + '%' : 'Unknown',
    enemy: Number.isFinite(encounter.enemy) ? String(encounter.enemy) + '%' : 'Unknown',
  };
}

export type CardSnapshot = ReturnType<typeof buildCardSnapshot>;
