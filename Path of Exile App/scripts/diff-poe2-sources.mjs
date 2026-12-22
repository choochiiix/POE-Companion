import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baseline, hash, keyOf, read, root, validation } from './poe2-phase34-evidence.mjs';
import { hitRules } from '../calculation-engine/poe2/conditional-hit.ts';

const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key =>
    [key, canonical(value[key])])) : value;
const fingerprint = value => hash(JSON.stringify(canonical(value)));
const inputs = ['skills/data','tree/tree','items/items','character/classes','augments/index'];
function load(path) {
  const read = p => JSON.parse(readFileSync(p, 'utf8'));
  return statSync(path).isDirectory() ? inputs.map(id => [id,read(resolve(path,id + '.json'))]) : [['input',read(path)]];
}
function loadPinnedBaseline() {
  return inputs.map(id => {
    const path = `renderer/public/poe2/${id}.json`;
    const pin = baseline.snapshot[path];
    assert.match(pin ?? '', /^[0-9a-f]{64}$/, `Missing Phase 3.4 SHA-256 pin for ${path}`);
    const object = `${baseline.revision}:./${path}`;
    const git = spawnSync('git', ['--no-replace-objects', 'cat-file', 'blob', object], {
      cwd: root,
      env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
      maxBuffer: 128 * 1024 * 1024,
    });
    if (git.error || git.status !== 0) {
      const detail = git.error?.message || git.stderr?.toString('utf8').trim() || git.signal ||
        `git cat-file exited ${git.status}`;
      throw new Error(`Cannot read pinned baseline Git object ${object}: ${detail}`);
    }
    assert.equal(hash(git.stdout), pin, `Pinned baseline SHA-256 mismatch for ${object}`);
    return [id, JSON.parse(git.stdout.toString('utf8'))];
  });
}
function records(documents) {
  const result = new Map();
  function add(parts, value) {
    const key = JSON.stringify(parts);
    assert.ok(!result.has(key) && parts.every(id => typeof id === 'string' && id || Number.isSafeInteger(id)),
      'Duplicate or invalid snapshot identity ' + key);
    result.set(key, { hash: fingerprint(value), value });
  }
  for (const [prefix, snapshot] of documents) {
    assert.ok(snapshot && typeof snapshot === 'object');
    const meta = { ...snapshot };
    let size = 0;
    for (const field of ['gems','nodes','mods','bases','uniques','entries','classes','rows']) {
      if (!Object.hasOwn(snapshot, field)) continue;
      const source = snapshot[field];
      delete meta[field];
      for (const [index, item] of Object.entries(source)) {
        const parts = [prefix,field,item.id ?? item.name ?? (Array.isArray(source) ? undefined : index)];
        const {skillDefinitions, ...root} = item;
        add(parts, root);
        size++;
        for (const definition of skillDefinitions ?? []) {
          const { statSets, ...header } = definition;
          const path = [...parts,definition.id];
          add(path, header);
          for (const set of statSets) {
            const { levels, ...rest } = set;
            add([...path,set.id],rest);
            for (const level of levels) add([...path,set.id,'level',level.level],level);
          }
        }
      }
    }
    if (!size && !Array.isArray(snapshot) && Object.keys(snapshot).length &&
        Object.values(snapshot).every(row => row && typeof row === 'object' && !Array.isArray(row))) {
      // ID-keyed raw RePoE maps.
      for (const [id, row] of Object.entries(snapshot)) add([prefix,'raw',id],row);
    } else {
      assert.ok(size, 'Snapshot has no recognized records');
      add([prefix,'metadata'],meta);
    }
  }
  assert.ok(result.size, 'Snapshot has no records');
  return result;
}
function changedFields(a,b,path = '',out = []) {
  if (a === b) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort())
      changedFields(a[key],b[key],path + '/' + key,out);
  } else out.push({ path, before: a, after: b });
  return out;
}
export function diffSources(before, after) {
  const old = records(before), next = records(after);
  const inventory = read(validation + 'phase34-inventory.json');
  const coverage = read(validation + 'phase34-witnesses.json');
  const previous = read(validation + 'phase34-witnesses-baseline.json');
  const covered = Object.fromEntries(['hit','dps'].map(metric => {
    const current = new Set(previous[metric].skillIds);
    for (const id of coverage[metric].lost) current.delete(id);
    for (const id of coverage[metric].gained) current.add(id);
    assert.equal(current.size, coverage[metric].after[0], 'Inconsistent ' + metric + ' witnesses');
    return [metric, current];
  }));
  const byStat = new Map(), byItem = new Map(), byFamily = new Map();
  const append = (map,key,row) => {
    if (!map.has(key)) map.set(key,[]);
    map.get(key).push(row);
  };
  for (const family of inventory.families) for (const id of family.ids) append(byStat,id,family);
  const scenarios = read(validation + 'phase34-component-scenarios.json');
  for (const group of scenarios.groups) {
    if (group.operations.length) append(byFamily, group.family, group);
  }
  for (const [source, status] of inventory.components)
    append(byItem,source[1], { source, status });
  const changes = [];
  for (const key of [...new Set([...old.keys(),...next.keys()])].sort()) {
    const a = old.get(key), b = next.get(key);
    if (a?.hash === b?.hash) continue;
    const id = JSON.parse(key);
    const legalMetrics = Object.keys(covered).filter(metric => covered[metric].has(id[2]));
    const witnesses = [...baseline.activeProfiles,...baseline.supportProfiles].filter(row =>
      row.gemId === id[2] || row.activeGemId === id[2]).map(r => keyOf(r.gemId,r.definitionId,r.statSetId,r.level,r.quality));
    const ids = new Set();
    const declaredUnits = new Set();
    const visit = value => {
      if (!value || typeof value !== 'object') return;
      for (const field of ['unit','units']) if (typeof value[field] === 'string') declaredUnits.add(value[field]);
      if (Array.isArray(value.sourceIds)) for (const stat of value.sourceIds) ids.add(stat);
      if (value.valuesById) for (const stat of Object.keys(value.valuesById)) ids.add(stat);
      if (Array.isArray(value.stats)) for (const stat of value.stats) if (stat?.id) ids.add(stat.id);
      for (const child of Object.values(value)) visit(child);
    };
    visit(a?.value); visit(b?.value);
    const skill = id[1] === 'gems' || id[1] === 'raw' && (a?.value?.stat_sets || b?.value?.stat_sets);
    const rules = new Set(hitRules.filter(rule => ids.has(rule.stat)).map(rule => rule.stat));
    const tests = new Set([skill ? 'scripts/check-poe2-phase33-skill-completion.mjs'
      : 'scripts/verify-poe2-phase33-item-passive.mjs']);
    if (legalMetrics.length || witnesses.length) tests.add('scripts/report-poe2-phase34-witnesses.mjs');
    const families = new Set();
    const scenarioGroups = new Set();
    const potentialUnits = new Set();
    for (const stat of ids) for (const family of byStat.get(stat) ?? []) {
      families.add(family.id);
      potentialUnits.add(family.units);
      for (const group of byFamily.get(family.id) ?? []) {
        scenarioGroups.add(group.id);
        for (const operation of group.operations) rules.add(operation);
        tests.add('scripts/report-poe2-phase34-component-scenarios.mjs');
        tests.add('calculation-engine/test/poe2-component-units.test.ts');
      }
      for (const binding of Object.values(family.bindings ?? {})) {
        if (!family.rule) rules.add(binding.operation);
        tests.add(binding.tests);
      }
      for (const status of new Set(family.members.map(m => m[5]))) {
        const legacy = inventory.legacyBindings[status];
        if (legacy) rules.add(legacy[1]);
      }
    }
    const itemOrPassive = byItem.get(id[2]) ?? [];
    if (itemOrPassive.length) tests.add('scripts/verify-poe2-phase33-item-passive.mjs');
    if (id[1] === 'classes' || id[1] === 'nodes') tests.add('renderer/src/features/poe2/progression-domain.test.ts');
    changes.push({ id, kind: !a ? 'added' : !b ? 'removed' : 'changed',
      beforeHash: a?.hash ?? null, afterHash: b?.hash ?? null, legalMetrics,
      declaredUnits: [...declaredUnits].sort(), potentialUnits: [...potentialUnits].sort(),
      missingLevel: !b && id.at(-2) === 'level', fields: changedFields(a?.value,b?.value),
      sourceIds: [...ids].sort(), rules: [...rules].sort(), tests: [...tests].sort(), witnesses,
      potentialFamilies: [...families].sort(), scenarioGroups: [...scenarioGroups].sort(), itemOrPassive });
  }
  return { schemaVersion: 1, previous: old.size, current: next.size, changes };
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  assert.equal(args.length, 2, 'Expected --pinned-baseline <candidate-poe2-directory> or two catalog paths');
  const pinned = args[0] === '--pinned-baseline';
  if (pinned) assert.ok(statSync(args[1]).isDirectory(), 'Expected a candidate poe2 directory');
  const report = diffSources(pinned ? loadPinnedBaseline() : load(args[0]), load(args[1]));
  console.log(JSON.stringify(report, null, 2));
  if (report.changes.length) {
    if (pinned) {
      const [first] = report.changes;
      console.error(`Source diff against ${baseline.revision}: ${report.changes.length} affected records. ` +
        `First: ${JSON.stringify(first.id)} ${first.kind} at ${first.fields[0]?.path || '/'}.`);
    }
    process.exitCode = 1;
  }
}
