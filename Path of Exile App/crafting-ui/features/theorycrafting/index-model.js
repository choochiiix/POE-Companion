/**
 * Source-backed index for the first Theorycrafting milestone.
 *
 * The index deliberately contains records and declarative predicates, not
 * ranking or calculation results.  Consumers shortlist records using `rules`
 * and then apply their own tree-cost/calculation policy.  Every record keeps a
 * stable source id and a `provenance` object so a recommendation can explain
 * which pinned snapshot supplied it.
 *
 * Shape:
 *   {
 *     sources: { skills, catalog, tree },
 *     skills: { records, active, byId },
 *     supports: { records, byId },
 *     uniques: { records, families, byId },
 *     tree: { records, notables, keystones, masteries, ascendancies, byId, ... },
 *     rules: Rule[]
 *   }
 *
 * A Rule has `{ id, target, relation, match, conditions, explanation,
 * evidence, provenance }`. `match` is intentionally plain data so it can be
 * inspected or serialized by the renderer. `matchesRule` is the small,
 * conservative evaluator for the predicates used by this milestone.
 */

const SKILLS_FILE = 'crafting-ui/skills-data.json';
const CATALOG_FILE = 'crafting-ui/catalog-data.json';
const TREE_FILE = 'data-sources/pob-tree-3_29/tree.json';
const POB_VERSION = '2.67.2';
const POB_ARCHIVE_SHA256 = '6ea36e73649da26741fd0c1c3bd57a99e589db84191f0e0578f320b1921cc34b';
const CATALOG_VERSION = '3.29.3.6';
const TREE_VERSION = '3.29';
const DAMAGE_TYPES = ['fire', 'cold', 'lightning', 'chaos', 'physical'];

function array(value) {
  return Array.isArray(value) ? value : [];
}

function sourceRef(source, recordIds = []) {
  return { ...source, recordIds: [...recordIds] };
}

function textOf(item) {
  return [
    item.name,
    item.baseType,
    item.itemClass,
    ...array(item.implicit).map(modifier => modifier?.text || modifier?.raw || ''),
    ...array(item.explicit).map(modifier => modifier?.text || modifier?.raw || ''),
  ].filter(Boolean).join(' ');
}

function lowerSet(values) {
  return new Set(array(values).map(value => String(value).toLowerCase()));
}

function setupNotesFor(description, statLines, cannotShock) {
  const notes = [];
  if (/strikes all shocked enemies/i.test(description) && cannotShock) {
    notes.push('Apply Shock with a separate skill. Each cast consumes Shock on the enemies it hits.');
  }
  if (statLines.some(line => /more damage with hits if enemy is hexed/i.test(line))
    && statLines.some(line => /remove a hex after damaging/i.test(line))) {
    notes.push('Apply a Hex before the hit for the damage bonus. Reapply it after the skill removes it.');
  }
  if (/cooldown can be bypassed by expending a frenzy charge/i.test(description)) {
    notes.push('Sustain Frenzy Charges to bypass the cooldown between attacks.');
  }
  if (/^(?:targets a corpse|a targeted corpse explodes|corpses near the targeted location explode)/i.test(description)) {
    notes.push('Provide corpses to use this skill. Spell damage modifiers do not scale the corpse explosion.');
  }
  if (/retaliate against a blocked hit/i.test(description)) {
    notes.push('Block a hit to make this retaliation skill available.');
  }
  return notes;
}

/**
 * Derive conservative, source-backed facts for every active gem.  PoB's
 * skillTypes are useful but not complete (for example Heavy Strike has no
 * `Damage` skill type), so direct-hit evidence also accepts an explicit hit
 * stat or an unambiguous attack description.  A stat saying damage per second
 * or damage over time is never treated as a hit.
 */
