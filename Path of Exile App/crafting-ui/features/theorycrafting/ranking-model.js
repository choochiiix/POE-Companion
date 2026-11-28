import { reachable, shortestPath } from '../tree/tree-model.js';
import { compatibility } from '../skills/skills-model.js';
import { compareTheorycraftingUnique } from './calculation-compare.js';
import { matchesRule } from './index-model.js';
import { supportOption } from './support-options.js';

// Theorycrafting deliberately keeps retrieval and scoring separate from the React
// screen.  The index is a small, source-backed snapshot prepared by index-model;
// these accessors also make the analyser tolerant of the first and future index
// shapes (arrays, Maps, and keyed records).
const asArray = value => value instanceof Map ? [...value.values()] : Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
const textOf = value => [value?.name, value?.description, value?.tagString, ...(value?.tags ?? []), ...(value?.stats ?? []), ...(value?.masteryEffects ?? []).flatMap(effect => effect?.stats ?? []), ...(value?.explicit ?? []).map(x => x.text), ...(value?.implicit ?? []).map(x => x.text), ...(value?.tooltip?.statLines ?? [])].filter(Boolean).join(' ');
const lower = value => String(value ?? '').toLowerCase();
const stable = (a, b) => lower(a.name).localeCompare(lower(b.name)) || String(a.id ?? '').localeCompare(String(b.id ?? ''));
const unique = values => [...new Set(values.filter(Boolean).map(String))];
const rankAndLimit = (rows, limit) => rows.sort((a, b) => (b._score ?? 0) - (a._score ?? 0) || stable(a, b)).slice(0, limit);

function sourceIds(value, fallback) {
  return unique([...(value?.sourceIds ?? []), value?.sourceId, value?.id ?? fallback]);
}

function getCollections(index) {
  const skillRecords = index?.skills?.records ?? index?.skills?.active ?? index?.skills;
  const supportRecords = index?.supports?.records ?? index?.supports;
  const uniqueRecords = index?.uniques?.records ?? index?.uniques;
  const treeRecords = index?.tree?.records ?? index?.tree?.nodes ?? index?.nodes;
  const rawNodes = treeRecords instanceof Map ? [...treeRecords.entries()] : Array.isArray(treeRecords) ? treeRecords.map(node => [node.id, node]) : Object.entries(treeRecords ?? {});
  const nodes = new Map(rawNodes.map(([id, node]) => [String(id), { ...node, id: String(node?.id ?? id) }]));
  return {
    skills: asArray(skillRecords).filter(row => row?.type !== 'support'),
    supports: asArray(supportRecords).filter(row => row?.type === 'support' || row?.kind === 'support'),
    uniques: asArray(uniqueRecords),
    nodes,
    classes: asArray(index?.classes ?? index?.tree?.classes),
  };
}

function normalizeScenario(scenario = {}) {
  const allocated = unique(scenario.allocatedNodeIds ?? scenario.selected ?? scenario.passives ?? []);
  const selectedAscendancy = scenario.ascendancy ?? scenario.ascendancyName ?? '';
  const ascendancy = selectedAscendancy === 'None' ? '' : selectedAscendancy;
  return {
    ...scenario,
    level: Number.isFinite(scenario.level) ? scenario.level : 90,
    characterClass: scenario.characterClass ?? scenario.className ?? 'Witch',
    ascendancy,
    ascendancyName: ascendancy,
    passivePoints: Number.isFinite(scenario.passivePoints) ? scenario.passivePoints : 113,
    ascendancyPoints: Number.isFinite(scenario.ascendancyPoints) ? scenario.ascendancyPoints : 8,
    allocatedNodeIds: new Set(allocated),
    masteries: scenario.masteries ?? {},
    roots: unique(scenario.roots ?? scenario.rootIds ?? []),
    enemyResistance: Number.isFinite(scenario.enemyResistance) ? scenario.enemyResistance : 0,
    gemEndpoint: scenario.gemEndpoint ?? 'maximum',
  };
}

function findByIdOrName(rows, id) {
  const key = lower(id);
  return rows.find(row => String(row.id) === String(id)) ?? rows.find(row => lower(row.name) === key);
}

function skillProfile(skill) {
  const tags = new Set((skill?.tags ?? []).map(lower));
  const rules = skill?.rules ?? {};
  const types = new Set((rules.skillTypes ?? []).map(lower));
  const spell = tags.has('spell') || types.has('spell');
  const attack = tags.has('attack') || types.has('attack');
  const elementTypes = ['fire', 'cold', 'lightning', 'chaos', 'physical'];
  const mechanics = skill?.mechanics;
  const normalizedMechanics = mechanics && typeof mechanics.isDirectHit === 'boolean';
  // `damageTypes` is the normalized outgoing set when the index can establish
  // conversion. Keep source/base types separately: a conversion source (for
  // example Glacial Cascade's Physical base damage) must not make Physical
  // passive scaling look like an outgoing hit type after it is converted.
  const indexedDamageTypes = unique([...(mechanics?.damageTypes ?? []), ...elementTypes.filter(tag => tags.has(tag) || types.has(tag))].map(lower)).filter(type => elementTypes.includes(type));
  const statLines = [...(skill?.tooltip?.statLines ?? []), ...(skill?.stats ?? [])].map(String);
  const baseStatTypes = unique(statLines.flatMap(line => [...lower(line).matchAll(/\b(?:deals?|dealing)\b[^.!?]*?\b(fire|cold|lightning|chaos|physical) damage\b/gi)].map(match => match[1])));
  const fullConversions = statLines.flatMap(line => {
    const match = lower(line).match(/\b(\d+(?:\.\d+)?)%\s+(?:of\s+)?(physical|fire|cold|lightning|chaos) damage converted to (physical|fire|cold|lightning|chaos) damage\b/i);
    return match && Number(match[1]) === 100 ? [[match[2], match[3]]] : [];
  });
  const convertedTypes = unique(fullConversions.map(([, target]) => target));
  // If the pinned tooltip explicitly gives a base type and a full conversion,
  // use the post-conversion type for outgoing scaling. Preserve the base type
  // separately for supports that consume a source type (e.g. added physical).
  const damageTypes = baseStatTypes.length && convertedTypes.length
    ? unique([...indexedDamageTypes.filter(type => !baseStatTypes.includes(type)), ...convertedTypes]).filter(type => elementTypes.includes(type))
    : indexedDamageTypes;
  const sourceDamageTypes = unique([...(mechanics?.sourceDamageTypes ?? mechanics?.baseDamageTypes ?? []), ...baseStatTypes, ...indexedDamageTypes].map(lower)).filter(type => elementTypes.includes(type));
  const damageType = damageTypes[0] ?? '';
  const minion = tags.has('minion') || types.has('minion') || types.has('createsminion') || (rules.minionSkillTypes?.length ?? 0) > 0;
  const triggered = mechanics?.isTrigger === true || Boolean(rules.isTrigger) || types.has('trigger') || types.has('triggered');
  const proxy = mechanics?.isProxy === true || tags.has('totem') || tags.has('trap') || tags.has('mine') || tags.has('brand')
    || types.has('summonstotem') || types.has('totem') || types.has('trapped') || types.has('remotemined') || types.has('brand');
  // Some aura descriptions mention damage dealt by supported/granted effects,
  // which can fool the upstream tooltip classifier into marking the aura as a
  // direct hit. The aura itself is not the damaging actor for this milestone.
  const aura = tags.has('aura') || types.has('aura');
  const damageText = lower(textOf(skill));
  // Older PoB records do not mark ordinary attacks with Damage even though the
  // tooltip exposes Attack damage/effectiveness. Infer only that narrow case;
  // minion, aura, curse and DoT actors remain outside this hit index.
  const attackHitEvidence = attack && /\b(?:attack damage|effectiveness of added damage|deals?\b[^.!?]*damage|damaging\b)/i.test(damageText);
  // Once index-model has supplied a normalized fact, do not revive a rejected
  // gem from tooltip wording. This is important for secondary damage, auras,
  // triggers, and DoT records whose descriptions mention another actor. An
  // attack aura such as Smite remains valid when the normalized fact is true.
  const secondaryDamage = mechanics?.isSecondaryDamage === true;
  const directHit = normalizedMechanics
    ? mechanics.isDirectHit === true && mechanics.isDamageOverTime !== true && !minion && !triggered && !proxy && !secondaryDamage
    : !aura && !minion && !triggered && !proxy && (types.has('damage') || attackHitEvidence) && !types.has('damageovertime') && !tags.has('curse');
  return { tags, types, spell, attack, damageType, damageTypes, sourceDamageTypes, minion, triggered, proxy, aura, secondaryDamage, directHit, delivery: mechanics?.delivery ?? (directHit ? 'direct-hit' : 'non-damaging') };
}

