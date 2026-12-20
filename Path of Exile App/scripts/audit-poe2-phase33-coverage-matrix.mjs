import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function audit(script, args = []) {
  const run = spawnSync(process.execPath, ['--experimental-strip-types', script, ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  if (run.error || run.status !== 0) throw run.error ?? new Error(`${script} exited ${run.status}`);
  return JSON.parse(run.stdout);
}

const itemAudit = audit('scripts/audit-poe2-structured-item-stats.mjs', ['--summary']);
const treeAudit = audit('scripts/audit-poe2-phase33-tree.mjs', ['--summary']);
const skillAudit = audit('scripts/audit-poe2-phase33-skills.mjs', ['--summary']);
const items = JSON.parse(readFileSync(path.join(root, 'renderer/public/poe2/items/items.json'), 'utf8'));
const mixedInputs = JSON.parse(readFileSync(path.join(root,
  'calculation-engine/poe2/validation/reference-driven/phase33-mixed-v4-inputs.json'), 'utf8'));
const mixedCapture = JSON.parse(readFileSync(path.join(root,
  'calculation-engine/poe2/validation/reference-driven/phase33-mixed-v4-candidate.json'), 'utf8'));
const mixedSkillMechanics = [...new Set(mixedInputs.fixtures.map(row => row.context?.selectedSkillGroup)
  .filter(value => typeof value === 'string'))].sort();
const sceptres = items.bases.filter(base => base.itemClass?.toLowerCase() === 'sceptre');
const localSpiritMods = items.mods.filter(mod => mod.domain === 'item' &&
  mod.stats?.some(stat => stat.id === 'local_spirit_+%'));
const itemCounts = itemAudit.itemDomainCounts;
const activeCoverage = skillAudit.distinctCoverage;
const activeGems = activeCoverage['active.all']?.gems ?? 0;
const dpsCleanGems = activeCoverage['active.dpsCleanWithSourceFields']?.gems ?? 0;
const supportGems = activeCoverage['support.all']?.gems ?? 0;
const fullyReviewedSupports = activeCoverage['support.allReviewed']?.gems ?? 0;
const spiritGems = activeCoverage['spirit.all']?.gems ?? 0;
const explicitSpiritGems = activeCoverage['spirit.explicit']?.gems ?? 0;
const itemContextRequired = (itemCounts['local-context-required'] ?? 0) +
  (itemCounts['mixed-context-required'] ?? 0) + (itemCounts['attack-range-roll-required'] ?? 0) +
  (itemCounts['skill-level-context-required'] ?? 0) + (itemCounts['local-weapon-context-required'] ?? 0) +
  (itemCounts['bow-skill-context-required'] ?? 0);
const mixedCaptureAligned = mixedInputs.fixtures.length === mixedCapture.fixtures.length &&
  mixedInputs.fixtures.every((input, index) => input.id === mixedCapture.fixtures[index]?.id);

const openCompletionGates = [];
if ((itemCounts.unresolved ?? 0) > 0 || itemContextRequired > 0 || treeAudit.unresolvedLines > 0 ||
    treeAudit.choices.masteryEffectRecords < treeAudit.choices.masteryMarkers) {
  openCompletionGates.push({
    id: 'item-and-passive-coverage',
    gate: 'Complete structured item and passive applicability and reference coverage',
    completionCriterion: 'All in-scope item and tree effects have verified meaning, applicability and representative numerical evidence.',
    scopeNote: 'Inventory categories include deferred and other-actor records; unresolved in-scope denominators are not yet fully proven.',
    evidence: {
      modifierRecords: itemAudit.totalModifiers,
      unresolvedItemRecords: itemCounts.unresolved,
      contextRequiredItemRecords: itemContextRequired,
      treeLines: treeAudit.lines,
      unresolvedTreeLines: treeAudit.unresolvedLines,
      masteryMarkers: treeAudit.choices.masteryMarkers,
      masteryEffectRecords: treeAudit.choices.masteryEffectRecords,
    },
  });
}
if (dpsCleanGems < activeGems || fullyReviewedSupports < supportGems || explicitSpiritGems < spiritGems ||
    skillAudit.totals.spirit.spirit.missing > 0) {
  openCompletionGates.push({
    id: 'skill-support-spirit-coverage',
    gate: 'Full selectable skill, support and Spirit mechanical coverage',
    completionCriterion: 'Every selectable definition, part, level, support effect and Spirit cost is resolved or explicitly deferred with safe metric gating.',
    scopeNote: 'Gem totals include deferred skills and definitions with no in-scope hit or reservation mechanic.',
    evidence: {
      activeGems: { total: activeGems, dpsCleanWithSourceFields: dpsCleanGems },
      supports: { total: supportGems, fullyReviewed: fullyReviewedSupports },
      spirit: { gems: spiritGems, withExplicitCost: explicitSpiritGems,
        rowsMissingCost: skillAudit.totals.spirit.spirit.missing },
    },
  });
}
if (!mixedCaptureAligned || mixedInputs.fixtures.length < 30 || mixedSkillMechanics.length < 3) {
  openCompletionGates.push({
    id: 'mixed-build-coverage',
    gate: 'Mixed-build coverage beyond the current two offence mechanics and limited item/passive families',
    completionCriterion: 'Independent mixed-build evidence spans additional attack and spell mechanics, ordinary item/passive families, and supported candidate changes.',
    evidence: {
      capturedBuilds: mixedInputs.fixtures.length,
      distinctSkillMechanics: mixedSkillMechanics,
      captureFixtureAlignment: mixedCaptureAligned,
    },
  });
}
if (treeAudit.choices.masteryEffectRecords < treeAudit.choices.masteryMarkers ||
    skillAudit.totals.active.missingSourceFields > 0 || skillAudit.totals.support.missingSourceFields > 0) {
  openCompletionGates.push({
    id: 'legality-and-dependency-closure',
    gate: 'Complete legality, dependency closure and comparison-context coverage',
    completionCriterion: 'All supported candidate-changing inputs share verified dependency, legality and context checks, with unresolved prerequisites blocking affected metrics.',
    evidence: {
      masteryMarkers: treeAudit.choices.masteryMarkers,
      masteryEffectRecords: treeAudit.choices.masteryEffectRecords,
      activeRowsMissingSourceFields: skillAudit.totals.active.missingSourceFields,
      supportRowsMissingSourceFields: skillAudit.totals.support.missingSourceFields,
    },
  });
}
const expectedConsumerGroups = ['Character and calculations', 'comparison and combat', 'Build Lab and Build Doctor',
  'tree and path previews', 'upgrades and Proposal Preview', 'Rare Editor', 'Item Vault and equipment previews',
  'Build Intelligence preview and variants'];
const representativeVerifiedFlows = [
  { group: 'Character and calculations', evidence: ['scripts/test-poe2-workspace-qa.mjs',
    'scripts/test-react-character-defence-qa.mjs'] },
  { group: 'tree and path previews', evidence: ['scripts/test-poe2-workspace-qa.mjs',
    'scripts/test-react-tree-qa.mjs'] },
  { group: 'Item Vault and equipment previews', evidence: ['scripts/test-poe2-item-vault.mjs',
    'scripts/test-poe2-item-cards.mjs', 'scripts/test-react-gear-editor-qa.mjs'] },
  { group: 'Build Intelligence preview and variants', evidence: ['scripts/test-build-intelligence.mjs',
    'scripts/test-react-theorycrafting-qa.mjs'] },
];
const verifiedConsumerGroups = representativeVerifiedFlows.map(row => row.group);
const unreviewedConsumerGroups = expectedConsumerGroups.filter(group => !verifiedConsumerGroups.includes(group));
if (unreviewedConsumerGroups.length) {
  openCompletionGates.push({
    id: 'consumer-source-correctness',
    gate: 'Full consumer and source correctness verification',
    completionCriterion: 'Every calculation consumer is audited against the canonical adapter, metric labels, eligibility reasons and source provenance.',
    evidence: { expectedConsumerGroups, representativeVerifiedFlows,
      unreviewedConsumerGroups },
  });
}

const matrix = {
  schemaVersion: 2,
  targetPatch: 'poe2-1.0.0-hotfix9',
  purpose: 'Separate source recognition, applicable interpretation, numerical comparison, and legality evidence. Inventory counts do not imply that all records are applicable or verified.',
  sourcePins: {
    gameData: 'RePoE 1.0.0.2.8 / 5fd57bd592f1d08a9768e3283aa14ba7fbc71511',
    tree: 'GGG 1.0.0 / 73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18',
    developmentReference: 'PoB2 v0.26.0 / 3d6df1a6600976d50131baa5698e606f31e51db5',
  },
  inventories: {
    items: {
      totalModifiers: itemAudit.totalModifiers,
      distinctStatIds: itemAudit.distinctStatIds,
      itemDomainCounts: itemAudit.itemDomainCounts,
      unresolvedFamilies: itemAudit.itemDomainUnresolvedFamilies,
      localSpiritRollRecords: localSpiritMods.length,
    },
    passiveTree: { ...treeAudit },
    skills: { totals: skillAudit.totals, distinctCoverage: skillAudit.distinctCoverage,
      distinctUnreviewedSupportSourceIds: skillAudit.distinctUnreviewedSupportSourceIds,
      unreviewedSupportSourceIds: skillAudit.unreviewedSupportSourceIds },
    sceptreBases: {
      count: sceptres.length,
      spiritValues: [...new Set(sceptres.map(base => base.baseStats?.spirit).filter(Number.isFinite))].sort((a, b) => a - b),
      source: 'data-sources/poe2/items/raw/pob2/src/Data/Bases/sceptre.lua',
      integrityGuard: 'scripts/verify-poe2-sceptre-spirit.mjs',
    },
  },
  families: [
    {
      family: 'class attributes and level progression',
      ruleIds: ['progression.attributes.class-start', 'progression.life', 'progression.mana'],
      supportedSemantics: ['Released class base attributes', 'integer levels 1–100', 'shared Life/Mana progression'],
      sourceRecognition: 'complete for all ten released classes and pinned base fields',
      applicability: 'common formulas accept every released class and legal level; applicable reward state remains explicit',
      numericalVerification: 'verified for 730 pinned-reference comparisons across 50 class/level and 20 penalty cases',
      legality: 'shared requirement and metric eligibility checks; reward uncertainty remains dependency-specific',
      evidence: ['scripts/verify-poe2-phase33-progression.mjs', 'renderer/src/features/poe2/progression-domain.test.ts'],
      remainingGap: 'Pinned PoB2 compatibility is not game-client confirmation. Unknown reward state can block dependent metrics.',
    },
    {
      family: 'ordinary structured item effects',
      ruleIds: ['equipment.local-properties', 'skills.level-scaling', 'modifiers.stacking', 'offence.hit-damage', 'offence.speed-crit'],
      supportedSemantics: ['exact mapped global effects', 'local defence and weapon effects', 'item-granted skill levels with typed or attribute-requirement scope', 'selected-skill and weapon-set scopes'],
      sourceRecognition: itemAudit.itemDomainCounts,
      applicability: 'partial; local bases, skill identity, scope, exact roll, and unresolved sibling effects are evaluated per item',
      numericalVerification: 'selected local damage, defence, critical, speed, scoped attack/spell, and composite Armour cases',
      legality: 'applicable item requirements are checked; whole-catalog item legality is not established',
      evidence: ['scripts/audit-poe2-structured-item-stats.mjs --summary', 'scripts/verify-poe2-phase33-equipment-modifiers.mjs', 'scripts/verify-poe2-phase33-scoped-rolls.mjs'],
      remainingGap: 'Hundreds of item-domain records remain unresolved or require context; inventory classification is not end-to-end validation.',
    },
    {
      family: 'passive tree effects and choices',
      ruleIds: ['modifiers.stacking', 'progression.attributes.class-start', 'defence.energy-shield'],
      supportedSemantics: ['recognized ordinary text lines', 'generic attribute selections', 'source-backed variants and explicit choice options'],
      sourceRecognition: { nodes: treeAudit.nodes, statBearingNodes: treeAudit.statBearingNodes,
        lines: treeAudit.lines, recognizedLines: treeAudit.recognizedLines,
        allLinesRecognizedNodes: treeAudit.allLinesRecognizedNodes, choices: treeAudit.choices },
      applicability: 'partial; node selection, variants, generic attributes, choice parents, weapon sets, and legality remain distinct inputs',
      numericalVerification: 'selected passive and hybrid cases only',
      legality: 'selected real build legality is checked; mastery selections have no imported effect records',
      evidence: ['scripts/audit-poe2-phase33-tree.mjs', 'scripts/verify-poe2-phase33-passive-hybrid.mjs', 'scripts/verify-poe2-phase33-equipment-modifiers.mjs'],
      remainingGap: '435 mastery markers have zero selectable mastery effect records; remaining ordinary tree lines and applicability are incomplete.',
    },
    {
      family: 'active skill hit and attack timing',
      ruleIds: ['skills.level-scaling', 'offence.hit-damage', 'offence.speed-crit'],
      supportedSemantics: ['exact definition/stat-set/level rows', 'five damage types', 'per-level attack speed and additionalAttackTime when a pinned PoB2 row exists'],
      sourceRecognition: skillAudit.distinctCoverage,
      applicability: 'partial; complete profile inputs and single-hit delivery are required; missing timing rows remain provisional',
      numericalVerification: 'selected Skewer, Power Siphon, Firebolt, Frostbolt, Ice Nova, support, and mixed cases; Armour Breaker rate and DPS now match its pinned reference',
      legality: 'exact selected skill identity, level, part, equipment, and applicable requirements feed the shared legality gate',
      evidence: ['scripts/audit-poe2-phase33-skills.mjs --summary', 'scripts/probe-poe2-phase33-armour-breaker.mjs', 'scripts/verify-poe2-phase33-skill-support.mjs'],
      remainingGap: 'Full selectable definition/part/level coverage and broader independent real-build comparisons remain open; multistrike delivery stays deferred.',
    },
    {
      family: 'support interpretation and reservation',
      ruleIds: ['resources.spirit-capacity', 'resources.spirit-reservation'],
      supportedSemantics: ['reviewed support stat lines', 'exact Spirit gem level costs', 'pinned sceptre Spirit and structured local Spirit rolls'],
      sourceRecognition: { support: skillAudit.totals.support, spirit: skillAudit.totals.spirit,
        localSpiritRollRecords: localSpiritMods.length, releasedSceptreBases: sceptres.length },
      applicability: 'partial; enabled support identity, compatibility, level/quality, group, active set, and campaign capacity are required',
      numericalVerification: 'selected support swaps and Spirit configurations; all released sceptre base values pass integrity validation',
      legality: 'reservation and skill legality are checked per active group; unsupported support mechanics remain visible',
      evidence: ['scripts/audit-poe2-phase33-skills.mjs --summary', 'scripts/verify-poe2-sceptre-spirit.mjs', 'scripts/verify-poe2-phase33-spirit-reservation.mjs'],
      remainingGap: 'Unreviewed support semantics, campaign reward uncertainty, and complete Spirit family comparisons remain open.',
    },
    {
      family: 'consumer, dependency, and mixed-build eligibility',
      ruleIds: ['validity.phase4-objective-eligibility'],
      supportedSemantics: ['metric-specific validity', 'actual source identity', 'applicable legality and pairwise comparison context'],
      sourceRecognition: 'shared adapter and profile inventory only',
      applicability: 'partially enforced across renderer consumers; full consumer audit is open',
      numericalVerification: 'selected mixed builds and candidate changes only',
      legality: 'metric gates reject unknown or illegal dependencies in covered cases',
      evidence: ['scripts/verify-poe2-phase33.mjs', 'renderer/src/features/poe2/evaluation.test.ts'],
      remainingGap: 'Broad mixed-build, consumer, dependency closure, and current source correctness coverage is incomplete.',
    },
  ],
  deferredMechanics: ['conversion', 'penetration', 'exposure', 'ailments', 'damage over time', 'minions', 'triggers',
    'recovery', 'multi-hit delivery and routing', 'complex conditionals'],
  consumerCoverage: { expectedConsumerGroups, representativeVerifiedFlows, unreviewedConsumerGroups },
  completionGateIds: ['item-and-passive-coverage', 'skill-support-spirit-coverage', 'mixed-build-coverage',
    'legality-and-dependency-closure', 'consumer-source-correctness'],
  openCompletionGates,
};

const output = path.join(root, 'calculation-engine/poe2/validation/phase33-coverage-matrix.json');
writeFileSync(output, JSON.stringify(matrix, null, 2) + '\n');
console.log(`Wrote ${path.relative(root, output)} from pinned source audits.`);