function gemMechanics(gem, tags, skillTypes, rules) {
  const tagSet = lowerSet(tags);
  const typeSet = lowerSet(skillTypes);
  const description = String(gem.description || '');
  const statLines = array(gem.tooltip?.statLines);
  const sourceText = [description, ...statLines].join(' ');
  const minion = tagSet.has('minion') || typeSet.has('minion');
  const spell = tagSet.has('spell') || typeSet.has('spell');
  const attack = tagSet.has('attack') || typeSet.has('attack');
  const isProxy = tagSet.has('trap') || tagSet.has('mine') || tagSet.has('totem') || tagSet.has('brand')
    || typeSet.has('trapped') || typeSet.has('remotemined') || typeSet.has('summonstotem') || typeSet.has('brand');
  // Aura gems can contain damage language that describes the stats granted to
  // other skills, or damage dealt by nearby enemies. Keep those utility gems
  // out of the hit profile unless the gem itself is also an attack/proxy.
  const utilityAura = (tagSet.has('aura') || typeSet.has('aura')) && !attack && !isProxy;
  const damageTypes = DAMAGE_TYPES.filter(type => tagSet.has(type) || typeSet.has(type));
  // A summon gem may describe its minion's attacks, aura, or burning ground;
  // those are not a hit/DoT component of the cast itself. Keep summon-only
  // starters conservative until the minion actor is modeled separately.
  const summonOnly = minion && /^(?:summons?|raises?|animates?)\b/i.test(description)
    && !/^summon(?:s|ed)?\s+(?:an?\s+)?(?:explosion|blast|damage)/i.test(description);
  const isDamageOverTime = !summonOnly && !utilityAura && (typeSet.has('damageovertime')
    || /damage\s+over\s+time|damage\s+per\s+second|burning ground|caustic ground/i.test(sourceText));
  const directStat = !summonOnly && !utilityAura && statLines.some(line =>
    /^Deals?\s+(?:\([^)]*\)|[\d.]+)\s+to\s+(?:\([^)]*\)|[\d.]+)\s+(?:Base\s+)?(?:Fire|Cold|Lightning|Chaos|Physical) Damage\b(?!\s+per\s+second)/i.test(line)
    || attack && /^(?:\([^)]*\)|[\d.]+)\s+to\s+(?:\([^)]*\)|[\d.]+)\s+(?:Base|Added)\b(?:\s+\w+){0,4}\s+(?:Fire|Cold|Lightning|Chaos|Physical) Damage\b/i.test(line));
  const attackHitDescription = attack
    && !/\b(?:snare|tether|teleport|clone is summoned|summon(?:s|ed)?\s+at)\b/i.test(description)
    && /\b(?:performs?|perform|makes?|make|fires?|fire|throws?|throw|shoots?|shoot|swings?|swings|slams?|slam|slashes?|slash|punctures?|puncture|attacks?|strikes?|hits?)\b[^.!?]{0,90}\b(?:attacks?|strikes?|slams?|arrows?|projectiles?|shots?|weapons?|enemies?|monsters?|hammers?|area|damage|hits?|hitting)\b/i.test(description);
  const directDescription = !summonOnly && !utilityAura && (attackHitDescription
    || attack && isProxy && /\bdealing (?:area )?damage to (?:nearby )?enemies\b/i.test(description));
  const typedDamage = typeSet.has('damage') && !utilityAura;
  // A herald's explosion or a guard's reflected damage uses a different
  // setup from the ordinary self-used spell/attack hit modeled by this view.
  const isSecondaryDamage = (typeSet.has('herald') || typeSet.has('guard'))
    && (directStat || typedDamage || /\breflects?\b[^.!?]*\bdamage\b/i.test(sourceText));
  const isDirectHit = !summonOnly && (directStat || directDescription || typedDamage && !isDamageOverTime);
  const hasHitComponent = Boolean(isDirectHit);
  const delivery = hasHitComponent && isDamageOverTime
    ? 'hit-and-dot'
    : hasHitComponent
      ? 'direct-hit'
      : isDamageOverTime
        ? 'damage-over-time'
        : 'non-damaging';
  const isTrigger = tagSet.has('trigger') || /release to trigger (?:one|a) supported (?:bow )?skill/i.test(description);
  const cannotShock = statLines.some(line => /^(?:This Skill )?Cannot (?:inflict )?Shock\b/i.test(line));
  const actor = minion ? 'minion' : 'player';
  const skillKind = spell && attack ? 'spell-and-attack' : spell ? 'spell' : attack ? 'attack' : 'other';
  const evidence = {
    actor: minion ? ['tag:minion or skillType:Minion'] : ['absence of tag:minion and skillType:Minion'],
    skillKind: [
      ...(spell ? ['tag:spell or skillType:Spell'] : []),
      ...(attack ? ['tag:attack or skillType:Attack'] : []),
    ],
    damageTypes: damageTypes.map(type => `tag:${type} or skillType:${type[0].toUpperCase()}${type.slice(1)}`),
    delivery: [
      ...(utilityAura ? ['tag:aura or skillType:Aura without a player attack or proxy delivery'] : []),
      ...(typedDamage ? ['skillType:Damage'] : []),
      ...(directStat ? ['tooltip.statLines:direct-damage'] : []),
      ...(directDescription ? ['description:hit-or-attack'] : []),
      ...(isDamageOverTime ? ['skillType:DamageOverTime or source text:damage-over-time'] : []),
    ],
  };
  return {
    isActive: gem.type === 'active',
    isSupport: gem.type === 'support',
    isSpell: spell,
    isAttack: attack,
    isPlayerSkill: actor === 'player',
    isMinionSkill: actor === 'minion',
    isProxy,
    isTrigger,
    isSecondaryDamage,
    cannotShock,
    setupNotes: setupNotesFor(description, statLines, cannotShock),
    isDirectHit,
    isDamageOverTime,
    damageTypes,
    actor,
    skillKind,
    delivery,
    evidence,
    // `supported` here means the profile is understood by this index, not
    // that every downstream mechanic (or support expression) is calculated.
    applicability: delivery === 'non-damaging' ? 'conditional' : 'profiled',
    rules: { ...rules, skillTypes: [...skillTypes] },
  };
}

