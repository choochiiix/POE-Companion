import { sourcesAt } from './poe2-component-witness.mjs';
import { nonCalculationReason } from '../calculation-engine/poe2/components/restrictions.ts';
import assert from 'node:assert/strict';
import { keywordPin, scenarioDomains, scenarioStatus, baseline, catalog, checkPins, evidence, hash, keyOf, read, reconcile, runJson, unique } from './poe2-phase34-evidence.mjs';
import { spiritAudit } from './poe2-phase34-spirit.mjs';
import { hitRules } from '../calculation-engine/poe2/conditional-hit.ts';
import { actionLimits } from '../calculation-engine/poe2/action-limits.ts';

checkPins();
const keywords = keywordPin();
const skillColumns = runJson('generate-poe2-component-columns', '--check');
const positional = runJson('generate-poe2-persistent-stats', '--check');
const skills = catalog('skills/data'), items = catalog('items/items'), tree = catalog('tree/tree');
const augments = catalog('augments/index'), characters = catalog('character/classes');
assert.equal(skills.sourceCommit, baseline.sourcePins.gameData);
assert.equal(tree.sourceCommit, baseline.sourcePins.tree);
assert.equal(skills.snapshotVersion, baseline.targetPatch);
assert.equal(characters.version, baseline.targetPatch);
assert.equal(read('data-sources/poe2/skills/provenance.json').cardReference.revision, baseline.sourcePins.reference);
const result = runJson('audit-poe2-phase33-skill-components', '--phase34-members');
const byGem = unique(skills.gems, g => g.id, 'gem');
const sets = new Map();
const sections = { static: 'staticLines', level: 'statLines', quality: 'qualityLines', 'alternate-quality': 'alternateQualityLines' };
let definitions = 0, levels = 0;
const expected = [];
for (const gem of skills.gems) for (const def of gem.skillDefinitions) {
  definitions++;
  for (const set of def.statSets) {
    const key = keyOf(gem.id, def.id, set.id);
    assert.ok(!sets.has(key), 'Ambiguous stat set ' + key);
    sets.set(key, { set, levels: unique(set.levels, row => row.level, key) });
    for (const row of set.levels) {
      levels++;
      expected.push(keyOf(key, row.level, 'reservation', null));
      for (const [section, field] of Object.entries(sections))
        for (const index of ((section === 'level' ? row : set)[field] ?? []).keys())
          expected.push(keyOf(key, row.level, section, index));
    }
  }
}
const actual = [], families = new Map(), strict = new Set();
const tests = 'renderer/src/features/poe2/';
const engine = 'calculation-engine/poe2/';
const componentsTest = tests + 'phase34-components.test.ts';
const bindings = {
  ...Object.fromEntries(scenarioDomains.map(domain => [scenarioStatus(domain), [
    engine + 'components/' + domain + '.ts', 'resolveComponent',
    'calculation-engine/test/poe2-component-' + domain + '.test.ts', 'scenario.' + domain,
    'exact source position, quality, confirmed condition and all validated scenario inputs',
  ]])),
  'supported-conditional-gem-level': [tests + 'support-quality-effects.ts', 'resolveConditionalSupportedGemLevelBonus',
    tests + 'support-quality-effects.test.ts', 'skill.level', 'other enabled, compatible supports on this skill'],
  'supported-armour-break': [engine + 'armour-break.ts','breakOnHit',componentsTest,
    'armourBreak','landed hit and exact positional level'],
  'supported-armour-break-support': [engine + 'armour-break.ts','withBreakSupport',componentsTest,
    'armourBreak','one eligible linked support'],
  'supported-action-limit': [engine + 'action-limits.ts','evaluateActionLimit',componentsTest,
    'actionLimits','selected component and explicit observation or count'],
  'supported-release-window': [engine + 'effect-window.ts','channelRelease',componentsTest,'effectWindow.release','channel stage'],
  'supported-debuff-window': [engine + 'effect-window.ts','debuffWindow',componentsTest,'effectWindow.debuff','spread count and application times'],
  'supported-poison-window': [engine + 'effect-window.ts','singlePoison',componentsTest,'effectWindow.poison','base magnitude and observed time'],
  'supported-component-timing': [engine + 'delivery.ts', 'componentTiming', componentsTest, 'componentTiming', 'exact level and quality'],
  'supported-energy-component': [engine + 'persistent-components.ts', 'persistentComponent', componentsTest,
    'reservationGroups.component.energy', 'grant, level, quality and event'],
  'supported-population-component': [engine + 'persistent-components.ts', 'persistentComponent', componentsTest,
    'reservationGroups.component.population', 'actor, quality and cast window'],
  'supported-attack-conversion-context': [tests + 'attack-profile.ts', 'selectedPhysicalConversions',
    componentsTest, 'offence.averageHit', 'weapon physical range before gain'],
  'supported-conditional-hit-context': [engine + 'conditional-hit.ts', 'resolveConditionalHits',
    tests + 'phase34-conditional-hit.test.ts', 'offence.averageHit', 'target condition'],
};
const isOpen = status => /unreviewed|missing-|alternate-quality-unresolved|deferred-conversion-candidate|dps-unresolved/.test(status);
for (const [gem, def, setId, section, index, ids, shape, status, memberLevels] of result.members) {
  const key = keyOf(gem, def, setId);
  const source = sets.get(key);
  assert.ok(source && status, 'Unclassified source ' + key);
  const kind = byGem.get(gem).gemType;
  const identity = keyOf(kind, section, ids, shape);
  const familyId = hash(identity).slice(0, 24);
  if (isOpen(status)) strict.add(keyOf(identity, status));
  const rule = status === 'supported-conditional-hit-context' ? hitRules.find(rule => rule.stat === ids[0]) : undefined;
  const family = families.get(familyId) ?? { id: familyId, kind, section, ids, shape,
    units: section.endsWith('quality') ? 'per 1000 per quality' : rule ? 'percent' : 'source-native',
    metrics: rule ? ['offence.averageHit','offence.dps'] : section === 'reservation'
      ? ['reservation.used','reservation.available'] : ['component-dependent'],
    occurrences: 0, members: [] };
  assert.equal(keyOf(family.kind, family.section, family.ids, family.shape), identity);
  if (rule) family.rule = { id: rule.stat, dependency: rule.condition,
    tests: 'renderer/src/features/poe2/phase34-conditional-hit.test.ts' };
  if (bindings[status]) {
    const [module, operation, tests, metric, dependency] = bindings[status];
    family.bindings ??= {};
    family.bindings[status] = { module, operation, tests, metric, dependency: rule?.condition ?? dependency };
    if (family.metrics[0] === 'component-dependent') family.metrics = [metric];
    else if (!family.metrics.includes(metric)) family.metrics.push(metric);
    if (status === 'supported-component-timing') family.units = section === 'quality' ? 'percent per 1000 quality' : 'ms';
    if (status === 'supported-attack-conversion-context') family.units = 'percent of physical';
    if (status === 'supported-armour-break') family.units = section === 'level' ? 'Armour' : 'percent per 1000 quality';
    if (status === 'supported-armour-break-support') family.units = 'percent more';
    if (status === 'supported-action-limit') {
      const term = actionLimits(source.set,source.levels.get(memberLevels[0])).find(t => t.index === index);
      assert.ok(term && section === 'static' && term.id === ids[0]);
      family.units = term.unit;
      family.bindings[status].mode = term.operation;
    }
    if (status.endsWith('-window')) {
      const unit = ids[0].endsWith('_per_minute') ? 'per minute' : ids[0] === 'base_skill_effect_duration' ? 'ms'
        : ids[0] === 'flameblast_maximum_stages' ? 'stages' : ids[0] === 'vaal_flameblast_radius_+_per_stage' ?
          'dm per stage' : ids[0] === 'poison_duration_is_skill_duration' ? 'flag' : 'percent';
      family.units = unit + (section === 'quality' ? ' per 1000 quality' : '');
    }
    if (status === 'supported-energy-component') family.units = (ids[0] === 'energy_generated_+%' ? 'percent'
      : ids[0].includes('centienergy') ? 'centienergy' : 'flag') + (section === 'quality' ? ' per 1000 quality' : '');
    if (status === 'supported-population-component') family.units = ids[0] === 'base_skill_effect_duration' ? 'ms'
      : ids[0] === 'skill_raging_spirit_per_x_radius' ? 'dm' : section.endsWith('quality') ? 'count per 1000 quality' : 'count';
  }
  if (status === 'proven-display-only') {
    for (const level of memberLevels) {
      const point = sourcesAt(byGem.get(gem), { id: def }, source.set, source.levels.get(level));
      const reason = nonCalculationReason(point.get(section + '/' + index));
      family.reasons ??= {};
      assert.ok(reason && (!family.reasons[status] || family.reasons[status] === reason));
      family.reasons[status] = reason;
    }
    family.metrics = ['display-only'];
  }
  if (status === 'source-noop') {
    family.reasons ??= {};
    family.reasons[status] = 'Exact dummy_stat_display_nothing sentinel with zero or omitted value, see scripts/poe2-phase33-source-dispositions.mjs';
  }
  for (const level of memberLevels) {
    actual.push(keyOf(key, level, section, index));
    const row = source.levels.get(level);
    if (section !== 'reservation') {
      const line = (section === 'level' ? row : source.set)[sections[section]][index];
      assert.deepEqual(line.sourceIds ?? [], ids);
    }
  }
  family.occurrences += memberLevels.length;
  const state = isOpen(status) ? status.startsWith('missing-') ? 'missing numerical data'
    : status.endsWith('dps-unresolved') ? 'missing dependency' : 'missing mapping'
    : ['source-noop', 'proven-display-only'].includes(status) ? 'proven non-calculation effect'
    : status.startsWith('supported-') || status === 'explicit-spirit-cost' ? 'implemented'
    : status === 'delivery-context' ? 'missing context' : 'missing mechanical evidence';
  family.members.push([gem, def, setId, index, memberLevels, status, state]);
  families.set(familyId, family);
}
reconcile(expected, actual, 'skill occurrence');
assert.equal(actual.length, Object.values(baseline.baselineAudit).reduce((a,b) => a+b, 0));
const ranked = [...families.values()].sort((a,b) => b.occurrences - a.occurrences || a.id.localeCompare(b.id));
const sweep = runJson('audit-poe2-phase33-components', '--gate-data');
reconcile(sweep.expectedIds, sweep.rows.map(r => r.id), 'item/passive');
const components = sweep.rows.map(row => {
  assert.ok(row.disposition && !row.unsafe && !row.mismatch, row.id);
  return [JSON.parse(row.id), row.disposition, row.runtimeMapping ?? row.safety ?? null, row.min, row.max];
});
const additional = [];
const variants = [];
const variantLines = [];
const seenAdditional = new Set();
const baseUnits = {
  attack_time: 'ms', critical_strike_chance: 'hundredths of a percent',
  physical_damage_min: 'minimum physical', physical_damage_max: 'maximum physical',
  spirit: 'Spirit', armour: 'Armour', evasion: 'Evasion', energy_shield: 'Energy Shield',
  ward: 'Ward', block: 'source-native', movement_speed: 'source-native',
};
const itemCounts = {};
for (const domain of ['bases','uniques']) {
  unique(items[domain], i => i.id, domain);
  for (const item of items[domain]) {
    for (const [stat, value] of Object.entries(item.baseStats))
      assert.ok(Object.hasOwn(baseUnits,stat) && Number.isFinite(value), 'Unknown or invalid base field ' + stat);
    for (const variant of item.variants) {
      variants.push([item.id,variant.id,variant.label]);
      for (const field of ['implicit','explicit']) {
        for (const [index, value] of variant[field].entries()) {
          const source = [item.id,variant.id,field,index];
          const baseIndex = item[field].findIndex(line => JSON.stringify(line) === JSON.stringify(value));
          variantLines.push([source,value,baseIndex < 0 ? null : baseIndex]);
        }
      }
    }
    additional.push([domain,item.id,'baseStats',item.baseStats]);
    for (const field of ['implicit','explicit','skillsGranted']) for (const [index, value] of item[field].entries())
      additional.push([domain,item.id,field,index,value]);
  }
}
for (const augment of augments.entries) for (const [index, target] of augment.targets.entries())
  additional.push(['augment',augment.id,index,target]);