function supportMatches(skill, support) {
  const profile = skillProfile(skill);
  const rules = support?.rules ?? {};
  if (support?.type && support.type !== 'support') return false;
  if (rules.unsupported || rules.weaponTypes || rules.isTrigger) return false;
  const text = lower(textOf(support));
  const spellOnly = /\b(?:supported )?(?:spells?|spell skills?)\b|\bcast speed\b/.test(text)
    && !/attack skills?|attack damage|melee|weapon/.test(text);
  const attackOnly = /\b(?:supported )?(?:attack skills?|attacks?)\b|\bmelee(?: attack| weapon)? skills?\b|\b(?:bows?|wands?|claws?|daggers?|axes?|maces?|sceptres?|staves?)\b/.test(text)
    && !/spell skills?|spell damage|cast speed/.test(text);
  if (spellOnly && !profile.spell) return false;
  if (attackOnly && !profile.attack) return false;
  if (profile.spell && /\b(?:attack damage|attack speed|melee damage|weapon damage)\b/.test(text) && !/spell/.test(text)) return false;
  if (profile.attack && /\b(?:spell damage|cast speed)\b/.test(text) && !/attack/.test(text)) return false;
  const types = [...profile.types];
  const expression = rules.requireSkillTypes;
  const excluded = rules.excludeSkillTypes;
  // Full PoB expressions are evaluated by the skills feature.  For this ranking
  // pass only reject an explicit single-token exclusion; unknown expressions are
  // conditional rather than silently treated as a match.
  if (Array.isArray(excluded) && excluded.length === 1 && types.includes(lower(excluded[0]))) return false;
  if (Array.isArray(expression) && expression.length === 1 && !types.includes(lower(expression[0]))) return false;
  return true;
}

function supportEffectLines(support) {
  return unique([
    ...(support?.tooltip?.statLines ?? []),
    ...(support?.stats ?? []),
    support?.description,
  ]);
}

/**
 * A support can be linkable without improving the selected hit.  Keep that
 * distinction local to ranking: imported PoB expressions answer eligibility,
 * while source stat lines answer whether this setup has a material effect.
 */
function supportBenefits(skill, support) {
  const profile = skillProfile(skill);
  const lines = supportEffectLines(support);
  const text = lower(lines.join(' '));
  if (!profile.directHit || profile.secondaryDamage) return false;
  // A conversion/extra-damage clause has an explicit source type. A pure Fire
  // spell has no Physical source for Added Fire Damage, while a generic Added
  // Chaos Damage support remains useful on any hit.
  const sourceRequired = [...text.matchAll(/\b(?:of|from)\s+(?:your\s+)?(physical|fire|cold|lightning|chaos) damage\b/g)].map(match => match[1]);
  if (sourceRequired.length && !sourceRequired.some(type => profile.sourceDamageTypes.includes(type))) return false;
  const typedEffects = [...text.matchAll(/\b(?:more|less|increased|reduced|added|extra|penetrat\w*|gain\w*|deal\w*)\b[^.!?]{0,60}\b(fire|cold|lightning|chaos|physical|elemental)\s+(?:damage|resistance)\b/g)].map(match => match[1]);
  const typedExclusion = [...text.matchAll(/\b(?:no|cannot deal)\s+(fire|cold|lightning|chaos|physical|elemental) damage\b/g)].map(match => match[1]);
  // Typed penetration/damage effects only benefit a setup that can deal that
  // type. Generic added damage, leech, blind, projectile and hit supports do
  // not need this gate.
  if (typedEffects.some(type => type !== 'elemental' && !profile.damageTypes.includes(type))) {
    const genericAdded = /\badded (?:fire|cold|lightning|chaos|physical) damage\b/.test(text)
      && !/\b(?:penetrat\w*|more|increased|reduced|less)\b[^.!?]*\b(?:fire|cold|lightning|chaos|physical)\s+(?:damage|resistance)\b/.test(text);
    if (!genericAdded) return false;
  }
  if (typedExclusion.some(type => type === 'elemental' ? profile.damageTypes.some(damageType => ['fire', 'cold', 'lightning'].includes(damageType)) : profile.damageTypes.includes(type))) return false;
  // Ailment-only supports do not improve the direct hit in this milestone;
  // retain them only for skills whose normalized profile explicitly has both
  // hit and DoT delivery.
  if (/\b(?:damage over time|burning damage|damage with ailments|damaging ailments|poison damage)\b/.test(text)
    && !/\b(?:damage with hits|hit damage|added .* damage|penetrat\w*|spell damage|projectile damage|area damage|cast speed)\b/.test(text)
    && profile.delivery !== 'hit-and-dot') return false;
  return true;
}