function identity(record, kind) {
  return {
    kind,
    id: record.id,
    sourceId: record.id,
    name: record.name || '',
    family: record.family || null,
    variant: record.variant || null,
    legacy: record.legacy === true,
  };
}

function normalizeGem(gem, source) {
  const rules = gem.rules && typeof gem.rules === 'object' ? gem.rules : {};
  const skillTypes = array(rules.skillTypes);
  const tags = array(gem.tags);
  return {
    ...gem,
    tags: [...tags],
    skillTypes: [...skillTypes],
    identity: identity(gem, gem.type === 'support' ? 'support' : 'skill'),
    mechanics: gemMechanics(gem, tags, skillTypes, rules),
    provenance: sourceRef(source, [gem.id]),
  };
}

function variantRank(item) {
  // Current non-legacy is preferred. Some records are non-legacy historical
  // variants without the literal Current label; retain those after Current.
  if (!item.legacy && item.variant === 'Current') return 0;
  if (!item.legacy) return 1;
  return 2;
}

function normalizeUniques(records, source, baseSource) {
  const normalized = records.map(item => ({
    ...item,
    implicit: array(item.implicit).map(modifier => ({ ...modifier })),
    explicit: array(item.explicit).map(modifier => ({ ...modifier })),
    identity: identity(item, 'unique'),
    text: textOf(item),
    // The variant text and legacy/current identity come from the pinned PoB
    // unique definitions. Base requirements/class metadata are a separate
    // RePoE source and must not be attributed to PoB.
    provenance: sourceRef(source, [item.id]),
    baseProvenance: sourceRef(baseSource, [item.baseId || item.baseType || item.id]),
  }));
  const families = new Map();
  for (const item of normalized) {
    const key = item.family || item.name || item.id;
    if (!families.has(key)) families.set(key, []);
    families.get(key).push(item);
  }
  const familyRecords = [...families.entries()].map(([family, variants]) => {
    const sorted = [...variants].sort((a, b) => variantRank(a) - variantRank(b) || a.id.localeCompare(b.id));
    const selected = sorted[0];
    return {
      family,
      name: selected.name,
      defaultVariantId: selected.id,
      variants: sorted.map(item => ({ ...item, isDefaultVariant: item.id === selected.id })),
      provenance: sourceRef(source, sorted.map(item => item.id)),
      baseProvenance: sourceRef(baseSource, [...new Set(sorted.map(item => item.baseId || item.baseType || item.id))]),
    };
  });
  const recordsWithDefaults = normalized.map(item => {
    const family = familyRecords.find(group => group.family === (item.family || item.name || item.id));
    return { ...item, isDefaultVariant: family?.defaultVariantId === item.id, defaultVariantId: family?.defaultVariantId || item.id };
  });
  return {
    records: recordsWithDefaults,
    families: familyRecords,
    byId: Object.fromEntries(recordsWithDefaults.map(item => [item.id, item])),
  };
}

function normalizeNode(id, node, source) {
  const masteryEffects = array(node.masteryEffects).map(effect => ({
    ...effect,
    stats: array(effect.stats),
    reminderText: array(effect.reminderText),
  }));
  return {
    ...node,
    id: String(id),
    out: array(node.out).map(String),
    in: array(node.in).map(String),
    stats: array(node.stats),
    masteryEffects,
    identity: { kind: node.isMastery ? 'mastery' : node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'passive', id: String(id), sourceId: String(id), name: node.name || '' },
    mechanics: {
      isNotable: node.isNotable === true,
      isKeystone: node.isKeystone === true,
      isMastery: node.isMastery === true,
      isAscendancy: Boolean(node.ascendancyName),
      ascendancyName: node.ascendancyName || null,
      searchableText: [node.name, ...array(node.stats), ...masteryEffects.flatMap(effect => effect.stats)].filter(Boolean).join(' '),
    },
    provenance: sourceRef(source, [String(id)]),
  };
}