for (const [name, nodes] of Object.entries(tree.classNodeOverrides))
  for (const [id, node] of Object.entries(nodes)) additional.push(['override',name,id,node.stats ?? []]);
for (const [id, node] of Object.entries(tree.nodes))
  for (const variant of node.variantEffects ?? []) additional.push(['variant',id,variant.effectId,variant.stats]);
unique(variants, v => keyOf(v[0],v[1]), 'item variant');
unique(variantLines, row => keyOf(...row[0]), 'item variant line');
for (const row of additional) {
  const id = keyOf(...row.slice(0,-1));
  assert.ok(!seenAdditional.has(id), 'Duplicate additional source ' + id);
  seenAdditional.add(id);
  const domain = row[0] === 'bases' || row[0] === 'uniques' ? row[2] : row[0];
  itemCounts[domain] = (itemCounts[domain] ?? 0) + 1;
}
const itemTotals = [...items.bases,...items.uniques].reduce((n,i) =>
  n + 1 + i.implicit.length + i.explicit.length + i.skillsGranted.length,0);
assert.equal(additional.length, itemTotals + augments.entries.reduce((n,r) => n + r.targets.length,0) +
  Object.values(tree.classNodeOverrides).reduce((n, nodes) => n + Object.keys(nodes).length,0) +
  Object.values(tree.nodes).reduce((n, node) => n + (node.variantEffects?.length ?? 0),0));
