import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { catalog, checkPins, checkZeroSample, evidence, hash, keyOf, keywordPin, read, reconcile, runJson,
  scenarioDomains, scenarioStatus, unique, validation } from './poe2-phase34-evidence.mjs';
import { componentWitness, sourcesAt } from './poe2-component-witness.mjs';
import { normalizeComponent } from '../calculation-engine/poe2/components/source.ts';
import { matchComponent, resolvers } from '../calculation-engine/poe2/components/registry.ts';
import { nonCalculationReason } from '../calculation-engine/poe2/components/restrictions.ts';
import { resolveConditionalSupportedGemLevelBonus } from '../renderer/src/features/poe2/support-quality-effects.ts';
import { remainingReview } from './poe2-phase34-remaining.mjs';

checkPins();
const keywords = keywordPin();
reconcile(scenarioDomains, Object.keys(resolvers), 'scenario module');
const { gems, sourceCommit } = catalog('skills/data');
const owners = unique(gems, g => g.id, 'gem');
const { members } = runJson('audit-poe2-phase33-skill-components', '--phase34-members', '--lineage');
const isOpen = value => /unreviewed|missing-|alternate-quality-unresolved|deferred-conversion-candidate|dps-unresolved/.test(value);
const sortKeys = ([a], [b]) => a < b ? -1 : a > b ? 1 : 0;
const prior = new Map(), groups = new Map(), lines = new Map(), outstanding = new Map();
const dispositions = new Map(scenarioDomains.map(domain => [scenarioStatus(domain), domain]));
const digest = createHash('sha256');

// Recover the original keys before adding scenario support. Each member must
// keep its actual level and selected line. Similar prose is not an identity.
for (const [gem, def, set, section, index, ids, shape, status, before, levels] of members) {
  const kind = owners.get(gem).gemType;
  assert.ok(status && before && levels.length);
  const sourceKey = keyOf('skill', kind, section, before, ids, shape);
  const currentKey = keyOf('skill', kind, section, status, ids, shape);
  if (isOpen(status)) outstanding.set(currentKey, (outstanding.get(currentKey) ?? 0) + levels.length);
  if (!isOpen(before)) {
    assert.equal(before, status);
    continue;
  }
  prior.set(sourceKey, (prior.get(sourceKey) ?? 0) + levels.length);
  const group = groups.get(sourceKey) ?? { id: hash(sourceKey).slice(0,24),
    family: hash(keyOf(kind,section,ids,shape)).slice(0,24), kind, section, ids, before, status,
    occurrences: 0, executed: 0, owners: new Set(), operations: new Set() };
  // A result on one level must not hide an unresolved member at another.
  assert.equal(group.status, status, 'Mixed evidence in ' + sourceKey);
  assert.ok(isOpen(status) || dispositions.has(status) ||
    ['proven-display-only','supported-conditional-gem-level'].includes(status));
  group.occurrences += levels.length;
  group.owners.add(set);
  groups.set(sourceKey, group);
  for (const level of levels) {
    const key = keyOf(gem, def, set, level, section, index);
    assert.ok(!lines.has(key), 'Duplicate ' + key);
    lines.set(key, group);
  }
}
// SHA-256 of sorted [JSON.stringify(key), members] pairs in the December 22
// pre-continuation worklist, excluding only the separate delivery-context rows.
const startHash = hash(JSON.stringify([...prior].sort(sortKeys)));
assert.equal(startHash, '2408499b798cee6dd15497528ee965ad59b32ffea2a0c9bbb0a84bc77984f655');
assert.equal(prior.size, 2329);
assert.equal(lines.size, 102762);
const counts = { startingGroups: prior.size, startingOccurrences: lines.size, levels: 0, sourceLines: 0,
  scenarioGroups: 0, scenarioOccurrences: 0, conditionalLevelGroups: 0, displayOnlyGroups: 0,
  openGroups: outstanding.size, openOccurrences: 0, deliveryGroups: 0, additionalOffChecks: 0,
  zeroQualityDisabled: 0, quality1Runs: 0, quality10Runs: 0,
  zeroResultSamples: 0 };