function normalizeTree(treeData, source) {
  const records = Object.entries(treeData?.nodes || {})
    .filter(([id]) => id !== 'root')
    .map(([id, node]) => normalizeNode(id, node, source));
  const byId = Object.fromEntries(records.map(node => [node.id, node]));
  const ascendancies = {};
  for (const node of records) if (node.ascendancyName) {
    if (!ascendancies[node.ascendancyName]) ascendancies[node.ascendancyName] = [];
    ascendancies[node.ascendancyName].push(node);
  }
  return {
    snapshot: TREE_VERSION,
    tree: treeData?.tree || 'Default',
    records,
    byId,
    notables: records.filter(node => node.isNotable),
    keystones: records.filter(node => node.isKeystone),
    masteries: records.filter(node => node.isMastery),
    ascendancies,
    classes: array(treeData?.classes).map(classData => ({ ...classData, ascendancies: array(classData.ascendancies).map(ascendancy => ({ ...ascendancy })) })),
    alternateAscendancies: array(treeData?.alternate_ascendancies).map(ascendancy => ({ ...ascendancy })),
    groups: treeData?.groups || {},
    constants: treeData?.constants || {},
    points: treeData?.points || {},
    bounds: { minX: treeData?.min_x, minY: treeData?.min_y, maxX: treeData?.max_x, maxY: treeData?.max_y },
    provenance: sourceRef(source),
  };
}

function rule({ id, target, relation, match, summary, conditions, explanation, evidence = 'rule-based', provenance, exampleSkillIds = [], supportRestrictions }) {
  return { id, target, relation, match: { ...match }, summary, conditions: [...conditions], explanation, evidence, provenance: { ...provenance }, exampleSkillIds: [...exampleSkillIds], ...(supportRestrictions ? { supportRestrictions: { ...supportRestrictions } } : {}) };
}

