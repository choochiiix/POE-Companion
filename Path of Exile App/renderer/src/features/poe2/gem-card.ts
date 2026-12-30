import type { SkillGem, SkillStatLine } from './skills-types.ts';

const displayScales = new Map<string, readonly [number, number]>([
  ['divide_by_ten_1dp_if_required', [10, 1]],
  ['divide_by_one_hundred_2dp_if_required', [100, 2]],
  ['milliseconds_to_seconds_2dp_if_required', [1000, 2]],
  ['milliseconds_to_seconds_1dp', [1000, 1]],
  ['milliseconds_to_seconds', [1000, 3]],
  ['per_minute_to_per_second_2dp_if_required', [60, 2]],
  ['per_minute_to_per_second', [60, 3]],
  ['negate', [-1, 0]],
]);

/** Only transform the displayed value. Formulae use the original stat units. */
export function qualityText(line: SkillStatLine, quality: number, maximum?: number,
  fixed?: Readonly<Record<string, number | undefined>>) {
  const trinity = 'trinity_skill_speed_+%_while_all_resonance_is_at_least_250_to_grant';
  const text = line.text || (line.valuesById?.[trinity] != null
    ? '{' + trinity + '}% increased Skill Speed at 250 or more total Affinity' : '');
  let valid = true;
  const rendered = text.replace(/\{([^}]+)\}/g, (_, expression: string) => {
    const [key, transform] = expression.split('/');
    const rate = line.valuesById?.[key];
    const scale = transform ? displayScales.get(transform) : [1, 0];
    const companion = fixed?.[key];
    if (rate == null && scale && companion !== undefined && Number.isSafeInteger(companion)) {
      return String(Number((companion / scale[0]).toFixed(scale[1])));
    }
    if (rate == null || !Number.isSafeInteger(rate) || !scale || !Number.isSafeInteger(quality) || quality < 0) {
      valid = false;
      return '';
    }
    const value = (q: number) => Number((Math.trunc(rate * q / 1000) / scale[0]).toFixed(scale[1]));
    return String(value(quality)) + (maximum === undefined ? '' : ' (0–' + value(maximum) + ')');
  });
  return valid ? rendered : '';
}

export function gemParts(gem: SkillGem) {
  const names = new Map<string, number>();
  return gem.skillDefinitions.flatMap(skill => skill.statSets.flatMap(set => {
    const label = set.label?.split(' · ').at(-1)?.trim();
    if (label === 'Hidden') return [];
    if (!skill.supportRules && !label && !skill.displayName && !set.staticLines?.length &&
        !set.levels.some(row => row.statLines.length || row.damageMultiplier != null)) return [];
    const title = set.id === 'PlagueBearerNovaPlayer' ? 'Plague Nova'
      : label || skill.displayName || (skill.supportRules ? 'Support' : gem.name);
    const count = (names.get(title) ?? 0) + 1;
    names.set(title, count);
    return [{ skill, set, name: count === 1 ? title : title + ' ' + count }];
  }));
}

export function gemCard(gem: SkillGem, level: number, quality: number, part?: ReturnType<typeof gemParts>[number]) {
  const skill = part?.skill ?? gem.skillDefinitions.find(row => row.primary) ?? gem.skillDefinitions[0];
  const set = part?.set ?? skill?.statSets[0];
  const row = set?.levels.find(entry => entry.level === level);
  const facts: [string, string][] = [];
  const resources = (values?: Record<string, number>) => Object.entries(values ?? {})
    .filter(([, value]) => Number.isFinite(value) && value > 0)
    .map(([key, value]) => value + ' ' + key.charAt(0).toUpperCase() + key.slice(1)).join(' · ');
  const attack = skill?.types.includes('Attack');
  const natural = gem.card?.naturalMax;
  if (gem.kind === 'active') {
    facts.push(['Level', String(level)]);
    if (natural && level > natural) facts.push(['Level breakdown', natural + ' base + ' + (level - natural) + ' bonus']);
    if (gem.qualityApplicable) facts.push(['Quality', '+' + quality + '%']);
  }
  if (resources(row?.costs)) facts.push(['Cost', resources(row?.costs)]);
  if (resources(row?.reservations)) facts.push(['Reservation', resources(row?.reservations)]);
  if (attack && row?.attackSpeedModifier != null) facts.push(['Attack speed', (100 + row.attackSpeedModifier) + '% of base']);
  if (attack && row?.damageMultiplier != null) facts.push(['Attack damage', row.damageMultiplier + '%']);
  if (!attack && skill?.castTimeMs && skill.types.includes('Spell')) facts.push(['Cast time', skill.castTimeMs / 1000 + ' s']);
  const multiplier = skill?.supportRules?.costMultiplier;
  if (multiplier && multiplier !== 100) facts.push(['Cost multiplier', multiplier + '%']);
  if (row?.requiredLevel != null && gem.kind === 'active') {
    const required = row.requiredLevel;
    const parts = required ? ['Level ' + required] : [];
    // PoB2 v0.26.0 CalcTools.getGemStatRequirement uses the required character level.
    for (const key of ['strength', 'dexterity', 'intelligence'] as const) {
      const weight = gem.requirementWeights[key];
      const amount = Math.round((5 + (required - 3) * 1.7) * (weight / 100) ** 0.9) + 4;
      if (weight && amount >= 8) parts.push(amount + ' ' + ({strength:'Str', dexterity:'Dex', intelligence:'Int'})[key]);
    }
    if (parts.length) facts.push(['Requires', parts.join(', ')]);
  }
  const weapon = gem.card?.weapons || skill?.weaponRestrictions?.join(', ') || gem.weaponTypes.join(', ');
  if (weapon) facts.push(['Weapon', weapon]);
  const effects = [...new Set([...(row?.statLines ?? []), ...(set?.staticLines ?? [])].map(line => line.text).filter(Boolean))];
  const qualityEffects = [...new Set((set?.qualityLines ?? []).map(line => qualityText(line, quality, gem.maxQuality)).filter(Boolean))];
  const type = gem.card?.type || (gem.kind === 'support' ? 'Support' : gem.gemType === 'spirit' ? 'Spirit' : 'Skill');
  const tags = gem.card?.tags || gem.tagLabels.filter(tag => !/^(dexterity|strength|intelligence|grants active skill)$/i.test(tag) && tag !== type).join(', ');
  return { facts, effects, qualityEffects, type, tags };
}

/** A support can grant an additional skill such as Fiery Death's explosion. */
export function supportCard(gem: SkillGem, level = 1, quality = 0) {
  const card = gemCard(gem, level, quality);
  const extra = gemParts(gem).filter(part => !part.skill.supportRules).map(part => ({
    name: part.name, lines: gemCard(gem, level, quality, part).effects,
  })).filter(part => part.lines.length);
  return { ...card, extra };
}

/** Only facts present with the same value on every visible part belong above the tabs.
 * Level and quality are already shown by the editor. Browsing parts never edits a group. */
export function gemReference(gem: SkillGem, level: number, quality: number) {
  const parts = gemParts(gem);
  const pages = (parts.length ? parts : [undefined]).map(part => {
    const card = gemCard(gem, level, quality, part);
    return {
      ...card,
      part,
      facts: card.facts.filter(([name]) => name !== 'Level' && name !== 'Quality'),
    };
  });
  const common = pages[0].facts.filter(([name, value]) => pages.every(page =>
    page.facts.some(([key, text]) => key === name && text === value)));
  return {
    common,
    pages: pages.map(page => ({
      ...page,
      facts: page.facts.filter(([name]) => !common.some(([key]) => key === name)),
    })),
  };
}