const rawVariantCount = items.uniques.flatMap(item => item.variants).reduce((n,r) =>
  n + r.implicit.length + r.explicit.length,0);
assert.equal(rawVariantCount, variantLines.length);
const additionalDependencies = {
  baseStats: ['selected slot, class and hand', 'local bases, timing and requirements'],
  implicit: ['pinned source tuple and actual roll', 'local or global modifier scope'],
  explicit: ['exact selected item version, line and roll', 'local or global modifier scope'],
  skillsGranted: ['enabled grant and applicable set', 'skill availability and reservation'],
  augment: ['eligible slot, occupied socket and bonded state', 'local properties and player stats'],
  override: ['active class and node allocation', 'passive stats'],
  variant: ['selected effect ID, allocation and weapon set', 'passive stats and granted skills'],
};
reconcile(Object.keys(additionalDependencies), Object.keys(itemCounts), 'additional domain');
const legacyBindings = {
  'supported-delivery-context': ['active-mechanic-profile','skillMechanicProfile','offence.dps'],
  'supported-spell-level-context': ['active-spell-damage','activeSpellDamage','offence.averageHit'],
  'supported-alternate-hit-quality-context': ['phase33-additional-quality','resolveAdditionalActiveQuality','offence.averageHit'],
  'supported-alternate-reservation-quality-context': ['phase33-additional-quality','resolveAdditionalReservationQuality','reservation.used'],
  'supported-reservation-quality-context': ['support-quality-effects','resolveQualityReservationEfficiency','reservation.used'],
  'supported-gain-quality-context': ['phase33-active-quality-rules','resolveActiveQualityGainAsClauses','offence.averageHit'],
  'supported-gain-or-penetration-context': ['support-damage-effects','resolveSupportGainEffect','offence.averageHit'],
};
const spirit = spiritAudit(skills, items, tree);
const counts = { gems: skills.gems.length, definitions, statSets: sets.size, levels,
  skillOccurrences: actual.length, sourceShapes: families.size, unresolvedFamilies: strict.size,
  bases: items.bases.length, uniques: items.uniques.length, mods: items.mods.length,
  nodes: Object.keys(tree.nodes).length, ascendancies: tree.ascendancies.length,
  augmentIdentities: augments.entries.length, itemPassiveOccurrences: components.length,
  additionalSourceRecords: additional.length, itemVariants: variants.length, variantLines: variantLines.length,
  variantsAlsoInDefault: variantLines.filter(r => r[2] !== null).length, spirit: spirit.counts };