function makeRules(sources, skills, uniques, tree) {
  const fireball = skills.byId['Metadata/Items/Gems/SkillGemFireball'];
  const lightningSkills = skills.active.filter(skill => skill.tags.includes('lightning') && !skill.tags.includes('minion') && skill.mechanics.isDirectHit && skill.mechanics.isSpell);
  const heart = tree.byId['60501'];
  const mastermind = tree.byId['61259'];
  const corrosiveElements = tree.byId['2306'];
  const shaperOfFlames = tree.byId['53123'];
  const fireMastery = tree.masteries.find(node => array(node.masteryEffects).some(effect => effect.effect === 24180));
  const doryani = uniques.records.find(item => item.name === "Doryani's Prototype" && item.isDefaultVariant) || uniques.records.find(item => item.name === "Doryani's Prototype");
  const provenance = (source, ids) => sourceRef(sources[source], ids);
  const rules = [];

  // These profile rules are intentionally broad and presentation-free. They
  // let every active-gem starting point enter the same applicability pipeline
  // while leaving damage-specific relationships to the narrower rules below.
  rules.push(rule({
    id: 'skill.profile.player-direct-hit', target: 'skill', relation: 'player-direct-hit',
    match: { mechanics: { actor: 'player', isDirectHit: true, isSecondaryDamage: false } },
    conditions: ['The source profile identifies a player-owned hit component; proxy delivery and conditional support requirements may still apply.'],
    explanation: 'This skill has a source-backed direct-hit component from the player actor.',
    evidence: 'rule-based',
    provenance: provenance('skills'),
  }));
  rules.push(rule({
    id: 'skill.profile.player-hit-and-dot', target: 'skill', relation: 'player-hit-and-dot',
    match: { mechanics: { actor: 'player', delivery: 'hit-and-dot' } },
    conditions: ['The source contains both a hit component and a damage-over-time component; results must identify which component a modifier affects.'],
    explanation: 'This skill mixes hit and damage-over-time components; numeric claims must not treat them as one damage type.',
    evidence: 'conditional',
    provenance: provenance('skills'),
  }));
  rules.push(rule({
    id: 'skill.profile.player-dot', target: 'skill', relation: 'player-damage-over-time',
    match: { mechanics: { actor: 'player', delivery: 'damage-over-time' } },
    conditions: ['This milestone does not calculate damage-over-time-only delivery; retain the profile for future ailment and sustain work.'],
    explanation: 'This player skill is profiled as damage over time without a source-backed direct hit.',
    evidence: 'conditional',
    provenance: provenance('skills'),
  }));
  rules.push(rule({
    id: 'skill.profile.minion', target: 'skill', relation: 'minion-delivery',
    match: { mechanics: { actor: 'minion' } },
    conditions: ['Damage is delivered by a minion actor; player-hit recommendations must not be applied without an explicit minion rule.'],
    explanation: 'This skill is source-tagged as minion-owned and is kept separate from player direct-hit scaling.',
    evidence: 'conditional',
    provenance: provenance('skills'),
  }));

  rules.push(rule({
    id: 'skill.direct-hit.fire', target: 'skill', relation: 'fire-hit-synergy',
    match: { allTags: ['fire', 'spell'], allSkillTypes: ['Spell', 'Damage'], excludeTags: ['minion'], excludeSkillTypes: ['DamageOverTime'] },
    conditions: ['The skill must deal a direct hit; damage-over-time-only skills are excluded.'],
    explanation: 'Fire hit skills can use fire-hit supports, fire passives, and exposure interactions.',
    provenance: provenance('skills', [fireball?.id].filter(Boolean)),
  }));
  rules.push(rule({
    id: 'skill.direct-hit.lightning', target: 'skill', relation: 'lightning-hit-synergy',
    match: { allTags: ['lightning', 'spell'], allSkillTypes: ['Spell', 'Damage'], excludeTags: ['minion'], excludeSkillTypes: ['DamageOverTime'] },
    conditions: ['The skill must deal a direct hit. Lightning damage-over-time or non-spell skills are not implied.'],
    explanation: `Pinned direct-hit lightning examples include ${lightningSkills.slice(0, 4).map(skill => skill.name).join(', ')}.`,
    provenance: provenance('skills', lightningSkills.map(skill => skill.id)),
  }));
  rules.push(rule({
    id: 'node.heart-of-flame', target: 'skill', relation: 'passive-synergy',
    match: { nodeIds: ['60501'], allTags: ['fire'], allSkillTypes: ['Damage'] },
    conditions: ['The allocation must be reachable from the selected class roots; travel nodes cost points.'],
    explanation: `${heart?.name || 'Heart of Flame'} grants exactly: ${array(heart?.stats).join(' ')}.`,
    provenance: provenance('tree', ['60501']),
  }));
  rules.push(rule({
    id: 'node.mastermind-of-discord', target: 'skill', relation: 'ascendancy-synergy',
    match: { nodeIds: ['61259'], allTags: ['fire', 'spell'] },
    conditions: ['The setup must be able to inflict Fire Exposure; this starter scenario does not assume that condition is met.', 'Allocate this node as Elementalist and pay ascendancy points.'],
    explanation: `${mastermind?.name || 'Mastermind of Discord'}: ${array(mastermind?.stats).join(' ')}.`,
    evidence: 'conditional',
    provenance: provenance('tree', ['61259']),
  }));
  rules.push(rule({
    id: 'node.shaper-of-flames', target: 'skill', relation: 'ignite-hit-synergy',
    match: { nodeIds: ['53123'], allTags: ['fire'], allSkillTypes: ['Damage'] },
    conditions: ['Allocate this as Elementalist to make hits always Ignite and let all damage contribute. Ignite damage is outside the hit comparison.'],
    explanation: `${shaperOfFlames?.name || 'Shaper of Flames'} grants exactly: ${array(shaperOfFlames?.stats).join(' ')}.`,
    provenance: provenance('tree', ['53123']),
  }));
  rules.push(rule({
    id: 'mastery.fire-exposure', target: 'skill', relation: 'mastery-synergy',
    match: { masteryEffectIds: [24180], allTags: ['fire'], allSkillTypes: ['Damage'] },
    conditions: ['Allocate a connected notable in the Fire Mastery cluster first.', 'The setup must inflict Fire Exposure for the effect to matter.'],
    explanation: 'Fire Mastery effect 24180 says: Fire Exposure you inflict applies an extra -5% to Fire Resistance.',
    evidence: 'conditional',
    provenance: provenance('tree', [String(fireMastery?.id || '')].filter(Boolean)),
  }));
  if (doryani) rules.push(rule({
    id: 'unique.doryanis-prototype.lightning-hit', target: 'skill', relation: 'unique-synergy',
    match: { uniqueIds: [doryani.id], allTags: ['lightning'], allSkillTypes: ['Spell', 'Damage'], exactDamageTypes: ['lightning'], excludeTags: ['minion'], excludeSkillTypes: ['DamageOverTime'] },
    summary: 'Sets nearby enemies’ lightning resistance to yours.',
    conditions: ['Keep enemies nearby. Lowering your lightning resistance makes their lightning resistance lower too.', 'You deal no non-lightning damage.', 'Armour applies to incoming lightning hits. Incoming lightning damage over time bypasses Armour.', 'The resistance rule can also affect outgoing lightning damage over time. The app evaluates direct hits in this setup.'],
    explanation: `Doryani's Prototype has separate offence and defence effects: nearby enemies use your Lightning Resistance for your outgoing lightning damage, while Armour applies only to incoming Lightning Damage from Hits (not lightning Damage over Time). The pinned item text is: ${doryani.explicit.map(modifier => modifier.text).join(' | ')}.`,
    evidence: 'conditional',
    provenance: provenance('uniqueDefinitions', [doryani.id]),
  }));
  if (doryani) rules.push(rule({
    id: 'support.doryanis-prototype.lightning-only', target: 'support', relation: 'unique-support-restriction',
    match: { uniqueIds: [doryani.id] },
    supportRestrictions: { disallowedDamageTags: ['fire', 'cold', 'chaos', 'physical'] },
    conditions: ['Doryani\'s Prototype says Deal no Non-Lightning Damage; supports tagged for adding a non-Lightning damage type are not suggested.'],
    explanation: 'Only support options that avoid adding Fire, Cold, Chaos or Physical damage are retained for this unique-first setup.',
    evidence: 'conditional',
    provenance: provenance('uniqueDefinitions', [doryani.id]),
  }));
  const replicaBloodThorn = uniques.records.find(item => item.name === 'Replica Blood Thorn' && item.isDefaultVariant);
  if (replicaBloodThorn) rules.push(rule({
    id: 'unique.replica-blood-thorn.fire-hit', target: 'skill', relation: 'unique-synergy',
    match: { uniqueIds: [replicaBloodThorn.id], allTags: ['fire', 'spell'], allSkillTypes: ['Spell', 'Damage'], excludeTags: ['minion'], excludeSkillTypes: ['DamageOverTime'] },
    summary: '100% increased Fire Damage with the staff equipped.',
    conditions: ['Requires the staff in your weapon slot.', 'Attack speed, Flammability on block, and reflected damage on block are outside the spell-hit comparison.'],
    explanation: `Replica Blood Thorn contributes 100% increased Fire Damage to the Fire hit. Its block-triggered curse and reflect, plus attack speed, are not included in this spell-hit comparison: ${replicaBloodThorn.explicit.map(modifier => modifier.text).join(' | ')}.`,
    evidence: 'conditional',
    provenance: provenance('uniqueDefinitions', [replicaBloodThorn.id]),
    exampleSkillIds: [fireball?.id].filter(Boolean),
  }));
  const agnerod = uniques.records.find(item => item.name === 'Agnerod West' && item.isDefaultVariant);
  if (agnerod) rules.push(rule({
    id: 'unique.agnerod-west.lightning-spells', target: 'skill', relation: 'unique-synergy',
    match: { uniqueIds: [agnerod.id], allTags: ['lightning', 'spell'], allSkillTypes: ['Spell', 'Damage'] },
    summary: 'Adds lightning damage to spells, raises lightning spell gem levels, and penetrates lightning resistance.',
    conditions: ['Requires the staff in your weapon slot.'],
    explanation: `Agnerod West includes: ${agnerod.explicit.map(modifier => modifier.text).join(' | ')}.`,
    provenance: provenance('uniqueDefinitions', [agnerod.id]),
  }));
  const inpulsa = uniques.records.find(item => item.name === "Inpulsa's Broken Heart" && item.isDefaultVariant);
  if (inpulsa) rules.push(rule({
    id: 'unique.inpulsa.shock', target: 'skill', relation: 'unique-synergy',
    match: { uniqueIds: [inpulsa.id], allTags: ['lightning'], allSkillTypes: ['Damage'], mechanics: { cannotShock: false } },
    summary: 'Boosts Shock effect and damage after you Shock. Shocked enemies explode when you kill them.',
    conditions: ['Shock enemies before killing them to trigger the explosions.'],
    explanation: `Inpulsa's Broken Heart includes: ${inpulsa.explicit.map(modifier => modifier.text).join(' | ')}.`,
    evidence: 'conditional',
    provenance: provenance('uniqueDefinitions', [inpulsa.id]),
  }));
  const threeDragons = uniques.records.find(item => item.name === 'The Three Dragons' && item.isDefaultVariant);
  if (threeDragons) rules.push(rule({
    id: 'unique.three-dragons.elemental-ailments', target: 'skill', relation: 'unique-synergy',
    match: { uniqueIds: [threeDragons.id], allSkillTypes: ['Damage'], mechanics: { anyDamageTypes: ['fire', 'cold', 'lightning'] } },
    summary: 'Fire can Shock, Cold can Ignite, and Lightning can Freeze.',
    conditions: ['This replaces the usual ailments for those damage types and still requires the setup to inflict the new ailment.'],
    explanation: `The Three Dragons includes: ${threeDragons.explicit.map(modifier => modifier.text).join(' | ')}.`,
    evidence: 'conditional',
    provenance: provenance('uniqueDefinitions', [threeDragons.id]),
  }));
  rules.push(rule({
    id: 'support.active-direct-hit', target: 'support', relation: 'support-compatibility',
    match: { activeSkill: { type: 'active', allSkillTypes: ['Damage'], excludeSkillTypes: ['DamageOverTime'] }, supportGem: { type: 'support' } },
    conditions: ['Use the support gem rule expressions to reject explicit exclusions or unmet required skill types.', 'A matching tag alone does not certify full compatibility.'],
    explanation: 'Supports are shortlisted by tags and then checked against their imported PoB skill-type expressions.',
    evidence: 'conditional',
    provenance: provenance('skills'),
  }));
  rules.push(rule({
    id: 'node.corrosive-elements.exposure', target: 'skill', relation: 'exposure-source',
    match: { nodeIds: ['2306'], allTags: ['fire', 'spell'], allSkillTypes: ['Damage'] },
    conditions: ['Corrosive Elements grants a 25% chance for Fire Skills to apply Fire Exposure on Hit; this is rule-based, not a calculated result.', 'Node 2306 has no links in the pinned main-tree graph, so the analyzer cannot price an ordinary passive path to this source.'],
    explanation: `${corrosiveElements?.name || 'Corrosive Elements'}: ${array(corrosiveElements?.stats).join(' ')} Reminder: ${array(corrosiveElements?.reminderText).join(' ')}`,
    evidence: 'conditional',
    provenance: provenance('tree', ['2306']),
  }));
  return rules;
}