function graphFor(nodes) {
  const graph = new Map();
  for (const [id, node] of nodes) {
    const links = new Set([...(node.links instanceof Set ? node.links : node.links ?? []), ...(node.out ?? []), ...(node.in ?? [])].map(String));
    graph.set(String(id), links);
  }
  for (const [id, links] of graph) for (const next of links) if (graph.has(next)) graph.get(next).add(id);
  return graph;
}

function rootsFor(index, nodes, scenario) {
  if (scenario.roots.length) return scenario.roots.filter(id => nodes.has(id));
  const roots = [];
  if (scenario.ascendancy) for (const [id, node] of nodes) if (node.isAscendancyStart && node.ascendancyName === scenario.ascendancy) roots.push(id);
  for (const [id, node] of nodes) {
    if (node.className === scenario.characterClass || node.character === scenario.characterClass || node.classStartIndex !== undefined && node.className === scenario.characterClass) roots.push(id);
    if (node.classStartIndex !== undefined && !node.ascendancyName && (index?.classRoots?.[scenario.characterClass] ?? []).includes(id)) roots.push(id);
  }
  const cls = asArray(index?.classes ?? index?.tree?.classes).find(row => row.name === scenario.characterClass);
  for (const id of cls?.rootIds ?? cls?.roots ?? []) roots.push(id);
  // PoB snapshots identify class starts by classStartIndex, not class name.
  const classOrder = ['Scion', 'Marauder', 'Ranger', 'Witch', 'Duelist', 'Templar', 'Shadow'];
  const classIndex = classOrder.indexOf(scenario.characterClass);
  for (const [id, node] of nodes) if (node.classStartIndex === classIndex) roots.push(id);
  return unique(roots).filter(id => nodes.has(id));
}

function nodeAllowed(node, scenario, target) {
  if (!node) return false;
  if (node.ascendancyName) return !!scenario.ascendancy && node.ascendancyName === scenario.ascendancy;
  if (node.isMastery) return String(node.id) === String(target);
  return node.classStartIndex === undefined || node.className === scenario.characterClass || node.character === scenario.characterClass;
}

function linkedTree(nodes) {
  const graph = graphFor(nodes);
  return new Map([...nodes].map(([id, value]) => [id, { ...value, links: graph.get(id) }]));
}

function targetCost(index, node, scenario) {
  const nodes = index.nodes instanceof Map ? index.nodes : new Map(Object.entries(index.nodes ?? index.tree?.nodes ?? {}));
  const targetId = String(node.id);
  const allocated = scenario.allocatedNodeIds;
  if (allocated.has(targetId)) return { reachable: true, path: [], passivePoints: 0, ascendancyPoints: 0, reason: 'Already allocated' };
  const withLinks = index.linkedNodes ?? linkedTree(nodes);
  const roots = rootsFor(index, nodes, scenario);
  const allowed = candidate => nodeAllowed(candidate, scenario, targetId) && (!candidate.isAscendancyStart || candidate.ascendancyName === scenario.ascendancy);
  const connected = reachable(withLinks, roots, new Set([...allocated].filter(id => allowed(nodes.get(id)))));
  const start = [...connected];
  let path;
  if (node.isMastery) {
    const notablePaths = [...(withLinks.get(targetId)?.links ?? [])]
      .filter(id => nodes.get(id)?.isNotable)
      .map(id => shortestPath(withLinks, start, id, candidate => !candidate?.isMastery && allowed(candidate)))
      .filter(Boolean)
      .sort((a, b) => a.length - b.length);
    if (!notablePaths.length) return { reachable: false, path: [], passivePoints: 0, ascendancyPoints: 0, reason: 'Mastery requires a connected notable in its cluster' };
    path = [...notablePaths[0], targetId];
  } else {
    path = shortestPath(withLinks, start, targetId, allowed);
  }
  if (!path) return { reachable: false, path: [], passivePoints: 0, ascendancyPoints: 0, reason: 'No legal path from the selected class roots' };
  const ids = path.filter(id => !connected.has(String(id)));
  const ascendancy = ids.every(id => nodes.get(String(id))?.ascendancyName);
  const passivePoints = ascendancy ? 0 : ids.length;
  const ascendancyPoints = ascendancy ? ids.length : 0;
  const budget = ascendancy ? scenario.ascendancyPoints : scenario.passivePoints;
  const cost = ascendancy ? ascendancyPoints : passivePoints;
  if (cost > budget) return { reachable: false, path: [], passivePoints: 0, ascendancyPoints: 0, reason: `Path requires ${cost} ${ascendancy ? 'ascendancy' : 'passive'} points but only ${budget} remain in this scenario` };
  return {
    reachable: true,
    path: ids,
    passivePoints,
    ascendancyPoints,
  };
}

function applicableNodeStats(lines, profile) {
  return (lines ?? []).filter(line => {
    if (/\bminions?\b|damage taken|chance to block|^\+\d+%\s+to (?:all )?(?:\w+ )?resistances?\b/i.test(line)) return false;
    if (!profile.attack && /\b(?:attack damage|attack speed|attack skills?|melee (?:damage|hits?|weapons?)|damage with [\w ]+ weapons?)\b/i.test(line)) return false;
    if (!profile.spell && /\b(?:spell damage|cast speed|spell skills?)\b/i.test(line)) return false;
    const source = lower(line).match(/\b(?:gain|gains)\b[^.!?]*?\bof (physical|fire|cold|lightning|chaos) damage as extra\b/);
    return !source || profile.sourceDamageTypes.includes(source[1]);
  });
}

function relationForNode(skill, node) {
  const profile = skillProfile(skill);
  const text = lower([...applicableNodeStats(node.stats, profile), ...(node.masteryEffects ?? []).flatMap(effect => effect.stats ?? [])].join(' '));
  const reasons = [];
  const damageBonus = damageType => new RegExp(`\\b(?:increased|more|less|reduced|added|gain|gains|extra)\\b[^.!?]{0,60}\\b${damageType} damage\\b(?!\\s+with attack skills)`, 'i').test(text);
  const hasSpellDamage = /\b(?:increased|more|less|reduced|added|gain|gains|extra)\b[^.!?]{0,60}\bspell damage\b/i.test(text)
    && !/damage taken|chance to block spell damage|block spell damage/i.test(text);
  const hasSpellCritical = /\b(?:increased|more|less|reduced)\b[^.!?]{0,60}\bcritical(?: strike)?(?: chance| multiplier)\b[^.!?]{0,30}\b(?:for|with) spells\b/i.test(text);
  const hasCastSpeed = /\b(?:increased|more|less|reduced)\b[^.!?]{0,40}\bcast speed\b/i.test(text);
  const hasExposure = profile.damageTypes.some(type => text.includes(`${type} exposure`));
  const hasPenetration = profile.damageTypes.length > 0 && new RegExp(`\\bpenetrates?\\s+\\d*%?\\s*(?:to\\s+)?(?:${profile.damageTypes.join('|')}) resistance\\b`, 'i').test(text)
    && !/damage with weapons?|weapon damage|with attack skills/i.test(text);
  if (profile.damageTypes.some(type => damageBonus(type))) reasons.push(`${profile.damageTypes.join('/')} damage`);
  if (hasPenetration) reasons.push(`${profile.damageTypes.join('/')} penetration`);
  const hasElementalHit = profile.damageTypes.some(type => ['fire', 'cold', 'lightning'].includes(type));
  if (profile.spell && (hasSpellDamage || hasSpellCritical || hasCastSpeed || hasElementalHit && damageBonus('elemental') || hasExposure || hasPenetration)) reasons.push('spell-hit scaling');
  if (profile.attack && /\b(?:attack speed|attack damage|damage with [\w ]+ weapons?|melee damage)\b/.test(text)) reasons.push('attack scaling');
  if (profile.tags.has('projectile') && /(?:increased|more|less|reduced|added)\b[^.!?]{0,40}\bprojectile damage|projectiles? (?:deal|gain|have)\b|(?:increased|more|less|reduced)\b[^.!?]{0,40}\bprojectile speed|\bpierce(?:s)? an additional target\b/i.test(text)) reasons.push('projectile scaling');
  if (profile.tags.has('area') && /area of effect|area damage/i.test(text)) reasons.push('area scaling');
  return reasons;
}