const header = { schemaVersion: 1, patch: baseline.targetPatch, pins: baseline.sourcePins, hashes: baseline.snapshot, counts, positional, skillColumns, keywords,
  sections, memberColumns: ['gem','definition','statSet','lineIndex','levels','disposition','state'],
  componentColumns: ['source','disposition','runtimeMappingOrSafety','min','max'],
  itemCounts, baseUnits, additionalDependencies, legacyBindings,
  legacyBindingColumns: ['renderer/src/features/poe2 module','operation','objective'],
  variantColumns: ['item','variant','label'],
  variantLineColumns: ['item,variant,section,index','line','identicalDefaultIndex'],
  variantScope: 'Alternatives only. Labels can refer to older versions. Never append to default lines or infer present eligibility.',
  variantState: 'missing mechanical evidence',
  additionalState: 'missing mechanical evidence', additionalScope: 'Indexed equipment, grants, augments and node variants require context-specific proof.',
  sources: { families: 'skills/data.json', components: ['items/items.json','tree/tree.json'],
    additional: ['items/items.json','augments/index.json','tree/tree.json'] } };
const lines = rows => '[\n' + rows.map(row => JSON.stringify(row)).join(',\n') + '\n]';
evidence('phase34-inventory.json', JSON.stringify(header,null,2).slice(0,-2) +
  ',\n"families":' + lines(ranked) + ',\n"components":' + lines(components) +
  ',\n"additional":' + lines(additional) + ',\n"variants":' + lines(variants) +
  ',\n"variantLines":' + lines(variantLines) + '\n}\n');