function candidateTags(candidate) {
  return new Set([...(candidate?.tags || []), ...(candidate?.skillTags || [])].map(value => String(value).toLowerCase()));
}

/** Evaluate the declarative subset used by the milestone rules. */
export function matchesRule(ruleRecord, candidate, context = {}) {
  if (!ruleRecord || !candidate) return false;
  const match = ruleRecord.match || {};
  if (match.activeSkill || match.supportGem) {
    return matchesRule({ match: match.activeSkill || {} }, candidate.activeSkill || candidate) && matchesRule({ match: match.supportGem || {} }, candidate.supportGem || candidate);
  }
  const tags = candidateTags(candidate);
  const types = new Set([...(candidate.skillTypes || []), ...(candidate.mechanics?.rules?.skillTypes || [])].map(value => String(value).toLowerCase()));
  const mechanics = candidate.mechanics || {};
  const profileMatch = match.mechanics || {};
  if (profileMatch.actor && mechanics.actor !== profileMatch.actor) return false;
  if (profileMatch.delivery && mechanics.delivery !== profileMatch.delivery) return false;
  if (profileMatch.skillKind && mechanics.skillKind !== profileMatch.skillKind) return false;
  for (const key of ['isDirectHit', 'isDamageOverTime', 'isSpell', 'isAttack', 'isPlayerSkill', 'isMinionSkill', 'isProxy', 'isTrigger', 'isSecondaryDamage', 'cannotShock']) {
    if (profileMatch[key] !== undefined && mechanics[key] !== profileMatch[key]) return false;
  }
  if (profileMatch.allDamageTypes?.some(type => !mechanics.damageTypes?.includes(String(type).toLowerCase()))) return false;
  if (profileMatch.anyDamageTypes && !profileMatch.anyDamageTypes.some(type => mechanics.damageTypes?.includes(String(type).toLowerCase()))) return false;
  if (profileMatch.excludeDamageTypes?.some(type => mechanics.damageTypes?.includes(String(type).toLowerCase()))) return false;
  if (match.type && candidate.type !== match.type) return false;
  if (match.allTags?.some(tag => !tags.has(String(tag).toLowerCase()))) return false;
  if (match.anyTags && !match.anyTags.some(tag => tags.has(String(tag).toLowerCase()))) return false;
  if (match.excludeTags?.some(tag => tags.has(String(tag).toLowerCase()))) return false;
  if (match.exactDamageTypes) {
    const damageTypes = candidate.mechanics?.damageTypes ?? candidate.damageTypes ?? [...tags].filter(tag => ['fire', 'cold', 'lightning', 'chaos', 'physical'].includes(tag));
    const actual = [...new Set(damageTypes.map(value => String(value).toLowerCase()))].sort();
    const expected = [...new Set(match.exactDamageTypes.map(value => String(value).toLowerCase()))].sort();
    if (actual.length !== expected.length || actual.some((value, index) => value !== expected[index])) return false;
  }
  if (match.allSkillTypes?.some(type => !types.has(String(type).toLowerCase()))) return false;
  if (match.excludeSkillTypes?.some(type => types.has(String(type).toLowerCase()))) return false;
  const contextUniqueId = context.uniqueId || context.itemId || context.item?.id;
  const contextNodeId = context.nodeId || context.passiveId || context.node?.id;
  if (match.uniqueIds && !match.uniqueIds.includes(candidate.id) && !match.uniqueIds.includes(contextUniqueId)) return false;
  if (match.nodeIds && !match.nodeIds.includes(String(candidate.id)) && !match.nodeIds.includes(String(contextNodeId))) return false;
  if (match.masteryEffectIds && !array(candidate.masteryEffects).some(effect => match.masteryEffectIds.includes(effect.effect))) return false;
  if (match.ascendancyName && candidate.ascendancyName !== match.ascendancyName) return false;
  if (match.textIncludes && !String(candidate.text || textOf(candidate)).toLowerCase().includes(String(match.textIncludes).toLowerCase())) return false;
  if (context.requireDirectHit && (!mechanics.isDirectHit || mechanics.isProxy || mechanics.isTrigger
    || mechanics.isSecondaryDamage || mechanics.isMinionSkill || tags.has('minion') || types.has('minion'))) return false;
  return true;
}

