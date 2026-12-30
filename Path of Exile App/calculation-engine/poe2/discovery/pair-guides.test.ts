import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { plainLine } from './link-signals.ts';
import { pairGuides, type PairGuide } from './pair-guides.ts';

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;

type Unique = {
  name: string;
  explicit: Array<{ text: string }>;
  implicit: Array<{ text: string }>;
};
type Skill = {
  name: string;
  description?: string;
  kind?: string;
  gemType?: string;
  tags?: string[];
  tagLabels?: string[];
  skillTypes?: string[];
  skillDefinitions?: Array<{
    description?: string;
    statSets: Array<{ levels: { statLines: Array<{text: string}> }[]; staticLines?: Array<{text: string}> }>;
  }>;
};
type TreeNode = { name: string; stats: string[]; isNotable?: boolean; isKeystone?: boolean };

const uniqueRows = readJson<{ uniques: Unique[] }>(
  '../../../renderer/public/poe2/items/items.json',
).uniques;
const skills = readJson<{ gems: Skill[] }>(
  '../../../renderer/public/poe2/skills/data.json',
).gems;
const nodes = Object.values(
  readJson<{ nodes: Record<string, TreeNode> }>(
    '../../../renderer/public/poe2/tree/tree.json',
  ).nodes,
);

function clean(value: unknown): string {
  if (typeof value === 'string') return value.replace(/\[[^\]|]+\|([^\]]+)\]/g, '$1');
  if (Array.isArray(value)) return value.map(clean).join(' ');
  if (value && typeof value === 'object') return Object.values(value).map(clean).join(' ');
  return '';
}

function normalized(value: string): string {
  return plainLine(value).toLocaleLowerCase('en');
}

function supportingText(name: string): string[] {
  const unique = uniqueRows.find((row) => row.name === name);
  if (unique) return [...unique.explicit, ...unique.implicit].map((line) => line.text);
  const matchingSkills = skills.filter((row) => row.name === name);
  if (matchingSkills.length) {
    return matchingSkills.flatMap((row) => [
      row.description ?? '', row.kind ?? '', row.gemType ?? '', row.tags ?? [],
      row.tagLabels ?? [], row.skillTypes ?? [],
      ...row.skillDefinitions?.flatMap(grant => [
        grant.description ?? '', ...grant.statSets.flatMap(set =>
          [...set.staticLines ?? [], ...set.levels[0]?.statLines ?? []].map(line => line.text)),
      ]) ?? [],
    ]).map(clean);
  }
  return nodes.filter((row) => row.name === name && (row.isNotable || row.isKeystone))
    .flatMap((row) => row.stats);
}

function hasEvidence(name: string, evidence: string): boolean {
  const needle = normalized(evidence);
  return supportingText(name).some((line) => normalized(line).includes(needle));
}

test('pair guides have distinct, useful identities and readable wording', () => {
  assert.ok(pairGuides.length >= 35);
  const identities = new Set<string>();
  const uniqueSeeds = new Set<string>();
  const skillSeeds = new Set<string>();
  for (const guide of pairGuides) {
    assert.ok(guide.from.trim() && guide.to.trim() && guide.reason.trim());
    assert.ok(guide.fromLine.length >= 8 && guide.toLine.length >= 8);
    assert.ok(!/[.!?]$/.test(guide.fromLine) && !/[.!?]$/.test(guide.toLine));
    assert.ok(!/\b(always|never|guarantees|guaranteed|best|must use)\b/i.test(guide.reason));
    if (guide.condition) assert.ok(guide.condition.trim().length > 20);
    const identity = `${guide.from}\u0000${guide.to}\u0000${guide.fromLine}\u0000${guide.toLine}`;
    assert.ok(!identities.has(identity), `duplicate pair guide: ${guide.from} → ${guide.to}`);
    identities.add(identity);
    if (uniqueRows.some((row) => row.name === guide.from)) uniqueSeeds.add(guide.from);
    if (uniqueRows.some((row) => row.name === guide.to)) uniqueSeeds.add(guide.to);
    if (skills.some((row) => row.name === guide.from)) skillSeeds.add(guide.from);
    if (skills.some((row) => row.name === guide.to)) skillSeeds.add(guide.to);
  }
  assert.ok(uniqueSeeds.size >= 18, `expected 18 unique seeds, got ${uniqueSeeds.size}`);
  assert.ok(skillSeeds.size >= 12, `expected a broad skill seed set, got ${skillSeeds.size}`);
});

test('every guide names current catalog records and both sides retain evidence', () => {
  const unknown: string[] = [];
  const stale: string[] = [];
  for (const guide of pairGuides satisfies readonly PairGuide[]) {
    for (const [name, line] of [[guide.from, guide.fromLine], [guide.to, guide.toLine]] as const) {
      if (!supportingText(name).length) unknown.push(name);
      else if (!hasEvidence(name, line)) stale.push(`${name}: ${line}`);
    }
  }
  assert.deepEqual(unknown, [], `unknown catalog records: ${unknown.join('; ')}`);
  assert.deepEqual(stale, [], `missing source evidence: ${stale.join('; ')}`);
  assert.ok(pairGuides.some((guide) => guide.from === 'Voltaxic Rift'));
  assert.ok(pairGuides.some((guide) => guide.from === 'Bramblejack'));
});

test('focused guides cover minions, trigger thresholds, cold ailments, costs and ascendancy conditions', () => {
  const pairs = new Set(pairGuides.map((guide) => `${guide.from}\u0000${guide.to}`));
  for (const [from, to] of [
    ['Chober Chaber', 'Raging Spirits'],
    ['The Dark Defiler', 'Skeletal Warrior'],
    ['Cast on Ignite', 'Rolling Magma'],
    ['Pyromancer', 'Fireball'],
    ['Call of the Brotherhood', 'Perpetual Freeze'],
    ['The Covenant', 'Archmage'],
    ['Cloak of Flame', 'Heatproof'],
  ]) {
    assert.ok(pairs.has(`${from}\u0000${to}`), `missing focused pairing: ${from} → ${to}`);
  }
  const trigger = pairGuides.find(
    (guide) => guide.from === 'Cast on Ignite' && guide.to === 'Rolling Magma',
  );
  assert.match(trigger?.condition ?? '', /Ailment Threshold/i);
  const passive = pairGuides.find((guide) => guide.from === 'Pyromancer' && guide.to === 'Fireball');
  assert.match(passive?.condition ?? '', /only while you are Ignited/i);
});