const operations = new Map(), domains = new Map();
const sample = (source, proof) => ({
  gem: source.gemId, definition: source.definitionId, set: source.setId, index: source.index,
  level: source.level, quality: source.quality, raw: source.raw, values: source.values, ...proof,
});

for (const gem of gems) for (const def of gem.skillDefinitions)
  for (const set of def.statSets) for (const row of set.levels) {
    counts.levels++;
    const selection = { gemId: gem.id, definitionId: def.id, setId: set.id, level: row.level };
    const normal = sourcesAt(gem, def, set, row, gem.maxQuality);
    counts.sourceLines += normal.size;
    const hasBonus = set.qualityLines.length || set.alternateQualityLines.length;
    let atZero, first, middle;
    if (hasBonus) {
      atZero = sourcesAt(gem, def, set, row, 0);
      if (gem.maxQuality > 0) {
        first = sourcesAt(gem, def, set, row, 1);
        middle = sourcesAt(gem, def, set, row, 10);
      }
      const disabled = normalizeComponent(gem, { ...selection, quality: gem.maxQuality, additional: false });
      assert.ok(disabled);
      assert.equal(disabled.sources.length, normal.size - set.alternateQualityLines.length);
      assert.ok(disabled.sources.every(s => s.section !== 'alternate-quality'));
      counts.additionalOffChecks += set.alternateQualityLines.length;
    }
    for (const [position,source] of normal) {
      const key = keyOf(gem.id, def.id, set.id, row.level, source.section, source.index);
      const group = lines.get(key);
      if (source.section.endsWith('quality')) {
        const zero = atZero.get(position);
        assert.ok(zero.values.every(n => n === 0));
        counts.zeroQualityDisabled++;
        for (const check of [source, ...(middle ? [first.get(position),middle.get(position)] : [])]) {
          assert.deepEqual(check.values, check.raw.map(n => Math.sign(n) *
            Math.floor(Math.abs(n) * check.quality / 1000) || 0));
        }
      }
      if (!group) {
        // Include all other exposed formulas in the collision scan too.
        if (!matchComponent(source)) {
          const matches = scenarioDomains.filter(domain => resolvers[domain](source));
          assert.ok(matches.length <= 1, 'Collision at ' + key + ' ' + matches);
        }
        continue;
      }
      assert.ok(lines.delete(key));
      assert.deepEqual(source.ids, group.ids);
      const { status } = group;
      if (isOpen(status)) {
        counts.openOccurrences++;
        continue;
      }
      if (status === 'proven-display-only') {
        const reason = nonCalculationReason(source);
        assert.ok(reason);
        assert.equal(matchComponent(source), undefined);
        group.sample ??= sample(source, { reason });
      } else if (status === 'supported-conditional-gem-level') {
        const line = set.staticLines[source.index];
        const results = [0,1,2,3].map(n => resolveConditionalSupportedGemLevelBonus(line, n));
        assert.deepEqual(results, {
          SupportUhtredAuguryPlayer: [0,0,2,0],
          SupportUhtredOmenPlayer: [0,2,0,0],
          SupportUhtredExodusPlayer: [3,0,0,0],
        }[set.id]);
        assert.equal(resolveConditionalSupportedGemLevelBonus(line, undefined), undefined);
        group.sample ??= sample(source, { otherSupports: [0,1,2,3], bonuses: results });
      } else {
        const witness = componentWitness(source, true);
        assert.ok(witness && witness.inputs.length, 'No numerical operation ' + key);
        assert.equal(witness.domain, dispositions.get(status), key);
        const { domain, operation, inputs, outputs, values, result } = witness;
        const op = domain + '/' + operation;
        group.operations.add(op);
        operations.set(op, (operations.get(op) ?? 0) + 1);
        digest.update(keyOf(key, source.raw, source.values, domain, operation, witness.scope, witness.formula,
          inputs, outputs, values, result) + '\n');
        group.sample ??= sample(source, { operation, inputs: inputs.map((p,i) => [p.label, values[i]]),
          outputs: outputs.map((name,i) => [name,result[i]]) });
        counts.scenarioOccurrences++;
        if (source.section.endsWith('quality')) {
          assert.equal(gem.maxQuality, 20);
          for (const [quality, sources] of [[1, first],[10, middle]]) {
            const check = componentWitness(sources.get(position), true);
            assert.ok(check, 'Quality ' + quality + ' failed at ' + key);
            assert.equal(check.domain, domain);
            assert.equal(check.operation, operation);
            counts['quality' + quality + 'Runs']++;
          }
        }
      }
      group.executed++;
    }
  }