function sourceStatConditions(stats = [], profile) {
  return unique(applicableNodeStats(stats, profile).filter(line => {
    if (!/\b(?:if|when|while|per|for each|after|recently|on hit|on block|on kill|for every|with attack skills|with weapons?|wielding|against|nearby|chance to|start of their movement|travel farther)\b/i.test(line)) return false;
    const typed = lower(line).match(/\b(fire|cold|lightning|chaos|physical)\b/);
    return !typed ? true : Boolean(profile?.damageTypes?.includes(typed[1]));
  }));
}

function deliveryMismatch(skill, node) {
  const profile = skillProfile(skill);
  const text = lower(textOf(node));
  // Proxy-delivered skills are outside this milestone entirely. For ordinary
  // player hits, reject source lines whose effect explicitly belongs to a
  // different delivery actor instead of treating a shared Area/Projectile word
  // as sufficient evidence.
  if (!profile.tags.has('mine') && !profile.types.has('remotemined') && /\b(?:skills? used by mines?|mines? (?:deal|have)|detonated a mine|mine damage)\b/i.test(text)) return true;
  if (!profile.tags.has('brand') && !profile.types.has('brand') && /\b(?:brands? (?:deal|have)|brand damage|attached duration|triggered by a brand)\b/i.test(text)) return true;
  if (!profile.tags.has('totem') && !profile.types.has('summonstotem') && /\b(?:skills? used by totems?|totems? (?:deal|have)|totem damage)\b/i.test(text)) return true;
  if (!profile.tags.has('trap') && !profile.types.has('trapped') && /\b(?:skills? used by traps?|traps? (?:deal|have)|trap damage)\b/i.test(text)) return true;
  return false;
}

function matchingRule(index, target, candidate, context) {
  return (index.rules ?? []).filter(rule => rule.target === target && matchesRule(rule, candidate, context)).sort((a, b) => {
    const score = rule => Object.entries(rule.match ?? {}).reduce((sum, [key, value]) => sum + (['nodeIds', 'uniqueIds', 'masteryEffectIds', 'ascendancyName'].includes(key) ? 20 : Array.isArray(value) ? value.length * 2 : value && typeof value === 'object' ? 3 : 1), 0);
    return score(b) - score(a) || String(a.id).localeCompare(String(b.id));
  })[0];
}

function matchingNodeRule(index, skill, node, effects = node.masteryEffects ?? []) {
  const candidate = effects.length ? { ...skill, masteryEffects: effects } : skill;
  const rule = matchingRule(index, 'skill', candidate, { nodeId: node.id });
  if (!rule) return undefined;
  const nodeMatch = rule.match?.nodeIds?.includes(String(node.id));
  const masteryMatch = rule.match?.masteryEffectIds?.some(id => effects.some(effect => effect.effect === id));
  return nodeMatch || masteryMatch ? rule : undefined;
}

function ruleFields(rule, record) {
  if (!rule) return { conditions: [], evidence: 'rule-based', sourceIds: unique(record?.provenance?.recordIds ?? []), explanation: undefined, summary: undefined, provenance: record?.provenance };
  return {
    conditions: [...(rule.conditions ?? [])],
    evidence: rule.evidence ?? 'rule-based',
    explanation: rule.explanation,
    summary: rule.summary,
    provenance: rule.provenance,
    sourceIds: unique([...(rule.provenance?.recordIds ?? [])]),
  };
}

