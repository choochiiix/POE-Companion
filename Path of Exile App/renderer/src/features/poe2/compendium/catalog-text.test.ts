import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { commandSource, gemText, itemText, passiveText } from './catalog-text.ts';
import type { ItemRecord, Poe2ReferenceData, SkillRecord, TreeNode } from '../theory-data.ts';

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
const skills = readJson('renderer/public/poe2/skills/data.json').gems as SkillRecord[];
const catalog = readJson('renderer/public/poe2/items/items.json') as { bases: ItemRecord[]; uniques: ItemRecord[] };
const tree = readJson('renderer/public/poe2/tree/tree.json') as Poe2ReferenceData['tree'];
const nodes = Array.isArray(tree?.nodes)
  ? tree.nodes
  : Object.entries(tree?.nodes || {}).map(([id, node]) => ({ ...node, id })) as TreeNode[];

test('catalog text covers every pinned gem, item, and passive record', () => {
  assert.equal(skills.length, 1398);
  assert.equal(catalog.bases.length, 1892);
  assert.equal(catalog.uniques.length, 498);
  assert.equal(nodes.length, 5592);

  for (const gem of skills) assert.ok(gemText(gem).trim(), `empty gem text: ${gem.id}`);
  for (const item of [...catalog.bases, ...catalog.uniques])
    assert.ok(itemText(item).trim(), `empty item text: ${item.id}`);
  for (const node of nodes) assert.ok(passiveText(node).trim(), `empty passive text: ${node.id}`);
});

test('catalog text keeps source wording and keyword markup', () => {
  const gem = skills.find(record => record.description.trim());
  assert.ok(gem);
  assert.ok(gemText(gem).includes(gem.description.trim()));

  const passive = nodes.find(record => record.stats?.some(line => line.includes('[Shock]')));
  assert.ok(passive);
  assert.ok(passiveText(passive).includes('[Shock]'));

  const unique = catalog.uniques.find(record => record.explicit?.some(mod => mod.text));
  assert.ok(unique);
  assert.ok(itemText(unique).includes(unique.explicit?.find(mod => mod.text)?.text || ''));
});

test('structural passives and undocumented records have neutral explanations', () => {
  const socket = nodes.find(node => node.type === 'jewelSocket');
  assert.ok(socket);
  assert.equal(passiveText(socket), 'Jewel socket.');

  const placeholder = skills.find(gem => gem.name === 'Coming Soon' && !gem.description.trim());
  assert.ok(placeholder);
  assert.match(gemText(placeholder), /^Placeholder skill record/);
});

test('audit identifies internal or incomplete records for player facing filtering', () => {
  const noGemText = skills.filter(gem => gemText(gem).startsWith('No description supplied'));
  const undocumentedPlaceholders = skills.filter(gem => gemText(gem).startsWith('Placeholder skill record'));
  const comingSoon = skills.filter(gem => gem.name === 'Coming Soon');
  const noPassiveStats = nodes.filter(node => !node.stats?.some(stat => stat.trim()));
  const unclassifiedNoStats = noPassiveStats.filter(node =>
    !node.isJewelSocket && node.type !== 'jewelSocket' &&
    !node.isMastery && node.type !== 'masteryMarker' &&
    !node.isAscendancyStart && node.type !== 'ascendancyStart' &&
    node.type !== 'classStart' && node.type !== 'variant');

  assert.deepEqual(noGemText.map(gem => gem.name), ['Removed Skill']);
  assert.equal(skills.filter(commandSource).length, 11);
  assert.equal(undocumentedPlaceholders.length, 45);
  assert.equal(comingSoon.length, 45);
  assert.equal(noPassiveStats.length, 711);
  assert.equal(unclassifiedNoStats.length, 160);
});