assert.equal(lines.size, 0, 'Orphaned ' + lines.keys().next().value);
assert.equal(counts.levels, 48587);
assert.equal(counts.sourceLines, 203338);

const rows = [...groups.values()].map(({owners, operations, ...row}) => {
  const domain = dispositions.get(row.status);
  if (isOpen(row.status)) assert.equal(row.executed, 0);
  else {
    assert.equal(row.occurrences, row.executed);
    assert.ok(row.sample);
    if (domain) {
      const entry = domains.get(domain) ?? { groups: 0, occurrences: 0 };
      entry.groups++;
      entry.occurrences += row.occurrences;
      domains.set(domain, entry);
      counts.scenarioGroups++;
      if (checkZeroSample(row)) counts.zeroResultSamples++;
    } else if (row.status === 'supported-conditional-gem-level') counts.conditionalLevelGroups++;
    else counts.displayOnlyGroups++;
  }
  return { ...row, sets: [...owners].sort(), operations: [...operations].sort() };
}).sort((a,b) => sortKeys([a.id], [b.id]));
unique(rows, g => g.id, 'group');
const qualityOccurrences = rows.filter(row => dispositions.has(row.status) && row.section.endsWith('quality'))
  .reduce((n,row) => n + row.occurrences, 0);
counts.quality10Unavailable = qualityOccurrences - counts.quality10Runs;
assert.equal(counts.quality10Unavailable, 0);
assert.equal(counts.quality1Runs, qualityOccurrences);
assert.equal(counts.scenarioGroups + counts.displayOnlyGroups + counts.conditionalLevelGroups +
  counts.openGroups, counts.startingGroups);
reconcile(scenarioDomains, [...domains.keys()], 'exercised module');
const current = read(validation + 'phase33-skill-worklist.json');
assert.equal(current.sourceCommit, sourceCommit);
const remaining = current.worklist.filter(e => isOpen(e.key[3]));
counts.deliveryGroups = current.worklist.length - remaining.length;
assert.ok(current.worklist.every(e => isOpen(e.key[3]) || e.key[3].endsWith('delivery-context')));
assert.deepEqual([...outstanding].sort(sortKeys),
  remaining.map(e => [JSON.stringify(e.key), e.members]).sort(sortKeys));
const header = { schemaVersion: 1, sourceCommit, startHash, keywords, counts,
  scope: 'Standalone components require confirmed conditions. Samples test dispatch and finite output. Independent expected values live in the focused tests. No sample authorizes a build or a ranking.',
  domainTotals: Object.fromEntries([...domains].sort(sortKeys)),
  operationOccurrences: Object.fromEntries([...operations].sort(sortKeys)),
  evaluationSha256: digest.digest('hex') };
evidence('phase34-component-scenarios.json', JSON.stringify(header,null,2).slice(0,-2) +
  ',\n  "groups": [\n' + rows.map(row => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]\n}\n');
evidence('PHASE34-REMAINING.md', remainingReview(remaining, counts));
console.log(JSON.stringify(counts));