/**
 * Build a reusable index from the pinned local snapshots. Inputs are not
 * mutated; callers may pass the server's raw JSON objects directly.
 */
export function createTheorycraftingIndex({ skillsData = {}, catalogData = {}, treeData = {} } = {}) {
  const skillsSource = { key: 'skills', file: SKILLS_FILE, snapshot: skillsData.source || 'User-provided PathOfBuilding-dev.zip', version: POB_VERSION, schemaVersion: skillsData.version || null, archiveSha256: POB_ARCHIVE_SHA256, recordCount: array(skillsData.gems).length };
  const uniqueDefinitionsSource = { key: 'uniqueDefinitions', file: CATALOG_FILE, snapshot: 'PoB static unique definitions', version: POB_VERSION, archiveSha256: POB_ARCHIVE_SHA256, recordCount: array(catalogData.uniques).length };
  const baseMetadataSource = { key: 'baseMetadata', file: 'data-sources/repoe-poe1/base_items.json', snapshot: 'RePoE base item metadata', version: CATALOG_VERSION, currentLivePatchVerified: false };
  const catalogSource = { key: 'catalog', file: CATALOG_FILE, snapshot: 'Mixed PoB static unique definitions + RePoE export', version: CATALOG_VERSION, sources: { pob: { file: CATALOG_FILE, version: POB_VERSION, archiveSha256: POB_ARCHIVE_SHA256 }, repoe: { file: baseMetadataSource.file, version: CATALOG_VERSION } }, recordCount: array(catalogData.uniques).length, currentLivePatchVerified: false };
  const treeSource = { key: 'tree', file: TREE_FILE, snapshot: 'Pinned PoB tree export', version: TREE_VERSION, recordCount: Object.keys(treeData.nodes || {}).length, currentLivePatchVerified: false };
  const sources = { skills: skillsSource, catalog: catalogSource, uniqueDefinitions: uniqueDefinitionsSource, baseMetadata: baseMetadataSource, tree: treeSource };
  const gemRecords = array(skillsData.gems).map(gem => normalizeGem(gem, skillsSource));
  const skills = {
    records: gemRecords.filter(gem => gem.type === 'active'),
    active: gemRecords.filter(gem => gem.type === 'active'),
    byId: Object.fromEntries(gemRecords.filter(gem => gem.type === 'active').map(gem => [gem.id, gem])),
    source: sourceRef(skillsSource),
  };
  const supportRecords = gemRecords.filter(gem => gem.type === 'support');
  const supports = { records: supportRecords, byId: Object.fromEntries(supportRecords.map(gem => [gem.id, gem])), source: sourceRef(skillsSource) };
  const uniques = normalizeUniques(array(catalogData.uniques), uniqueDefinitionsSource, baseMetadataSource);
  const tree = normalizeTree(treeData, treeSource);
  return { sources, skills, supports, uniques, tree, rules: makeRules(sources, skills, uniques, tree) };
}