evidence('phase34-spirit.json', JSON.stringify(spirit,null,2).replace(/\[\n +([0-9]+),\n +("[^"]+"),\n +(null|\d+),\n +(null|\d+)\n +\]/g, '[$1,$2,$3,$4]') + '\n');
const summary = ['# Phase 3.4 source inventory', '', 'Generated from the pinned catalogs with `npm run poe2:audit-phase34 -- --write`.',
  'Membership uses exact gem, definition, stat set, line and level coordinates in the hashed skills catalog. Read valuesById on that line or level, and costs and reservations on the level. Source shapes group similar text. Mechanical equivalence requires separate evidence.',
  '', '| Inventory | Count |','| --- | ---: |',
  ...Object.entries({ ...counts, ...spirit.counts }).filter(([,value]) => typeof value === 'number').map(([k,v]) => '| ' + k + ' | ' + v + ' |'),
  '', '## Original Spirit grants', '', '| Grant | Owner references | Levels | Missing base |','| --- | --- | ---: | ---: |',
  ...spirit.sets.filter(s => baseline.missingGrants.includes(s.grant)).map(s =>
    '| ' + s.grant + ' | ' + s.owners.join(', ') + ' | ' + s.rows.length + ' | ' + s.rows.filter(r => r[1] === 'unresolved').length + ' |'),
  '', '## Additional missing bases or parent relationships', '',
  'A shared grant may expose several stat sets. Do not sum their costs. The [full table](phase34-spirit.json) lists raw field locations, owners and links for every row.',
  '', '| Grant | Set | Scope | Rows |','| --- | --- | --- | ---: |',
  ...spirit.sets.filter(s => s.rows.some(r => r[1] === 'missing-base-or-parent')).map(s =>
    '| ' + s.grant + ' | ' + s.set + ' | ' + s.paymentScope + ' | ' + s.rows.filter(r => r[1] === 'missing-base-or-parent').length + ' |'),
  '', '## Largest open source shapes', '', '| Source tuple | Section | Open occurrences |','| --- | --- | ---: |',
  ...ranked.map(f => [f, f.members.filter(m => isOpen(m[5])).reduce((n,m) => n + m[4].length, 0)])
    .filter(([,n]) => n).sort((a,b) => b[1]-a[1]).slice(0,20).map(([f,n]) => '| ' + f.ids.join(', ') + ' | ' + f.section + ' | ' + n + ' |'), ''];
evidence('PHASE34-INVENTORY.md', summary.join('\n'));
console.log(JSON.stringify(counts));
