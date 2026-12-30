#!/usr/bin/env node

/**
 * Audits buildAround against the pinned renderer snapshots.
 * Run from the app directory:
 *   node --experimental-strip-types scripts/audit-build-around.mjs [--samples [count]] [--json path]
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildAround } from '../renderer/src/features/poe2/discovery/build-around/model.ts';
import { playable, researchIndex, compatible, compatibleSet } from '../renderer/src/features/poe2/discovery/build-around/profiles.ts';
import { singleSupportApplicability } from '../renderer/src/features/poe2/phase33-support-compatibility.ts';

const appRoot = process.cwd();
const groups = ['unique', 'skill', 'support', 'notable', 'ascendancy'];

function parseArgs(args) {
  const options = { samples: 0, jsonPath: undefined };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--samples') {
      const next = args[i + 1];
      if (next && /^\d+$/.test(next)) {
        options.samples = Number(next);
        i += 1;
      } else {
        options.samples = 5;
      }
    } else if (args[i] === '--json') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--json requires an output path');
      options.jsonPath = path.resolve(appRoot, args[++i]);
    } else {
      throw new Error(`Unknown argument: ${args[i]}`);
    }
  }
  return options;
}

async function readSnapshot(relativePath) {
  return JSON.parse(await readFile(path.join(appRoot, relativePath), 'utf8'));
}

function clean(value) {
  return String(value ?? '').trim();
}

function validateResult(result, seed, sourceSets, errors, counters) {
  if (!result || typeof result !== 'object' || !result.groups || typeof result.groups !== 'object') {
    errors.push(`${seed.kind}:${seed.id}: result.groups is missing or invalid`);
    return { counts: Object.fromEntries(groups.map(group => [group, 0])), result };
  }
  const counts = {};
  for (const kind of groups) {
    const rows = result.groups[kind];
    counts[kind] = Array.isArray(rows) ? rows.length : 0;
    if (!Array.isArray(rows)) {
      errors.push(`${seed.kind}:${seed.id}: groups.${kind} must be an array`);
      continue;
    }
    const seen = new Set();
    for (const [index, row] of rows.entries()) {
      const label = `${seed.kind}:${seed.id} groups.${kind}[${index}]`;
      if (!row || typeof row !== 'object') {
        errors.push(`${label}: expected an object`);
        continue;
      }
      const id = clean(row.id);
      if (!id) errors.push(`${label}: missing raw record id`);
      else {
        if (seen.has(id)) errors.push(`${label}: duplicate ${kind} id ${id}`);
        seen.add(id);
        if (!sourceSets[kind].has(id)) errors.push(`${label}: id ${id} is absent from the matching snapshot records`);
        if (id === seed.id) errors.push(`${label}: returned the seed itself`);
      }
      if (!clean(row.name)) errors.push(`${label}: missing name`);
      if (!clean(row.reason)) errors.push(`${label}: missing reason text`);
      if (!clean(row.evidence)) errors.push(`${label}: missing evidence text`);
      if (!clean(row.source)) errors.push(`${label}: missing source text`);
      if (!Number.isFinite(row.score)) errors.push(`${label}: score must be finite`);
      if (kind === 'support') {
        const hostId = clean(row.host?.id);
        if (!hostId) errors.push(`${label}: support is missing host.id`);
        else if (!sourceSets.skill.has(hostId)) errors.push(`${label}: support host ${hostId} is not an active/selectable gem id`);
        if (!clean(row.host?.name)) errors.push(`${label}: support is missing host.name`);
      }
    }
  }

  const profile = sourceSets.index.records.get(seed.kind + ':' + seed.id);
  if (!profile) errors.push(seed.name + ' has no profile');
  for (const kind of groups) for (const row of result.groups[kind] ?? []) {
    if (kind === 'support') {
      const host = sourceSets.index.records.get('skill:' + row.host?.id)?.skill;
      const grant = host?.skillDefinitions.find(row => row.primary) ?? host?.skillDefinitions[0];
      const support = sourceSets.gems.get(row.id);
      if (!host || !grant || !support || singleSupportApplicability(host, support, sourceSets.types, grant.id, 1).compatibility.state !== 'eligible')
        errors.push(seed.name + ' invalid link ' + row.name + ' on ' + row.host?.name);
      if (seed.kind === 'skill' && row.host?.id !== seed.id) errors.push(seed.name + ': companion offered as direct host');
      if (seed.kind === 'unique' && !result.groups.skill.some(skill => skill.id === row.host?.id)) errors.push(seed.name + ': unrelated support host');
      continue;
    }
    const other = sourceSets.index.records.get(kind + ':' + row.id);
    if (!profile || !other) continue;
    if (seed.kind === 'unique' && kind === 'unique' && profile.slots?.length === 1 && other.slots?.length === 1 &&
        profile.slots[0] === other.slots[0] && profile.slots[0] !== 'jewel') {
      errors.push(seed.name + ' conflicts in slot with ' + row.name);
      counters.slotConflicts++;
    }
    if (!compatible(profile, other)) {
      errors.push(seed.name + ' cannot pair with ' + row.name);
      counters.weaponConflicts++;
    }
  }
  return { counts, result: { topics: result.topics, groups: result.groups, context: result.context } };
}

function countRows(rows, field) {
  return rows.reduce((sum, row) => sum + (row.counts[field] || 0), 0);
}

// Exercise a real focus change for every unique. The other skills are
// alternative hosts, so only validate the newly computed families as triples.
function validateFocus(data, seed, host, sources, errors, counters) {
  if (!host) return;
  const result = buildAround(data, seed, undefined, host.id);
  const item = sources.index.records.get('unique:' + seed.id);
  const skill = sources.index.records.get('skill:' + host.id);
  const label = seed.name + ' with ' + host.name;
  if (!item || !skill || result.focus?.id !== host.id || result.groups.skill[0]?.id !== host.id) {
    errors.push(label + ' failed to focus');
    return;
  }
  counters.focused++;
  validateResult(result, seed, sources, errors, counters);
  for (const row of result.groups.support) {
    if (row.host?.id !== host.id) errors.push(label + ' switched support host for ' + row.name);
  }
  for (const kind of ['unique', 'notable', 'ascendancy']) {
    for (const row of result.groups[kind]) {
      const target = sources.index.records.get(kind + ':' + row.id);
      if (!target || !compatibleSet(item, skill, target)) errors.push(label + ' cannot use ' + row.name);
      counters.triples++;
    }
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [items, skills, tree] = await Promise.all([
    readSnapshot('renderer/public/poe2/items/items.json'),
    readSnapshot('renderer/public/poe2/skills/data.json'),
    readSnapshot('renderer/public/poe2/tree/tree.json'),
  ]);
  const data = {
    catalog: items,
    skills,
    tree,
    issues: [],
  };
  const errors = [];
  const gaps = [];
  for (const [label, value] of [['items.uniques', items.uniques], ['skills.gems', skills.gems], ['tree.nodes', tree.nodes]]) {
    if (!value || (Array.isArray(value) && value.length === 0) || (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0)) {
      gaps.push(`${label} is absent or empty`);
    }
  }
  if (!Array.isArray(items.uniques)) errors.push('items.uniques must be an array');
  if (!Array.isArray(skills.gems)) errors.push('skills.gems must be an array');

  const uniqueRecords = new Map();
  for (const [index, row] of (Array.isArray(items.uniques) ? items.uniques : []).entries()) {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || typeof row.name !== 'string' || !row.name.trim()) {
      errors.push(`items.uniques[${index}] is missing a raw id or name`);
      continue;
    }
    if (uniqueRecords.has(row.id)) errors.push(`items.uniques contains duplicate id ${row.id}`);
    uniqueRecords.set(row.id, row);
  }
  const skillRecords = new Map();
  for (const [index, row] of (Array.isArray(skills.gems) ? skills.gems : []).entries()) {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || typeof row.name !== 'string' || !row.name.trim()) {
      errors.push(`skills.gems[${index}] is missing a raw id or name`);
      continue;
    }
    if (skillRecords.has(row.id)) errors.push(`skills.gems contains duplicate id ${row.id}`);
    skillRecords.set(row.id, row);
  }
  const activeSkills = [...skillRecords.values()].filter(playable);
  const supports = [...skillRecords.values()].filter(row => row.kind === 'support' && row.selectable && !/DNT|UNUSED/i.test(row.name || ''));
  const allTreeRecords = Object.values(tree.nodes);
  const notableRecords = allTreeRecords.filter(row => !row.ascendancyId && (row.isNotable || row.isKeystone));
  const ascendancyRecords = allTreeRecords.filter(row => row.ascendancyName && (row.isNotable || row.isKeystone));
  const sourceSets = {
    index: researchIndex(data), gems: skillRecords, types: skills.skillTypes,
    unique: new Set(uniqueRecords.keys()),
    skill: new Set(activeSkills.map(row => row.id)),
    support: new Set(supports.map(row => row.id)),
    notable: new Set(notableRecords.map(row => row.id)),
    ascendancy: new Set(ascendancyRecords.map(row => row.id)),
  };
  if (!uniqueRecords.size) gaps.push('no eligible unique seeds found');
  if (!activeSkills.length) gaps.push('no eligible active/spirit gem seeds found (requires kind=active and selectable=true)');

  const seeds = [
    ...[...uniqueRecords.values()].filter(row => typeof row.name === 'string' && row.name.trim()).map(row => ({ kind: 'unique', id: row.id, name: row.name })),
    ...activeSkills.filter(row => typeof row.name === 'string' && row.name.trim()).map(row => ({ kind: 'skill', id: row.id, name: row.name })),
  ];
  const results = [];
  const counters = { slotConflicts: 0, weaponConflicts: 0, focused: 0, triples: 0 };
  for (const seed of seeds) {
    try {
      const audited = validateResult(buildAround(data, { kind: seed.kind, id: seed.id }), seed, sourceSets, errors, counters);
      if (seed.kind === 'unique') {
        const hosts = audited.result.groups.skill;
        validateFocus(data, seed, hosts[1] ?? hosts[0], sourceSets, errors, counters);
      }
      results.push({ seed, counts: audited.counts, result: audited.result });
    } catch (error) {
      errors.push(`${seed.kind}:${seed.id}: buildAround threw: ${error?.stack || error}`);
      results.push({ seed, counts: Object.fromEntries(groups.map(group => [group, 0])), error: String(error) });
    }
  }

  for (const row of results) {
    if (!row.result) continue;
    const profile = sourceSets.index.records.get(row.seed.kind + ':' + row.seed.id);
    const socketless = row.seed.kind === 'skill' && profile?.lines.some(line => /has no sockets|cannot be supported/i.test(line));
    for (const key of groups) {
      if (key === 'support' && socketless) {
        if (row.counts[key]) errors.push(row.seed.name + ' has no sockets but returned direct links');
      } else if (!row.counts[key]) errors.push(row.seed.name + ' is missing ' + key + ' recommendations');
    }
  }
  const totalByKind = Object.fromEntries(groups.map(group => [group, countRows(results, group)]));
  const totalGroups = Object.values(totalByKind).reduce((sum, count) => sum + count, 0);
  const zeroResults = results.filter(row => groups.every(group => !row.counts[group]));
  const sortedByTotal = [...results].sort((a, b) => {
    const totalA = Object.values(a.counts).reduce((sum, count) => sum + count, 0);
    const totalB = Object.values(b.counts).reduce((sum, count) => sum + count, 0);
    return totalA - totalB || a.seed.name.localeCompare(b.seed.name);
  });
  const summary = {
    snapshots: { uniques: uniqueRecords.size, activeSelectableGems: activeSkills.length, supportGems: supports.length, treeNodes: allTreeRecords.length, notablesAndKeystones: notableRecords.length, ascendancyNodes: ascendancyRecords.length },
    seeds: { unique: seeds.filter(seed => seed.kind === 'unique').length, skill: seeds.filter(seed => seed.kind === 'skill').length, total: seeds.length },
    totalGroups,
    groups: totalByKind,
    zeroResultSeeds: zeroResults.length,
    covered: Object.fromEntries(groups.map(group => [group, results.filter(row => row.counts[group]).length])),
    meanGroupsPerSeed: results.length ? Number((totalGroups / results.length).toFixed(2)) : 0,
    conflictChecks: counters,
    gaps,
    errors,
    lowCoverage: sortedByTotal.slice(0, Math.min(8, sortedByTotal.length)).map(row => ({ kind: row.seed.kind, id: row.seed.id, name: row.seed.name, total: Object.values(row.counts).reduce((sum, count) => sum + count, 0) })),
  };

  console.log('Build-around audit');
  console.log(`Seeds: ${summary.seeds.unique} uniques + ${summary.seeds.skill} active/selectable gems = ${summary.seeds.total}`);
  console.log(`Candidates: ${totalGroups} (${groups.map(group => `${group} ${totalByKind[group]}`).join(', ')})`);
  console.log(`No-result seeds: ${zeroResults.length}; average candidates per seed: ${summary.meanGroupsPerSeed}`);
  console.log('Skill focuses:', counters.focused, 'combinations checked:', counters.triples);
  console.log('Seeds with each type', summary.covered);
  console.log('All five types', results.filter(r => groups.every(g => r.counts[g] > 0)).length);
  console.log(`Record pools: ${summary.snapshots.supportGems} supports, ${summary.snapshots.notablesAndKeystones} notables/keystones, ${summary.snapshots.ascendancyNodes} ascendancy nodes`);
  console.log(`Explicit conflict findings: ${counters.slotConflicts} slot, ${counters.weaponConflicts} weapon`);
  if (summary.lowCoverage.length) console.log(`Lowest coverage: ${summary.lowCoverage.map(row => `${row.kind}:${row.name} [${row.id}] ${row.total}`).join('; ')}`);
  for (const gap of gaps) console.log(`GAP: ${gap}`);
  if (options.samples > 0) {
    console.log(`\nTop samples (up to ${options.samples} per category, ranked by score):`);
    for (const group of groups) {
      const ranked = results.flatMap(row => (row.result?.groups?.[group] || []).map(item => ({
        seed: `${row.seed.kind}:${row.seed.name} [${row.seed.id}]`,
        id: item.id,
        name: item.name,
        score: item.score,
        reason: item.reason,
      }))).sort((a, b) => b.score - a.score).slice(0, options.samples);
      console.log(`${group}: ${JSON.stringify(ranked)}`);
    }
  }
  if (options.jsonPath) {
    await writeFile(options.jsonPath, `${JSON.stringify({ summary, results }, null, 2)}\n`, 'utf8');
    console.log(`Detailed JSON written to ${options.jsonPath}`);
  }
  if (zeroResults.length) errors.push('No candidates for ' + zeroResults.map(r => r.seed.name).join(', '));
  if (errors.length) {
    console.error(`\n${errors.length} structural issue(s):`);
    for (const error of errors.slice(0, 80)) console.error(`- ${error}`);
    if (errors.length > 80) console.error(`- … and ${errors.length - 80} more`);
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