function concise(value, fallback) {
  const text = String(value ?? fallback ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  if (text.length <= 120) return text;
  const boundary = text.slice(0, 117).lastIndexOf(' ');
  return `${text.slice(0, boundary > 60 ? boundary : 117)}…`;
}

function relevantStatLines(stats = [], profile) {
  const lines = applicableNodeStats(stats, profile).filter(Boolean).map(String);
  const damageTypes = profile?.damageTypes ?? [];
  const typedMechanic = damageTypes.length > 0 && lines.filter(line => new RegExp(`(?:${damageTypes.join('|')}) (?:damage|exposure|resistance|penetration)`, 'i').test(line)
    && !/damage taken|chance to block|armour|energy shield|maximum life|stun/i.test(line));
  if (typedMechanic?.length) return typedMechanic.slice(0, 2);
  const mechanic = lines.filter(line => /exposure|penetrat|chance to inflict|ignite|shock|chill/i.test(line)
    && !/damage taken|chance to block|armour|energy shield|maximum life|stun/i.test(line));
  if (mechanic.length) return mechanic.slice(0, 2);
  const offensive = lines.filter(line => /damage|exposure|penetrat|cast speed|critical strike|ignite|shock|chill|ailment/i.test(line)
    && !/damage taken|chance to block|armour|energy shield|maximum life|stun/i.test(line));
  return (offensive.length ? offensive : lines.filter(line => !/damage taken|chance to block|armour|energy shield|maximum life|stun/i.test(line))).slice(0, 2);
}

function relevantStatLine(stats = [], profile) {
  return relevantStatLines(stats, profile)[0];
}

function relevantStatSummary(stats = [], profile) {
  const lines = relevantStatLines(stats, profile);
  const combined = lines.join(' · ');
  return lines.length > 1 && combined.length > 115 ? lines[0] : combined;
}

function concreteCondition(values) {
  return values.find(value => !/legal path|travel is priced|point[s]? on a legal path|allocation must be reachable|travel nodes cost points|support gem rule expressions|matching tag alone|full compatibility|no imported type-rule conflict|starter budget/i.test(String(value)));
}

const clusterNotables = {
  '2306': { mod: 'AfflictionNotableCorrosiveElements', requirement: 'Requires an elemental, fire, cold, or lightning damage Cluster Jewel.' },
  '6258': { mod: 'AfflictionNotableBlanketedSnow_', requirement: 'Requires a cold damage Cluster Jewel.' },
  '13812': { mod: 'AfflictionNotableAerodynamics', requirement: 'Requires a projectile damage Cluster Jewel.' },
};

function pathConditionSummary(conditions) {
  const cluster = conditions.find(value => /^Requires an? .* Cluster Jewel\./.test(value));
  if (cluster) return cluster;
  const unlinked = conditions.find(value => /Node \d+ has no links in the pinned main-tree graph/i.test(String(value)));
  if (unlinked) return `No path cost: node ${String(unlinked).match(/Node (\d+)/i)?.[1]} is unlinked in the pinned tree.`;
  return undefined;
}

function cardFields(row, fallbackSummary) {
  const conditions = Array.isArray(row.conditions) ? row.conditions : [];
  const sourceLine = row.summary || row.explanation || row.relation || fallbackSummary;
  // The first condition is deliberately exposed separately for the compact
  // card face. Full conditions stay intact for the accessible details view.
  const summary = concise(sourceLine, fallbackSummary);
  const choose = conditions.find(value => /^Choose [^;]+/i.test(String(value)));
  const mechanicPrerequisite = conditions.find(value => /must be able to inflict [A-Za-z]+ Exposure/i.test(String(value)));
  const compactPrerequisite = choose && mechanicPrerequisite
    ? `${String(choose).split(';')[0]}; ${String(mechanicPrerequisite).split(';')[0]}`
    : row.keyCondition !== undefined ? row.keyCondition : undefined;
  const keyCondition = concise(pathConditionSummary(conditions) ?? compactPrerequisite ?? concreteCondition(
    row.keyCondition !== undefined
    ? [row.keyCondition]
    : row.kind === 'support' ? [] : conditions));
  return {
    ...(summary ? { summary } : {}),
    ...(keyCondition ? { keyCondition } : {}),
  };
}

function passiveSuggestions(index, skill, scenario, diagnostics) {
  const rows = [];
  const profile = skillProfile(skill);
  const sortedCandidates = [...index.nodes.values()].filter(node => node.isNotable || node.isKeystone || node.isMastery).filter(node => !node.ascendancyName).filter(node => {
    if (deliveryMismatch(skill, node)) return false;
    const relation = relationForNode(skill, node);
    return relation.length && !(profile.spell && /attack|weapon|melee/.test(lower(textOf(node))) && !/spell|elemental|fire|cold|lightning/.test(lower(textOf(node))));
  }).sort((a, b) => {
    const score = node => {
      const sourcedMastery = node.isMastery && (node.masteryEffects ?? []).some(effect => {
        return Boolean(matchingNodeRule(index, skill, node, [effect]));
      });
      return relationForNode(skill, node).length + (node.isMastery ? 1 : 0)
        + (sourcedMastery ? 30 : 0) + (/heart of flame/i.test(node.name ?? '') ? 100 : 0);
    };
    return score(b) - score(a) || stable(a, b);
  });
  const typedCandidates = sortedCandidates.filter(node => profile.damageTypes.some(type => new RegExp(`\\b${type} (?:damage|exposure|resistance|penetration)\\b`, 'i').test(textOf(node))));
  const candidates = [...new Map([...typedCandidates, ...sortedCandidates.slice(0, 240)].map(node => [String(node.id), node])).values()].slice(0, 320);
  for (const node of candidates) {
    if (!node.isNotable && !node.isKeystone && !node.isMastery) continue;
    if (node.ascendancyName) continue;
    const cluster = clusterNotables[String(node.id)];
    if (node.provenance && !index.linkedNodes.get(String(node.id))?.links?.size && !cluster) continue;
    if (node.isMastery && !(node.masteryEffects ?? []).some(effect => matchingNodeRule(index, skill, node, [effect]))) continue;
    const relation = relationForNode(skill, node);
    if (!relation.length) continue;
    // Do not leak attack-only notables into a spell-hit result.
    if (profile.spell && /attack|weapon|melee/.test(lower(textOf(node))) && !/spell|elemental|fire|cold|lightning/.test(lower(textOf(node)))) continue;
    const cost = targetCost(index, node, scenario);
    const rule = matchingNodeRule(index, skill, node);
    const fields = ruleFields(rule, node);
    const conditions = [
      ...(cluster ? [cluster.requirement] : []),
      ...fields.conditions,
      ...sourceStatConditions(node.stats, profile),
    ];
    // The card already reports an unreachable or over-budget target. Avoid
    // repeating every candidate as a page-level diagnostic above the results.
    if (!cost.reachable) conditions.push(cost.reason);
    else if (cost.path.length) conditions.push(`${cost.path.length} point${cost.path.length === 1 ? '' : 's'} on a legal path; travel is priced for this suggestion only`);
    if (node.isMastery) {
      for (const effect of node.masteryEffects ?? []) {
        const effectText = (effect.stats ?? []).join(' ');
        if (profile.directHit && /damage over time|ignite|poison|bleed|burning ground|damage per second/i.test(effectText)) continue;
        if (!relationForNode(skill, { ...node, stats: effect.stats, masteryEffects: [] }).length && !/exposure|penetrat|fire damage|spell damage|lightning damage|elemental damage/i.test(effectText)) continue;
        const effectRule = matchingNodeRule(index, skill, node, [effect]);
        if (!effectRule) continue;
        const effectFields = effectRule ? ruleFields(effectRule, node) : { conditions: [], evidence: 'rule-based', sourceIds: [], provenance: node.provenance };
        rows.push({ id: `${node.id}:mastery:${effect.effect}`, kind: 'mastery', name: effectText || `${node.name} effect ${effect.effect}`, relation: `${node.name} mastery effect`, conditions: [...effectFields.conditions, ...(!cost.reachable ? [cost.reason] : cost.path.length ? [`${cost.path.length} point${cost.path.length === 1 ? '' : 's'} to the cluster; mastery choice is then selected`] : [])], evidence: effectFields.evidence, sourceIds: unique([...sourceIds(node), ...effectFields.sourceIds, String(effect.effect)]), summary: effectText || effectFields.explanation, ...(effectFields.explanation ? { explanation: effectFields.explanation } : {}), ...(effectFields.provenance ? { provenance: effectFields.provenance } : {}), ...(cost.reachable ? { costs: { passivePoints: cost.passivePoints, ascendancyPoints: cost.ascendancyPoints, nodeIds: cost.path } } : {}), _reachable: cost.reachable, _score: relation.length + (effectRule ? 8 : 0) + 1 });
      }
      continue;
    }
    const explanation = fields.explanation ?? `${node.name}: ${node.stats.join(' ')} These source stats connect through ${relation.join(', ')} for this direct-hit skill.`;
    rows.push({ id: String(node.id), kind: 'passive', name: node.name, relation: rule?.relation ?? relation.join(', '), conditions, evidence: cluster ? 'conditional' : fields.evidence, sourceIds: unique([...sourceIds(node), ...fields.sourceIds, cluster?.mod]), summary: relevantStatSummary(node.stats, profile), explanation, ...(fields.provenance ? { provenance: fields.provenance } : {}), ...(cost.reachable ? { costs: { passivePoints: cost.passivePoints, ascendancyPoints: cost.ascendancyPoints, nodeIds: cost.path } } : {}), _cluster: Boolean(cluster), _reachable: cost.reachable, _score: relation.length + (rule ? 8 : 0) + (relation.includes('projectile scaling') ? 4 : 0) + (relation.includes('area scaling') ? 3 : 0) + (/heart of flame/i.test(node.name ?? '') ? 100 : 0) });
  }
  const deduplicated = new Map();
  for (const row of rows) {
    if (row.kind !== 'mastery') {
      deduplicated.set(`${row.kind}:${row.id}`, row);
      continue;
    }
    const effectId = String(row.id).split(':mastery:')[1] ?? row.id;
    const key = `mastery:${effectId}`;
    const current = deduplicated.get(key);
    const cost = row.costs ? row.costs.passivePoints + row.costs.ascendancyPoints : Number.POSITIVE_INFINITY;
    const currentCost = current?.costs ? current.costs.passivePoints + current.costs.ascendancyPoints : Number.POSITIVE_INFINITY;
    if (!current || cost < currentCost || cost === currentCost && stable(row, current) < 0) deduplicated.set(key, row);
  }
  const allRows = [...deduplicated.values()];
  const limit = 8;
  const treeRows = allRows.filter(row => row.kind === 'passive' && row._reachable && !row._cluster);
  const ranked = rankAndLimit(treeRows, limit);
  const typedPenetration = profile.damageTypes.flatMap(type => treeRows
    .filter(row => row.relation?.includes('penetration') && lower(row.summary).includes(type))
    .sort((a, b) => (b._score ?? 0) - (a._score ?? 0) || stable(a, b)).slice(0, 1));
  const preferred = [...new Map([...typedPenetration, ...treeRows.filter(row => row.relation?.includes('penetration') || row.relation?.includes('projectile scaling')
    || row.relation?.includes('area scaling') && row.conditions?.some(condition => /charge|block|wielding/i.test(condition)))
    .sort((a, b) => (b._score ?? 0) - (a._score ?? 0) || stable(a, b))].map(row => [`${row.kind}:${row.id}`, row])).values()];
  const keep = new Map(ranked.map(row => [`${row.kind}:${row.id}`, row]));
  for (const row of preferred.slice(0, Math.max(2, profile.damageTypes.length))) {
    const key = `${row.kind}:${row.id}`;
    if (keep.has(key)) continue;
    const removable = [...keep.values()].reverse().find(candidate => !preferred.includes(candidate));
    if (removable) keep.delete(`${removable.kind}:${removable.id}`);
    keep.set(key, row);
  }
  const exceptional = allRows.filter(row => row.kind === 'mastery' || row._cluster || !index.nodes.get(row.id)?.provenance);
  return [...rankAndLimit([...keep.values()], limit), ...exceptional.filter(row => !keep.has(`${row.kind}:${row.id}`))];
}

function ascendancySuggestions(index, skill, scenario) {
  const profile = skillProfile(skill);
  const rows = [];
  const classRecord = index.classes.find(row => row.name === scenario.characterClass);
  const classOptions = new Set((classRecord?.ascendancies ?? []).flatMap(row => [row.name, row.id]).filter(Boolean));
  const names = unique([...index.nodes.values()].filter(node => node.ascendancyName && (!classOptions.size || classOptions.has(node.ascendancyName))).map(node => node.ascendancyName)).filter(name => !scenario.ascendancy || name === scenario.ascendancy);
  for (const ascendancy of names) for (const node of index.nodes.values()) {
    if (!node.ascendancyName || node.ascendancyName !== ascendancy || !node.isNotable) continue;
    if (deliveryMismatch(skill, node)) continue;
    const text = lower(textOf(node));
    if (!profile.damageTypes.includes('fire') && /\b(?:ignite|fire damage|fire exposure)\b/.test(text)) continue;
    const relation = [];
    const matchingType = profile.damageTypes.find(type => text.includes(`${type} damage`));
    if (matchingType) relation.push(`${matchingType} setup`);
    if (profile.spell && /spell damage|spell critical|cast speed|cast time|exposure|penetrat(?:e|es|ion)|ignite/.test(text)
      && !/damage taken|chance to block|energy shield|armour|maximum life|stun/i.test(text)) relation.push('spell-hit setup');
    const rule = matchingNodeRule(index, skill, node);
    if (!relation.length && !rule) continue;
    if (rule?.relation) relation.push(rule.relation);
    const roots = [...index.nodes.values()].filter(candidate => candidate.isAscendancyStart && candidate.ascendancyName === ascendancy).map(candidate => candidate.id);
    const candidateScenario = scenario.ascendancy === ascendancy ? scenario : { ...scenario, ascendancy: ascendancy, ascendancyName: ascendancy, roots: roots.length ? roots : scenario.roots };
    const cost = targetCost(index, node, candidateScenario);
    const fields = ruleFields(rule, node);
    const conditions = [...fields.conditions, ...sourceStatConditions(node.stats, profile)];
    if (scenario.ascendancy !== ascendancy) conditions.unshift(`Choose ${ascendancy}; the starter scenario does not assume an ascendancy.`);
    if (!cost.reachable) conditions.push(cost.reason);
    if (cost.reachable && cost.ascendancyPoints > scenario.ascendancyPoints) conditions.push(`Requires ${cost.ascendancyPoints} ascendancy points; starter budget is ${scenario.ascendancyPoints}.`);
    const explanation = fields.explanation ?? `${node.name}: ${node.stats.join(' ')} This source text connects to the selected direct-hit setup through ${rule?.relation ?? relation.join(', ')}.`;
    rows.push({ id: String(node.id), kind: 'ascendancy', name: node.name, relation: rule?.relation ?? relation.join(', '), conditions, evidence: fields.evidence === 'rule-based' ? 'conditional' : fields.evidence, sourceIds: unique([...sourceIds(node), ...fields.sourceIds]), summary: relevantStatSummary(node.stats, profile), explanation, ...(fields.provenance ? { provenance: fields.provenance } : {}), ...(cost.reachable ? { costs: { passivePoints: 0, ascendancyPoints: cost.ascendancyPoints, nodeIds: cost.path } } : {}), _reachable: cost.reachable, _score: relation.length + (rule ? 8 : 0) + 1 });
  }
  return rankAndLimit(rows, 6);
}

function uniqueSuggestions(index, skill, selectionUnique, scenario) {
  const rows = [];
  const profile = skillProfile(skill);
  for (const item of index.uniques) {
    const text = lower(textOf(item));
    const itemType = lower(item.itemClass ?? item.category);
    const rule = (index.rules ?? []).filter(candidate => candidate.target === 'skill' && candidate.match?.uniqueIds?.includes(item.id)).sort((a, b) => String(a.id).localeCompare(String(b.id))).find(candidate => matchesRule(candidate, skill, { uniqueId: item.id, itemId: item.id, item, requireDirectHit: true }));
    const relevant = Boolean(rule);
    if (!relevant && item !== selectionUnique) continue;
    if (item !== selectionUnique && /deal no non-lightning damage/.test(text) && !profile.damageTypes.includes('lightning')) continue;
    const fields = ruleFields(rule, item);
    const conditions = [...fields.conditions];
    let evidence = 'rule-based';
    let relation = rule?.relation ?? (profile.damageTypes.length ? `${profile.damageTypes.join('/')} damage interaction` : 'mechanics interaction');
    if (/doryani.?s prototype/.test(lower(item.name))) {
      evidence = 'conditional';
      relation = profile.damageTypes.includes('lightning') ? 'Lightning hits; nearby enemy resistance is set from yours' : 'Non-lightning damage is disabled; lightning resistance interaction applies nearby';
      conditions.push('Requires lightning damage for useful hits; damage over time and non-lightning damage are not represented by the hit comparison');
    } else if (itemType.includes('weapon')) conditions.push(`Requires a compatible ${item.itemClass ?? 'weapon'} slot`);
    rows.push({ id: String(item.id), kind: 'unique', name: item.name, relation, conditions, evidence: fields.evidence === 'calculated' ? 'conditional' : evidence, sourceIds: unique([...sourceIds(item), ...fields.sourceIds]), ...(fields.summary ? { summary: fields.summary } : {}), ...(fields.explanation ? { explanation: fields.explanation } : {}), ...(fields.provenance ? { provenance: fields.provenance } : {}), _score: item === selectionUnique ? 100 : 1 });
  }
  return rankAndLimit(rows, 8);
}

function supportSuggestions(index, skill, selectionUnique) {
  const profile = skillProfile(skill);
  const restriction = selectionUnique && (index.rules ?? []).find(rule => rule.target === 'support'
    && rule.match?.uniqueIds?.includes(selectionUnique.id));
  const blockedTypes = restriction?.supportRestrictions?.disallowedDamageTags ?? [];
  const explicitExclusions = lower(skill.description).split(/[.!?]/)
    .filter(sentence => sentence.includes('cannot be supported by'));
  const rows = [];

  for (const support of index.supports) {
    const option = supportOption(support.id);
    if (!option && support.provenance) continue;
    const imported = compatibility(skill, support);
    if (imported.state === 'incompatible' || (option && imported.state === 'unknown')) continue;
    if (!supportMatches(skill, support)) continue;
    if (option?.actor && !profile[option.actor]) continue;
    const needsPhysicalWeapon = option?.sourceType === 'physical'
      && !profile.sourceDamageTypes.includes('physical')
      && profile.attack && Object.keys(skill.rules?.weaponTypes ?? {}).length > 0;
    if (!needsPhysicalWeapon && !supportBenefits(skill, support)) continue;
    if (option?.hitType && !profile.damageTypes.includes(option.hitType)) continue;
    if (option?.sourceType && !needsPhysicalWeapon && !profile.sourceDamageTypes.includes(option.sourceType)) continue;
    if (option?.elemental && !profile.damageTypes.some(type => ['fire', 'cold', 'lightning'].includes(type))) continue;
    if (option?.addedType && blockedTypes.includes(option.addedType)) continue;
    if (blockedTypes.some(type => support.tags?.map(lower).includes(type))) continue;
    if (support.name && explicitExclusions.some(sentence => sentence.includes(lower(support.name)))) continue;

    const stats = support.tooltip?.statLines ?? support.stats ?? [];
    const coverageStat = option?.role === 'Clear' ? stats.find(stat => !/less|reduced/i.test(stat)) : undefined;
    const summary = stats[option?.summaryLine ?? 0] && option?.summaryLine !== undefined
      ? stats[option.summaryLine] : coverageStat || stats[0] || support.description;
    const keyCondition = needsPhysicalWeapon ? 'Use a compatible weapon that deals physical damage.' : option?.condition;
    const conditions = [
      ...(needsPhysicalWeapon ? [keyCondition] : []),
      ...(option?.condition ? [option.condition] : []),
      ...(restriction?.conditions ?? []),
    ];
    rows.push({
      id: String(support.id),
      kind: 'support',
      name: support.name,
      role: option?.role ?? 'Damage',
      relation: 'support-option',
      summary,
      keyCondition,
      conditions,
      evidence: conditions.length ? 'conditional' : 'rule-based',
      sourceIds: unique([...sourceIds(support), ...(restriction?.provenance?.recordIds ?? [])]),
      explanation: support.description || summary,
      provenance: support.provenance,
      _score: (option?.priority ?? 0)
        + (option?.addedType && profile.damageTypes.includes(option.addedType) ? (blockedTypes.length ? 27 : 10) : 0),
    });
  }
  const ranked = rankAndLimit(rows, rows.length);
  return [
    ...ranked.filter(row => row.role === 'Damage').slice(0, 3),
    ...ranked.filter(row => row.role === 'Clear').slice(0, 2),
    ...ranked.filter(row => row.role === 'Setup').slice(0, 2),
  ];
}

function skillSuggestions(index, unique) {
  const rows = index.skills.flatMap(skill => {
    const rule = (index.rules ?? []).find(candidate => candidate.target === 'skill'
      && candidate.match?.uniqueIds?.includes(unique.id)
      && matchesRule(candidate, skill, { uniqueId: unique.id, itemId: unique.id, item: unique, requireDirectHit: true }));
    if (!rule) return [];
    const fields = ruleFields(rule, skill);
    const doryani = /doryani.?s prototype/i.test(unique.name);
    const setupNotes = Array.isArray(skill.mechanics?.setupNotes) ? skill.mechanics.setupNotes : [];
    return [{ id: String(skill.id), kind: 'skill', name: skill.name, relation: rule.relation ?? 'matches a source-backed unique interaction', conditions: [...setupNotes, ...fields.conditions, ...(doryani ? ['Nearby resistance interaction depends on enemy proximity and your lightning resistance'] : [])], evidence: doryani ? 'conditional' : fields.evidence, sourceIds: uniqueIdsFor(skill, fields), ...(fields.summary ? { summary: fields.summary } : {}), ...(fields.explanation ? { explanation: fields.explanation } : {}), ...(fields.provenance ? { provenance: fields.provenance } : {}), _score: rule.exampleSkillIds?.includes(skill.id) ? 100 : doryani ? 4 : 1 }];
  });
  return rankAndLimit(rows, 6);
}

function uniqueIdsFor(record, fields) {
  return unique([...sourceIds(record), ...(fields?.sourceIds ?? [])]);
}

function comparisonForUnique(calculationData, item, skill, scenario) {
  if (/doryani.?s prototype/i.test(item?.name ?? '')) return undefined;
  let local;
  try { local = compareTheorycraftingUnique({ calculationData, index: calculationData?.theorycraftingIndex, item, skill, scenario }); } catch { local = undefined; }
  if (local) return local;
  const compare = calculationData?.compareUnique ?? calculationData?.compareWorkspace;
  if (typeof compare !== 'function') return undefined;
  try {
    const result = compare({ item, skill, scenario, assumptions: ['same gem level and quality', 'same enemy settings', 'midpoint unique rolls'] });
    if (!result || !Number.isFinite(result.baseline) || !Number.isFinite(result.alternative)) return undefined;
    return { metric: result.metric ?? 'hit DPS', baseline: result.baseline, alternative: result.alternative, delta: result.alternative - result.baseline, comparator: result.comparator ?? 'same skill without versus with unique', assumptions: result.assumptions ?? ['same skill level', 'same enemy resistance', 'same roll policy'] };
  } catch { return undefined; }
}

export function analyzeTheorycrafting({ index, selection, scenario: inputScenario, calculationData } = {}) {
  const collections = getCollections(index ?? {});
  const scenario = normalizeScenario(inputScenario);
  const diagnostics = [];
  const selected = selection ?? {};
  const rows = selected.kind === 'unique' ? collections.uniques : collections.skills;
  const selectedRecord = findByIdOrName(rows, selected.id);
  if (!selectedRecord) return { selection: selected, scenario, suggestions: [], diagnostics: [`Selection is unavailable: ${selected.id ?? '(none)'}`], sources: [] };
  if (selected.kind !== 'unique' && (!skillProfile(selectedRecord).directHit || skillProfile(selectedRecord).secondaryDamage)) {
    const profile = skillProfile(selectedRecord);
    const damageOverTime = profile.types.has('damageovertime');
    let reason = 'the pinned record has no supported direct-hit damage evidence';
    if (profile.secondaryDamage) reason = 'its hit-like effect is secondary damage from a guard or herald context, not the selected player skill hit';
    else if (profile.proxy) reason = 'it is delivered by a proxy such as a totem, trap, mine, or brand';
    else if (profile.triggered) reason = 'it is trigger-delivered and needs a trigger context';
    else if (profile.minion) reason = 'it is a minion or creates a secondary minion actor';
    else if (profile.aura) reason = 'it is an aura and its own effect does not deliver a direct hit';
    else if (damageOverTime) reason = 'its damage is over time';
    return {
      selection: { kind: selected.kind, id: selectedRecord.id },
      scenario,
      suggestions: [],
      diagnostics: [`${selectedRecord.name} is outside this milestone's direct-hit scope because ${reason}.`],
      sources: sourceIds(selectedRecord),
    };
  }
  const normalizedIndex = { ...(index ?? {}), ...collections, linkedNodes: linkedTree(collections.nodes) };
  let suggestions = selected.kind === 'unique'
    ? skillSuggestions(normalizedIndex, selectedRecord)
    : [...supportSuggestions(normalizedIndex, selectedRecord), ...uniqueSuggestions(normalizedIndex, selectedRecord), ...passiveSuggestions(normalizedIndex, selectedRecord, scenario, diagnostics), ...ascendancySuggestions(normalizedIndex, selectedRecord, scenario)];
  if (selected.kind === 'unique') {
    const compatibleSkills = suggestions.filter(row => row.kind === 'skill');
    const related = [];
    for (const suggestion of compatibleSkills) {
      const skill = findByIdOrName(collections.skills, suggestion.id);
      const comparison = compatibleSkills.indexOf(suggestion) < 4 ? comparisonForUnique({ ...calculationData, theorycraftingIndex: normalizedIndex }, selectedRecord, skill, scenario) : undefined;
      if (comparison) suggestion.comparison = comparison, suggestion.evidence = 'calculated';
      else if (/doryani.?s prototype/i.test(selectedRecord.name)) suggestion.conditions.push('Numeric result suppressed: the item\'s non-lightning restriction and resistance rule are outside the supported hit calculator');
      // Keep the unique-first result useful beyond the main-skill shortlist:
      // supports/tree/ascendancy suggestions are derived from the same local
      // skill rules and are deduplicated below.
      if (skill && compatibleSkills.indexOf(suggestion) < 3) {
        const scoped = rows => rows.map(row => ({ ...row, appliesTo: [skill.name] }));
        related.push(...scoped(supportSuggestions(normalizedIndex, skill, selectedRecord).slice(0, 4)), ...scoped(passiveSuggestions(normalizedIndex, skill, scenario, diagnostics).slice(0, 8)), ...scoped(ascendancySuggestions(normalizedIndex, skill, scenario).slice(0, 6)));
      }
    }
    const byKey = new Map();
    for (const row of [...compatibleSkills, ...related]) {
      const key = `${row.kind}:${row.id}`;
      const prior = byKey.get(key);
      if (prior && row.appliesTo) prior.appliesTo = unique([...(prior.appliesTo ?? []), ...row.appliesTo]);
      else if (!prior) byKey.set(key, row);
    }
    suggestions = [...byKey.values()];
  }
  // Stable, explicit ordering: evidence does not get mixed into a fake numeric
  // score; calculated results are simply displayed before conditional/rule rows.
  suggestions.sort((a, b) => (a.kind === 'skill' ? 0 : a.kind === 'support' ? 1 : a.kind === 'passive' ? 2 : a.kind === 'mastery' ? 3 : 4) - (b.kind === 'skill' ? 0 : b.kind === 'support' ? 1 : b.kind === 'passive' ? 2 : b.kind === 'mastery' ? 3 : 4) || (b._score ?? 0) - (a._score ?? 0) || stable(a, b));
  const clean = suggestions.map(({ _reachable, _score, _cluster, ...suggestion }) => ({
    ...suggestion,
    ...cardFields(suggestion, `${suggestion.name}: ${suggestion.relation}`),
  }));
  const sources = unique(clean.flatMap(row => row.sourceIds));
  return { selection: { kind: selected.kind, id: selectedRecord.id }, scenario, suggestions: clean, diagnostics: unique(diagnostics), sources };
}

export { normalizeScenario, skillProfile, supportMatches, targetCost };
